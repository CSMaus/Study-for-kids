import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeRng } from "../rng";
import type { Part } from "../shapes";
import type { Guest, Rect, Tick } from "../guest";
import { textureOf } from "../view";
import { cssOf } from "../palette";
import { pixelTexture } from "../shared";
import type { Vec3 } from "../vocabulary";
import { createDebris } from "./debris";
import { modelParts, modelScale } from "./models";
import { JUMP_TIME, PAT_DEPTH, PAT_FIRST, PAT_GAP, POP_TIME, SQUASH_TIME, ease, fallAt, goesAfter, growAt, jumpAt, legsOf, pointOnWay, popScale, rollAt, squashAt, widthFor } from "./motion";
import * as C from "./palette";
import { FACE_OUT, GROUND, LABEL_LIFT, LABEL_SIZE, SNOW_LOOKS, SNOW_SIZE, TEN, WINTER_LOOKS, onFace, onTopCell, sizeOf, type BeatSound, type Leave, type Look, type Thing, type Tone } from "./scene";

/**
 * the drawing of the examples of the sandbox: a guest of the world (guest.ts) that shows one scene of an example after another. a thing keeps its name from scene to scene, so a
 * thing that is in both goes from its first place to its second on a low arc (or hopping through the points on its way), a new thing pops in like a spring, and a thing that is gone
 * leaves as the step says: it bursts into pieces, clicks into the bar that takes its place, crumbles, shrinks or walks away. the things of one look and one colour are one pool of
 * instances, one call to the screen; the numbers over them are small round signs. the time is the world's, given each frame; with less motion every scene stands at once.
 *
 * what happens is told out as cues (a pop, a burst, a click, a crumble, a move, a hop) for the page to give a sound to, and when the scene has come to rest the page is told so.
 */

export type Cue = "pop" | "burst" | "click" | "crumble" | "move" | "hop" | "steam" | "fire" | "ice" | "food" | "bunny" | "cat" | "fish" | BeatSound;

/** a running count over the scene ("шаров: 3", "шаров: 4" … "24 : 2 = 12"): where it stands, and each text from its second of the step */
export type Tally = { readonly at: Vec3; readonly marks: readonly { readonly t: number; readonly text: string }[] };

/** the sound a thing comes with: a block of fire crackles, one of ice rings, food, a rabbit, a cat and a fish each their own, anything else pops (.local/sound/sound-pack.md, section 8) */
export function popOf(t: { look?: string; tone?: string }): Cue {
  if (t.tone === "fire") return "fire";
  if (t.tone === "ice") return "ice";
  if (t.look === "bunny" || t.look === "cat" || t.look === "fish") return t.look;
  if (t.look === "apple" || t.look === "carrot") return "food";
  return "pop";
}

export type ExampleListener = { cue?: (cue: Cue, rate?: number) => void; settled?: () => void };

export type ExampleStage = {
  /** the group of the scene, which the world adds as a guest */
  object: THREE.Group;
  /** shows a scene: what is gone leaves by `leave`; `instant` stands it at once; `tally` is the running count over it */
  show(things: readonly Thing[], leave: Leave, instant: boolean, tally?: Tally | null): void;
  /** the running count of the scene shown, in another language: its texts change, its seconds stay */
  retally(tally: Tally | null): void;
  /** a burst of pieces at a point, in a colour (a block broken in the free building) */
  burst(at: Vec3, colour: number): void;
  setListener(listener: ExampleListener): void;
  /** a guest with the ground it stands on: what the world is given */
  guest(footprints: Guest["footprints"]): Guest;
  /** the bed of sand the example stands on, a little larger than all of it; null for none (the free building) */
  platform(rect: Rect | null): void;
  /** the words that stand on the ground over the columns of the scene, in the reader's language; none clears them */
  heads(list: readonly { text: string; at: Vec3 }[]): void;
  dispose(): void;
};

/* ---------- the timing of a step ---------- */
/** how long a burst of many things takes in all, and the least and most time between two */
const BURST_SPAN = 1;
const BURST_GAP = [0.03, 0.09] as const;
/** how long a click (things that become one) and a shrink take, and a walk away */
const MERGE_TIME = 0.18;
const SHRINK_TIME = 0.25;
const WALK_TIME = 1;
const WALK_AWAY = 7;
/** how long one leg of a move takes, and a hop */
const MOVE_TIME = 0.6;
const HOP_TIME = 0.3;
/** the time between things that move one after another, and between things that pop, by how many there are */
const MOVE_SPAN = 1.6;
const MOVE_GAP = [0.05, 0.14] as const;
const POP_SPAN = 2.2;
const POP_GAP = [0.035, 0.1] as const;
/** a thing that comes from somewhere waits this share of its pop before it goes */
const FROM_WAIT = 0.6;

/* ---------- the look ---------- */
const CUBE = 0.97;
/** a bar is ten cubes on a core a little thinner: the gaps between them are the notches */
const NOTCH_CUBE: Vec3 = [0.98, 0.9, 0.98];
const CORE = 0.82;
const PLATE_CELL: Vec3 = [0.92, 0.92, 0.98];
const TOY_TILE = 16;
const TOY_SEED = 314;
const TOY_INNER = 232;
const TOY_GRAIN = 14;
const TOY_LIGHT = 255;
const TOY_DARK = 176;
/** the signs of the numbers: the canvas they are drawn on, the circle, the figure, how large they stand and how high over a thing */
const SIGN_CANVAS = 128;
/** (LABEL_RADIUS in scene.ts is this share of the sign's side: a test of the signs that lie over one another reads it) */
const SIGN_RADIUS = 58;
const SIGN_LINE = 7;
const SIGN_FONT = 72;
const SIGN_FONT_SMALL = 54;
const SIGN_DROP = 5;
const SIGN_SIZE = LABEL_SIZE;
const SIGN_LIFT = LABEL_LIFT;
const SIGN_ORDER = 9;
/**
 * a number is never smaller on the screen than this, its circle top to bottom, in pixels of the page: a scene that is wide stands far from the camera, and on a phone held across
 * its numbers were 10 to 16 px (99 + 99, 9 + 4; the owner wants 18 px at the least, 24.12.2026). the sign grows, at most SIGN_GROW_MOST times, as the camera sees it
 */
const SIGN_LEAST_PX = 19;
const SIGN_GROW_MOST = 2.2;
const signView = new THREE.Vector3();
/** before a sign is drawn: how large it would stand on the screen, and how much it grows to stand SIGN_LEAST_PX; the next frame's scale keeps the growth (userData.grow) */
function growSign(this: THREE.Sprite, renderer: THREE.WebGLRenderer, _scene: THREE.Scene, camera: THREE.Camera) {
  if (!(camera instanceof THREE.PerspectiveCamera)) return;
  signView.setFromMatrixPosition(this.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
  const depth = -signView.z;
  const high = renderer.domElement.clientHeight;
  if (depth <= 0 || high <= 0) return;
  const was = (this.userData.grow as number | undefined) ?? 1;
  const px = ((SIGN_SIZE * SIGN_RADIUS * 2) / SIGN_CANVAS) * (high / (2 * depth * Math.tan((camera.fov * Math.PI) / 360)));
  const grow = Math.min(SIGN_GROW_MOST, Math.max(1, SIGN_LEAST_PX / px));
  if (Math.abs(grow - was) < 1e-3) return;
  this.userData.grow = grow;
  this.scale.multiplyScalar(grow / was);
  this.updateMatrixWorld();
}
const GONE = 0.0001;
/** the bed of sand under the example: how thick it is over the ground (thinner than a tile of a number line, so nothing sinks into it that is seen) */
const PLATFORM_HIGH = 0.04;
/** the words on the ground: the canvas, the letters and their light edge, how large a word stands and how high over the ground */
const WORD_CANVAS = [512, 128] as const;
const WORD_FONT = 76;
const WORD_LINE = 14;
const WORD_HIGH = 0.9;
const WORD_LIFT = 0.5;

/* ---------- the snow field (a timed step: each thing says when its change comes) ---------- */
/** a cell pressed into the ground as the snowball takes its snow: how long it flattens, while its colour turns to the grass that rises in its place */
const FLATTEN_TIME = 0.32;
/** how hard a live thing squashes when it lands from a roll or a fall */
const LAND_DEPTH = 0.3;
/** a small snowball that is not enough struggles a little before it crumbles */
const STRUGGLE = 0.55;
/**
 * with less motion the things of the snow come in on their places by a soft fade, this long: well under the 260 ms after which the check of the sandbox takes the picture as standing
 */
const FADE_TIME = 0.12;
/** a live thing breathes while it stands; the eyes of a snowman blink and its arms wave */
const BREATH = 0.025;
const BLINK_EVERY = 3.3;
const BLINK_TIME = 0.14;
const WAVE = 0.32;
/** the snowflakes in the sky while a snow field is shown: how many, how large, how fast they fall, how high over the field they begin */
const FLAKES = 120;
const FLAKE_SIZE = 0.075;
const FLAKE_FALL = [0.55, 1.1] as const;
const FLAKE_HIGH = 7;
const FLAKE_ROOM = 3;
/** the glints of the snow: two on each cell, a brief flash each, rarer by day; how bright the snow glows under the moon */
const GLINTS_PER = 2;
const GLINT_SIZE = 0.075;
const SNOW_NIGHT_GLOW = 0.32;
/** the pool of moonlight on the ground under the field at night */
const MOON_POOL = 0.5;
/** the running count over the scene: how large it stands, and how much it swells as its number changes */
const TALLY_HIGH = 1.05;
const TALLY_SWELL = 0.3;

type BodyLeave = Leave | "flatten";

type Body = {
  thing: Thing;
  key: string;
  from: Vec3;
  via: readonly Vec3[];
  moveStart: number;
  moveTime: number;
  turnFrom: number;
  spinFrom: number;
  popStart: number | null;
  leave: BodyLeave | null;
  leaveStart: number;
  label: THREE.Sprite | null;
  /** its size as its change began, and when the change of its size began (a snowball that grows) */
  scaleFrom?: number;
  scaleStart?: number;
  /** it rolls, or falls, along its move */
  roll?: boolean;
  fall?: boolean;
  /** it rises out of the ground as it pops in (the grass where the snow was) */
  rise?: boolean;
  /** the moments it squashes (it lands, it is patted), and how hard */
  squashes?: readonly { at: number; depth: number }[];
  /** when it jumps in place */
  jumpStart?: number | null;
  /** when its number comes and goes */
  numFrom?: number;
  numUntil?: number;
  /** when it crumbles away */
  vanishAt?: number | null;
  /** with less motion: when it began to fade in */
  fadeFrom?: number | null;
  /** how it is turned by its rolls, kept from scene to scene */
  rolled?: THREE.Quaternion;
  /** the axis of its roll now, and the turn it had when the roll began */
  rollAxis?: THREE.Vector3;
  rollBase?: THREE.Quaternion;
};

type Pool = { mesh: THREE.InstancedMesh; bodies: Body[] };

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
const same = (a: Vec3, b: Vec3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
/** a soft round glow on a canvas, for the pool of moonlight */
function glowTexture(): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const g = canvas.getContext("2d");
  // rings of white, each a little seen, laid one over another: dense in the middle and nothing at the edge (the colour is the material's)
  if (g && typeof g.arc === "function") {
    g.fillStyle = cssOf(C.GLINT);
    const rings = 16;
    for (let k = 0; k < rings; k++) {
      g.globalAlpha = 0.12;
      g.beginPath();
      g.arc(32, 32, 32 * (1 - k / rings), 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** a number from a name, the same each time, for the glints and the blinks of a thing (no randomness in the world: world/rng.ts) */
const hashOf = (text: string): number => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
};

/** the pale face of a toy block, with a light edge above and at the left and a darker one below and at the right, and a little grain, so a cube reads as a cube in any colour */
function toyTexture(): THREE.DataTexture {
  const rng = makeRng(TOY_SEED);
  const data = new Uint8Array(TOY_TILE * TOY_TILE * 4);
  for (let y = 0; y < TOY_TILE; y++) {
    for (let x = 0; x < TOY_TILE; x++) {
      const edge = Math.min(x, y, TOY_TILE - 1 - x, TOY_TILE - 1 - y);
      let v = TOY_INNER + (rng() - 0.5) * TOY_GRAIN;
      if (edge === 0) v = x === 0 || y === TOY_TILE - 1 ? TOY_LIGHT : TOY_DARK;
      const i = (y * TOY_TILE + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.round(v);
      data[i + 3] = TOY_LIGHT;
    }
  }
  const texture = new THREE.DataTexture(data, TOY_TILE, TOY_TILE, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** the faces of ice and of fire, in the pixels of the game: one tile of each, drawn from a seed */
const ELEMENT_TILE = 16;
const ICE_SEED = 911;
const FIRE_SEED = 517;

const rgbOf = (hex: number): [number, number, number] => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const mixOf = (a: number, b: number, k: number): [number, number, number] => {
  const p = rgbOf(a);
  const q = rgbOf(b);
  return [0, 1, 2].map((i) => Math.round(p[i] + (q[i] - p[i]) * k)) as [number, number, number];
};

/** ice: light blue, paler at the top, with white streaks across it and a white edge, as a block of ice in a game of blocks */
function iceTexture(): THREE.DataTexture {
  const rng = makeRng(ICE_SEED);
  const data = new Uint8Array(ELEMENT_TILE * ELEMENT_TILE * 4);
  for (let y = 0; y < ELEMENT_TILE; y++) {
    for (let x = 0; x < ELEMENT_TILE; x++) {
      const edge = Math.min(x, y, ELEMENT_TILE - 1 - x, ELEMENT_TILE - 1 - y) === 0;
      const streak = (x + y) % 7 === 0 || (x - y + ELEMENT_TILE) % 11 === 0;
      const k = edge || streak ? 0.05 : 0.35 + (y / ELEMENT_TILE) * 0.4 + (rng() - 0.5) * 0.12;
      const [r, g, b] = mixOf(C.ICE_LIGHT, C.ICE_DEEP, Math.min(1, Math.max(0, k)));
      const i = (y * ELEMENT_TILE + x) * 4;
      data.set([r, g, b, 255], i);
    }
  }
  return pixelTexture(data, ELEMENT_TILE, ELEMENT_TILE, { srgb: true, mipmaps: true });
}

/** fire: warm orange with yellow flames rising from the foot and red at their tips, as a block of fire in a game of blocks */
function fireTexture(): THREE.DataTexture {
  const rng = makeRng(FIRE_SEED);
  const tops = Array.from({ length: ELEMENT_TILE }, () => 3 + Math.floor(rng() * 9));
  const data = new Uint8Array(ELEMENT_TILE * ELEMENT_TILE * 4);
  for (let y = 0; y < ELEMENT_TILE; y++) {
    for (let x = 0; x < ELEMENT_TILE; x++) {
      // y counts from the top of the tile; a flame of column x reaches up to its top
      const up = ELEMENT_TILE - 1 - y;
      const flame = up < tops[x];
      const tip = up === tops[x] || up === tops[x] - 1;
      const colour = flame ? (tip ? C.FIRE_DEEP : C.FIRE_HOT) : C.TONE_COLOUR.fire;
      const [r, g, b] = mixOf(colour, C.FIRE_DEEP, (rng() - 0.3) * 0.15);
      data.set([r, g, b, 255], (y * ELEMENT_TILE + x) * 4);
    }
  }
  return pixelTexture(data, ELEMENT_TILE, ELEMENT_TILE, { srgb: true, mipmaps: true });
}

/** how the fire flickers: how bright its glow is at most and how it wavers, by the world's time */
const FIRE_GLOW_MID = 0.35;
const FIRE_GLOW_WAVE = 0.18;
const fireGlow = (time: number): number => FIRE_GLOW_MID + FIRE_GLOW_WAVE * (Math.sin(time * 9.1) * 0.6 + Math.sin(time * 23.7 + 1.3) * 0.4);

/** a bar of ten cubes, each of its own tone (a bar clicked from the cubes of two numbers): the notched bar with a colour on each cube */
function cellsBar(cells: readonly Tone[]): THREE.BufferGeometry {
  const pieces: THREE.BufferGeometry[] = [];
  const paint = (g: THREE.BufferGeometry, hex: number) => {
    const colour = new THREE.Color(hex);
    const n = g.getAttribute("position").count;
    const list = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) list.set([colour.r, colour.g, colour.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(list, 3));
  };
  cells.forEach((tone, r) => {
    const g = new THREE.BoxGeometry(...NOTCH_CUBE);
    g.translate(0, r - (TEN - 1) / 2, 0);
    paint(g, C.TONE_COLOUR[tone]);
    pieces.push(g);
  });
  const core = new THREE.BoxGeometry(1 - (1 - CORE), TEN - (1 - CORE), CORE);
  paint(core, C.TONE_COLOUR[cells[0]]);
  pieces.push(core);
  const merged = mergeGeometries(pieces, false);
  pieces.forEach((g) => g.dispose());
  return merged;
}

/** a model of coloured boxes as one geometry with a colour on each corner (as the world makes its animals) */
function modelGeometry(parts: readonly Part[], scale: number): THREE.BufferGeometry {
  const pieces = parts.map(([w, h, d, x, y, z, colour, tilt = 0]) => {
    const g = new THREE.BoxGeometry(w * scale, h * scale, d * scale);
    if (tilt) g.rotateX(tilt);
    g.translate(x * scale, y * scale, z * scale);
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

/** boxes laid side by side as one geometry, with a core through them: a bar of ten (a column) or a plate of a hundred (a wall of ten by ten) */
function notched(columns: number, rows: number): THREE.BufferGeometry {
  const pieces: THREE.BufferGeometry[] = [];
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      const cell = columns > 1 ? PLATE_CELL : NOTCH_CUBE;
      const g = new THREE.BoxGeometry(...cell);
      g.translate(c - (columns - 1) / 2, r - (rows - 1) / 2, 0);
      pieces.push(g);
    }
  }
  pieces.push(new THREE.BoxGeometry(columns - (1 - CORE), rows - (1 - CORE), CORE));
  const merged = mergeGeometries(pieces, false);
  pieces.forEach((g) => g.dispose());
  return merged;
}

export function createExampleStage(): ExampleStage {
  const group = new THREE.Group();
  const shapes = new THREE.Group();
  const signs = new THREE.Group();
  // named, so a check in the browser finds what is shown and its numbers (scripts/browser/sandbox-example.mjs)
  shapes.name = "example-shapes";
  signs.name = "example-signs";
  group.add(shapes, signs);
  const debris = createDebris();
  group.add(debris.object);
  const toy = toyTexture();
  const ice = iceTexture();
  const fireMap = fireTexture();
  /** the material of the fire, once there is one: its glow flickers with the world's time */
  let fire: THREE.MeshLambertMaterial | null = null;
  // the bed of sand: the sand of the world's sandbox, one grain pattern to a block
  const sand = textureOf("sand");
  sand.wrapS = THREE.RepeatWrapping;
  sand.wrapT = THREE.RepeatWrapping;
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1, PLATFORM_HIGH, 1), new THREE.MeshLambertMaterial({ map: sand }));
  bed.visible = false;
  bed.raycast = () => {};
  group.add(bed);
  // the words on the ground over the columns: one sprite each, drawn on a canvas once for each word
  const words = new THREE.Group();
  words.name = "example-words";
  group.add(words);
  bed.name = "example-bed";
  const wordTextures = new Map<string, THREE.Texture>();
  const wordTexture = (text: string): THREE.Texture => {
    let t = wordTextures.get(text);
    if (t) return t;
    const canvas = document.createElement("canvas");
    // as wide as the word and its light edge: a long word ("in a row: 10") was cut at the edges of a canvas of a fixed width (the owner, 23.12.2026)
    const font = `bold ${WORD_FONT}px sans-serif`;
    const probe = document.createElement("canvas").getContext("2d");
    if (probe) probe.font = font;
    const wide = probe ? Math.ceil(probe.measureText(text).width + 2 * WORD_LINE + 16) : WORD_CANVAS[0];
    canvas.width = Math.max(WORD_CANVAS[0], wide);
    canvas.height = WORD_CANVAS[1];
    const g = canvas.getContext("2d");
    if (g) {
      g.font = font;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      g.lineWidth = WORD_LINE;
      g.strokeStyle = cssOf(C.NUMBER_FACE);
      g.strokeText(text, canvas.width / 2, WORD_CANVAS[1] / 2);
      g.fillStyle = cssOf(C.NUMBER_INK);
      g.fillText(text, canvas.width / 2, WORD_CANVAS[1] / 2);
    }
    t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    wordTextures.set(text, t);
    return t;
  };
  const geometries = new Map<string, THREE.BufferGeometry>();
  const materials = new Map<string, THREE.Material>();
  const signTextures = new Map<string, THREE.Texture>();
  const dummy = new THREE.Object3D();
  let listener: ExampleListener = {};
  let bodies: Body[] = [];
  let pools: Pool[] = [];
  let events: { at: number; run: () => void }[] = [];
  let now = 0;
  let settledAt = 0;
  let settledSent = true;
  let dirty = false;
  /** less motion now, and the night now (0 by day to 1 by night), as the world's last frame told */
  let stillNow = false;
  let nightNow = 0;
  /** the material of the snow, which glows a little under the moon */
  let snowMaterial: THREE.MeshLambertMaterial | null = null;
  /** with less motion: when the things of the snow began to fade in, and the materials they fade in with */
  let fadeT0: number | null = null;
  /** the seconds that went by, also while the world's clock stands (less motion stops the clock, and the fade in still goes on by the seconds of the frames) */
  let fadeNow = 0;
  const fadeMaterials = new Set<THREE.Material>();

  // the snowflakes in the sky while a snow field is shown: small white blocks that fall slowly and sway, each from its own place and speed
  const flakeRng = makeRng(4417);
  const flakeSeeds = Array.from({ length: FLAKES }, () => ({ x: flakeRng(), z: flakeRng(), phase: flakeRng(), fall: FLAKE_FALL[0] + flakeRng() * (FLAKE_FALL[1] - FLAKE_FALL[0]), sway: flakeRng() * Math.PI * 2 }));
  const flakeGeometry = new THREE.BoxGeometry(FLAKE_SIZE, FLAKE_SIZE, FLAKE_SIZE);
  const flakeMaterial = new THREE.MeshBasicMaterial({ color: C.FLAKE, transparent: true, opacity: 0.9 });
  const flakes = new THREE.InstancedMesh(flakeGeometry, flakeMaterial, FLAKES);
  flakes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flakes.name = "example-sky";
  flakes.count = 0;
  flakes.raycast = () => {};
  group.add(flakes);
  /** the ground the snow falls over: the box of the field, with room */
  let skyBox: { x: [number, number]; z: [number, number]; top: number } | null = null;

  // the glints of the snow: tiny bright blocks on the cells that flash now and then, more often and brighter by night
  const glintGeometry = new THREE.BoxGeometry(GLINT_SIZE, GLINT_SIZE * 0.4, GLINT_SIZE);
  const glintMaterial = new THREE.MeshBasicMaterial({ color: C.GLINT });
  const glintCap = 160;
  const glints = new THREE.InstancedMesh(glintGeometry, glintMaterial, glintCap);
  glints.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  glints.name = "example-glints";
  glints.count = 0;
  glints.raycast = () => {};
  group.add(glints);

  // the pool of moonlight under the field at night: a soft round glow on the ground, cold blue, added to what is under it
  const glowMap = glowTexture();
  const moonPool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowMap, color: C.MOON_LIGHT, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  moonPool.rotation.x = -Math.PI / 2;
  moonPool.visible = false;
  moonPool.raycast = () => {};
  moonPool.name = "example-moon";
  group.add(moonPool);

  // the running count over the scene: one word, its text changing at its seconds
  let tally: { at: Vec3; marks: { at: number; text: string }[]; shown: string; changed: number } | null = null;
  /** the count as the scene gave it, so the scene shown again at once (less motion) keeps it */
  let lastTally: Tally | null = null;
  let tallySprite: THREE.Sprite | null = null;
  const matrix = new THREE.Matrix4();
  const squashM = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const vec = new THREE.Vector3();
  const one = new THREE.Vector3();
  const white = new THREE.Color(1, 1, 1);
  const tint = new THREE.Color();
  const grassTint = new THREE.Color(C.GRASS);

  const geometryOf = (look: Look, tone: Tone, cells?: readonly Tone[]): THREE.BufferGeometry => {
    const parts = modelParts(look, tone);
    const key = cells ? `cells:${cells.join(",")}` : parts ? `${look}:${tone}` : look;
    let g = geometries.get(key);
    if (g) return g;
    if (cells) g = cellsBar(cells);
    else if (parts) {
      // a model stands on its feet at 0: it is lowered by half its height, so its place is its middle, as a cube's is
      g = modelGeometry(parts, modelScale(look));
      // a snowball's parts stand from 0 to 1 round its middle at 0.5; the others stand on their feet at 0
      g.translate(0, look === "snowball" ? -0.5 : -sizeOf({ look })[1] / 2, 0);
    }
    else if (look === "ten") g = notched(1, TEN);
    else if (look === "hundred") g = notched(TEN, TEN);
    else if (look === "cube" || look === "ghost") g = new THREE.BoxGeometry(CUBE, CUBE, CUBE);
    else if (look === "plank") g = new THREE.BoxGeometry(1, 1, 1);
    else g = new THREE.BoxGeometry(...sizeOf({ look }));
    geometries.set(key, g);
    return g;
  };

  const materialOf = (look: Look, tone: Tone, cells?: readonly Tone[]): THREE.Material => {
    const model = modelParts(look, tone) !== null;
    // a bar or a cube in the tone of a ghost is the outline of what is taken: seen through, as a ghost cube is
    const seeThrough = look === "ghost" || tone === "ghost";
    const element = !seeThrough && (tone === "ice" || tone === "fire") ? tone : null;
    // the snow has a material of its own, which glows a little under the moon
    const snowy = model && SNOW_LOOKS.has(look);
    const key = cells ? "cells" : snowy ? "snow" : model ? "model" : element ?? `${seeThrough ? "ghost" : "toy"}:${tone}`;
    let m = materials.get(key);
    if (m) return m;
    if (snowy) {
      snowMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(C.SNOW_GLOW), emissiveIntensity: SNOW_NIGHT_GLOW * nightNow });
      m = snowMaterial;
    } else if (cells) m = new THREE.MeshLambertMaterial({ map: toy, vertexColors: true });
    else if (element === "ice") m = new THREE.MeshLambertMaterial({ map: ice, transparent: true, opacity: C.ICE_OPACITY });
    else if (element === "fire") {
      fire = new THREE.MeshLambertMaterial({ map: fireMap, emissive: new THREE.Color(C.FIRE_GLOW), emissiveIntensity: FIRE_GLOW_MID });
      m = fire;
    } else if (model) m = new THREE.MeshLambertMaterial({ vertexColors: true });
    else if (seeThrough) m = new THREE.MeshLambertMaterial({ color: C.TONE_COLOUR[tone], transparent: true, opacity: C.GHOST_OPACITY, depthWrite: false });
    else if (tone === "wood" || tone === "earth") m = new THREE.MeshLambertMaterial({ map: textureOf(tone === "wood" ? "planks" : "earth") });
    else m = new THREE.MeshLambertMaterial({ map: toy, color: C.TONE_COLOUR[tone] });
    materials.set(key, m);
    return m;
  };

  /** the same material, seen through: what fades in with less motion (one for each material, kept) */
  const fadeOf = (base: THREE.Material): THREE.Material => {
    const key = `fade:${base.uuid}`;
    let m = materials.get(key);
    if (!m) {
      m = base.clone();
      m.transparent = true;
      materials.set(key, m);
    }
    fadeMaterials.add(m);
    return m;
  };

  const signTexture = (n: number, answer: boolean): THREE.Texture => {
    const key = `${n}:${answer ? 1 : 0}`;
    let t = signTextures.get(key);
    if (t) return t;
    const canvas = document.createElement("canvas");
    canvas.width = SIGN_CANVAS;
    canvas.height = SIGN_CANVAS;
    const g = canvas.getContext("2d");
    if (g) {
      const mid = SIGN_CANVAS / 2;
      g.fillStyle = cssOf(answer ? C.NUMBER_ANSWER : C.NUMBER_FACE);
      g.strokeStyle = cssOf(C.NUMBER_INK);
      g.lineWidth = SIGN_LINE;
      g.beginPath();
      g.arc(mid, mid, SIGN_RADIUS, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = cssOf(C.NUMBER_INK);
      g.font = `bold ${String(n).length > 2 ? SIGN_FONT_SMALL : SIGN_FONT}px sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(n), mid, mid + SIGN_DROP);
    }
    t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    signTextures.set(key, t);
    return t;
  };

  /**
   * where a body is now, how it is turned and how large it is; `height` and `width` are its squash and stretch (1 as it is), and `rolled` the turn its rolls gave it. `size` is
   * its own size as it grows (a snowball), apart from `scale`, which is how far it has popped in or gone
   */
  const poseOf = (b: Body): { at: Vec3; turn: number; spin: number; scale: number; size: number; height: number; width: number; rolled: THREE.Quaternion | null } => {
    const t = b.thing;
    const p = b.moveTime > 0 ? (now - b.moveStart) / b.moveTime : 1;
    let at: Vec3;
    let rolled: THREE.Quaternion | null = b.rolled ?? null;
    if (b.roll && b.moveTime > 0 && p > 0 && p < 1) {
      const way = rollAt([b.from, ...b.via, t.at], p);
      at = way.at;
      // it turns about the axis across its way by how far it has gone over how large it is
      const radius = Math.max(0.1, ((t.scale ?? 1) * sizeOf({ look: t.look })[1]) / 2);
      if (b.rollAxis && b.rollBase) rolled = quat.setFromAxisAngle(b.rollAxis, way.along / radius).clone().multiply(b.rollBase);
    } else if (b.fall && b.moveTime > 0 && p > 0 && p < 1) at = fallAt(b.from, t.at, p);
    else at = p >= 1 ? t.at : p <= 0 ? b.from : pointOnWay(b.from, b.via, t.at, p, b.via.length > 0 || t.hop === true);
    const k = ease(p);
    const turn = b.turnFrom + ((t.turn ?? 0) - b.turnFrom) * k;
    let spin = b.spinFrom + ((t.spin ?? 0) - b.spinFrom) * k;
    // the arms of a snowman wave once it stands (not with less motion)
    if (t.look === "arms" && !stillNow && b.leave === null && (b.popStart === null || now >= b.popStart + POP_TIME)) spin += Math.sin(now * 5 + hashOf(t.id) * 6.28) * WAVE;
    let scale = b.popStart === null ? 1 : b.fall || b.rise ? (now >= b.popStart ? 1 : 0) : popScale(now - b.popStart);
    let height = 1;
    let width = 1;
    // its own size: along a roll by the points it came to, else growing springily to its new size
    const goal = t.scale ?? 1;
    let size = goal;
    if (t.scales && b.moveTime > 0) {
      size = now <= b.moveStart ? t.scales[0] : growAt(t.scales, b.moveTime, now - b.moveStart);
      // the points of a roll stand as high as the snowball is round when it comes to them; between them it springs to its new size, and its bottom stays on the snow
      const legs = t.scales.length - 1;
      if (b.roll && legs > 0 && p > 0 && p < 1) {
        const k = p * legs;
        const leg = Math.min(legs - 1, Math.floor(k));
        const even = t.scales[leg] + (t.scales[leg + 1] - t.scales[leg]) * (k - leg);
        at = [at[0], at[1] + ((size - even) * sizeOf({ look: t.look })[1]) / 2, at[2]];
      }
    }
    else if (b.scaleFrom !== undefined && b.scaleStart !== undefined && b.scaleFrom !== goal) size = now <= b.scaleStart ? b.scaleFrom : b.scaleFrom + (goal - b.scaleFrom) * popScale(now - b.scaleStart);
    if (b.rise && b.popStart !== null && now >= b.popStart) height *= popScale(now - b.popStart);
    // squash and stretch: the last squash that has come, a jump, the breath of a live thing that stands
    if (b.squashes?.length) {
      let last: { at: number; depth: number } | null = null;
      for (const s of b.squashes) if (s.at <= now && (!last || s.at > last.at)) last = s;
      if (last) height *= squashAt(now - last.at, last.depth);
    }
    if (b.jumpStart !== undefined && b.jumpStart !== null && t.jump) {
      const j = jumpAt(now - b.jumpStart, t.jump);
      at = [at[0], at[1] + j.lift, at[2]];
      height *= j.height;
    }
    if (t.springy && !stillNow && b.leave === null) height *= 1 + BREATH * Math.sin(now * 2.3 + hashOf(t.id) * 6.28);
    if (b.vanishAt !== undefined && b.vanishAt !== null) {
      // a small snowball that is not enough wobbles, as if it tried, and crumbles
      const left = b.vanishAt - now;
      if (left <= 0) scale = 0;
      else if (left < STRUGGLE) height *= 1 + 0.12 * Math.sin((STRUGGLE - left) * 38);
    }
    if (t.look === "eyes" && !stillNow) {
      const phase = (now + hashOf(t.id) * BLINK_EVERY) % BLINK_EVERY;
      if (phase < BLINK_TIME) height *= 0.15;
    }
    if (b.leave !== null) {
      const gone = now - b.leaveStart;
      if (gone >= 0) {
        if (b.leave === "burst" || b.leave === "crumble" || b.leave === "steam") scale = 0;
        else if (b.leave === "flatten") {
          // pressed into the ground, a little wider, as the grass rises in its place
          const q = Math.min(1, gone / FLATTEN_TIME);
          height *= Math.max(0.04, 1 - q);
          width *= 1 + 0.1 * q;
          if (q >= 1) scale = 0;
        } else if (b.leave === "walk") {
          const q = Math.min(1, gone / WALK_TIME);
          at = pointOnWay(t.at, [], [t.at[0] + WALK_AWAY, t.at[1], t.at[2]], q);
          scale = q > 1 - FROM_WAIT / 2 ? Math.max(0, (1 - q) / (FROM_WAIT / 2)) : 1;
        } else scale = Math.max(0, 1 - gone / (b.leave === "merge" ? MERGE_TIME : SHRINK_TIME));
      }
    }
    width *= height === 1 ? 1 : widthFor(height);
    return { at, turn, spin, scale, size, height, width, rolled };
  };

  /** whether a snow field is shown: the sky snows over it, its snow twinkles, and at night the moon lights it */
  const wintry = (): boolean => bodies.some((b) => b.leave === null && WINTER_LOOKS.has(b.thing.look));

  /** the snowflakes, the glints of the snow, the pool of moonlight and the running count, as they are now */
  const writeWinter = () => {
    const winter = wintry() && skyBox !== null;
    // the flakes: only while the field is shown, and not with less motion (nothing drifts then)
    let n = 0;
    if (winter && skyBox && !stillNow) {
      const [x0, x1] = skyBox.x;
      const [z0, z1] = skyBox.z;
      const high = skyBox.top + FLAKE_HIGH - GROUND;
      for (const f of flakeSeeds) {
        const fallen = (now * f.fall + f.phase * high) % high;
        const y = skyBox.top + FLAKE_HIGH - fallen;
        const x = x0 + f.x * (x1 - x0) + Math.sin(now * 0.8 + f.sway) * 0.35;
        const z = z0 + f.z * (z1 - z0) + Math.cos(now * 0.6 + f.sway) * 0.25;
        // a flake melts away as it comes to the ground
        const s = Math.min(1, (y - GROUND) / 0.6);
        dummy.position.set(x, y, z);
        dummy.rotation.set(now * f.fall, now * 0.7 + f.sway, 0);
        dummy.scale.setScalar(Math.max(GONE, s));
        dummy.updateMatrix();
        flakes.setMatrixAt(n++, dummy.matrix);
      }
    }
    flakes.count = n;
    flakes.instanceMatrix.needsUpdate = true;
    flakes.boundingSphere = null;
    // the glints: two on the top of each cell of snow that stands, each a brief flash; by night more often and brighter; with less motion a still sparkle by night only
    let g = 0;
    if (winter) {
      glintMaterial.color.setHex(nightNow > 0.5 ? C.GLINT_NIGHT : C.GLINT);
      for (const b of bodies) {
        if (b.thing.look !== "snow" || b.leave !== null || g + GLINTS_PER > glintCap) continue;
        const pose = poseOf(b);
        if (pose.scale <= GONE) continue;
        const top = pose.at[1] + (sizeOf(b.thing)[1] * pose.height) / 2 + 0.01;
        const seed = hashOf(b.thing.id);
        for (let k = 0; k < GLINTS_PER; k++) {
          const a = seed * 6.28 + k * 2.4;
          const ox = Math.cos(a) * 0.3;
          const oz = Math.sin(a * 1.7) * 0.3;
          const rate = 1.1 + ((seed * 7 + k) % 1) * 1.4;
          const flash = stillNow ? (nightNow > 0.5 && k === 0 ? 0.8 : 0) : Math.pow(Math.max(0, Math.sin(now * rate + seed * 40 + k * 3)), nightNow > 0.5 ? 6 : 14);
          const s = flash * (0.5 + 0.7 * nightNow) * pose.scale;
          if (s < 0.05) continue;
          dummy.position.set(pose.at[0] + ox, top, pose.at[2] + oz);
          dummy.rotation.set(0, a, 0);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          glints.setMatrixAt(g++, dummy.matrix);
        }
      }
    }
    glints.count = g;
    glints.instanceMatrix.needsUpdate = true;
    glints.boundingSphere = null;
    // the snow glows a little under the moon, and a pool of cold light lies under the field
    if (snowMaterial) snowMaterial.emissiveIntensity = SNOW_NIGHT_GLOW * nightNow;
    moonPool.visible = winter && nightNow > 0.02;
    if (moonPool.visible && skyBox) {
      const w = skyBox.x[1] - skyBox.x[0];
      const d = skyBox.z[1] - skyBox.z[0];
      moonPool.position.set((skyBox.x[0] + skyBox.x[1]) / 2, GROUND + 0.02, (skyBox.z[0] + skyBox.z[1]) / 2);
      moonPool.scale.set(w * 1.1, d * 1.3, 1);
      (moonPool.material as THREE.MeshBasicMaterial).opacity = MOON_POOL * nightNow;
    }
    // the running count: the text of the last mark that has come, swelling a little as it changes
    if (tally && tallySprite) {
      let text = "";
      for (const m of tally.marks) if (m.at <= now) text = m.text;
      if (text !== tally.shown) {
        tally.shown = text;
        tally.changed = now;
        if (text !== "") {
          tallySprite.material.map = wordTexture(text);
          tallySprite.material.needsUpdate = true;
        }
        tallySprite.userData.text = text;
      }
      const map = tallySprite.material.map;
      const canvasWide = (map?.image as HTMLCanvasElement | undefined)?.width ?? WORD_CANVAS[0];
      const swell = stillNow ? 1 : 1 + TALLY_SWELL * Math.max(0, 1 - (now - tally.changed) / 0.3) * Math.sin(Math.min(1, (now - tally.changed) / 0.3) * Math.PI);
      tallySprite.scale.set(((TALLY_HIGH * canvasWide) / WORD_CANVAS[1]) * swell, TALLY_HIGH * swell, 1);
      tallySprite.visible = text !== "";
    }
  };

  /** how much of its look's size a body is drawn at, along each axis: a plank and a cell of snow by their own size, the rest as they are */
  const stretchOf = (thing: Thing): Vec3 => {
    if (thing.look === "plank") return sizeOf(thing);
    if (thing.look === "snow" && thing.size) return [thing.size[0] / SNOW_SIZE[0], thing.size[1] / SNOW_SIZE[1], thing.size[2] / SNOW_SIZE[2]];
    return [1, 1, 1];
  };

  const write = () => {
    for (const pool of pools) {
      const tinted = pool.mesh.instanceColor !== null;
      pool.bodies.forEach((b, i) => {
        const { at, turn, spin, scale, size, height, width, rolled } = poseOf(b);
        const stretch = stretchOf(b.thing);
        const s = Math.max(scale, GONE) * size;
        // the thing turned, then squashed along the world's up (a rolling snowball squashes down, whichever way it is turned), standing on its foot: its foot keeps its place
        const look = sizeOf({ look: b.thing.look, size: b.thing.size })[1] * s;
        const drop = ((1 - height) * look) / 2;
        euler.set(0, turn, spin, "YXZ");
        quat.setFromEuler(euler);
        if (rolled) quat.premultiply(rolled);
        matrix.compose(one.set(0, 0, 0), quat, vec.set(stretch[0] * s, stretch[1] * s, stretch[2] * s));
        squashM.makeScale(width, height, width);
        squashM.setPosition(at[0], at[1] - drop, at[2]);
        matrix.premultiply(squashM);
        pool.mesh.setMatrixAt(i, matrix);
        if (tinted) {
          // a cell of snow pressed down turns to the colour of the grass that comes
          const k = b.leave === "flatten" ? Math.min(1, Math.max(0, (now - b.leaveStart) / FLATTEN_TIME)) : 0;
          pool.mesh.setColorAt(i, tint.copy(white).lerp(grassTint, k));
        }
        if (b.label) {
          const own = sizeOf({ look: b.thing.look, size: b.thing.size });
          const k = Math.max(scale, 0) * size;
          const half = ((own[1] * Math.abs(Math.cos(spin)) + own[0] * Math.abs(Math.sin(spin))) / 2) * height;
          // a cube's sign on its front face (scene.ts labelPoint), so in a tower each number is on its own cube; the others over the top
          if (onFace(b.thing.look)) b.label.position.set(at[0], at[1], at[2] + (own[2] / 2) * k + FACE_OUT);
          else if (onTopCell(b.thing) && Math.abs(spin) < 1e-3) b.label.position.set(at[0], at[1] + (own[1] / 2 - 0.5) * k, at[2] + (own[2] / 2) * k + FACE_OUT);
          else b.label.position.set(at[0], at[1] - drop + half * k + SIGN_LIFT, at[2]);
          const from = b.numFrom ?? -Infinity;
          const seen = scale > GONE && (b.popStart === null || now >= b.popStart) && now >= from && now < (b.numUntil ?? Infinity);
          b.label.visible = seen;
          // a number that comes later pops in springily
          const pop = Number.isFinite(from) ? popScale(now - from) : 1;
          b.label.scale.setScalar(SIGN_SIZE * Math.min(1, Math.max(scale, 0)) * pop * ((b.label.userData.grow as number | undefined) ?? 1));
        }
      });
      pool.mesh.instanceMatrix.needsUpdate = true;
      if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
      pool.mesh.boundingSphere = null;
    }
    writeWinter();
  };

  const clearPools = () => {
    for (const pool of pools) {
      shapes.remove(pool.mesh);
      pool.mesh.dispose();
    }
    pools = [];
    signs.children.forEach((s) => (s as THREE.Sprite).material.dispose());
    signs.clear();
  };

  /** the pools of instances made again for the bodies there are: one for each look and colour */
  const pool = () => {
    clearPools();
    const byKey = new Map<string, Body[]>();
    for (const b of bodies) {
      // a thing that fades in (less motion) is drawn with a material seen through, apart from the others of its look until it has come
      const fading = b.fadeFrom !== undefined && b.fadeFrom !== null && now - b.fadeFrom < FADE_TIME;
      const key = fading ? `${b.key}:fade` : b.key;
      const list = byKey.get(key) ?? [];
      list.push(b);
      byKey.set(key, list);
      b.label = null;
      // a cell pressed into the ground leaves its number to what took it
      if (b.thing.num !== undefined && b.leave !== "flatten") {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTexture(b.thing.num, b.thing.answer === true && b.thing.look !== "tile"), depthTest: false, transparent: true, fog: false }));
        sprite.renderOrder = SIGN_ORDER;
        sprite.onBeforeRender = growSign;
        sprite.visible = false;
        signs.add(sprite);
        b.label = sprite;
      }
    }
    for (const [key, list] of byKey) {
      const { look, tone, cells } = list[0].thing;
      const base = materialOf(look, tone, cells);
      const mesh = new THREE.InstancedMesh(geometryOf(look, tone, cells), key.endsWith(":fade") ? fadeOf(base) : base, list.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // a cell of snow takes the colour of the grass as it is pressed down: its batch has a colour for each cell
      if (look === "snow") for (let i = 0; i < list.length; i++) mesh.setColorAt(i, white);
      mesh.raycast = () => {};
      // a ghost is drawn after the solid things, so they are seen through it
      if (look === "ghost" || tone === "ghost") mesh.renderOrder = 1;
      shapes.add(mesh);
      pools.push({ mesh, bodies: list });
    }
  };

  const later = (at: number, run: () => void) => events.push({ at, run });
  const cue = (at: number, name: Cue, rate?: number) => later(at, () => listener.cue?.(name, rate));

  /** the running count of a scene, its marks from the start of the step; with no count, none is shown */
  const setTally = (given: Tally | null | undefined, t0: number, instant = false) => {
    if (tallySprite) {
      words.remove(tallySprite);
      tallySprite.material.dispose();
      tallySprite = null;
    }
    tally = null;
    if (!given || given.marks.length === 0) return;
    // a scene stood at once (less motion, the answer at once) shows its count as it ends
    tally = { at: given.at, marks: given.marks.map((m) => ({ at: instant ? t0 : t0 + m.t, text: m.text })), shown: "", changed: instant ? -Infinity : t0 };
    tallySprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: wordTexture(given.marks[given.marks.length - 1].text), transparent: true, fog: false }));
    tallySprite.renderOrder = SIGN_ORDER;
    tallySprite.name = "example-tally";
    tallySprite.userData.tally = true;
    tallySprite.position.set(...given.at);
    words.add(tallySprite);
  };

  /** the ground the snow falls over: the things of a snow field, with room round them; null when there is none */
  const setSky = (things: readonly Thing[]) => {
    const winter = things.filter((t) => WINTER_LOOKS.has(t.look));
    if (winter.length === 0) {
      skyBox = null;
      return;
    }
    const xs = winter.map((t) => t.at[0]);
    const zs = winter.map((t) => t.at[2]);
    skyBox = { x: [Math.min(...xs) - FLAKE_ROOM, Math.max(...xs) + FLAKE_ROOM], z: [Math.min(...zs) - FLAKE_ROOM / 2, Math.max(...zs) + FLAKE_ROOM / 2], top: Math.max(...winter.map((t) => t.at[1])) };
  };

  /** the moments a thing asks for in a timed step: its sounds and its puffs of dust and sparkles, from the start of the step */
  const beatsOf = (t: Thing, t0: number): number => {
    let end = t0;
    for (const beat of t.beats ?? []) {
      const at = t0 + beat.t;
      end = Math.max(end, at);
      if (beat.sound) cue(at, beat.sound, beat.rate);
      const dust = beat.dust;
      if (dust) later(at, () => debris.snow(dust, beat.much ?? 1));
      const sparkle = beat.sparkle;
      if (sparkle) later(at, () => debris.sparkle(sparkle));
    }
    return end;
  };

  /** the axis a thing rolls about on its way from one point to another: across the way, on the ground */
  const axisOf = (from: Vec3, to: Vec3): THREE.Vector3 => {
    const v = new THREE.Vector3(to[2] - from[2], 0, -(to[0] - from[0]));
    return v.lengthSq() > 1e-9 ? v.normalize() : new THREE.Vector3(1, 0, 0);
  };

  /** the number of a thing: when it comes and goes in the step (from its start), and when the thing crumbles away */
  const marksOf = (t: Thing, t0: number) => ({
    numFrom: t.numDelay !== undefined ? t0 + t.numDelay : undefined,
    numUntil: t.numUntil !== undefined ? t0 + t.numUntil : undefined,
    vanishAt: t.vanish !== undefined ? t0 + t.vanish : null,
  });

  /**
   * a thing of a timed step that was in the scene before: it moves, rolls or falls from `delay` for `dur`, grows as it goes, jumps, or turns into its new look (the old one pressed
   * into the ground while the new rises in its place). the answer is when it is done
   */
  const timedStay = (t: Thing, b: Body, pose: ReturnType<typeof poseOf>, t0: number, next: Body[], keyOf: (t: Thing) => string): number => {
    const start = t0 + (t.delay ?? 0);
    if (b.thing.look !== t.look) {
      b.leave = "flatten";
      b.leaveStart = start;
      b.moveTime = 0;
      next.push(b);
      next.push({ thing: t, key: keyOf(t), from: t.at, via: [], moveStart: start, moveTime: 0, turnFrom: t.turn ?? 0, spinFrom: t.spin ?? 0, popStart: start, rise: true, leave: null, leaveStart: 0, label: null, ...marksOf(t, t0) });
      return start + Math.max(FLATTEN_TIME, POP_TIME);
    }
    const moves = !same(b.thing.at, t.at) || (t.via?.length ?? 0) > 0;
    const time = moves ? (t.dur ?? MOVE_TIME) : 0;
    const roll = moves && t.roll === true;
    const landing = t.springy && moves && (roll || t.fall || t.hop) ? [{ at: start + time, depth: LAND_DEPTH }] : [];
    const rolled = b.rolled ?? new THREE.Quaternion();
    next.push({
      ...b,
      thing: t,
      key: keyOf(t),
      from: pose.at,
      via: t.via ?? [],
      moveStart: start,
      moveTime: time,
      turnFrom: pose.turn,
      spinFrom: pose.spin,
      popStart: b.popStart !== null && now - b.popStart < POP_TIME ? b.popStart : null,
      leave: null,
      leaveStart: 0,
      label: null,
      scaleFrom: pose.size,
      scaleStart: start,
      roll,
      fall: moves && t.fall === true,
      rise: false,
      squashes: [...(b.squashes ?? []).filter((s) => s.at > now - SQUASH_TIME), ...landing],
      jumpStart: t.jump ? (t.jumpAt !== undefined ? t0 + t.jumpAt : start) : null,
      rolled,
      rollAxis: roll ? axisOf(pose.at, t.at) : undefined,
      rollBase: roll ? rolled.clone() : undefined,
      ...marksOf(t, t0),
    });
    // a roll leaves the thing turned as it ended: kept for the next scene
    if (roll) later(start + time, () => {
      const body = bodies.find((o) => o.thing === t);
      if (body?.rollAxis && body.rollBase) {
        const radius = Math.max(0.1, ((t.scale ?? 1) * sizeOf({ look: t.look })[1]) / 2);
        const way = rollAt([body.from, ...body.via, t.at], 1);
        body.rolled = new THREE.Quaternion().setFromAxisAngle(body.rollAxis, way.along / radius).multiply(body.rollBase);
        body.roll = false;
      }
    });
    let end = start + time + (landing.length ? SQUASH_TIME : 0);
    if (t.jump) end = Math.max(end, (t.jumpAt !== undefined ? t0 + t.jumpAt : start) + JUMP_TIME);
    if (t.vanish !== undefined) end = Math.max(end, t0 + t.vanish);
    if (t.numDelay !== undefined) end = Math.max(end, t0 + t.numDelay + POP_TIME);
    return end;
  };

  /** a new thing of a timed step: it pops in at `delay` (patted, if it is a snowball being made), or falls from the sky, then goes to its place as told. the answer is when it is done */
  const timedFresh = (t: Thing, t0: number, next: Body[], keyOf: (t: Thing) => string): number => {
    const start = t0 + (t.delay ?? 0);
    const from = t.from ?? t.at;
    const goes = !same(from, t.at) || (t.via?.length ?? 0) > 0;
    const moveStart = t.fall ? start : start + goesAfter(t.pats);
    const time = goes ? (t.dur ?? MOVE_TIME) : 0;
    const roll = goes && t.roll === true;
    const pats = Array.from({ length: t.pats ?? 0 }, (_, k) => ({ at: start + PAT_FIRST + k * PAT_GAP, depth: PAT_DEPTH }));
    const landing = t.springy && goes && (roll || t.fall || t.hop) ? [{ at: moveStart + time, depth: LAND_DEPTH }] : [];
    const rolled = new THREE.Quaternion();
    next.push({
      thing: t,
      key: keyOf(t),
      from,
      via: t.via ?? [],
      moveStart,
      moveTime: time,
      turnFrom: t.turn ?? 0,
      spinFrom: t.spin ?? 0,
      popStart: start,
      leave: null,
      leaveStart: 0,
      label: null,
      roll,
      fall: t.fall === true,
      squashes: [...pats, ...landing],
      jumpStart: t.jump ? (t.jumpAt !== undefined ? t0 + t.jumpAt : start) : null,
      rolled,
      rollAxis: roll ? axisOf(from, t.at) : undefined,
      rollBase: roll ? rolled.clone() : undefined,
      ...marksOf(t, t0),
    });
    let end = Math.max(start + POP_TIME, moveStart + time + (landing.length || pats.length ? SQUASH_TIME : 0));
    if (t.vanish !== undefined) end = Math.max(end, t0 + t.vanish);
    if (t.numDelay !== undefined) end = Math.max(end, t0 + t.numDelay + POP_TIME);
    return end;
  };

  const show = (things: readonly Thing[], leave: Leave, instant: boolean, given: Tally | null = null) => {
    const t0 = now;
    events = [];
    const before = new Map(bodies.filter((b) => b.leave === null).map((b) => [b.thing.id, b]));
    const keyOf = (t: Thing) => `${t.look}:${t.tone}${t.cells ? `:${t.cells.join(",")}` : ""}`;
    const next: Body[] = [];
    // a thing is the same thing by its name: when its colour or its look changes, it changes in its place
    const names = new Set(things.map((t) => t.id));
    const going = [...before.values()].filter((b) => !names.has(b.thing.id));
    lastTally = given;
    setTally(given, t0, instant);
    setSky(things);
    if (instant) {
      // the things of the snow that were not there come in by a soft fade on their places (less motion: nothing flies or shakes, .local/sandbox/food-snow-ways.md, section 0)
      const fade = things.some((t) => WINTER_LOOKS.has(t.look) && !before.has(t.id));
      fadeT0 = fade ? fadeNow : null;
      bodies = things.map((t) => {
        const was = before.get(t.id);
        const comes = WINTER_LOOKS.has(t.look) && (!was || was.thing.look !== t.look);
        return {
          thing: t,
          key: keyOf(t),
          from: t.at,
          via: [],
          moveStart: t0,
          moveTime: 0,
          turnFrom: t.turn ?? 0,
          spinFrom: t.spin ?? 0,
          popStart: null,
          leave: null,
          leaveStart: 0,
          label: null,
          rolled: was?.rolled,
          // a number that goes in the step is gone, a thing that crumbles in it is gone
          numUntil: t.numUntil !== undefined ? t0 : undefined,
          vanishAt: t.vanish !== undefined ? t0 : null,
          fadeFrom: comes && fade ? t0 : null,
        };
      });
      pool();
      write();
      settledAt = t0;
      settledSent = false;
      dirty = true;
      return;
    }
    fadeT0 = null;
    let timedEnd = t0;
    // what leaves goes first: a burst one after another, the rest together
    // steam: the two things of a pair (the same order) go together, the pairs one after another
    const pairs = [...new Set(going.map((b) => b.thing.order ?? 0))].sort((p, q) => p - q);
    const burstGap = clamp(BURST_SPAN / Math.max(1, leave === "steam" ? pairs.length : going.length), BURST_GAP);
    const leaveTime = leave === "merge" ? MERGE_TIME : leave === "shrink" ? SHRINK_TIME : leave === "walk" ? WALK_TIME : 0;
    going
      .sort((a, b) => (a.thing.order ?? 0) - (b.thing.order ?? 0))
      .forEach((b, i) => {
        b.leave = leave;
        const pair = pairs.indexOf(b.thing.order ?? 0);
        b.leaveStart = t0 + (leave === "burst" ? i * burstGap : leave === "steam" ? pair * burstGap : 0);
        b.moveTime = 0;
        if (leave === "steam") {
          const at = b.thing.at;
          later(b.leaveStart, () => debris.steam(at));
          if (going.findIndex((o) => (o.thing.order ?? 0) === (b.thing.order ?? 0)) === i) cue(b.leaveStart, "steam");
        }
        if (leave === "burst" || leave === "crumble") {
          const at = b.thing.at;
          const colour = C.TONE_COLOUR[b.thing.tone];
          later(b.leaveStart, () => {
            // a bar or a plate bursts all along its length
            const half = (sizeOf(b.thing)[1] - 1) / 2;
            for (let k = -half; k <= half; k += half > 0 ? Math.max(1, half / 2) : 1) debris.burst([at[0], at[1] + k * Math.cos(b.thing.spin ?? 0), at[2]], colour, leave === "crumble");
          });
          if (leave === "burst") cue(b.leaveStart, "burst");
        }
        next.push(b);
      });
    const leftAt = going.length === 0 ? t0 : leave === "burst" ? t0 + (going.length - 1) * burstGap + POP_TIME / 2 : leave === "steam" ? t0 + (pairs.length - 1) * burstGap + POP_TIME / 2 : t0 + leaveTime;
    if (going.length > 0 && leave === "crumble") cue(t0, "crumble");
    // what stays and has another place goes there, all together or one after another by its order
    const moveFrom = leave === "merge" || leave === "crumble" ? t0 : leftAt;
    const staying = things.filter((t) => before.has(t.id));
    const moving = staying.filter((t) => {
      const b = before.get(t.id) as Body;
      return !same(b.thing.at, t.at) || (b.thing.turn ?? 0) !== (t.turn ?? 0) || (b.thing.spin ?? 0) !== (t.spin ?? 0) || (t.via?.length ?? 0) > 0;
    });
    const ordered = moving.some((t) => t.order !== undefined);
    const moveGap = ordered ? clamp(MOVE_SPAN / Math.max(1, moving.length), MOVE_GAP) : 0;
    let movesEnd = moveFrom;
    let hopped = false;
    for (const t of staying) {
      const b = before.get(t.id) as Body;
      const pose = poseOf(b);
      if (t.delay !== undefined) {
        timedEnd = Math.max(timedEnd, timedStay(t, b, pose, t0, next, keyOf));
        continue;
      }
      const moves = moving.includes(t);
      const start = moveFrom + (moves ? (t.order ?? 0) * moveGap : 0);
      const legs = legsOf(t.via);
      const time = moves ? (t.via?.length || t.hop ? HOP_TIME * legs : MOVE_TIME) : 0;
      next.push({ ...b, thing: t, key: keyOf(t), from: pose.at, via: t.via ?? [], moveStart: start, moveTime: time, turnFrom: pose.turn, spinFrom: pose.spin, popStart: b.popStart !== null && now - b.popStart < POP_TIME ? b.popStart : null, leave: null, leaveStart: 0, label: null });
      if (moves) {
        movesEnd = Math.max(movesEnd, start + time);
        if (t.via?.length || t.hop) {
          hopped = true;
          for (let leg = 0; leg < legs; leg++) cue(start + leg * HOP_TIME, "hop");
        }
      }
    }
    if (moving.some((t) => t.delay === undefined) && !hopped) cue(moveFrom, "move");
    // what is new pops in, one after another; after the moves, or at once when it takes the place of what clicked or crumbled
    const fresh = things.filter((t) => !staying.includes(t));
    const popGap = clamp(POP_SPAN / Math.max(1, fresh.length), POP_GAP);
    const popFrom = leave === "merge" && going.length > 0 ? t0 + MERGE_TIME : leave === "crumble" ? t0 : moving.length > 0 ? movesEnd : leftAt;
    let popsEnd = popFrom;
    fresh.forEach((t, i) => {
      if (t.delay !== undefined) {
        timedEnd = Math.max(timedEnd, timedFresh(t, t0, next, keyOf));
        return;
      }
      const start = popFrom + (t.order ?? i) * (leave === "crumble" || (leave === "merge" && going.length > 0) ? 0 : popGap);
      const from = t.from ?? t.at;
      const goes = t.from !== undefined && !same(t.from, t.at);
      const moveStart = start + POP_TIME * FROM_WAIT;
      const time = goes ? (t.via?.length ? HOP_TIME * legsOf(t.via) : MOVE_TIME) : 0;
      next.push({ thing: t, key: keyOf(t), from, via: t.via ?? [], moveStart, moveTime: time, turnFrom: t.turn ?? 0, spinFrom: t.spin ?? 0, popStart: start, leave: null, leaveStart: 0, label: null });
      popsEnd = Math.max(popsEnd, goes ? moveStart + time : start + POP_TIME);
      if (!(leave === "merge" && going.length > 0) && leave !== "crumble") cue(start, popOf(t));
    });
    if (leave === "merge" && going.length > 0 && fresh.length > 0) cue(popFrom, "click");
    for (const t of things) timedEnd = Math.max(timedEnd, beatsOf(t, t0));
    bodies = next;
    settledAt = Math.max(leftAt, movesEnd, popsEnd, timedEnd);
    settledSent = false;
    pool();
    write();
    dirty = true;
  };

  const stage: ExampleStage = {
    object: group,
    show,
    retally(given) {
      if (!tally || !given || given.marks.length !== tally.marks.length) return;
      lastTally = given;
      tally.marks = tally.marks.map((m, i) => ({ at: m.at, text: given.marks[i].text }));
      tally.shown = "\u0000";
      dirty = true;
    },
    burst(at, colour) {
      debris.burst(at, colour);
      listener.cue?.("burst");
      dirty = true;
    },
    setListener(next) {
      listener = next;
    },
    heads(list) {
      // the running count stays: it is the scene's, not a word of the language that changed
      for (const s of [...words.children]) {
        if (s === tallySprite) continue;
        (s as THREE.Sprite).material.dispose();
        words.remove(s);
      }
      for (const head of list) {
        const map = wordTexture(head.text);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, fog: false }));
        sprite.renderOrder = SIGN_ORDER;
        sprite.userData.text = head.text;
        // a word stands on the ground, or higher when its place says so (the word of a sign of the snow field stands on the sign)
        sprite.position.set(head.at[0], Math.max(GROUND, head.at[1]) + WORD_LIFT, head.at[2]);
        const canvasWide = (map.image as HTMLCanvasElement | undefined)?.width ?? WORD_CANVAS[0];
        sprite.scale.set((WORD_HIGH * canvasWide) / WORD_CANVAS[1], WORD_HIGH, 1);
        words.add(sprite);
      }
      dirty = true;
    },
    platform(rect) {
      bed.visible = rect !== null;
      if (rect) {
        const w = rect.x1 - rect.x0;
        const d = rect.z1 - rect.z0;
        bed.position.set((rect.x0 + rect.x1) / 2, GROUND + PLATFORM_HIGH / 2, (rect.z0 + rect.z1) / 2);
        bed.scale.set(w, 1, d);
        sand.repeat.set(w, d);
      }
      dirty = true;
    },
    guest(footprints) {
      return {
        id: "sandbox-example",
        object: group,
        footprints,
        advance(tick: Tick) {
          now = tick.time;
          fadeNow += Math.max(0, Math.min(0.1, tick.dt));
          const nightWas = nightNow;
          const stillWas = stillNow;
          stillNow = tick.still;
          nightNow = tick.night;
          if (tick.still && (events.length > 0 || settledAt > now)) {
            // less motion: nothing goes or grows, the scene stands as it ends, and no sound is made for what is not seen
            events = [];
            show(
              bodies.filter((b) => b.leave === null).map((b) => b.thing),
              "shrink",
              true,
              lastTally,
            );
          }
          if (events.length > 0) {
            const due = events.filter((e) => e.at <= now).sort((a, b) => a.at - b.at);
            events = events.filter((e) => e.at > now);
            due.forEach((e) => e.run());
          }
          const flying = debris.advance(now, tick.still);
          // the fire flickers while there is fire in the scene
          const burning = fire !== null && bodies.some((b) => b.thing.tone === "fire" && b.leave === null);
          if (burning && fire) fire.emissiveIntensity = tick.still ? FIRE_GLOW_MID : fireGlow(now);
          // the snow field lives while it is shown: its flakes fall, its snow twinkles, its snowballs breathe, its snowmen blink and wave (with less motion, none of it)
          const winter = wintry();
          const lively = winter && !tick.still;
          // with less motion the things of the snow fade in on their places, and are drawn with the others of their look once they have come
          let fading = false;
          if (fadeT0 !== null) {
            const k = Math.min(1, (fadeNow - fadeT0) / FADE_TIME);
            for (const m of fadeMaterials) m.opacity = k;
            fading = true;
            if (k >= 1) {
              fadeT0 = null;
              for (const b of bodies) b.fadeFrom = null;
              pool();
            }
          }
          const lit = winter && (Math.abs(nightNow - nightWas) > 1e-3 || stillWas !== stillNow);
          const moving = now <= settledAt + POP_TIME || dirty || (burning && !tick.still) || lively || fading || lit;
          if (moving) write();
          if (!settledSent && now >= settledAt) {
            settledSent = true;
            // what has left is let go of
            if (bodies.some((b) => b.leave !== null)) {
              bodies = bodies.filter((b) => b.leave === null);
              pool();
              write();
            }
            listener.settled?.();
          }
          dirty = false;
          return moving || flying;
        },
        dispose: () => stage.dispose(),
      };
    },
    dispose() {
      clearPools();
      debris.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      signTextures.forEach((t) => t.dispose());
      toy.dispose();
      ice.dispose();
      fireMap.dispose();
      sand.dispose();
      words.children.forEach((s) => (s as THREE.Sprite).material.dispose());
      wordTextures.forEach((t) => t.dispose());
      bed.geometry.dispose();
      (bed.material as THREE.Material).dispose();
      flakes.dispose();
      flakeGeometry.dispose();
      flakeMaterial.dispose();
      glints.dispose();
      glintGeometry.dispose();
      glintMaterial.dispose();
      moonPool.geometry.dispose();
      (moonPool.material as THREE.Material).dispose();
      glowMap.dispose();
    },
  };
  return stage;
}
