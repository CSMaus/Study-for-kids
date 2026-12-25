import * as THREE from "three";
import { workNow } from "../frames";
import * as P from "../palette";
import { FLAG_UNLIT, KIND_BLOCK, LAYER, LAYERS_MOST, POINTS_MOST, clearLayers, createGathered, createLayers, gather, lightOf, noLight, type Gathered, type Gathering, type Layers, type SceneLight } from "./gather";
import { handOver, type TravelBaton } from "./handoff";
import type { TravelAsk, TravelEvent, TravelPort, TravelTint } from "./link";
import { ALL_CAP, PACES, PLACE_CAP, VOICES_MOST, WHIRL, hash4, landingsOf, noteOf, orderOf, passed, tearsOf, timingOf, type Timing } from "./plan";
import { BLOCK_FRAGMENT, BLOCK_VERTEX, PETAL_FRAGMENT, PETAL_VERTEX, RUNE_FRAGMENT, RUNE_VERTEX, SKY_FRAGMENT, SKY_VERTEX, SPARK_FRAGMENT, SPARK_VERTEX } from "./shaders";
import { addRows, beginVoxels, createVoxels, endVoxels } from "./voxels";

/**
 * the passage of cubes in the world's one loop (plan.ts has its motion, shaders.ts its programs), of the real blocks of the world (owner's word, 25.12.2026): at the press the scene shown is
 * read into its own blocks from its shapes (gather.ts, a few milliseconds a frame), while the place still stands and breathes: the light warms, the far land goes into the haze (the scene's
 * fog closes in to the radius of the blocks), the rune kindles under the hero, petals rise. then the world is no longer drawn: its blocks stand where it stood, the same texture and light,
 * and the wind blows them apart from the edge to the hero into a sky of soft clouds and warm light, with the petals. when the page says the next place is in the world it is read the same
 * way, out of sight, and put together from the hero's feet to the horizon; when the last block sits the real place is drawn at once (no fading over), still in the haze, and the haze opens.
 *
 * one instanced mesh holds both sets, one more the petals; the sparks are drawn from the numbers of the blocks. the far things of the scene (its sky, the sun, the clouds, the hills) stay
 * drawn behind the blocks while they are the place's own. the programs are made once, when the engine is made, and warmed with the first frame of the world.
 */

export type TravelEngine = TravelPort & {
  /** something of the passage is on the screen (its blocks, the haze that opens, the fireflies that stay a while) */
  active(): boolean;
  /** the world is drawn in this frame (under the passage's light, the rune and the petals) */
  wantsWorld(): boolean;
  /** the scene shown is to be read into blocks in this frame */
  wantsCapture(): boolean;
  /** the scene shown is read into blocks from now on (a little each frame). `hide` are things of the scene that are not read (the blades of grass); `reach` how far (at least the walk's own) */
  capture(scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: readonly THREE.Object3D[], reach?: number): void;
  /** the programs and the textures are made once, so no press makes them */
  warm(scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: readonly THREE.Object3D[]): void;
  /** the fog of the scene drawn now is closed in to the haze of the passage; the answer puts it back as it was */
  veil(scene: THREE.Scene): (() => void) | null;
  advance(dt: number): void;
  draw(world: boolean, night: number, scene?: THREE.Scene): void;
  /** a passage handed over from another world (handoff.ts) is played here from its first frame: the blocks it brought (or its still picture, laid before `camera`) fall apart */
  receive(b: TravelBaton, camera: THREE.PerspectiveCamera): void;
  /** a passage handed over waits for the place of this world to be ready (then the view says `arrive`) */
  awaiting(): boolean;
  readonly token: object;
  stats(): TravelStats;
  /** for the checks only (scripts/browser/travel-look.mjs): no petals and motes, so the joint of two frames is measured without what flies over it */
  calm(on: boolean): void;
  dispose(): void;
};

export type TravelStats = { blocks: [number, number]; heroes: [number, number]; full: [boolean, boolean]; readMs: number[]; stepMs: number; layers: number; phase: string; g: number; startB: number; endB: number; mode: string };

/** the numbers of one instance: its middle and size, its colour and flags, its key, scatter and seeds, the layers of its faces and its kind */
const STRIDE = 20;
/** the most milliseconds the reading of a scene takes in one frame */
const READ_MS = 3.5;
/** the blocks reach this far from the camera (the walk's own), and the haze of the passage is whole at the radius and begins at this share of it */
const RADIUS = 46;
const HAZE_NEAR = 0.45;
const HAZE_FAR = 0.98;
/** the passage with less motion goes into the light and out of it, each in this long */
const FADE = 0.35;
/** the soft way (doors, pages): into a warm light in this long and out of it in this long, with this many petals in the doorway */
const SOFT_OUT = 0.2;
const SOFT_IN = 0.28;
const SOFT_PETALS = 40;
/** the warm glow over the soft light at its most */
const SOFT_GLOW = 0.35;
/** a world that handed a soft way over to the page that comes stays in the light at most this long (the page that comes takes it away sooner) */
const SOFT_HELD = 3;
/** the last blocks finish their click and its flash; then the real place is shown under the last picture of the blocks (JOIN_OUT); its haze opens in this long; the fireflies stay this long after the last block */
const POP_TAIL = 0.3;
const EXHALE = 0.7;
const FIRE = 2.4;
/** the whirl is heard again every this many seconds while the next place is made */
const WHIRL_EVERY = 0.55;
/** the size of a block in the whirl, in blocks, for a whirl of the sample's size */
const CUBE = 0.42;
/** a whirl of this many blocks has them at that size; more are smaller */
const WHIRL_BLOCKS = 4000;
/** at most this many blocks stay in the whirl (the rest go small into its light), it goes round this many times as fast as the sample's and is this much wider */
const WHIRL_KEPT = 2500;
const WHIRL_SPEED = 3;
const WHIRL_WIDE = 1.4;
/** the wave of light runs out from the hero over the place in the last of the putting together, this fast (blocks a second), for this long */
const WAVE_SPEED = 45;
const WAVE_TIME = 0.5;
/** the size of the rune, for a whirl of the sample's size */
const RUNE = 12;
/** a still picture handed over (the menu's) is laid as a wall this far before the camera, facing it; its blocks this many times a place's; the darkest pixels this much behind the brightest */
const PICTURE_DEPTH = 12;
const PICTURE_FACE = 5;
const PICTURE_PX = 5;
const PICTURE_RELIEF = 2.4;
/** the side of the small picture a still picture is read through (the page's picture, not the card's) */
const PICTURE_ROWS = 320;
/** a spark is this many pixels across at distance one, for a page this tall */
const SPARK_PX = 0.3;
const NIGHT_GLOW = 0.9;
/** the petals in the wind, their size in blocks, how long their wind lasts */
const PETALS = 420;
const PETAL_SIZE = 0.2;
const PETAL_LIFE = 2.6;
/** the layer of three.js the far things of a scene are drawn by, behind the blocks */
const FAR_LAYER = 29;
/** the warm light of the breath over the place, at its most */
const BREATH_GLOW = 0.1;
/** the last frame of the world fades off the first blocks in this long, and the last frame of the blocks off the world come in this long (the joint does not jump: about 1.5 of 255 a frame) */
const JOIN_IN = 0.3;
const JOIN_OUT = 0.4;
/** the petals turn round a point this much over the hero's feet */
const PETAL_UP = new THREE.Vector3(0, 0.6, 0);

const TINTS: Record<TravelTint, number> = { wood: P.TRAVEL_WOOD, moon: P.TRAVEL_MOON, gold: P.TRAVEL_GOLD, rose: P.TRAVEL_ROSE };

type Phase = "idle" | "capA" | "gather" | "cover" | "fly" | "settle" | "fire" | "fadeOut" | "hold" | "fadeIn";
type CapB = "none" | "asked" | "want" | "reading" | "done";

/** what is known of one set: how many blocks, the camera it was seen with, the middle of its place, its light, its scene and far things (while they are the place's own), its radius */
type SetOf = {
  count: number;
  heroes: number;
  full: boolean;
  view: THREE.Matrix4;
  proj: THREE.Matrix4;
  camera: THREE.PerspectiveCamera;
  origin: THREE.Vector3;
  light: SceneLight;
  scene: THREE.Scene | null;
  far: THREE.Object3D[];
  reach: number;
};

type Run = {
  ask: TravelAsk;
  t: Timing;
  mode: "cubes" | "fade";
  phase: Phase;
  /** the time within the phase (the breath, the exhale, the fades), and the clock of the flight from the first block that tears off */
  clock: number;
  g: number;
  /** the time since the press, for the petals */
  life: number;
  arrived: boolean;
  capB: CapB;
  readyB: number;
  startB: number;
  endB: number;
  tearFrom: number;
  landFrom: number;
  whirlNext: number;
  told: boolean;
  handed: boolean;
  /** the petals' rustle was heard for the putting together */
  rustled: boolean;
};

const smooth = (a: number, b: number, x: number): number => {
  if (!Number.isFinite(a)) return 0;
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const fromSrgb = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const NEVER = 1e6;
const v3 = (a: readonly number[], k = 0): THREE.Vector3 => new THREE.Vector3(a[k], a[k + 1], a[k + 2]);

export function createTravelEngine(renderer: THREE.WebGLRenderer): TravelEngine {
  /* ---------- the one mesh of blocks, the petals, the sparks, the sky, the rune, the warm light ---------- */
  const data = new Float32Array(ALL_CAP * STRIDE);
  const buffer = new THREE.InstancedInterleavedBuffer(data, STRIDE);
  buffer.setUsage(THREE.DynamicDrawUsage);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const cubes = new THREE.InstancedBufferGeometry();
  cubes.setIndex(box.getIndex());
  cubes.setAttribute("position", box.getAttribute("position"));
  cubes.setAttribute("normal", box.getAttribute("normal"));
  cubes.setAttribute("uv", box.getAttribute("uv"));
  const points = new THREE.InstancedBufferGeometry();
  points.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0], 3));
  for (const g of [cubes, points]) {
    g.setAttribute("iA", new THREE.InterleavedBufferAttribute(buffer, 4, 0));
    g.setAttribute("iB", new THREE.InterleavedBufferAttribute(buffer, 4, 4));
    g.setAttribute("iC", new THREE.InterleavedBufferAttribute(buffer, 4, 8));
    g.setAttribute("iD", new THREE.InterleavedBufferAttribute(buffer, 4, 12));
    g.setAttribute("iE", new THREE.InterleavedBufferAttribute(buffer, 4, 16));
    g.instanceCount = 0;
  }
  const layers: Layers = createLayers();
  const layerTex = new THREE.DataArrayTexture(layers.data, LAYER, LAYER, LAYERS_MOST);
  layerTex.format = THREE.RGBAFormat;
  layerTex.type = THREE.UnsignedByteType;
  layerTex.magFilter = THREE.NearestFilter;
  layerTex.minFilter = THREE.NearestMipmapLinearFilter;
  layerTex.generateMipmaps = true;
  layerTex.wrapS = layerTex.wrapT = THREE.ClampToEdgeWrapping;
  layerTex.colorSpace = THREE.NoColorSpace;
  layerTex.needsUpdate = true;
  let layersSent = layers.version;

  const motion = {
    uView0: { value: new THREE.Matrix4() },
    uView1: { value: new THREE.Matrix4() },
    uProj0: { value: new THREE.Matrix4() },
    uProj1: { value: new THREE.Matrix4() },
    uOrigin0: { value: new THREE.Vector3() },
    uOrigin1: { value: new THREE.Vector3() },
    uLocal0: { value: 0 },
    uLocal1: { value: 0 },
    uVis0: { value: 1 },
    uVis1: { value: 0 },
    uLand1: { value: 0 },
    uG: { value: 0 },
    uW: { value: 0 },
    uJ: { value: 0 },
    uD: { value: 1 },
    uArc: { value: 0 },
    uVH: { value: 0 },
    uVR: { value: 0 },
    uVD: { value: WHIRL.depth as number },
    uBreath: { value: 0 },
    uGold: { value: new THREE.Color(P.TRAVEL_GOLD) },
    uWS: { value: WHIRL_SPEED },
  };
  const tint = { value: new THREE.Color(P.TRAVEL_WOOD) };
  const nightness = { value: 0 };
  const pair = () => ({ value: [new THREE.Vector3(), new THREE.Vector3()] });
  const eight = () => ({ value: Array.from({ length: POINTS_MOST * 2 }, () => new THREE.Vector3()) });
  const lit = { uAmb: pair(), uSkyL: pair(), uGroundL: pair(), uDirA: pair(), uColA: pair(), uDirB: pair(), uColB: pair(), uFogC: pair(), uFogR: { value: [new THREE.Vector2(), new THREE.Vector2()] }, uRaw: { value: [0, 0] }, uPtPos: eight(), uPtCol: eight(), uPtFar: eight() };
  const blockMaterial = new THREE.ShaderMaterial({
    uniforms: { ...motion, ...lit, uLayers: { value: layerTex }, uKeep: { value: 1 }, uSpin: { value: 0 }, uCube: { value: CUBE }, uWave: { value: -1 }, uPop: { value: 1 }, uTint: tint, uNight: nightness },
    vertexShader: BLOCK_VERTEX,
    fragmentShader: BLOCK_FRAGMENT,
  });
  const sparkMaterial = new THREE.ShaderMaterial({
    uniforms: { ...motion, uPx: { value: 1 }, uFire: { value: FIRE }, uNightGlow: { value: 1 }, uSpark: { value: new THREE.Color(P.TRAVEL_SPARK) }, uWarm: { value: new THREE.Color(P.TRAVEL_SPARK_WARM) }, uTint: tint },
    vertexShader: SPARK_VERTEX,
    fragmentShader: SPARK_FRAGMENT,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sky = {
    uInvProj: { value: new THREE.Matrix4() },
    uInvView: { value: new THREE.Matrix3() },
    uTop: { value: new THREE.Color() },
    uLow: { value: new THREE.Color() },
    uHaze: { value: new THREE.Color() },
    uCloud: { value: new THREE.Color() },
    uTint: tint,
    uGold: motion.uGold,
    uSun: { value: new THREE.Vector3(0.4, 0.5, -0.7).normalize() },
    uNight: nightness,
    uVeil: { value: 0 },
    uGround: { value: 1 },
    uG: motion.uG,
    uAlpha: { value: 1 },
  };
  const skyMaterial = new THREE.ShaderMaterial({ uniforms: sky, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, transparent: true, depthTest: false, depthWrite: false });
  const runeMaterial = new THREE.ShaderMaterial({
    uniforms: { uProjR: { value: new THREE.Matrix4() }, uVH: motion.uVH, uVD: motion.uVD, uSize: { value: RUNE }, uTint: tint, uA: { value: 0 }, uG: motion.uG, uRise: { value: 1 }, uGold: motion.uGold, uFeet: { value: new THREE.Vector3(0, -1.55, -4.2) }, uViewR: { value: new THREE.Matrix4() } },
    vertexShader: RUNE_VERTEX,
    fragmentShader: RUNE_FRAGMENT,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const glowMaterial = new THREE.ShaderMaterial({
    uniforms: { uGold: motion.uGold, uA: { value: 0 } },
    vertexShader: SKY_VERTEX,
    fragmentShader: "uniform vec3 uGold; uniform float uA; varying vec2 vUv; void main() { float v = 1.0 - smoothstep(0.2, 0.95, length(vUv - vec2(0.5, 0.42)) * 1.3); gl_FragColor = vec4(uGold * uA * (0.5 + 0.5 * v), 1.0); }",
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  // the petals: one quad each, their seeds; where they are is a formula of the time in their program
  const petalQuad = new THREE.PlaneGeometry(1, 1);
  const petals = new THREE.InstancedBufferGeometry();
  petals.setIndex(petalQuad.getIndex());
  petals.setAttribute("position", petalQuad.getAttribute("position"));
  const seeds = new Float32Array(PETALS * 4);
  for (let i = 0; i < PETALS; i++) for (let k = 0; k < 4; k++) seeds[i * 4 + k] = hash4(i, k, 7, 0x5eed);
  petals.setAttribute("pS", new THREE.InstancedBufferAttribute(seeds, 4));
  petals.instanceCount = PETALS;
  const petalMaterial = new THREE.ShaderMaterial({
    uniforms: { uProjP: { value: new THREE.Matrix4() }, uHero: { value: new THREE.Vector3(0, 0, -4) }, uT: { value: 0 }, uLife: { value: PETAL_LIFE }, uSize: { value: PETAL_SIZE }, uA: { value: 0 }, uPetal: { value: new THREE.Color(P.TRAVEL_PETAL) }, uPale: { value: new THREE.Color(P.TRAVEL_PETAL_PALE) }, uLeaf: { value: new THREE.Color(P.TRAVEL_LEAF) }, uNight: nightness, uRawP: { value: 0 } },
    vertexShader: PETAL_VERTEX,
    fragmentShader: PETAL_FRAGMENT,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  // the petals' colours as the screen shows them (their program writes them as they are)
  for (const k of ["uPetal", "uPale", "uLeaf"] as const) {
    const c = petalMaterial.uniforms[k].value as THREE.Color;
    c.getRGB(c, THREE.SRGBColorSpace);
  }
  const cubeMesh = new THREE.Mesh(cubes, blockMaterial);
  const sparkPoints = new THREE.Points(points, sparkMaterial);
  const petalMesh = new THREE.Mesh(petals, petalMaterial);
  const plane = new THREE.PlaneGeometry(2, 2);
  const skyMesh = new THREE.Mesh(plane, skyMaterial);
  const runeMesh = new THREE.Mesh(plane, runeMaterial);
  const glowMesh = new THREE.Mesh(plane, glowMaterial);
  skyMesh.renderOrder = -2;
  runeMesh.renderOrder = -1;
  petalMesh.renderOrder = 2;
  sparkPoints.renderOrder = 3;
  glowMesh.renderOrder = 4;
  const stage = new THREE.Scene();
  for (const o of [runeMesh, cubeMesh, petalMesh, sparkPoints, glowMesh]) stage.add(o);
  // the sky of the passage is drawn on its own, before the blocks (three.js draws all that is solid before what is seen through, whatever the order asked)
  const skyStage = new THREE.Scene();
  skyStage.add(skyMesh);
  // the picture of the joint: the screen as it was in the last frame of the world (or of the blocks), laid over the first frames after it and fading, so what the blocks have not (the
  // blades of grass, the water seen through, the flags, the small things) comes and goes softly and the picture does not jump
  let calmed = false;
  /** the camera the petals of the soft way are seen with (no place is read for it) */
  const softProj = new THREE.PerspectiveCamera(60, 1.6, 0.1, 50);
  const joint = { tex: null as THREE.FramebufferTexture | null, kept: false, size: new THREE.Vector2() };
  const jointMaterial = new THREE.ShaderMaterial({
    uniforms: { uShot: { value: null as THREE.Texture | null }, uA: { value: 0 } },
    vertexShader: SKY_VERTEX,
    fragmentShader: "uniform sampler2D uShot; uniform float uA; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(uShot, vUv).rgb, uA); }",
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const jointMesh = new THREE.Mesh(plane, jointMaterial);
  const jointStage = new THREE.Scene();
  jointStage.add(jointMesh);
  // everything of the passage is placed by its programs (or covers the screen): its bounds say nothing
  for (const o of [runeMesh, cubeMesh, petalMesh, sparkPoints, glowMesh, skyMesh, jointMesh]) o.frustumCulled = false;
  const keepJoint = () => {
    renderer.getDrawingBufferSize(joint.size);
    if (!joint.tex || joint.tex.image.width !== joint.size.x || joint.tex.image.height !== joint.size.y) {
      joint.tex?.dispose();
      joint.tex = new THREE.FramebufferTexture(joint.size.x, joint.size.y);
      jointMaterial.uniforms.uShot.value = joint.tex;
    }
    renderer.copyFramebufferToTexture(joint.tex);
    joint.kept = true;
  };
  const eye = new THREE.Camera();
  const farCam = new THREE.PerspectiveCamera();
  farCam.layers.set(FAR_LAYER);

  /* ---------- the sets and the reading ---------- */
  const gathered: Gathered = createGathered(PLACE_CAP);
  const newSet = (): SetOf => ({ count: 0, heroes: 0, full: false, view: new THREE.Matrix4(), proj: new THREE.Matrix4(), camera: new THREE.PerspectiveCamera(), origin: new THREE.Vector3(), light: noLight(), scene: null, far: [], reach: RADIUS });
  const sets: [SetOf, SetOf] = [newSet(), newSet()];
  const tears = new Float32Array(PLACE_CAP);
  const lands = new Float32Array(PLACE_CAP);
  const readMs: number[] = [];
  let stepMost = 0;
  let reading: { set: 0 | 1; g: Gathering; began: number } | null = null;
  let run: Run | null = null;
  let warmed = false;
  let lastStats: TravelStats = { blocks: [0, 0], heroes: [0, 0], full: [false, false], readMs, stepMs: 0, layers: 0, phase: "idle", g: 0, startB: 0, endB: 0, mode: "" };
  /** the far things and the lights marked to be drawn behind the blocks (the layer is taken off them again at the end) */
  const marked = new Set<THREE.Object3D>();
  const colour = new THREE.Color();

  const unmark = () => {
    for (const o of marked) o.layers.disable(FAR_LAYER);
    marked.clear();
  };
  const mark = (s: SetOf) => {
    for (const o of s.far) {
      o.layers.enable(FAR_LAYER);
      marked.add(o);
    }
    s.scene?.traverse((o) => {
      if ((o as THREE.Light).isLight) {
        o.layers.enable(FAR_LAYER);
        marked.add(o);
      }
    });
  };

  const capture = (scene: THREE.Scene, camera: THREE.PerspectiveCamera, hide: readonly THREE.Object3D[], reach = 0) => {
    if (!run) return;
    const set: 0 | 1 = run.phase === "capA" ? 0 : 1;
    const s = sets[set];
    camera.updateMatrixWorld();
    s.view.copy(camera.matrixWorldInverse);
    s.proj.copy(camera.projectionMatrix);
    s.camera.copy(camera);
    s.camera.layers.set(FAR_LAYER);
    s.reach = Math.max(RADIUS, Math.min(reach, RADIUS * 2.5));
    s.light = lightOf(scene, renderer.outputColorSpace !== THREE.SRGBColorSpace, new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld));
    s.scene = scene;
    const hero = run.ask.hero();
    if (hero) s.origin.set(hero.x, hero.y0, hero.z);
    else s.origin.setFromMatrixPosition(camera.matrixWorld);
    if (set === 0) clearLayers(layers);
    const g = gather({ scene, camera, reach: s.reach, hero, hide, layers, into: gathered, budget: READ_MS });
    s.far = g.far;
    reading = { set, g, began: workNow() };
    if (set === 0) {
      run.phase = "gather";
      run.clock = 0;
      say("breath");
    } else run.capB = "reading";
  };

  /** the reading, a frame at a time: true when the set is whole */
  const read = (): boolean => {
    const r = reading;
    if (!r || !run) return false;
    const t0 = workNow();
    const done = r.g.step();
    stepMost = Math.max(stepMost, workNow() - t0);
    if (!done) return false;
    place(r.set, run);
    readMs.push(Math.round(workNow() - r.began));
    reading = null;
    return true;
  };

  /** the blocks of a set written into the one buffer: set 0 from the first instance, set 1 after the most of a place */
  const place = (set: 0 | 1, now: Run) => {
    const s = sets[set];
    const base = set === 0 ? 0 : PLACE_CAP;
    const v = gathered;
    const n = v.count;
    const origin: [number, number, number] = [s.origin.x, s.origin.y, s.origin.z];
    const { heroes } = orderOf(v, origin, now.ask.seed + set, data, STRIDE, base * STRIDE + 8);
    for (let i = 0; i < n; i++) {
      const k = (base + i) * STRIDE;
      data[k] = v.x[i];
      data[k + 1] = v.y[i];
      data[k + 2] = v.z[i];
      data[k + 3] = v.s[i];
      data[k + 4] = v.r[i];
      data[k + 5] = v.g[i];
      data[k + 6] = v.b[i];
      data[k + 7] = v.flags[i] + set * 8;
      data[k + 12] = v.top[i];
      data[k + 13] = v.side[i];
      data[k + 14] = v.bottom[i];
      data[k + 15] = v.kind[i];
      data[k + 16] = v.sx[i];
      data[k + 17] = v.sy[i];
      data[k + 18] = v.sz[i];
      data[k + 19] = 0;
    }
    s.count = n;
    s.heroes = heroes;
    s.full = v.full;
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(base * STRIDE, Math.max(1, n) * STRIDE);
    buffer.needsUpdate = true;
    if (set === 0) {
      cubes.instanceCount = n;
      points.instanceCount = n;
      tearsOf(data, STRIDE, 8, n, now.t, tears);
      cubeFor(now.ask.pace, n);
    } else {
      cubes.instanceCount = PLACE_CAP + n;
      points.instanceCount = PLACE_CAP + n;
      for (let i = sets[0].count; i < PLACE_CAP; i++) data[i * STRIDE + 3] = 0;
      buffer.addUpdateRange(sets[0].count * STRIDE, (PLACE_CAP - sets[0].count) * STRIDE);
    }
  };

  /** the size of a block in the whirl: smaller when there are more of them, so the whirl is as full and as light whatever the place */
  const cubeFor = (pace: TravelAsk["pace"], n: number) => {
    const keep = Math.min(1, WHIRL_KEPT / Math.max(1, n));
    blockMaterial.uniforms.uKeep.value = keep;
    blockMaterial.uniforms.uCube.value = CUBE * PACES[pace].size * Math.sqrt(WHIRL_BLOCKS / Math.max(WHIRL_BLOCKS, n * keep));
  };

  const say = (what: TravelEvent["what"], n = 0, step = 0, pan = 0) => run?.ask.event?.({ what, n, step, pan });

  const paceOf = (pace: TravelAsk["pace"], t: Timing) => {
    motion.uW.value = t.W;
    motion.uJ.value = t.J;
    motion.uD.value = t.D;
    motion.uArc.value = t.arc;
    motion.uVR.value = t.width * WHIRL_WIDE;
    motion.uVH.value = WHIRL.lift * t.height;
    motion.uVD.value = WHIRL.depth * PACES[pace].size;
    blockMaterial.uniforms.uSpin.value = t.spin;
    blockMaterial.uniforms.uCube.value = CUBE * PACES[pace].size;
    runeMaterial.uniforms.uSize.value = RUNE * PACES[pace].size;
    petalMaterial.uniforms.uSize.value = PETAL_SIZE * (0.75 + 0.25 * PACES[pace].size);
  };

  const fresh = (ask: TravelAsk, t: Timing, cubesOk: boolean, handed: boolean): Run => ({
    ask,
    t,
    mode: cubesOk ? "cubes" : "fade",
    phase: cubesOk ? "capA" : "fadeOut",
    clock: 0,
    g: 0,
    life: 0,
    arrived: false,
    capB: "none",
    readyB: Infinity,
    startB: Infinity,
    endB: Infinity,
    tearFrom: 0,
    landFrom: 0,
    whirlNext: 0,
    told: false,
    handed,
    rustled: false,
  });

  const begin = (ask: TravelAsk): boolean => {
    if (run && run.phase !== "fire") return false;
    const t = timingOf(PACES[ask.pace]);
    const cubesOk = !ask.still && ask.pace !== "soft";
    if (ask.handOff && !cubesOk && ask.pace !== "soft") {
      handOver({ pace: ask.pace, tint: ask.tint, seed: ask.seed, still: true, to: ask.handOff, set: null, picture: null, event: ask.event, done: ask.done }, token);
      ask.captured();
      return true;
    }
    unmark();
    run = fresh(ask, t, cubesOk, false);
    joint.kept = false;
    readMs.length = 0;
    stepMost = 0;
    sets[0].count = 0;
    sets[1].count = 0;
    sets[1].scene = null;
    cubes.instanceCount = 0;
    points.instanceCount = 0;
    tint.value.setHex(TINTS[ask.tint]);
    paceOf(ask.pace, t);
    if (run.mode === "fade") say("fade");
    return true;
  };

  /** the place is in blocks: they are handed over to the world that comes (handoff.ts), with their textures and light, and this world lets the passage go */
  const token = {};
  const handOn = (now: Run) => {
    const s = sets[0];
    const n = s.count;
    const ask = now.ask;
    handOver(
      {
        pace: ask.pace,
        tint: ask.tint,
        seed: ask.seed,
        still: false,
        to: ask.handOff ?? "new",
        picture: null,
        event: ask.event,
        done: ask.done,
        set: {
          data: data.slice(0, n * STRIDE),
          count: n,
          heroes: s.heroes,
          view: Float32Array.from(s.view.elements),
          proj: Float32Array.from(s.proj.elements),
          origin: [s.origin.x, s.origin.y, s.origin.z],
          layers: layers.data.slice(0, layers.count * LAYER * LAYER * 4),
          layerCount: layers.count,
          light: s.light,
          reach: s.reach,
        },
      },
      token,
    );
    unmark();
    run = null;
    cubes.instanceCount = 0;
    points.instanceCount = 0;
    ask.captured();
  };

  /** a still picture laid as a wall of blocks before the camera (the menu's picture): where each pixel lies on a plane at this depth, and its colour, read through a small canvas of its own */
  const picture = { canvas: null as HTMLCanvasElement | null };
  const layPicture = (b: TravelBaton, camera: THREE.PerspectiveCamera): boolean => {
    const p = b.picture;
    if (!p) return false;
    const aspect = Math.max(0.2, p.width / Math.max(1, p.height));
    const h = PICTURE_ROWS;
    const w = Math.max(1, Math.round(h * aspect));
    picture.canvas ??= document.createElement("canvas");
    const c = picture.canvas;
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(p.source, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h).data;
    const pos = new Float32Array(w * h * 4);
    const col = new Uint8Array(w * h * 4);
    const fov = (camera.fov * Math.PI) / 180;
    const up = Math.tan(fov / 2) * PICTURE_DEPTH;
    const across = up * camera.aspect;
    for (let py = 0; py < h; py++) {
      const from = (h - 1 - py) * w * 4;
      for (let x = 0; x < w; x++) {
        const i = (py * w + x) * 4;
        for (let k = 0; k < 4; k++) col[i + k] = img[from + x * 4 + k];
        const lum = (img[from + x * 4] * 0.3 + img[from + x * 4 + 1] * 0.55 + img[from + x * 4 + 2] * 0.15) / 255;
        const deep = PICTURE_DEPTH + PICTURE_RELIEF * (1 - lum);
        pos[i] = (((x + 0.5) / w) * 2 - 1) * across * (deep / PICTURE_DEPTH);
        pos[i + 1] = (((py + 0.5) / h) * 2 - 1) * up * (deep / PICTURE_DEPTH);
        pos[i + 2] = -deep;
        pos[i + 3] = PICTURE_FACE;
      }
    }
    const vox = createVoxels(PLACE_CAP);
    beginVoxels(vox);
    const identity = new THREE.Matrix4();
    addRows(vox, pos, col, w, h, 0, h, { M: identity.elements, focal: h / 2 / Math.tan(fov / 2), R: PICTURE_DEPTH * 2, px: PICTURE_PX * (h / PICTURE_ROWS), hero: null }, null);
    endVoxels(vox, null);
    // the picture's blocks show its colours as they are: unlit, of the plain layer, their colour taken back to the light the program counts in
    const gv = gathered;
    gv.count = Math.min(vox.count, gv.cap);
    gv.full = vox.full;
    for (let i = 0; i < gv.count; i++) {
      gv.x[i] = vox.x[i];
      gv.y[i] = vox.y[i];
      gv.z[i] = vox.z[i];
      gv.s[i] = vox.s[i];
      gv.sx[i] = gv.sy[i] = gv.sz[i] = 1;
      gv.r[i] = fromSrgb(vox.r[i]);
      gv.g[i] = fromSrgb(vox.g[i]);
      gv.b[i] = fromSrgb(vox.b[i]);
      gv.top[i] = gv.side[i] = gv.bottom[i] = 0;
      gv.kind[i] = KIND_BLOCK;
      gv.flags[i] = FLAG_UNLIT;
      gv.hero[i] = 0;
    }
    const s = sets[0];
    s.view.identity();
    s.proj.copy(camera.projectionMatrix);
    s.origin.set(0, 0, -PICTURE_DEPTH);
    s.light = noLight();
    s.light.back = [vox.whole[0], vox.whole[1], vox.whole[2]];
    s.reach = PICTURE_DEPTH * 3;
    s.scene = null;
    s.far = [];
    return true;
  };

  const receive = (b: TravelBaton, camera: THREE.PerspectiveCamera) => {
    const t = timingOf(PACES[b.pace]);
    const ask: TravelAsk = { pace: b.pace, still: b.still, tint: b.tint, seed: b.seed, hero: () => null, captured: () => {}, done: () => b.done?.(), event: b.event };
    const cubesOk = !b.still;
    unmark();
    run = fresh(ask, t, cubesOk, true);
    joint.kept = false;
    run.phase = cubesOk ? "fly" : "hold";
    readMs.length = 0;
    stepMost = 0;
    sets[1].count = 0;
    sets[1].scene = null;
    tint.value.setHex(TINTS[b.tint]);
    paceOf(b.pace, t);
    if (!cubesOk) {
      cubes.instanceCount = 0;
      points.instanceCount = 0;
      return;
    }
    clearLayers(layers);
    const s = sets[0];
    if (b.set) {
      const h = b.set;
      const n = Math.min(h.count, PLACE_CAP);
      data.set(h.data.subarray(0, n * STRIDE), 0);
      layers.data.set(h.layers.subarray(0, Math.min(h.layers.length, layers.data.length)), 0);
      layers.count = Math.min(h.layerCount, LAYERS_MOST);
      layers.version++;
      s.count = n;
      s.heroes = h.heroes;
      s.full = false;
      s.view.fromArray(h.view);
      s.proj.fromArray(h.proj);
      s.origin.set(...h.origin);
      s.light = h.light;
      s.reach = h.reach;
      s.scene = null;
      s.far = [];
      buffer.clearUpdateRanges();
      buffer.addUpdateRange(0, Math.max(1, n) * STRIDE);
      buffer.needsUpdate = true;
      cubes.instanceCount = n;
      points.instanceCount = n;
      tearsOf(data, STRIDE, 8, n, t, tears);
      cubeFor(b.pace, n);
    } else if (b.picture && layPicture(b, camera)) {
      place(0, run);
    } else {
      // with neither blocks nor a picture (a world that comes beside the one left, the camp's training) only the putting together is played, out of the sky
      s.count = 0;
      s.light = noLight();
      s.scene = null;
      s.far = [];
      cubes.instanceCount = 0;
      points.instanceCount = 0;
      run.g = run.t.swap;
    }
    if (s.count > 0) {
      say("crumble", s.count);
      say("wind");
      say("petals");
    }
  };

  const finish = () => {
    const ask = run?.ask;
    if (run) run.told = true;
    ask?.done();
  };

  /** one frame of the flight: the clock, the crossing of the sets, the putting together, and what is heard */
  const fly = (now: Run, dt: number) => {
    const t = now.t;
    const was = now.g;
    now.g += dt;
    const g = now.g;
    const from = now.tearFrom;
    now.tearFrom = passed(tears, sets[0].count, from, g);
    if (now.tearFrom > from) say("tear", now.tearFrom - from, 0, hash4(from, now.tearFrom, 0, now.ask.seed) * 2 - 1);
    if (g >= now.whirlNext && g < now.startB + t.T * 0.5 && g > t.W) {
      say("whirl", 0, 0, Math.sin(g * 2.1) * 0.6);
      now.whirlNext = g + WHIRL_EVERY;
    }
    if (now.capB === "done" && now.startB < Infinity) {
      if (!now.rustled && g >= now.startB) {
        now.rustled = true;
        say("petals");
      }
      const lf = now.landFrom;
      now.landFrom = passed(lands, sets[1].count, lf, g);
      const n = now.landFrom - lf;
      if (n > 0) {
        const note = noteOf(lf / Math.max(1, sets[1].count));
        say("click", Math.min(n, VOICES_MOST), note.step, hash4(lf, n, 1, now.ask.seed) * 1.4 - 0.7);
      }
      if (was < now.endB && g >= now.endB) say("done", 0, 0, 0);
      if (g >= now.endB + POP_TAIL) {
        now.phase = "settle";
        now.clock = 0;
      }
    }
  };

  const advanceRun = (now: Run, dt: number) => {
    now.life += dt;
    if (now.capB === "asked") now.capB = "want";
    if (now.capB === "reading" && read()) {
      now.capB = "done";
      now.readyB = Math.max(now.g, now.t.swap);
      now.startB = Math.max(now.t.start, now.readyB + now.t.cross / 2);
      landingsOf(data, STRIDE, PLACE_CAP * STRIDE + 8, sets[1].count, now.startB, now.t, lands);
      now.endB = sets[1].count > 0 ? lands[sets[1].count - 1] : now.startB;
      now.landFrom = 0;
      // the far things of the place come to (its sky, its hills) are drawn behind its blocks
      mark(sets[1]);
    }
    switch (now.phase) {
      case "gather":
        now.clock += dt;
        if (!read()) return;
        now.phase = "cover";
        return;
      case "cover":
        // the breath: the place holds still in warm light while the haze closes in; then it is blocks
        now.clock += dt;
        if (now.clock < now.t.breath) return;
        if (now.ask.handOff) {
          handOn(now);
          return;
        }
        now.phase = "fly";
        now.g = 0;
        mark(sets[0]);
        say("crumble", sets[0].count);
        say("wind");
        say("petals");
        now.ask.captured();
        return;
      case "fly":
        fly(now, dt);
        return;
      case "settle":
        // the last frame of blocks; the next shows the real place, in the same haze
        now.g += dt;
        now.phase = "fire";
        now.clock = 0;
        unmark();
        say("gust");
        finish();
        return;
      case "fire":
        now.g += dt;
        now.clock += dt;
        if (now.clock > Math.max(EXHALE, FIRE)) {
          run = null;
          cubes.instanceCount = 0;
          points.instanceCount = 0;
        }
        return;
      case "fadeOut":
        now.clock += dt;
        if (now.clock >= fadeOf(now)) {
          now.phase = "hold";
          now.clock = 0;
          // a soft way to another page: the page that comes takes the light over (it comes in out of it); this world stays in the light till it goes
          if (now.ask.handOff) handOver({ pace: now.ask.pace, tint: now.ask.tint, seed: now.ask.seed, still: true, to: now.ask.handOff, set: null, picture: null, event: now.ask.event, done: now.ask.done }, token);
          now.ask.captured();
        }
        return;
      case "hold":
        now.clock += dt;
        if (now.ask.handOff && now.clock > SOFT_HELD) now.arrived = true;
        if (now.arrived) {
          now.phase = "fadeIn";
          now.clock = 0;
          say("clear");
        }
        return;
      case "fadeIn":
        now.clock += dt;
        if (now.clock >= fadeOf(now)) {
          finish();
          run = null;
        }
        return;
      default:
        return;
    }
  };

  /** how long the light of a passage with no blocks comes or goes: the soft way of the doors and pages is shorter than the way with less motion */
  const fadeOf = (now: Run): number => (now.ask.pace !== "soft" ? FADE : now.phase === "fadeOut" ? SOFT_OUT : SOFT_IN);

  /** how much the haze of the passage holds the place now: closing in over the breath, whole while it is blocks, opening over the exhale */
  const veilOf = (now: Run | null): number => {
    if (!now || now.mode === "fade") return 0;
    if (now.phase === "capA") return 0;
    if (now.phase === "gather" || now.phase === "cover") return smooth(0, Math.max(0.05, now.t.breath), now.clock);
    if (now.phase === "fire") return 1 - smooth(0, EXHALE, now.clock);
    return 1;
  };
  const fogNow = (s: SetOf, veil: number): [number, number] => {
    const l = s.light;
    if (!(l.fogFar > l.fogNear)) return [0, 0];
    return [l.fogNear + (s.reach * HAZE_NEAR - l.fogNear) * veil, l.fogFar + (s.reach * HAZE_FAR - l.fogFar) * veil];
  };

  /** the light of the two sets into the blocks' program */
  const lightUp = () => {
    for (let k = 0; k < 2; k++) {
      const l = sets[k].light;
      lit.uAmb.value[k].set(...l.amb);
      lit.uSkyL.value[k].set(...l.sky);
      lit.uGroundL.value[k].set(...l.ground);
      lit.uDirA.value[k].copy(v3(l.dir, 0));
      lit.uColA.value[k].copy(v3(l.dir, 3));
      lit.uDirB.value[k].copy(v3(l.dir, 6));
      lit.uColB.value[k].copy(v3(l.dir, 9));
      lit.uFogC.value[k].set(...l.fog);
      const [n, f] = fogNow(sets[k], 1);
      lit.uFogR.value[k].set(n, f);
      lit.uRaw.value[k] = l.raw ? 1 : 0;
      // the lamps: none where there are fewer (a colour of nothing lights nothing)
      for (let m = 0; m < POINTS_MOST; m++) {
        const j = k * POINTS_MOST + m;
        const p = l.pts;
        if (p.length >= (m + 1) * 8) {
          lit.uPtPos.value[j].set(p[m * 8], p[m * 8 + 1], p[m * 8 + 2]);
          lit.uPtCol.value[j].set(p[m * 8 + 3], p[m * 8 + 4], p[m * 8 + 5]);
          lit.uPtFar.value[j].set(p[m * 8 + 6], p[m * 8 + 7], 0);
        } else lit.uPtCol.value[j].set(0, 0, 0);
      }
    }
  };

  /** the uniforms of the frame: the clocks of both sets, how much each is seen, the sky, the rune, the petals */
  const dress = (now: Run, night: number) => {
    const t = now.t;
    const g = now.g;
    nightness.value = night;
    sky.uTop.value.setHex(P.TRAVEL_SKY_DAY_TOP).lerp(colour.setHex(P.TRAVEL_SKY_NIGHT_TOP), night);
    sky.uLow.value.setHex(P.TRAVEL_SKY_DAY_LOW).lerp(colour.setHex(P.TRAVEL_SKY_NIGHT_LOW), night);
    sky.uCloud.value.setHex(P.TRAVEL_CLOUD_DAY).lerp(colour.setHex(P.TRAVEL_CLOUD_NIGHT), night);
    for (const c of [sky.uTop.value, sky.uLow.value, sky.uCloud.value]) c.getRGB(c, THREE.SRGBColorSpace);
    if (now.mode === "fade") {
      const soft = now.ask.pace === "soft";
      if (soft) {
        // the soft way: a warm light, with no clouds in it (a flash in the doorway, not a sky); softer and bluer by night, never black
        sky.uTop.value.setHex(P.TRAVEL_SOFT_TOP).lerp(colour.setHex(P.TRAVEL_SOFT_NIGHT), night);
        sky.uLow.value.setHex(P.TRAVEL_SOFT_LOW).lerp(colour.setHex(P.TRAVEL_SOFT_NIGHT), night * 0.8);
        sky.uCloud.value.copy(sky.uLow.value);
        for (const c of [sky.uTop.value, sky.uLow.value, sky.uCloud.value]) c.getRGB(c, THREE.SRGBColorSpace);
      }
      sky.uVeil.value = 1;
      sky.uGround.value = 0;
      sky.uHaze.value.copy(sky.uLow.value);
      const f = fadeOf(now);
      sky.uAlpha.value = now.phase === "fadeOut" ? smooth(0, f, now.clock) : now.phase === "fadeIn" ? 1 - smooth(0, f, now.clock) : 1;
      runeMaterial.uniforms.uA.value = 0;
      // a few petals in the doorway, in the light
      petals.instanceCount = soft ? SOFT_PETALS : PETALS;
      petalMaterial.uniforms.uA.value = soft ? sky.uAlpha.value * 0.9 : 0;
      if (soft) {
        petalMaterial.uniforms.uProjP.value.copy(softProj.projectionMatrix);
        (petalMaterial.uniforms.uHero.value as THREE.Vector3).set(0, -0.2, -3.2);
        petalMaterial.uniforms.uT.value = now.life;
        petalMaterial.uniforms.uLife.value = PETAL_LIFE;
      }
      glowMaterial.uniforms.uA.value = sky.uAlpha.value * (soft ? SOFT_GLOW : BREATH_GLOW);
      return;
    }
    petals.instanceCount = PETALS;
    const shown = now.readyB;
    motion.uG.value = g;
    motion.uLocal0.value = g;
    motion.uLocal1.value = now.startB < Infinity ? t.T - (g - now.startB) : t.T + 1;
    motion.uVis0.value = 1 - smooth(shown, shown + t.cross, g);
    motion.uVis1.value = now.capB === "done" ? smooth(shown, shown + t.cross, g) : 0;
    motion.uLand1.value = Math.min(NEVER, now.startB + t.T);
    motion.uView0.value.copy(sets[0].view);
    motion.uProj0.value.copy(sets[0].proj);
    motion.uOrigin0.value.copy(sets[0].origin);
    motion.uView1.value.copy(sets[1].view);
    motion.uProj1.value.copy(sets[1].proj);
    motion.uOrigin1.value.copy(sets[1].origin);
    lightUp();
    const breathing = now.phase === "gather" || now.phase === "cover" ? smooth(0, Math.max(0.05, t.breath), now.clock) : now.phase === "fly" ? 1 - smooth(0, t.W * 1.5 + 0.001, g) : 0;
    motion.uBreath.value = now.handed ? 0 : breathing;
    const waveFrom = now.endB - WAVE_TIME;
    blockMaterial.uniforms.uWave.value = now.capB === "done" && g > waveFrom ? (g - waveFrom) * WAVE_SPEED : -1;
    sparkMaterial.uniforms.uPx.value = (SPARK_PX * renderer.domElement.clientHeight * renderer.getPixelRatio()) / 2;
    sparkMaterial.uniforms.uNightGlow.value = 1 + NIGHT_GLOW * night;
    // the set whose sky stands behind: the place left until the place come to is in the whirl
    const back = now.capB === "done" && g >= shown ? sets[1] : sets[0];
    const hasFar = back.scene !== null && back.far.length > 0;
    // the passage's sky over the world's own: it grows as the place falls apart and is whole in the whirl, and goes again as the place come to is put together
    const into = now.handed || !hasFar ? Math.max(smooth(-0.2, t.W, g), back === sets[1] ? 0 : 1) : smooth(t.W * 0.5, t.swap, g);
    const out = now.startB < Infinity ? smooth(now.startB + t.T * 0.35, now.endB, g) : 0;
    sky.uVeil.value = now.phase === "settle" ? (sets[1].far.length > 0 ? 0 : 1) : back === sets[1] ? (hasFar ? 1 - out : 1) : into;
    // the haze under the horizon is there while a place stands in blocks: it goes as the place left flies off (a sea of clouds is under the whirl) and comes as the place come to lands
    const span = now.endB - now.startB;
    sky.uGround.value = back === sets[1] ? smooth(now.startB + span * 0.15, now.endB - span * 0.25, g) : 1 - smooth(t.W * 0.5, t.W + t.D * 0.5, g);
    sky.uAlpha.value = 1;
    sky.uHaze.value.setRGB(...(back.light.fogFar > back.light.fogNear ? back.light.fog : back.light.back));
    back.camera.updateMatrixWorld();
    sky.uInvProj.value.copy(back.proj).invert();
    sky.uInvView.value.setFromMatrix4(back.camera.matrixWorld);
    const sun = v3(back.light.dir, 0);
    if (sun.lengthSq() > 0.01) sky.uSun.value.copy(sun).normalize();
    // the rune: on the ground under the hero in the breath, rising into the heart of the whirl as the place falls apart, standing there till the place come to is put together
    const rise = now.phase === "gather" || now.phase === "cover" ? 0 : smooth(0, t.swap, g);
    runeMaterial.uniforms.uRise.value = rise;
    const lift = now.phase === "fire" ? 0 : now.phase === "gather" || now.phase === "cover" ? breathing : Math.max(smooth(t.W, t.swap, g), now.handed ? 0 : 1 - rise);
    runeMaterial.uniforms.uA.value = lift * (1 - out) * 0.55;
    const proj = now.capB === "done" ? sets[1].proj : sets[0].proj;
    runeMaterial.uniforms.uProjR.value.copy(proj);
    // the petals: round the hero of the set that is seen, in its camera
    const ps = now.capB === "done" && g >= shown ? sets[1] : sets[0];
    petalMaterial.uniforms.uProjP.value.copy(ps.proj);
    (petalMaterial.uniforms.uHero.value as THREE.Vector3).copy(ps.origin).add(PETAL_UP).applyMatrix4(ps.view);
    petalMaterial.uniforms.uT.value = now.life;
    const petalIn = smooth(0, 0.35, now.life);
    const petalOut = now.phase === "fire" ? 1 - smooth(0, EXHALE + 0.4, now.clock) : 1;
    petalMaterial.uniforms.uA.value = petalIn * petalOut;
    petalMaterial.uniforms.uLife.value = Math.max(PETAL_LIFE, now.endB < Infinity ? now.endB + now.t.breath : PETAL_LIFE);
    // the warm light of the breath, and a last breath of it as the place comes
    glowMaterial.uniforms.uA.value = (now.phase === "gather" || now.phase === "cover" ? breathing : now.phase === "fly" ? 1 - smooth(0, t.W * 2, g) : 0) * BREATH_GLOW;
  };

  const stats = (): TravelStats => {
    if (run) lastStats = { blocks: [sets[0].count, sets[1].count], heroes: [sets[0].heroes, sets[1].heroes], full: [sets[0].full, sets[1].full], readMs: readMs.slice(), stepMs: Math.round(stepMost * 10) / 10, layers: layers.count, phase: run.phase, g: run.g, startB: run.startB, endB: run.endB, mode: run.mode };
    else lastStats = { ...lastStats, phase: "idle" };
    return lastStats;
  };

  /** the far things of a set drawn behind the blocks, in the haze of the passage, with the camera the set was seen with */
  const drawFar = (s: SetOf, shownScene: THREE.Scene | undefined) => {
    const scene = s.scene;
    colour.setRGB(...s.light.back, s.light.raw ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace);
    renderer.setClearColor(colour, 1);
    renderer.clear(true, true, true);
    if (!scene || scene !== shownScene || s.far.length === 0) return;
    farCam.copy(s.camera);
    farCam.layers.set(FAR_LAYER);
    const bg = scene.background;
    scene.background = null;
    const put = veilScene(scene, s, 1);
    renderer.render(scene, farCam);
    put?.();
    scene.background = bg;
  };

  /** the fog of a scene closed in by `veil` toward the haze of the passage (the radius of the set's blocks); the answer puts it back */
  const veilScene = (scene: THREE.Scene, s: SetOf, veil: number): (() => void) | null => {
    const fog = scene.fog as THREE.Fog | null;
    if (!fog || !(fog as THREE.Fog).isFog || veil <= 0) return null;
    const near = fog.near;
    const far = fog.far;
    fog.near = near + (s.reach * HAZE_NEAR - near) * veil;
    fog.far = far + (s.reach * HAZE_FAR - far) * veil;
    return () => {
      fog.near = near;
      fog.far = far;
    };
  };

  const clear = new THREE.Color();
  return {
    depart: begin,
    arrive() {
      if (!run) return;
      run.arrived = true;
      if (run.mode === "cubes" && run.capB === "none") run.capB = "asked";
    },
    busy: () => run !== null && run.phase !== "fire",
    active: () => run !== null,
    receive,
    awaiting: () => run !== null && run.handed && !run.arrived,
    token,
    wantsWorld() {
      if (!run) return true;
      const p = run.phase;
      return p === "capA" || p === "gather" || p === "cover" || p === "fire" || p === "fadeOut" || p === "fadeIn";
    },
    wantsCapture: () => run !== null && (run.phase === "capA" || run.capB === "want"),
    capture,
    veil(scene) {
      if (!run) return null;
      const v = veilOf(run);
      if (v <= 0) return null;
      // the set whose place this is: the place come to once it is read, else the place left
      const s = run.capB === "done" || run.phase === "fire" ? sets[1] : sets[0];
      return veilScene(scene, s.scene === scene || s.scene === null ? s : sets[0], v);
    },
    warm(scene, camera, hide) {
      if (warmed) return;
      warmed = true;
      void scene;
      void camera;
      void hide;
      renderer.initTexture(layerTex);
      for (const o of stage.children) o.visible = true;
      renderer.compile(stage, eye);
      renderer.compile(skyStage, eye);
    },
    advance(dt) {
      if (run) advanceRun(run, dt);
    },
    draw(world, night, scene) {
      if (!run) return;
      dress(run, night);
      if (layers.version !== layersSent) {
        layersSent = layers.version;
        layerTex.needsUpdate = true;
      }
      const fade = run.mode === "fade";
      const p = run.phase;
      const auto = renderer.autoClear;
      renderer.autoClear = false;
      renderer.getClearColor(clear);
      const clearAlpha = renderer.getClearAlpha();
      if (fade) {
        for (const o of stage.children) o.visible = false;
        glowMesh.visible = true;
        petalMesh.visible = run.ask.pace === "soft" && !calmed;
        softProj.aspect = renderer.domElement.clientWidth / Math.max(1, renderer.domElement.clientHeight);
        softProj.updateProjectionMatrix();
        if (!world) renderer.clear(true, true, true);
        renderer.render(skyStage, eye);
      } else if (world) {
        // over the real place: the warm light, the rune on the ground, the petals and the motes (the place's own depth keeps the petals and the rune behind what stands before them)
        cubeMesh.visible = false;
        runeMesh.visible = p === "gather" || p === "cover";
        runeMesh.renderOrder = 10;
        petalMesh.visible = true;
        sparkPoints.visible = p === "cover" || p === "fire";
        glowMesh.visible = p === "gather" || p === "cover";
      } else {
        // the blocks: the far things of the place behind them, the passage's sky over those, then the blocks, the petals, the rune in the heart, the sparks
        const back = run.capB === "done" && run.g >= run.readyB ? sets[1] : sets[0];
        drawFar(back, scene);
        renderer.clearDepth();
        renderer.render(skyStage, eye);
        cubeMesh.visible = true;
        runeMesh.visible = true;
        runeMesh.renderOrder = -1;
        petalMesh.visible = true;
        sparkPoints.visible = true;
        glowMesh.visible = p === "fly" && run.g < run.t.W * 2;
      }
      // the rune lies round the hero's feet, seen by the place's own camera, or before the eye when there is no hero
      const feet = runeMaterial.uniforms.uFeet.value as THREE.Vector3;
      const viewR = runeMaterial.uniforms.uViewR.value as THREE.Matrix4;
      if (sets[0].heroes > 0) {
        feet.copy(sets[0].origin);
        viewR.copy(sets[0].view);
      } else {
        feet.set(0, -1.55, -4.2);
        viewR.identity();
      }
      if (fade) {
        renderer.render(stage, eye);
      } else {
        // the stage in two goes: what stands still in the picture (the blocks, the rune, the warm light), then what moves over it (the petals, the motes). between them the picture of
        // the joint is kept or laid: the last frame of the world over the first blocks, the last frame of the blocks over the first frames of the world, fading (see JOIN_IN, JOIN_OUT)
        const moving = [petalMesh.visible, sparkPoints.visible];
        petalMesh.visible = false;
        sparkPoints.visible = false;
        renderer.render(stage, eye);
        // kept with the rune and the warm light on it, as they were seen
        if (p === "settle" || (world && (p === "cover" || p === "gather"))) keepJoint();
        const over = p === "fly" && !run.handed ? 1 - smooth(0, JOIN_IN, run.g) : p === "fire" ? 1 - smooth(0, JOIN_OUT, run.clock) : 0;
        if (over > 0 && joint.kept) {
          jointMaterial.uniforms.uA.value = over;
          renderer.render(jointStage, eye);
        }
        for (const o of stage.children) o.visible = false;
        petalMesh.visible = moving[0] && !calmed;
        sparkPoints.visible = moving[1] && !calmed;
        renderer.render(stage, eye);
      }
      renderer.setClearColor(clear, clearAlpha);
      renderer.autoClear = auto;
    },
    stats,
    calm(on: boolean) {
      calmed = on;
    },
    dispose() {
      unmark();
      for (const d of [box, cubes, points, plane, petals, petalQuad, blockMaterial, sparkMaterial, skyMaterial, runeMaterial, glowMaterial, petalMaterial, jointMaterial, layerTex]) d.dispose();
      joint.tex?.dispose();
    },
  };
}
