import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bushShape } from "./bush";
import { FAR, FOV, NEAR, anchorSpots, cameraFor, makeProjector, type CameraName, type CameraPose } from "./cameras";
import { catAt, catPlan, previewCats, type CatPlan, type CatPose } from "./cat";
import { createCreatures, type CatRig, type RewardRig } from "./creatures";
import { MOON_FROM, lightAt, moveNight } from "./daylight";
import { BADGE, GROW, STAGGER, opacityAt, planLabels, shownAt, stillTime, tagsOf, type Planned } from "./labels";
import { PLATFORM, plants, wildflowers, type Bush } from "./layout";
import { MATERIALS, faceTextures, paint, TILE, type MaterialId } from "./materials";
import * as P from "./palette";
import { cssOf } from "./palette";
import { makeRng } from "./rng";
import { SKY_BODY_SIZE, clouds, drift, mountains, skyBodyAt, stars } from "./sky";
import { FLOWER_VARIETIES, GROUND_TOP, LID_KNOB_HEIGHT, PLATE_SIZE, SIGN_HEIGHT, describe, extentOf, yardOf, type Anchor, type AnchorSpot, type FlowerVariety, type Item, type Picture, type PlotWord, type Scene, type Tap, type Vec3 } from "./vocabulary";
import { GROUND_LIFT, YARD_MARGIN, blockedBy, evict, lift, spawnAnimals, stepAnimal, yardBlocked, type Animal, type Blocked } from "./wander";

/**
 * the picture of the world: a three.js scene made from the pure parts of this folder. blocks of one material are one
 * instanced mesh, so a wall of a hundred blocks is one draw. nothing here keeps time: the page's clock gives each
 * frame its time and its length, and with less motion nothing moves between frames.
 */

/** old light values were stated before three.js dropped its pi; the same numbers look the same with this */
const LIGHT_SCALE = Math.PI;
const FOG_NEAR = 70;
const FOG_FAR = 260;
const SUN_AT = [8, 16, 6] as const;
const LAMP_AT = [0, 2.2, 3.2] as const;
const LAMP_REACH = 14;
const PIXEL_RATIO_MAX = 2;
const POLAR_MAX = 1.52;
const DAMPING = 0.08;
const FAR_PLANE = 2400;
const FAR_PLANE_DROP = 0.005;
const STAR_SIZE = 3;
/** the most a finger or a mouse may move, in pixels, and still make a tap and not a turn of the camera */
const TAP_PIXELS = 7;
const BADGE_CANVAS = 64;
const BADGE_RADIUS = 27;
const BADGE_LINE = 5;
const BADGE_FONT = 30;
const BADGE_FONT_DROP = 2;
const BADGE_ORDER = 9;
const SLAB_SIZE = [0.96, 0.1, 0.96] as const;
const WORLD_SEED = 7;
const REWARD_DELAY = 0.7;
const REWARD_SCALE = 1.35;
const SKY_RADIUS = 520;
const SKY_CANVAS_HEIGHT = 256;
const MOON_SPOTS: readonly (readonly [number, number, number])[] = [
  [-0.18, 0.12, 0.22],
  [0.2, -0.16, 0.16],
  [0.05, 0.25, 0.12],
];
const SIGN_POST = 0.16;
const SIGN_BOARD_SIZE = [1.5, 0.7, 0.1] as const;
const LINEUP_Z = 5;
const LINEUP_STEP = 2;
const LINEUP_CATS = 7;
/** how fast the walking cat of the gallery's poses swings its legs, in radians a second */
const CAT_STEP_RATE = 13;

const vec3 = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z];

/** `walk` they live their day; `lineup` they stand side by side; `poses` the cats show a walk, a sleep and a seat in a tree (the gallery) */
export type AnimalMode = "walk" | "lineup" | "poses";
/** what the page hears from the world: a tap, and where its anchors are on the screen when the camera moves */
export type ViewHandlers = { onTap?: (tap: Tap) => void; onAnchors?: (spots: AnchorSpot[]) => void };

export type WorldView = {
  setHandlers(handlers: ViewHandlers): void;
  setAnchors(list: readonly Anchor[]): void;
  setPicture(picture: Picture, still: boolean): void;
  setCamera(name: CameraName, reset?: boolean): void;
  setNight(goal: boolean | null): void;
  setAnimals(mode: AnimalMode): void;
  resize(width: number, height: number): void;
  frame(time: number, dt: number, still: boolean): void;
  dispose(): void;
};

/* ---------- textures and materials ---------- */

function textureOf(id: string): THREE.DataTexture {
  const pixels = paint(id);
  // data textures read their first row as the bottom, and the pictures are drawn from the top
  const flipped = new Uint8Array(pixels.length);
  for (let y = 0; y < TILE; y++) flipped.set(pixels.subarray(y * TILE * 4, (y + 1) * TILE * 4), (TILE - 1 - y) * TILE * 4);
  const texture = new THREE.DataTexture(flipped, TILE, TILE, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** the average colour of a texture, for the flat ground that runs on past the platform */
function meanColour(id: string): number {
  const pixels = paint(id);
  const sum = [0, 0, 0];
  for (let i = 0; i < pixels.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += pixels[i + c];
  const n = pixels.length / 4;
  return (Math.round(sum[0] / n) << 16) | (Math.round(sum[1] / n) << 8) | Math.round(sum[2] / n);
}

type Kit = {
  /** the six materials of a box, in the order three.js gives a box's faces: right, left, top, bottom, front, back */
  faces: Record<MaterialId, THREE.Material[]>;
  window: THREE.MeshLambertMaterial;
  /** the grass of the ground, with no border on it; the top of a block of grass is another texture */
  ground: THREE.MeshLambertMaterial;
  dispose(): void;
};

function makeKit(): Kit {
  const textures = new Map<string, THREE.DataTexture>();
  const materials = new Map<string, THREE.MeshLambertMaterial>();
  const get = (id: string): THREE.MeshLambertMaterial => {
    let m = materials.get(id);
    if (!m) {
      let t = textures.get(id);
      if (!t) {
        t = textureOf(id);
        textures.set(id, t);
      }
      m = new THREE.MeshLambertMaterial({ map: t });
      materials.set(id, m);
    }
    return m;
  };
  const faces = {} as Record<MaterialId, THREE.Material[]>;
  for (const id of MATERIALS) {
    const f = faceTextures(id);
    const side = get(f.side);
    faces[id] = [side, side, get(f.top), get(f.bottom), side, side];
  }
  const pane = get("window");
  pane.emissive = new THREE.Color(P.GLASS_GLOW);
  pane.emissiveIntensity = 0;
  return {
    faces,
    window: pane,
    ground: get("grass.top"),
    dispose() {
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

/* ---------- boxes, animals, flowers ---------- */

type Part = readonly [w: number, h: number, d: number, x: number, y: number, z: number, colour: number, tilt?: number];

/** a model made of coloured boxes, as one geometry with a colour on every vertex */
function modelOf(parts: readonly Part[]): THREE.BufferGeometry {
  const pieces = parts.map(([w, h, d, x, y, z, colour, tilt = 0]) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (tilt) g.rotateX(tilt);
    g.translate(x, y, z);
    const c = new THREE.Color(colour);
    const colours = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colours.length; i += 3) colours.set([c.r, c.g, c.b], i);
    g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    return g;
  });
  const merged = mergeGeometries(pieces, false);
  pieces.forEach((g) => g.dispose());
  return merged;
}

const BUNNY: readonly Part[] = [
  [0.5, 0.45, 0.7, 0, 0.3, 0, P.WHITE],
  [0.42, 0.4, 0.4, 0, 0.62, 0.38, P.WHITE],
  [0.11, 0.42, 0.08, -0.12, 1.0, 0.36, P.WHITE],
  [0.11, 0.42, 0.08, 0.12, 1.0, 0.36, P.WHITE],
  [0.05, 0.3, 0.02, -0.12, 1.0, 0.41, P.PINK],
  [0.05, 0.3, 0.02, 0.12, 1.0, 0.41, P.PINK],
  [0.08, 0.06, 0.04, 0, 0.6, 0.6, P.PINK_DEEP],
  [0.06, 0.07, 0.03, -0.11, 0.7, 0.585, P.INK],
  [0.06, 0.07, 0.03, 0.11, 0.7, 0.585, P.INK],
  [0.18, 0.18, 0.14, 0, 0.4, -0.4, P.PINK],
];

/** the petals and the middle of each kind of flower: pink on yellow, white on pink, deep pink on yellow */
const PETALS: Record<FlowerVariety, number> = { 0: P.PINK, 1: P.WHITE, 2: P.PINK_DEEP };
const MIDDLE: Record<FlowerVariety, number> = { 0: P.YELLOW, 1: P.PINK, 2: P.YELLOW };

const flowerParts = (variety: FlowerVariety): readonly Part[] => [
  [0.08, 0.5, 0.08, 0, 0.25, 0, P.STEM],
  [0.2, 0.06, 0.1, 0.12, 0.18, 0, P.STEM],
  [0.2, 0.06, 0.1, -0.12, 0.28, 0, P.STEM],
  [0.16, 0.16, 0.16, 0, 0.58, 0, MIDDLE[variety]],
  [0.18, 0.18, 0.18, 0.17, 0.58, 0, PETALS[variety]],
  [0.18, 0.18, 0.18, -0.17, 0.58, 0, PETALS[variety]],
  [0.18, 0.18, 0.18, 0, 0.58, 0.17, PETALS[variety]],
  [0.18, 0.18, 0.18, 0, 0.58, -0.17, PETALS[variety]],
  [0.14, 0.12, 0.14, 0, 0.72, 0, P.PINK_DEEP],
];

/** a small wild flower of the lawn: a thin stem and a head of the kind's petals */
const wildParts = (variety: FlowerVariety): readonly Part[] => [
  [0.06, 0.3, 0.06, 0, 0.15, 0, P.STEM],
  [0.16, 0.14, 0.16, 0, 0.36, 0, PETALS[variety]],
  [0.07, 0.07, 0.07, 0, 0.45, 0, MIDDLE[variety]],
];

/* ---------- number badges ---------- */

function badgeTexture(n: number): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = BADGE_CANVAS;
  canvas.height = BADGE_CANVAS;
  const g = canvas.getContext("2d");
  if (g) {
    const mid = BADGE_CANVAS / 2;
    g.fillStyle = cssOf(P.NUMBER_FACE);
    g.strokeStyle = cssOf(P.NUMBER_INK);
    g.lineWidth = BADGE_LINE;
    g.beginPath();
    g.arc(mid, mid, BADGE_RADIUS, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = cssOf(P.NUMBER_INK);
    g.font = `bold ${BADGE_FONT}px monospace`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(n), mid, mid + BADGE_FONT_DROP);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* ---------- the view ---------- */

/** one instance of a batch: where it stands, when it is to grow in, when it began to go, and the thing it is */
type Entry = { at: Vec3; born: number | null; done: boolean; gone?: number; item: Item };
/** a group of instances of one geometry */
type Batch = { mesh: THREE.InstancedMesh; entries: Entry[] };
/** the things of one picture, drawn: batches of instances, single solids, and what they need to be let go of */
type Layer = { group: THREE.Group; batches: Batch[]; solids: THREE.Object3D[]; disposables: { dispose(): void }[]; since: number };

/** the whole number nearest a coordinate, as the cell of the ground it lies in */
const cellOf = (x: number, z: number): readonly [number, number] => [Math.round(x), Math.round(z)];

export function createWorldView(canvas: HTMLCanvasElement): WorldView {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PIXEL_RATIO_MAX));
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(P.HAZE_DAY, FOG_NEAR, FOG_FAR);
  const camera = new THREE.PerspectiveCamera(FOV, 1, NEAR, FAR);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.maxPolarAngle = POLAR_MAX;
  controls.dampingFactor = DAMPING;
  const kit = makeKit();
  const dummy = new THREE.Object3D();

  const ambient = new THREE.AmbientLight(P.WHITE, 1);
  const sun = new THREE.DirectionalLight(P.SUN, 1);
  sun.position.set(...SUN_AT);
  const lamp = new THREE.PointLight(P.LAMP_LIGHT, 0, LAMP_REACH, 1);
  lamp.position.set(...LAMP_AT);
  scene.add(ambient, sun, lamp);

  const BOX = new THREE.BoxGeometry(1, 1, 1);
  const disposables: { dispose(): void }[] = [BOX, kit];

  /* the ground: the platform of grass blocks, and the same grass flat on to the horizon */
  const half = PLATFORM / 2;
  const tile = new THREE.PlaneGeometry(1, 1);
  tile.rotateX(-Math.PI / 2);
  const ground = new THREE.InstancedMesh(tile, kit.ground, PLATFORM * PLATFORM);
  for (let x = 0; x < PLATFORM; x++) {
    for (let z = 0; z < PLATFORM; z++) {
      // a tile is centred on a whole number, as a block is, so a cell of the ground and a block of it are the same cell
      dummy.position.set(x - half, GROUND_TOP, z - half);
      dummy.updateMatrix();
      ground.setMatrixAt(x * PLATFORM + z, dummy.matrix);
    }
  }
  const plain = new THREE.Mesh(new THREE.PlaneGeometry(FAR_PLANE, FAR_PLANE), new THREE.MeshLambertMaterial({ color: meanColour("grass.top") }));
  plain.rotation.x = -Math.PI / 2;
  plain.position.y = GROUND_TOP - FAR_PLANE_DROP;
  scene.add(ground, plain);
  disposables.push(tile, plain.geometry, plain.material as THREE.Material, ground);

  /* the sky: a dome with the day's gradient, blue above and pale at the horizon, and the sun by day and the moon by night as flat blocks */
  const skyCanvas = document.createElement("canvas");
  skyCanvas.width = 4;
  skyCanvas.height = SKY_CANVAS_HEIGHT;
  const skyPaint = skyCanvas.getContext("2d");
  if (skyPaint) {
    const half = SKY_CANVAS_HEIGHT / 2;
    const gradient = skyPaint.createLinearGradient(0, 0, 0, half);
    gradient.addColorStop(0, cssOf(P.SKY_TOP));
    gradient.addColorStop(0.7, cssOf(P.SKY_MIDDLE));
    gradient.addColorStop(0.92, cssOf(P.SKY_LOW));
    gradient.addColorStop(1, cssOf(P.SKY_BELOW));
    skyPaint.fillStyle = gradient;
    skyPaint.fillRect(0, 0, 4, half);
    skyPaint.fillStyle = cssOf(P.SKY_BELOW);
    skyPaint.fillRect(0, half, 4, half);
  }
  const skyTexture = new THREE.CanvasTexture(skyCanvas);
  skyTexture.colorSpace = THREE.SRGBColorSpace;
  const skyMaterial = new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, fog: false, depthWrite: false });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(SKY_RADIUS, 24, 16), skyMaterial);
  skyDome.renderOrder = -1;
  scene.add(skyDome);
  const sunMaterial = new THREE.MeshBasicMaterial({ color: P.SUN_BODY, fog: false });
  const moonMaterial = new THREE.MeshBasicMaterial({ color: P.MOON_BODY, fog: false });
  const moonSpotMaterial = new THREE.MeshBasicMaterial({ color: P.MOON_SPOT, fog: false });
  // each is a group turned to face the middle of the world, so its face is flat to the cameras; the flat block is a child of it
  const sunBody = new THREE.Group();
  const moonBody = new THREE.Group();
  for (const [body, material] of [[sunBody, sunMaterial], [moonBody, moonMaterial]] as const) {
    const face = new THREE.Mesh(BOX, material);
    face.scale.set(SKY_BODY_SIZE, SKY_BODY_SIZE, 2);
    body.add(face);
    body.position.set(...skyBodyAt());
    body.lookAt(0, 0, 0);
    scene.add(body);
  }
  for (const [x, y, size] of MOON_SPOTS) {
    const spot = new THREE.Mesh(BOX, moonSpotMaterial);
    spot.scale.set(size * SKY_BODY_SIZE, size * SKY_BODY_SIZE, 1);
    spot.position.set(x * SKY_BODY_SIZE, y * SKY_BODY_SIZE, 1.2);
    moonBody.add(spot);
  }
  moonBody.visible = false;
  disposables.push(skyDome.geometry, skyMaterial, skyTexture, sunMaterial, moonMaterial, moonSpotMaterial);

  /* the far hills, clouds and stars */
  const slabs = mountains(WORLD_SEED);
  const range = new THREE.InstancedMesh(BOX, new THREE.MeshLambertMaterial(), slabs.length);
  slabs.forEach((s, i) => {
    dummy.position.set(s.x, s.y, s.z);
    dummy.scale.set(s.w, s.h, s.d);
    dummy.updateMatrix();
    range.setMatrixAt(i, dummy.matrix);
    const hex = s.tone === "snow" ? P.MOUNTAIN_SNOW : s.tone === "hill" ? P.MOUNTAIN_HILL[s.alt] : P.MOUNTAIN_ROCK[s.alt];
    range.setColorAt(i, new THREE.Color(hex));
  });
  dummy.scale.set(1, 1, 1);
  scene.add(range);
  disposables.push(range, range.material as THREE.Material);

  const cloudList = clouds(WORLD_SEED);
  const cloudCount = cloudList.reduce((n, c) => n + c.boxes.length, 0);
  const cloudMaterial = new THREE.MeshBasicMaterial({ color: P.CLOUD, fog: false });
  const cloudMesh = new THREE.InstancedMesh(BOX, cloudMaterial, cloudCount);
  scene.add(cloudMesh);
  disposables.push(cloudMesh, cloudMaterial);
  const placeClouds = (time: number) => {
    let i = 0;
    for (const c of cloudList) {
      const x = drift(c.x, time);
      for (const b of c.boxes) {
        dummy.position.set(x + b.dx, c.y + b.dy, c.z + b.dz);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        cloudMesh.setMatrixAt(i++, dummy.matrix);
      }
    }
    dummy.scale.set(1, 1, 1);
    cloudMesh.instanceMatrix.needsUpdate = true;
  };

  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(stars(WORLD_SEED), 3));
  const starMaterial = new THREE.PointsMaterial({ color: P.STAR, size: STAR_SIZE, sizeAttenuation: false, fog: false, transparent: true, opacity: 0, depthWrite: false });
  scene.add(new THREE.Points(starGeometry, starMaterial));
  disposables.push(starGeometry, starMaterial);

  /* what the picture changes: a layer of blocks, lids, chests and the rest, the layers of what is going, and the badges */
  const badges = new THREE.Group();
  scene.add(badges);
  let current: Layer | null = null;
  let fading: Layer[] = [];
  /** the things of the picture now, and the plots it names, for taps */
  let shown: readonly Item[] = [];
  let plots: readonly PlotWord[] = [];
  let handlers: ViewHandlers = {};
  let anchorList: readonly Anchor[] = [];
  let anchorsSent = "";
  const badgeTextures = new Map<number, THREE.CanvasTexture>();
  disposables.push({ dispose: () => badgeTextures.forEach((t) => t.dispose()) });
  let plan: Planned[] = [];
  let sprites: THREE.Sprite[] = [];
  let known = new Set<string>();
  let clockTime = 0;
  let stillNow = false;
  let night = 0;
  let nightGoal = 0;
  let nightFromPicture = false;
  let nightOverride: boolean | null = null;
  let lightKey = "";
  let reward: { mesh: THREE.Object3D; rig: RewardRig; born: number | null } | null = null;
  let occupied = new Set<string>();

  /* the plants are blocks too, set once */
  const dressing = plants(WORLD_SEED);
  const dressed: Item[] = [];
  for (const t of dressing.trees) {
    for (let y = 1; y <= t.height; y++) dressed.push({ kind: "block", key: `t${t.at.join(",")}:${y}`, material: "log", at: [t.at[0], y, t.at[1]] });
    // every third tree blossoms pink
    const leaf: MaterialId = t.pink ? "blossom" : "leaves";
    for (let y = t.height + 1; y <= t.height + 2; y++) {
      for (let a = -1; a <= 1; a++) {
        for (let b = -1; b <= 1; b++) if (y === t.height + 1 || Math.abs(a) + Math.abs(b) < 2) dressed.push({ kind: "block", key: `l${t.at.join(",")}:${y}:${a}:${b}`, material: leaf, at: [t.at[0] + a, y, t.at[1] + b] });
      }
    }
    dressed.push({ kind: "block", key: `l${t.at.join(",")}:top`, material: leaf, at: [t.at[0], t.height + 3, t.at[1]] });
  }
  const dressingGroup = new THREE.Group();
  scene.add(dressingGroup);

  /* a bush is several lumps of leaves of different sizes, shifted against one another, with small flowers on it: no cube. all of them are drawn in a few batches */
  const dotMaterial = new THREE.MeshLambertMaterial();
  /** the material of the models made of coloured boxes: the colour is on every vertex */
  const modelMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  disposables.push(dotMaterial, modelMaterial);
  const makeBushes = (list: readonly Pick<Bush, "at" | "tall" | "pink">[], into: THREE.Group, keep: { dispose(): void }[]) => {
    for (const pink of [false, true]) {
      const lumps = list.filter((b) => b.pink === pink).flatMap((b) => bushShape(b.at, b.tall).leaves.map((l) => ({ b, l })));
      if (lumps.length === 0) continue;
      const mesh = new THREE.InstancedMesh(BOX, kit.faces[pink ? "blossom" : "leaves"], lumps.length);
      lumps.forEach(({ b, l }, i) => {
        dummy.position.set(b.at[0] + l.at[0], GROUND_TOP + l.at[1], b.at[1] + l.at[2]);
        dummy.scale.set(...l.size);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      dummy.scale.set(1, 1, 1);
      into.add(mesh);
      keep.push(mesh);
    }
    const dots = list.flatMap((b) => bushShape(b.at, b.tall).dots.map((d) => ({ b, d })));
    if (dots.length === 0) return;
    const mesh = new THREE.InstancedMesh(BOX, dotMaterial, dots.length);
    dots.forEach(({ b, d }, i) => {
      dummy.position.set(b.at[0] + d.at[0], GROUND_TOP + d.at[1], b.at[1] + d.at[2]);
      dummy.scale.setScalar(d.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, new THREE.Color(d.white ? P.WHITE : P.PINK));
    });
    dummy.scale.set(1, 1, 1);
    into.add(mesh);
    keep.push(mesh);
  };
  makeBushes(dressing.bushes, dressingGroup, disposables);

  /* the wild flowers of the lawn: rare, small, of three kinds, kept out of the yard of whatever the picture names */
  const wild = wildflowers(WORLD_SEED, dressing);
  const wildMeshes = FLOWER_VARIETIES.map((variety) => {
    const geometry = modelOf(wildParts(variety));
    const spots = wild.filter((w) => w.variety === variety);
    const mesh = new THREE.InstancedMesh(geometry, modelMaterial, Math.max(spots.length, 1));
    dressingGroup.add(mesh);
    disposables.push(geometry, mesh);
    return { mesh, spots };
  });
  const placeWild = (yard: { x0: number; x1: number; z0: number; z1: number } | null) => {
    for (const { mesh, spots } of wildMeshes) {
      spots.forEach((w, i) => {
        const inside = yard !== null && w.at[0] > yard.x0 && w.at[0] < yard.x1 && w.at[1] > yard.z0 && w.at[1] < yard.z1;
        dummy.position.set(w.at[0], GROUND_TOP, w.at[1]);
        dummy.scale.setScalar(inside ? 0.0001 : 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.count = spots.length;
      mesh.instanceMatrix.needsUpdate = true;
    }
    dummy.scale.set(1, 1, 1);
  };
  for (const m of MATERIALS) {
    const at = dressed.filter((i): i is Extract<Item, { kind: "block" }> => i.kind === "block" && i.material === m).map((i) => i.at);
    if (at.length === 0) continue;
    const mesh = new THREE.InstancedMesh(BOX, kit.faces[m], at.length);
    at.forEach((p, i) => {
      dummy.position.set(...p);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    dressingGroup.add(mesh);
    disposables.push(mesh);
  }

  /* the animals */
  const bunnyGeometry = modelOf(BUNNY);
  const flowerGeometry = FLOWER_VARIETIES.map((variety) => modelOf(flowerParts(variety)));
  const creatures = createCreatures();
  disposables.push(bunnyGeometry, ...flowerGeometry, creatures);
  const rng = makeRng(WORLD_SEED);
  /** the cells things of the picture stand on, and the yard the picture names with a margin: animals keep off both */
  let yard: ReturnType<typeof yardOf> = null;
  const free: Blocked = (x, z) => occupied.has(`${Math.round(x)},${Math.round(z)}`) || yardBlocked(yard)(x, z);
  const walls = blockedBy(dressing, free);
  /** the rabbits hop about by their own steps; the cats follow a plan that is a function of the time */
  let animals: Animal[] = spawnAnimals(WORLD_SEED, walls).filter((a) => a.kind === "bunny");
  const animalMeshes = animals.map(() => {
    const mesh = new THREE.Mesh(bunnyGeometry, modelMaterial);
    scene.add(mesh);
    return mesh;
  });
  /** two cats live in the world; the gallery's poses need a third to sit in the tree */
  const WALKERS = 2;
  const CATS = 3;
  const cats: CatRig[] = Array.from({ length: CATS }, () => {
    const rig = creatures.makeCat();
    scene.add(rig.group);
    return rig;
  });
  let plans: CatPlan[] = [];
  let animalMode: AnimalMode = "walk";
  const makePlans = () => {
    plans = cats.slice(0, WALKERS).map((_, i) => catPlan(WORLD_SEED, i, dressing.trees, walls));
  };
  const stillCat = (x: number, z: number): CatPose => ({ x, y: 0, z, heading: 0, mode: "stand", phase: 0 });
  const placeCats = (time: number, still: boolean) => {
    cats.forEach((rig, i) => {
      if (animalMode === "poses") {
        const shown = previewCats();
        const base = shown[i % shown.length];
        const pose: CatPose = base.mode === "walk" && !still ? { ...base, phase: base.phase + time * CAT_STEP_RATE } : base;
        creatures.poseCat(rig, pose, time, still);
        rig.group.visible = i < shown.length;
      } else if (animalMode === "lineup") {
        creatures.poseCat(rig, stillCat((i - (WALKERS - 1) / 2) * LINEUP_CATS, LINEUP_Z), time, still);
        rig.group.visible = i < WALKERS;
      } else {
        const pose = i < WALKERS && plans[i] ? catAt(plans[i], time, still) : null;
        rig.group.visible = pose !== null;
        if (pose) creatures.poseCat(rig, pose, time, still);
      }
    });
  };

  const placeAnimals = () => {
    animals.forEach((a, i) => {
      animalMeshes[i].position.set(a.x, GROUND_LIFT + lift(a), a.z);
      animalMeshes[i].rotation.y = a.heading;
    });
  };
  const lineUp = () => {
    animals = animals.map((a, i) => ({ ...a, x: (i - (animals.length - 1) / 2) * LINEUP_STEP, z: LINEUP_Z, tx: (i - (animals.length - 1) / 2) * LINEUP_STEP, tz: LINEUP_Z, heading: 0 }));
    placeAnimals();
  };

  /* ---------- light ---------- */
  const applyLight = (value: number) => {
    const l = lightAt(value);
    (scene.background as THREE.Color).set(l.sky);
    (scene.fog as THREE.Fog).color.set(l.haze);
    skyMaterial.color.setRGB(l.tint[0], l.tint[1], l.tint[2]);
    sunBody.visible = value < MOON_FROM;
    moonBody.visible = value >= MOON_FROM;
    ambient.intensity = l.ambient * LIGHT_SCALE;
    sun.intensity = l.sun * LIGHT_SCALE;
    lamp.intensity = l.lamp * LIGHT_SCALE;
    kit.window.emissiveIntensity = l.glow;
    lampMaterial.emissiveIntensity = l.lampGlow;
    starMaterial.opacity = l.stars;
    cloudMaterial.color.setRGB(l.cloud[0], l.cloud[1], l.cloud[2]);
  };
  const lampMaterial = new THREE.MeshLambertMaterial({ color: P.LAMP_GLOW, emissive: P.LAMP_LIGHT, emissiveIntensity: 0 });
  disposables.push(lampMaterial);
  scene.background = new THREE.Color(P.SKY_DAY);

  /* ---------- the picture ---------- */
  /** how much of its size a thing has: it grows in from its birth, and a thing that is going shrinks from the moment it began to go */
  const growScale = (entry: Entry): number => {
    if (entry.gone !== undefined) return Math.max(0, 1 - (clockTime - entry.gone) / GROW);
    if (entry.born === null || entry.done) return 1;
    const a = (clockTime - entry.born) / GROW;
    return a <= 0 ? 0 : Math.min(1, a);
  };
  const writeBatch = (batch: Batch) => {
    batch.entries.forEach((entry, i) => {
      const s = growScale(entry);
      if (s >= 1) entry.done = true;
      dummy.position.set(...entry.at);
      dummy.scale.setScalar(Math.max(s, 0.0001));
      dummy.updateMatrix();
      batch.mesh.setMatrixAt(i, dummy.matrix);
    });
    dummy.scale.set(1, 1, 1);
    batch.mesh.instanceMatrix.needsUpdate = true;
    // the bounds a tap is tried against are made again from where the instances stand now
    batch.mesh.boundingSphere = null;
    batch.mesh.boundingBox = null;
  };
  const newLayer = (): Layer => ({ group: new THREE.Group(), batches: [], solids: [], disposables: [], since: clockTime });
  const addBatch = (layer: Layer, geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], items: readonly Item[], leaving: boolean, offset: Vec3 = [0, 0, 0]) => {
    if (items.length === 0) return;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    const entries = items.map((item): Entry => {
      const order = "order" in item ? item.order : undefined;
      const born = order !== undefined && !leaving && !stillNow && !known.has(item.key) ? clockTime + order * STAGGER : null;
      const at: Vec3 = [item.at[0] + offset[0], item.at[1] + offset[1], item.at[2] + offset[2]];
      return { at, born, done: false, gone: leaving ? clockTime : undefined, item };
    });
    const batch = { mesh, entries };
    writeBatch(batch);
    layer.group.add(mesh);
    layer.batches.push(batch);
  };
  /** a single solid thing of a layer, with the item it stands for, and the size it has when it is whole */
  const addSolid = (layer: Layer, mesh: THREE.Object3D, item: Item, whole = 1) => {
    mesh.userData = { item, whole };
    layer.group.add(mesh);
    layer.solids.push(mesh);
  };
  const letGo = (layer: Layer) => {
    layer.batches.forEach((b) => b.mesh.dispose());
    layer.disposables.forEach((d) => d.dispose());
    scene.remove(layer.group);
  };

  const showBadges = (items: readonly Item[]) => {
    badges.clear();
    sprites = [];
    const tags = tagsOf(
      items.filter((item) => !known.has(item.key)),
      clockTime,
    );
    const { w, h } = sizeNow();
    const pose = { position: vec3(camera.position), target: vec3(controls.target), fov: FOV, distance: camera.position.distanceTo(controls.target), minDistance: 0, maxDistance: 0 };
    plan = planLabels(tags, makeProjector(pose, w, h));
    sprites = plan.map((p) => {
      let texture = badgeTextures.get(p.num);
      if (!texture) {
        texture = badgeTexture(p.num);
        badgeTextures.set(p.num, texture);
      }
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, fog: false, transparent: true }));
      sprite.scale.setScalar(BADGE);
      sprite.renderOrder = BADGE_ORDER;
      sprite.position.set(...p.at);
      sprite.visible = false;
      badges.add(sprite);
      return sprite;
    });
  };
  const updateBadges = () => {
    const showing = new Set(shownAt(plan, stillNow ? stillTime(plan) : clockTime).map((p) => p.key));
    plan.forEach((p, i) => {
      const opacity = stillNow ? (showing.has(p.key) ? 1 : 0) : opacityAt(p, clockTime);
      sprites[i].visible = opacity > 0;
      (sprites[i].material as THREE.SpriteMaterial).opacity = opacity;
    });
  };

  /** the things of a list, drawn into a layer; a layer of things that are going has them whole at first, and they shrink away */
  const fill = (items: readonly Item[], leaving: boolean): Layer => {
    const layer = newLayer();
    const of = <K extends Item["kind"]>(kind: K) => items.filter((i): i is Extract<Item, { kind: K }> => i.kind === kind);
    const owned = <G extends { dispose(): void }>(thing: G): G => {
      layer.disposables.push(thing);
      return thing;
    };
    for (const m of MATERIALS) addBatch(layer, BOX, kit.faces[m], of("block").filter((i) => i.material === m), leaving);
    // the plates of the frame, and the flat plates of a building (a tile of the path) of their own material and size
    addBatch(layer, owned(new THREE.BoxGeometry(...SLAB_SIZE)), kit.faces.slab, of("slab").filter((i) => i.material === undefined), leaving);
    const plate = owned(new THREE.BoxGeometry(...PLATE_SIZE));
    for (const m of MATERIALS) addBatch(layer, plate, kit.faces[m], of("slab").filter((i) => i.material === m), leaving);
    // boxes of any size, one batch for each material and size
    const boxes = of("box");
    for (const group of new Set(boxes.map((b) => `${b.material}:${b.size.join(",")}`))) {
      const same = boxes.filter((b) => `${b.material}:${b.size.join(",")}` === group);
      addBatch(layer, owned(new THREE.BoxGeometry(...same[0].size)), kit.faces[same[0].material], same, leaving);
    }
    const rails = of("rail");
    for (const size of new Set(rails.map((r) => r.size.join(",")))) {
      const same = rails.filter((r) => r.size.join(",") === size);
      addBatch(layer, owned(new THREE.BoxGeometry(...same[0].size)), kit.faces.log, same, leaving);
    }
    FLOWER_VARIETIES.forEach((variety) => addBatch(layer, flowerGeometry[variety], modelMaterial, of("flower").filter((f) => (f.variety ?? FLOWER_VARIETIES[0]) === variety), leaving));
    addBatch(layer, owned(new THREE.BoxGeometry(0.28, 0.9, 0.28)), kit.faces.log, of("post"), leaving);
    const planted = of("bush");
    if (!leaving && planted.length > 0) makeBushes(planted.map((b) => ({ at: [b.at[0], b.at[2]], tall: b.tall, pink: b.pink })), layer.group, layer.disposables);
    const lampPost = owned(new THREE.BoxGeometry(0.2, 1.1, 0.2));
    const lampBulb = owned(new THREE.BoxGeometry(0.45, 0.45, 0.45));
    addBatch(layer, lampPost, kit.faces.log, of("lamp"), leaving, [0, 0.55, 0]);
    addBatch(layer, lampBulb, lampMaterial, of("lamp"), leaving, [0, 1.3, 0]);
    for (const l of of("lid")) {
      const body = new THREE.Mesh(owned(new THREE.BoxGeometry(...l.size)), kit.faces.lid);
      body.position.set(...l.at);
      const knob = new THREE.Mesh(owned(new THREE.BoxGeometry(0.5, 0.25, 0.5)), owned(new THREE.MeshLambertMaterial({ color: P.LID_KNOB })));
      knob.position.set(l.at[0], LID_KNOB_HEIGHT, l.at[2]);
      addSolid(layer, body, l);
      addSolid(layer, knob, l);
    }
    for (const c of of("chest")) {
      const gold = owned(new THREE.MeshLambertMaterial({ color: P.GOLD }));
      const base = new THREE.Mesh(owned(new THREE.BoxGeometry(1.3, 0.9, 1)), kit.faces.chest);
      base.position.set(c.at[0], c.at[1] + 0.45, c.at[2]);
      const top = new THREE.Mesh(owned(new THREE.BoxGeometry(1.38, 0.32, 1.08)), kit.faces.chest);
      top.position.set(c.at[0], c.at[1] + 1.06, c.at[2]);
      const lock = new THREE.Mesh(owned(new THREE.BoxGeometry(0.22, 0.28, 0.1)), gold);
      lock.position.set(c.at[0], c.at[1] + 0.8, c.at[2] + 0.53);
      for (const part of [base, top, lock]) addSolid(layer, part, c);
    }
    /* the marked plots: a low rim, the lawn, and a post with a blank board, the name being the page's */
    const rim = owned(new THREE.MeshLambertMaterial({ color: P.PLANKS }));
    const lawn = owned(new THREE.MeshLambertMaterial({ color: P.LAWN }));
    const board = owned(new THREE.MeshLambertMaterial({ color: P.SIGN_BOARD }));
    for (const k of of("kerb")) {
      const mesh = new THREE.Mesh(owned(new THREE.BoxGeometry(...k.size)), rim);
      mesh.position.set(...k.at);
      addSolid(layer, mesh, k);
    }
    for (const t of of("turf")) {
      const mesh = new THREE.Mesh(owned(new THREE.BoxGeometry(...t.size)), lawn);
      mesh.position.set(...t.at);
      addSolid(layer, mesh, t);
    }
    for (const s of of("sign")) {
      const post = new THREE.Mesh(owned(new THREE.BoxGeometry(SIGN_POST, SIGN_HEIGHT, SIGN_POST)), kit.faces.log);
      post.position.set(s.at[0], s.at[1] + SIGN_HEIGHT / 2, s.at[2]);
      const plank = new THREE.Mesh(owned(new THREE.BoxGeometry(SIGN_BOARD_SIZE[0], SIGN_BOARD_SIZE[1], SIGN_BOARD_SIZE[2])), board);
      plank.position.set(s.at[0], s.at[1] + SIGN_HEIGHT - SIGN_BOARD_SIZE[1] / 2, s.at[2] + SIGN_POST / 2 + SIGN_BOARD_SIZE[2] / 2);
      addSolid(layer, post, s);
      addSolid(layer, plank, s);
    }
    for (const r of of("reward")) {
      const rig = creatures.makeReward();
      const mesh = rig.group;
      mesh.scale.setScalar(REWARD_SCALE);
      mesh.position.set(r.at[0], GROUND_LIFT, r.at[2]);
      addSolid(layer, mesh, r, REWARD_SCALE);
      if (!leaving) {
        mesh.visible = stillNow;
        reward = { mesh, rig, born: stillNow ? null : clockTime + REWARD_DELAY };
      }
    }
    scene.add(layer.group);
    return layer;
  };

  const clearBadges = () => {
    badges.children.forEach((s) => (s as THREE.Sprite).material.dispose());
    badges.clear();
  };

  const setPicture = (picture: Picture, still: boolean) => {
    stillNow = still;
    const built: Scene = describe(picture);
    const next = new Set(built.items.map((i) => i.key));
    // a thing that is not in the new picture goes before the eyes by shrinking, unless there is less motion
    const going = still ? [] : shown.filter((i) => !next.has(i.key));
    if (still) {
      fading.forEach(letGo);
      fading = [];
    }
    if (current) letGo(current);
    current = null;
    reward = null;
    clearBadges();
    if (going.length > 0) fading.push(fill(going, true));
    current = fill(built.items, false);
    plots = picture.filter((w): w is PlotWord => w.word === "plot");
    shown = built.items;
    occupied = new Set(built.items.filter((i) => i.kind !== "kerb" && i.kind !== "turf").map((i) => `${Math.round(i.at[0])},${Math.round(i.at[2])}`));
    // everything the picture names, with a margin, is yard: animals keep out of it, the wild flowers are not in it, and the camera is set by it
    yard = yardOf(picture, YARD_MARGIN);
    animals = animals.map((a) => evict(a, walls));
    placeAnimals();
    makePlans();
    placeWild(yard);
    named = extentOf(picture);
    const namedKey = JSON.stringify(named);
    if (namedKey !== namedSent) {
      namedSent = namedKey;
      if (home) goHome();
    }
    nightFromPicture = built.night;
    showBadges(built.items);
    known = new Set(built.items.map((i) => i.key));
    refreshGoal();
    updateBadges();
  };

  /** the layers of what is going shrink, and are let go of when nothing of them is left */
  const stepFading = () => {
    fading = fading.filter((layer) => {
      const s = 1 - (clockTime - layer.since) / GROW;
      if (s <= 0) {
        letGo(layer);
        return false;
      }
      layer.batches.forEach(writeBatch);
      layer.solids.forEach((m) => m.scale.setScalar((m.userData.whole as number) * s));
      return true;
    });
  };

  const refreshGoal = () => {
    nightGoal = (nightOverride ?? nightFromPicture) ? 1 : 0;
    if (stillNow) night = nightGoal;
  };

  /* ---------- camera ---------- */
  /** the box of what the picture names, which the home camera holds wholly in the picture */
  let named: ReturnType<typeof extentOf> = null;
  let namedSent = "null";
  let name: CameraName = "lesson";
  let home = true;
  const sizeNow = () => ({ w: canvas.clientWidth || 1, h: canvas.clientHeight || 1 });
  const goHome = () => {
    const { w, h } = sizeNow();
    const pose = cameraFor(name, w / h, named);
    camera.position.set(...pose.position);
    controls.target.set(...pose.target);
    controls.minDistance = pose.minDistance;
    controls.maxDistance = pose.maxDistance;
    controls.update();
    home = true;
  };
  controls.addEventListener("start", () => {
    home = false;
  });
  goHome();

  /* ---------- anchors: where points of the scene lie on the screen ---------- */
  const poseNow = (): CameraPose => ({ position: vec3(camera.position), target: vec3(controls.target), fov: FOV, distance: camera.position.distanceTo(controls.target), minDistance: 0, maxDistance: 0 });
  const sendAnchors = () => {
    if (!handlers.onAnchors || anchorList.length === 0) return;
    const { w, h } = sizeNow();
    const spots = anchorSpots(poseNow(), w, h, anchorList);
    const key = JSON.stringify(spots.map((s) => [s.id, Math.round(s.x), Math.round(s.y), s.visible]));
    if (key === anchorsSent) return;
    anchorsSent = key;
    handlers.onAnchors(spots);
  };

  const draw = () => {
    renderer.render(scene, camera);
    sendAnchors();
  };
  const render = () => {
    controls.enableDamping = !stillNow;
    controls.update();
    draw();
  };
  controls.addEventListener("change", draw);

  /* ---------- taps: what is under a short touch ---------- */
  // the canvas does not scroll the page when it is touched: the orbit controls set touch-action to none on it
  const raycaster = new THREE.Raycaster();
  const aim = new THREE.Vector2();
  const plotAt = (x: number, z: number): string | null => {
    const inside = plots.find((p) => Math.abs(x - p.at[0]) <= p.size[0] / 2 && Math.abs(z - p.at[1]) <= p.size[1] / 2);
    return inside ? inside.id : null;
  };
  const tapOf = (clientX: number, clientY: number): Tap | null => {
    const box = canvas.getBoundingClientRect();
    if (box.width <= 0 || box.height <= 0) return null;
    aim.set(((clientX - box.left) / box.width) * 2 - 1, -((clientY - box.top) / box.height) * 2 + 1);
    raycaster.setFromCamera(aim, camera);
    const targets: THREE.Object3D[] = current ? [current.group, ground] : [ground];
    const hit = raycaster.intersectObjects(targets, true)[0];
    if (!hit) return null;
    if (hit.object === ground) return plotAt(hit.point.x, hit.point.z) ? { kind: "plot", id: plotAt(hit.point.x, hit.point.z) as string } : { kind: "ground", cell: cellOf(hit.point.x, hit.point.z) };
    const item: Item | undefined = hit.instanceId !== undefined ? current?.batches.find((b) => b.mesh === hit.object)?.entries[hit.instanceId]?.item : (hit.object.userData.item as Item | undefined);
    if (!item) return { kind: "ground", cell: cellOf(hit.point.x, hit.point.z) };
    if ("plot" in item && item.plot !== undefined) return { kind: "plot", id: item.plot };
    const n = hit.face?.normal;
    const normal: Vec3 = n ? [Math.round(n.x), Math.round(n.y), Math.round(n.z)] : [0, 1, 0];
    return { kind: "item", key: item.key, cell: cellOf(item.at[0], item.at[2]), normal };
  };
  /** the pointers that are down, and where the first of them went down; a second finger, or a move of more than a few pixels, makes it no tap */
  const pointers = new Map<number, { x: number; y: number }>();
  let tapStart: { id: number; x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    tapStart = pointers.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  };
  const onMove = (e: PointerEvent) => {
    if (tapStart && tapStart.id === e.pointerId && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) >= TAP_PIXELS) tapStart = null;
  };
  const onUp = (e: PointerEvent) => {
    const start = tapStart;
    pointers.delete(e.pointerId);
    if (!start || start.id !== e.pointerId) return;
    tapStart = null;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) >= TAP_PIXELS) return;
    const tap = tapOf(e.clientX, e.clientY);
    if (tap) handlers.onTap?.(tap);
  };
  const onCancel = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    tapStart = null;
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onCancel);

  const view: WorldView = {
    setHandlers(next) {
      handlers = next;
    },
    setAnchors(list) {
      anchorList = list;
      anchorsSent = "";
      sendAnchors();
    },
    setPicture,
    setCamera(next, reset = true) {
      name = next;
      if (reset || home) goHome();
      render();
    },
    setNight(goal) {
      nightOverride = goal;
      refreshGoal();
    },
    setAnimals(mode) {
      animalMode = mode;
      if (mode === "lineup") lineUp();
      else animals = spawnAnimals(WORLD_SEED, walls).filter((a) => a.kind === "bunny");
      placeAnimals();
      placeCats(clockTime, stillNow);
    },
    resize(width, height) {
      if (width <= 0 || height <= 0) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      if (home) goHome();
      render();
    },
    frame(time, dt, still) {
      clockTime = time;
      stillNow = still;
      night = moveNight(night, nightGoal, dt, still);
      const key = night.toFixed(3);
      if (key !== lightKey) {
        lightKey = key;
        applyLight(night);
      }
      if (!still) {
        placeClouds(time);
        if (animalMode === "walk") {
          animals = animals.map((a) => stepAnimal(a, dt, rng, walls));
          placeAnimals();
        }
      }
      placeCats(time, still);
      if (reward) creatures.moveReward(reward.rig, time, still);
      if (still) {
        // with less motion the world is never left half grown: whatever was growing is whole now, and what was going is gone
        fading.forEach(letGo);
        fading = [];
        current?.batches.forEach((b) => b.entries.forEach((e) => (e.born = null)));
      } else stepFading();
      current?.batches.forEach((b) => {
        if (b.entries.some((e) => !e.done)) writeBatch(b);
      });
      updateBadges();
      if (still && reward) {
        reward.born = null;
        reward.mesh.visible = true;
      }
      if (reward && reward.born !== null) {
        const a = (clockTime - reward.born) / (GROW * 2);
        reward.mesh.visible = a > 0;
        reward.mesh.scale.setScalar(REWARD_SCALE * Math.min(1, Math.max(a, 0.0001)));
      }
      render();
    },
    dispose() {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onCancel);
      fading.forEach(letGo);
      fading = [];
      if (current) letGo(current);
      current = null;
      clearBadges();
      controls.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
  applyLight(0);
  placeClouds(0);
  placeAnimals();
  makePlans();
  placeWild(null);
  placeCats(0, false);
  return view;
}
