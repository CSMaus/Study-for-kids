import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeRng } from "../rng";
import type { Part } from "../shapes";
import type { Guest, Rect, Tick } from "../guest";
import { pixelTextureOf } from "../faces";
import { lookMode } from "../../look/mode";
import { sandBedStuff } from "../../look/water";
import { cssOf } from "../palette";
import { pixelTexture } from "../shared";
import type { Vec3 } from "../vocabulary";
import { FIRES, createBlocks, digitShare, roundedCube, type BlockKind } from "../blocks";
import * as P from "../palette";
import { FLAGSTONE, colourOfStuff, colourOfTone, stuffOfWay } from "./stuff";
import { createBlockFx, type Flame, type FxGroup } from "../blockFx";
import { createDebris } from "./debris";
import { BOARD, BOARD_Y, DIGIT_SHARE, TILES, TRAY_RIM, TRAY_TAG, TRAY_TAG_Y, TRAY_WALL, isTray, createDigitAtlas, createDigitTiles, digitMaterial, digitStyle, platesOf, type DigitStyle, type Plate } from "./digits";
import { ROUND, wearRound } from "../../look/roundPets";
import { modelParts, modelScale, roundModel } from "./models";
import { JUMP_TIME, PAT_DEPTH, PAT_FIRST, PAT_GAP, POP_TIME, SQUASH_TIME, ease, fallAt, goesAfter, growAt, jumpAt, legsOf, pointOnWay, popScale, rollAt, squashAt, widthFor } from "./motion";
import * as C from "./palette";
import { CAP, CAP_SMALL, GROUND, MARKER, MARKER_STICK, POST_SIZE, SNOW_LOOKS, capAlong, headOf, markerAt, onMarker, SNOW_SIZE, TEN, WINTER_LOOKS, sizeOf, type BeatSound, type Leave, type Look, type Thing, type Tone } from "./scene";

/**
 * the drawing of the examples of the sandbox: a guest of the world (guest.ts) that shows one scene of an example after another. a thing keeps its name from scene to scene, so a
 * thing that is in both goes from its first place to its second on a low arc (or hopping through the points on its way), a new thing pops in like a spring, and a thing that is gone
 * leaves as the step says: it bursts into pieces, clicks into the bar that takes its place, crumbles, shrinks or walks away. the things of one look and one colour are one pool of
 * instances, one call to the screen; the numbers are drawn on the faces of the blocks themselves (digits.ts), all of them one call more. the time is the world's, given each frame; with less motion every scene stands at once.
 *
 * what happens is told out as cues (a pop, a burst, a click, a crumble, a move, a hop) for the page to give a sound to, and when the scene has come to rest the page is told so.
 */

export type Cue = "pop" | "burst" | "click" | "crumble" | "move" | "hop" | "steam" | "fire" | "ice" | "food" | "bunny" | "cat" | "fish" | "number" | "iceFrost" | "iceMelt" | "iceTap" | "fireCrack" | "fireTap" | "fireIdle" | BeatSound;

/** the way of showing the scenes are of, by its name (what its blocks are made of is said in ./stuff.ts); null for the plain coloured blocks */
export type Theme = string | null;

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
  /** the cheap picture: the look does not go along the heights of the numbers, and half the flames, embers and mist are drawn */
  cheap(on: boolean): void;
  /** what is done with the numbers of the scenes shown from now on: the blocks of a number are made of the stuff of that (sample: one of each stuff side by side, for a look) */
  theme(next: Theme): void;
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
/** a gem is a little smaller than its cell (a dark gap is seen between two) and rounded all over; a stone of a wall is only worn at its edges */
const GEM_SIZE = 0.94;
const GEM_ROUND = 0.14;
const STONE_ROUND = 0.06;
/** the gold band that solders two beams of one bar: how wide and how high */
const SOLDER: readonly [number, number] = [0.99, 0.09];
/** the cap of a rounded beam with room round it: hardly wider than the beam (the larger cap of a notched bar stood out of a beam's head as a knob) */
const CAP_SNUG = 1.08;
/** what the wood of the tag of a tray is multiplied by: a light planed board */
const TRAY_TAG_LIGHT = [3.2, 3.0, 2.5] as const;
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
/** the words on the ground are drawn after the things */
const SIGN_ORDER = 9;
/**
 * a number comes on its face as a thing of the world: its pixels come one by one for this long, lit brightly as they come, and the light cools for this long after. the anchors of
 * the numbers (the group "example-signs": no picture, only where each number is and how tall its figure stands) are what the checks in the browser read
 */
const DIGIT_COME = 0.42;
const DIGIT_COOL = 0.9;
const DIGIT_FLASH = 1.1;
/**
 * the weight of a floe and of a stone of heat (.local/sandbox/blocks-ice-fire.md, section 7): the seconds of the last of their way down, from how high each comes, and how much
 * each gives as it lands; the seconds heat takes to eat ice; how wet the ice near heat is; the most blocks of a step that throw chips or embers as they land
 */
const LAND_TIME = 0.16;
const ICE_DROP = 0.28;
const HEAT_DROP = 0.5;
const ICE_GIVE = 0.05;
const HEAT_GIVE = 0.13;
const MELT_TIME = 0.3;
const WET = 0.75;
const LANDS_MOST = 14;
const weighty = (t: { look: string; tone: string }): boolean => (t.tone === "ice" || t.tone === "fire") && (t.look === "cube" || t.look === "ten");
/** how much of that flash a block of the world's stuff takes as its number comes */
const BLOCK_FLASH = 0.3;
/** the numbers are drawn after the things seen through (the ice, a ghost) */
const DIGIT_ORDER = 2;
/** the anchor of a number is as large as a round sign whose circle (58 of 128) is as tall as the figure: scripts/browser/sandbox-example.mjs measures it so */
const ANCHOR = 128 / (2 * 58);
/** the gold of the answer breathes */
const GOLD_WAVE = 0.22;
/** a face is read when it is turned at least this much toward the camera (the cosine of the angle) */
const FACE_SEEN = 0.2;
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
  /** the anchor of its number (where it is and how tall, for the checks), the plates of the number on its faces, where they begin in the batch, and how they are written */
  label: THREE.Object3D | null;
  plates?: readonly Plate[];
  plateAt?: number;
  /** the plate its number is read on now (the camera chooses), and the plates another thing stands against */
  pick?: number;
  blocked?: readonly boolean[];
  /** the cap of a bar of ten: its size, its stuff, and its place in the batch of the caps of that stuff */
  cap?: number;
  /** its place in the batch of the markers (an animal, a food) */
  markAt?: number;
  /** another thing stands against it (over it or beside it): none of its corners is chipped */
  joined?: boolean;
  /** ice with heat close by: it is wet */
  wet?: boolean;
  capTone?: Tone;
  capAt?: number;
  style?: DigitStyle;
  /** when its number began to come on its faces (a new thing, a number that changed); none: it stands */
  litFrom?: number | null;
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

/** what is told of each instance of a batch of the world's blocks (world/blocks.ts), and the shape made for the batch to carry it */
type Told = { block: THREE.InstancedBufferAttribute; state: THREE.InstancedBufferAttribute; shape: THREE.BufferGeometry };
/** `part`: a further piece of bodies another pool already has (the second beam of a bar clicked from the cubes of two numbers): only its place and its grain are set */
type Pool = { mesh: THREE.InstancedMesh; bodies: Body[]; told?: Told; part?: boolean };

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
/** stones of heat this near along the row are one fire; how bright a fire of one stone is, how much each more adds, and the most */
const FIRE_APART = 1.6;
const FIRE_LEAST = 0.5;
const FIRE_EACH = 0.06;
const FIRE_MOST = 1.6;
/** the three high tongues of flame on a block with nothing over it: where each stands on its top (in sides of the block), how wide it is and how many times as tall; a side tongue */
const FLAME_TOPS: readonly (readonly [number, number, number, number])[] = [[-0.27, -0.12, 0.36, 1.35], [0.03, -0.3, 0.46, 1.5], [0.28, -0.16, 0.32, 1.25]];
const FLAME_SIDE = 0.2;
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
  // the blocks of ice, of heat and of a toy's colour are the world's own stuff (world/blocks.ts): one program a kind, and what each block is (its number, its grain) told for each
  const blocks = createBlocks();
  /** the fires that light the blocks: where the stones of heat of the scene stand, group by group, and how bright each group is */
  let fires: { at: Vec3; bright: number }[] = [];
  let theme: Theme = null;
  let flameHomes:{ flame: Flame; body: Body; off: Vec3 }[] = [];
  // what lives round them, group by group: flame, embers and smoke, a warm light, a cold mist and frost on the ground (world/blockFx.ts)
  const fx = createBlockFx();
  group.add(fx.object);
  let cheapNow = false;
  // the bed of sand: the sand of the world's sandbox, one grain pattern to a block
  const sand = pixelTextureOf("sand");
  sand.wrapS = THREE.RepeatWrapping;
  sand.wrapT = THREE.RepeatWrapping;
  // (in the new look it is the sand of the beach; the numbers cut into sand keep the old picture)
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1, PLATFORM_HIGH, 1), lookMode() === "new" ? sandBedStuff() : new THREE.MeshLambertMaterial({ map: sand }));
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
  // the numbers on the faces: one picture of all the numbers, one stuff, one batch of plates made again with the pools
  const atlas = createDigitAtlas();
  const planks = pixelTextureOf("planks");
  const earth = pixelTextureOf("earth");
  const digitTiles = createDigitTiles({ toy, ice, fire: fireMap, sand, planks, earth });
  const digitStuff = digitMaterial(atlas, digitTiles);
  const digitTime = digitStuff.userData.time as { value: number };
  const plateShape = new THREE.PlaneGeometry(1, 1);
  let digits: THREE.InstancedMesh | null = null;
  let digitData: { fx: THREE.InstancedBufferAttribute } | null = null;
  /** where each plate stood when it was last written: its direction and its middle, six numbers a plate, for the choice of the face the camera reads */
  let faces: Float32Array | null = null;
  // the caps of the bars of ten: a block of the bar's stuff on its head, where the total of the column stands
  const caps = new THREE.Group();
  caps.name = "example-caps";
  group.add(caps);
  const capShape = new THREE.BoxGeometry(1, 1, 1);
  const capMeshes = new Map<Tone, THREE.InstancedMesh>();
  const capTold = new Map<Tone, Told>();
  /** a shape of its own for a batch of the world's blocks, with what is told of each instance; none for another stuff */
  const toldOf = (stuff: THREE.Material, shape: THREE.BufferGeometry, count: number): Told | undefined => {
    if (stuff.userData.block === undefined) return undefined;
    const own = shape.clone();
    return { ...blocks.attributes(own, count), shape: own };
  };
  const capM = new THREE.Matrix4();
  // the markers of the animals and the food: a wooden board on a stick behind each, one batch
  const markShape = (() => {
    const board = new THREE.BoxGeometry(...MARKER);
    const stick = new THREE.BoxGeometry(...MARKER_STICK);
    stick.translate(0, -MARKER_STICK[1] / 2, -0.01);
    const merged = mergeGeometries([board, stick], false);
    board.dispose();
    stick.dispose();
    return merged;
  })();
  let markers: THREE.InstancedMesh | null = null;
  const markM = new THREE.Matrix4();
  /** until when a number of the scene is coming or cooling */
  let litUntil = 0;
  /** whether a number of the scene glows by the time (the gold of an answer) */
  let glowing = false;
  const base = new THREE.Matrix4();
  const flat = new THREE.Matrix4();
  const plateM = new THREE.Matrix4();
  const paint = new THREE.Color();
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

  /**
   * what the block of a number is made of, by what is done with the numbers (.local/sandbox/blocks-world.md): adding is the dragon's treasure, sun amber and moonstone;
   * multiplying is the hewn stones of a wall; dividing is stones dealt into crates. `round` is how far a single cube of it is rounded (0 a plain box): a gem is rounded
   * all over, a stone of a wall is worn at its edges (.local/sandbox/gems-passport.md)
   */
  const stuffOf = (look: Look, tone: Tone, cells?: readonly Tone[]): { kind: BlockKind; sort: number; round: number } | null => {
    if (look === "ghost" || tone === "ghost" || tone === "ice" || tone === "fire" || tone === "wood" || tone === "earth" || cells || modelParts(look, tone) !== null) return null;
    if (look !== "cube" && look !== "ten" && look !== "hundred" && look !== "tile" && look !== "post") return null;
    // a post is a small pillar of the plain stone of the world, wherever the blocks have a stuff; a slab is of the stuff of its tone, the plain stone when it is nobody's
    const kind = look === "post" ? (stuffOfWay(theme, "tile") ? FLAGSTONE : null) : stuffOfWay(theme, tone);
    if (!kind) return null;
    const plain = look === "tile" || look === "post" || kind.kind === "crate" || kind.kind === "ice" || kind.kind === "heat";
    return { ...kind, round: plain ? 0 : kind.kind === "stone" ? STONE_ROUND : GEM_ROUND };
  };

  /** the colour of the face of a thing where a number is cut into it: of its stuff, of its wood; undefined for the plain colour of its tone */
  const faceColour = (look: Look, tone: Tone): number | undefined => {
    if (look === "plank") return fenceOf(tone) ?? undefined;
    const stuff = stuffOf(look, tone);
    return stuff ? colourOfStuff(stuff) : undefined;
  };
  /** the wood of a board of a fence whose sides are told apart: light and dark in turn (the first and the third number light); null for a plain board */
  const fenceOf = (tone: Tone): number | null =>
    tone === "wood" || tone === "earth" || tone === "ghost" || stuffOfWay(theme, tone) === null ? null : tone === "a" || tone === "c" ? P.FENCE_LIGHT : P.FENCE_DARK;

  /** the runs of one tone of a bar clicked from the cubes of two numbers, from its foot: each is a beam of its own stuff, end to end; null where its tones have no stuff */
  const runsOf = (cells: readonly Tone[]): { tone: Tone; from: number; count: number }[] | null => {
    const runs: { tone: Tone; from: number; count: number }[] = [];
    cells.forEach((tone, i) => {
      const last = runs[runs.length - 1];
      if (last && last.tone === tone) last.count++;
      else runs.push({ tone, from: i, count: 1 });
    });
    return runs.every((r) => stuffOf("ten", r.tone) !== null) ? runs : null;
  };

  /** a beam of so many cells of a bar of ten, from the cell `from` of it: rounded as a cube of its stuff is, its picture running on from the cells under it */
  const beamOf = (tone: Tone, from: number, count: number): THREE.BufferGeometry => {
    const round = stuffOf("ten", tone)?.round ?? STONE_ROUND;
    const wide = round === GEM_ROUND ? GEM_SIZE : CUBE;
    const key = `beam:${round}:${from}:${count}`;
    let g = geometries.get(key);
    if (g) return g;
    g = roundedCube([wide, count - (1 - wide), wide], round);
    const side = g.getAttribute("aFace");
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) if (Math.abs(side.getY(i)) < 0.5) uv.setY(i, uv.getY(i) + from);
    g.translate(0, from + count / 2 - TEN / 2, 0);
    geometries.set(key, g);
    return g;
  };

  /** the gold band round the joint of two beams of one bar, at the foot of the cell `from` */
  const solder = new THREE.MeshLambertMaterial({ color: P.BLOCK_GEM_GOLD, emissive: new THREE.Color(P.BLOCK_GEM_GOLD_DEEP), emissiveIntensity: 0.6 });
  const solderOf = (from: number): THREE.BufferGeometry => {
    const key = `solder:${from}`;
    let g = geometries.get(key);
    if (g) return g;
    g = new THREE.BoxGeometry(SOLDER[0], SOLDER[1], SOLDER[0]);
    g.translate(0, from - TEN / 2, 0);
    geometries.set(key, g);
    return g;
  };

  /**
   * the tray of a crate of this size, in the measure of a plank (a box of one by one by one, which is stretched to the size): the board, a low rim of boards round it and
   * a light tag on its front. each corner has a colour the wood is multiplied by: the tag is lighter than the wood (digits.ts TRAY_RIM, TRAY_TAG)
   */
  const trayOf = ([w, h, d]: Vec3): THREE.BufferGeometry => {
    const key = `tray:${w}:${h}:${d}`;
    let g = geometries.get(key);
    if (g) return g;
    const piece = (size: Vec3, at: Vec3, light: readonly [number, number, number]) => {
      const p = new THREE.BoxGeometry(size[0] / w, size[1] / h, size[2] / d);
      p.translate(at[0] / w, at[1] / h, at[2] / d);
      const colours = new Float32Array(p.getAttribute("position").count * 3);
      for (let i = 0; i < colours.length; i += 3) colours.set(light, i);
      p.setAttribute("color", new THREE.BufferAttribute(colours, 3));
      return p;
    };
    const wood = [1, 1, 1] as const;
    const up = h / 2 + TRAY_RIM / 2;
    const pieces = [
      piece([w, h, d], [0, 0, 0], wood),
      piece([w, TRAY_RIM, TRAY_WALL], [0, up, d / 2 - TRAY_WALL / 2], wood),
      piece([w, TRAY_RIM, TRAY_WALL], [0, up, -d / 2 + TRAY_WALL / 2], wood),
      piece([TRAY_WALL, TRAY_RIM, d - 2 * TRAY_WALL], [w / 2 - TRAY_WALL / 2, up, 0], wood),
      piece([TRAY_WALL, TRAY_RIM, d - 2 * TRAY_WALL], [-w / 2 + TRAY_WALL / 2, up, 0], wood),
      piece([TRAY_TAG[0], TRAY_TAG[1], TRAY_TAG[2]], [0, TRAY_TAG_Y, d / 2 + TRAY_TAG[2] / 2], TRAY_TAG_LIGHT),
    ];
    g = mergeGeometries(pieces, false);
    pieces.forEach((p) => p.dispose());
    geometries.set(key, g);
    return g;
  };
  const trayStuff = (): THREE.Material => {
    let m = materials.get("tray");
    if (!m) {
      m = new THREE.MeshLambertMaterial({ map: pixelTextureOf("planks"), vertexColors: true });
      materials.set("tray", m);
    }
    return m;
  };

  const geometryOf = (look: Look, tone: Tone, cells?: readonly Tone[]): THREE.BufferGeometry => {
    const parts = modelParts(look, tone);
    const round = stuffOf(look, tone, cells)?.round ?? 0;
    if (round > 0 && look === "ten") return beamOf(tone, 0, TEN);
    const key = cells ? `cells:${cells.join(",")}` : parts ? `${look}:${tone}` : round > 0 ? `round:${look}:${round}` : look;
    let g = geometries.get(key);
    if (g) return g;
    const wide = round === GEM_ROUND ? GEM_SIZE : CUBE;
    // a slab of a hundred is one rounded shape, as a beam of ten is: the seams of its cells are drawn on it
    if (round > 0) g = look === "hundred" ? roundedCube([TEN - (1 - wide), TEN - (1 - wide), wide], round) : roundedCube(wide, round);
    else if (cells) g = cellsBar(cells);
    else if (parts) {
      // a model stands on its feet at 0: it is lowered by half its height, so its place is its middle, as a cube's is
      g = modelGeometry(parts, modelScale(look));
      // a snowball's parts stand from 0 to 1 round its middle at 0.5; the others stand on their feet at 0
      g.translate(0, look === "snowball" ? -0.5 : -sizeOf({ look })[1] / 2, 0);
      const pet = roundModel(look, tone);
      if (pet) wearRound(g, pet, (made) => made.scale(modelScale(look), modelScale(look), modelScale(look)).translate(0, -sizeOf({ look })[1] / 2, 0));
    }
    else if (look === "ten") g = notched(1, TEN);
    else if (look === "hundred") g = notched(TEN, TEN);
    else if (look === "cube" || look === "ghost") g = new THREE.BoxGeometry(CUBE, CUBE, CUBE);
    else if (look === "plank") g = new THREE.BoxGeometry(1, 1, 1);
    else if (look === "post") {
      // a post with a square board at its head, a little sign of the world: its number is cut into the board
      const pole = new THREE.BoxGeometry(...POST_SIZE);
      const board = new THREE.BoxGeometry(...BOARD);
      board.translate(0, BOARD_Y, 0);
      g = mergeGeometries([pole, board], false);
      pole.dispose();
      board.dispose();
    }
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
    // what the blocks of a number are made of follows what is done with the numbers (.local/sandbox/blocks-world.md): adding is the dragon's treasure, sun amber and moonstone;
    // multiplying is the hewn stones of a wall, row by row; dividing is stones dealt into crates
    const kind = stuffOf(look, tone, cells);
    const fence = look === "plank" && !seeThrough ? fenceOf(tone) : null;
    // a ghost is a pale stone of the same shape, seen through: the colour of the stuff of its tone, washed out
    const pale = seeThrough ? tint.set(tone === "ghost" ? colourOfTone(theme, "tile") : colourOfTone(theme, tone)).lerp(white, theme === null ? 0 : 0.5).getHex() : 0;
    const key = cells ? "cells" : snowy ? "snow" : model ? "model" : fence !== null ? `fence:${fence}` : element ?? (kind ? `block:${kind.kind}:${kind.sort}:${kind.round}` : seeThrough ? `ghost:${tone}:${pale}` : `toy:${tone}`);
    let m = materials.get(key);
    if (m) return m;
    if (snowy) {
      snowMaterial = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(C.SNOW_GLOW), emissiveIntensity: SNOW_NIGHT_GLOW * nightNow });
      m = snowMaterial;
    } else if (cells) m = new THREE.MeshLambertMaterial({ map: toy, vertexColors: true });
    else if (element === "ice") m = blocks.material("ice");
    else if (element === "fire") m = blocks.material("heat");
    else if (model) m = new THREE.MeshLambertMaterial({ vertexColors: true });
    else if (seeThrough) m = new THREE.MeshLambertMaterial({ color: theme === null ? C.TONE_COLOUR[tone] : pale, transparent: true, opacity: C.GHOST_OPACITY, depthWrite: false });
    else if (fence !== null) m = new THREE.MeshLambertMaterial({ map: pixelTextureOf("planks"), color: fence });
    else if (tone === "wood" || tone === "earth") m = new THREE.MeshLambertMaterial({ map: pixelTextureOf(tone === "wood" ? "planks" : "earth") });
    else if (kind) m = blocks.material(kind.kind, undefined, kind.sort, kind.round > 0);
    else m = blocks.material("toy", { map: toy, colour: C.TONE_COLOUR[tone] });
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
    // a floe and a stone of heat have weight: they do not spring in, they come down the last of their way, faster and faster, and land (a floe hardly gives, a stone thuds)
    if (weighty(t) && b.popStart !== null && !b.fall && !b.rise) {
      const age = now - b.popStart;
      scale = age < 0 ? 0 : 1;
      const q = Math.min(1, Math.max(0, age / LAND_TIME));
      at = [at[0], at[1] + (t.tone === "ice" ? ICE_DROP : HEAT_DROP) * (1 - q * q), at[2]];
      height *= squashAt(age - LAND_TIME, t.tone === "ice" ? ICE_GIVE : HEAT_GIVE);
    }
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
        if (b.leave === "burst" || b.leave === "crumble") scale = 0;
        else if (b.leave === "steam") {
          // heat eats ice: they touch, it hisses, and both are gone inside the column of steam, as they are (the owner, 26.12.2026: no melting down, the touch and the steam are it)
          if (gone >= MELT_TIME) scale = 0;
        } else if (b.leave === "flatten") {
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

  /** the state of a block as its stuff is told: ice, how wet it is (near heat, and all wet as it melts); heat, how far it has gone out as it is eaten */
  const wetOf = (b: Body): number => {
    const melting = b.leave === "steam" ? Math.min(1, Math.max(0, (now - b.leaveStart) / MELT_TIME)) : 0;
    if (b.thing.tone === "fire") return melting;
    return b.thing.tone === "ice" ? Math.max(b.wet ? WET : 0, melting > 0 ? 1 : 0) : 0;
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
        squashM.makeScale(width, height, width);
        squashM.setPosition(at[0], at[1] - drop, at[2]);
        // the place of the thing before its roll, for a number that keeps to its front (a snowball)
        const plain = rolled && b.plates?.some((p) => p.unrolled) ? flat.compose(one.set(0, 0, 0), quat, vec.set(s, s, s)).premultiply(squashM) : null;
        if (rolled) quat.premultiply(rolled);
        // the place of the thing at its own size: the plates of its number stand in it; the thing itself is stretched to its look after
        base.compose(one.set(0, 0, 0), quat, vec.set(s, s, s));
        base.premultiply(squashM);
        matrix.copy(base).scale(vec.set(stretch[0], stretch[1], stretch[2]));
        pool.mesh.setMatrixAt(i, matrix);
        // a block of the world's stuff: its own grain; a bar is cells one over another; its number is told below
        const told = pool.told;
        if (told) {
          told.block.setXYZW(i, 0, 0, hashOf(b.thing.id), 0);
          told.state.setXYZW(i, wetOf(b), 0, b.thing.look === "ten" || b.thing.look === "hundred" ? 1 : 0, b.joined === false ? 0 : 1);
        }
        if (pool.part) return;
        if (tinted) {
          // a cell of snow pressed down turns to the colour of the grass that comes
          const k = b.leave === "flatten" ? Math.min(1, Math.max(0, (now - b.leaveStart) / FLATTEN_TIME)) : 0;
          pool.mesh.setColorAt(i, tint.copy(white).lerp(grassTint, k));
        }
        if (b.cap !== undefined && b.capTone !== undefined && b.capAt !== undefined) {
          // the cap goes with its bar: a block on the bar's head
          capM.makeScale(b.cap, b.cap, b.cap).setPosition(0, capAlong(b.thing, b.cap), 0);
          capM.premultiply(base);
          const mesh = capMeshes.get(b.capTone);
          if (mesh) {
            mesh.setMatrixAt(b.capAt, capM);
            mesh.instanceMatrix.needsUpdate = true;
            mesh.boundingSphere = null;
          }
        }
        if (b.markAt !== undefined && markers) {
          // the marker of an animal or a food goes with it, upright, and does not turn with it
          const q = Math.max(scale, GONE) * size;
          markM.makeScale(q, q, q).setPosition(at[0], at[1], at[2]);
          const [mx, my, mz] = markerAt(b.thing);
          capM.makeTranslation(mx, my, mz).premultiply(markM);
          markers.setMatrixAt(b.markAt, capM);
        }
        if (b.label && b.plates && b.plateAt !== undefined && b.style && digits && digitData) {
          const from = b.numFrom ?? -Infinity;
          const seen = scale > GONE && (b.popStart === null || now >= b.popStart) && now >= from && now < (b.numUntil ?? Infinity);
          // the number comes in its block (frost spreads, lava burns through, the cut deepens), lit as it comes, and the light cools; with less motion it stands at once
          const lit = Number.isFinite(from) ? from : (b.litFrom ?? null);
          const age = lit === null || stillNow ? Infinity : now - lit;
          const come = seen ? Math.min(1, Math.max(0, age / DIGIT_COME)) : 0;
          const flash = age >= 0 && age < DIGIT_COME + DIGIT_COOL ? DIGIT_FLASH * Math.min(1, (age / DIGIT_COME) * 3) * (1 - Math.max(0, age - DIGIT_COME) / DIGIT_COOL) : 0;
          const style = b.style;
          const wave = style.pulse && !stillNow ? 1 + GOLD_WAVE * Math.sin(now * 3.1) : 1;
          const flicker = style.flicker && !stillNow ? fireGlow(now) / FIRE_GLOW_MID : 1;
          const bright = (style.bright + style.night * nightNow) * wave * flicker + flash;
          const k = Math.max(scale, 0) * size;
          // the number of a block of the world's stuff is a volume of the block itself (world/blocks.ts): told to the block, or to the cap of its bar; no plate is drawn
          const capped = b.cap !== undefined && b.capTone !== undefined && b.capAt !== undefined;
          const inBlock = capped ? capTold.get(b.capTone as Tone) : b.thing.look === "cube" ? told : undefined;
          const slot = capped ? (b.capAt as number) : i;
          if (inBlock) {
            inBlock.block.setXYZW(slot, 0, 0, hashOf(capped ? `${b.thing.id}^` : b.thing.id), 0);
            inBlock.state.setXYZW(slot, wetOf(b), flash * BLOCK_FLASH, (capped ? 2 : 0) + (b.thing.answer === true ? 4 : 0), capped || b.joined !== false ? 1 : 0);
          }
          for (let j = 0; j < b.plates.length; j++) {
            const p = b.plates[j];
            if (inBlock && seen && j === (b.pick ?? 0)) inBlock.block.setXYZW(slot, (b.thing.num ?? 0) + 1, p.code, inBlock.block.getZ(slot), come);
            if (!seen) plateM.makeScale(0, 0, 0);
            else plateM.multiplyMatrices(p.upright ? markM : p.unrolled && plain ? plain : base, p.local);
            if (faces && seen) {
              const e = plateM.elements;
              const long = Math.max(1e-6, Math.hypot(e[8], e[9], e[10]));
              faces.set([e[8] / long, e[9] / long, e[10] / long, e[12], e[13], e[14]], (b.plateAt + j) * 6);
            }
            const picked = j === (b.pick ?? 0);
            if (picked && seen) {
              b.label.position.set(plateM.elements[12], plateM.elements[13], plateM.elements[14]);
              b.label.scale.setScalar(Math.max(GONE, p.size * (inBlock ? digitShare(b.thing.num ?? 0) : DIGIT_SHARE) * ANCHOR * k));
            }
            if (picked) b.label.visible = seen && come > 0.5;
            if (!picked || inBlock) plateM.makeScale(0, 0, 0);
            digits.setMatrixAt(b.plateAt + j, plateM);
            digitData.fx.setXYZW(b.plateAt + j, come, bright, style.relief, style.kind);
          }
        }
      });
      pool.mesh.instanceMatrix.needsUpdate = true;
      if (pool.told) {
        pool.told.block.needsUpdate = true;
        pool.told.state.needsUpdate = true;
      }
      if (pool.mesh.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
      pool.mesh.boundingSphere = null;
    }
    if (markers) {
      markers.instanceMatrix.needsUpdate = true;
      markers.boundingSphere = null;
    }
    for (const t of capTold.values()) {
      t.block.needsUpdate = true;
      t.state.needsUpdate = true;
    }
    if (digits && digitData) {
      digits.instanceMatrix.needsUpdate = true;
      digitData.fx.needsUpdate = true;
      digits.boundingSphere = null;
    }
    writeWinter();
  };

  const clearPools = () => {
    for (const pool of pools) {
      shapes.remove(pool.mesh);
      pool.mesh.dispose();
      pool.told?.shape.dispose();
    }
    pools = [];
    signs.clear();
    for (const mesh of capMeshes.values()) {
      caps.remove(mesh);
      mesh.dispose();
    }
    capMeshes.clear();
    capTold.forEach((t) => t.shape.dispose());
    capTold.clear();
    if (markers) {
      caps.remove(markers);
      markers.dispose();
      markers = null;
    }
    faces = null;
    if (digits) {
      group.remove(digits);
      digits.geometry.dispose();
      digits.dispose();
      digits = null;
      digitData = null;
    }
  };

  /** the box a thing takes at rest, and the box of the cap of a bar */
  type Box = { lo: Vec3; hi: Vec3 };
  const boxOf = (t: Thing): Box => {
    const [w, h, d] = sizeOf(t);
    const c = Math.abs(Math.cos(t.spin ?? 0));
    const s = Math.abs(Math.sin(t.spin ?? 0));
    const half: Vec3 = [(w * c + h * s) / 2, (w * s + h * c) / 2, d / 2];
    return { lo: [t.at[0] - half[0], t.at[1] - half[1], t.at[2] - half[2]], hi: [t.at[0] + half[0], t.at[1] + half[1], t.at[2] + half[2]] };
  };
  const capBox = (t: Thing, cap: number): Box => {
    const along = capAlong(t, cap);
    const spin = t.spin ?? 0;
    const at: Vec3 = [t.at[0] - Math.sin(spin) * along, t.at[1] + Math.cos(spin) * along, t.at[2]];
    const half = cap / 2 - 0.03;
    return { lo: [at[0] - half, at[1] - half, at[2] - half], hi: [at[0] + half, at[1] + half, at[2] + half] };
  };
  const hits = (a: Box, b: Box): boolean => a.lo[0] < b.hi[0] && a.hi[0] > b.lo[0] && a.lo[1] < b.hi[1] && a.hi[1] > b.lo[1] && a.lo[2] < b.hi[2] && a.hi[2] > b.lo[2];

  /**
   * before the numbers are drawn: on each thing the one face its number is read on, as the camera sees it now. the front, when the camera sees it and nothing stands against
   * it; else the face turned most toward the camera that nothing stands against (the top of a cube in a back row, a side when the camera has gone round). a thing shows its
   * number once (the owner's orchestrator, 26.12.2026: the same numbers on the front and on the top read as a mess)
   */
  const eye = new THREE.Vector3();
  const chooseFaces = (_renderer: THREE.WebGLRenderer, _scene: THREE.Scene, camera: THREE.Camera) => {
    if (!faces) return;
    camera.getWorldPosition(eye);
    let changed = false;
    for (const b of bodies) {
      if (!b.plates || b.plates.length < 2 || b.plateAt === undefined) continue;
      let best = 0;
      let most = -Infinity;
      for (let j = 0; j < b.plates.length; j++) {
        const i = (b.plateAt + j) * 6;
        const dx = eye.x - faces[i + 3];
        const dy = eye.y - faces[i + 4];
        const dz = eye.z - faces[i + 5];
        const toward = (faces[i] * dx + faces[i + 1] * dy + faces[i + 2] * dz) / Math.max(1e-6, Math.hypot(dx, dy, dz));
        const free = !b.blocked?.[j];
        // a face seen nearly edge on is not read
        const score = toward < FACE_SEEN ? toward - 100 : free ? (j === 0 ? 10 : toward) : toward - 10;
        if (score > most) {
          most = score;
          best = j;
        }
      }
      if (best !== b.pick) {
        b.pick = best;
        changed = true;
      }
    }
    if (changed) dirty = true;
  };

  /** the plates of the numbers of the bodies there are: one batch, each plate with its number of the picture and the make of its thing */
  const plates = () => {
    let count = 0;
    glowing = false;
    const capped = new Map<Tone, Body[]>();
    let marked = 0;
    for (const b of bodies) {
      b.label = null;
      b.plates = undefined;
      // a cell pressed into the ground leaves its number to what took it
      b.cap = undefined;
      b.markAt = undefined;
      b.capTone = undefined;
      b.blocked = undefined;
      if (b.thing.num === undefined || b.leave === "flatten") continue;
      // the total of a column stands on a cap on the head of its bar; where the bars stand side by side there is room only for a cap as large as a cell's place
      if (b.thing.look === "ten" && b.thing.tone !== "ghost") {
        const tight = bodies.some((o) => o !== b && o.leave === null && hits(boxOf(o.thing), capBox(b.thing, CAP)));
        const tone = b.thing.cells ? b.thing.cells[headOf(b.thing) === 1 ? TEN - 1 : 0] : b.thing.tone;
        // (the cap of a rounded beam is no wider than the beam: a larger one stood out of its head as a knob)
        b.cap = tight ? CAP_SMALL : stuffOf("cube", tone)?.round ? CAP_SNUG : CAP;
        const list = capped.get(tone) ?? [];
        b.capAt = list.length;
        b.capTone = tone;
        list.push(b);
        capped.set(tone, list);
      }
      b.plates = platesOf(b.thing, b.cap);
      b.pick = b.pick !== undefined && b.pick < b.plates.length ? b.pick : 0;
      if (onMarker(b.thing)) b.markAt = marked++;
      // a face another thing stands against is not where the number is read (the camera then chooses among the others: one number is seen on a thing)
      if (b.plates.length > 1 && !b.plates[0].upright) {
        const k = b.thing.scale ?? 1;
        euler.set(0, b.thing.turn ?? 0, b.thing.spin ?? 0, "YXZ");
        quat.setFromEuler(euler);
        b.blocked = b.plates.map((p) => {
          const e = p.local.elements;
          vec.set(e[12] * k + e[8] * 0.5, e[13] * k + e[9] * 0.5, e[14] * k + e[10] * 0.5).applyQuaternion(quat);
          const probe: Vec3 = [b.thing.at[0] + vec.x, b.thing.at[1] + vec.y, b.thing.at[2] + vec.z];
          return bodies.some((o) => o !== b && o.leave === null && o.thing.tone !== "ghost" && o.thing.look !== "ghost" && hits(boxOf(o.thing), { lo: probe, hi: probe }));
        });
      }
      b.plateAt = count;
      b.style = digitStyle(b.thing, b.capTone ?? b.thing.tone, isTray(b.thing) ? undefined : faceColour(b.thing.look, b.capTone ?? b.thing.tone), stuffOf(b.thing.look, b.capTone ?? b.thing.tone)?.kind);
      count += b.plates.length;
      if (b.style.pulse) glowing = true;
      const anchor = new THREE.Object3D();
      anchor.visible = false;
      anchor.userData.num = b.thing.num;
      signs.add(anchor);
      b.label = anchor;
    }
    // the caps: one batch for each stuff, the stuff of a cube of it
    for (const [tone, list] of capped) {
      const stuff = materialOf("cube", tone);
      // (a cap of a rounded stuff is a rounded cube: the stuff tells the side of a point by the shape)
      const capOf = stuffOf("cube", tone)?.round ? geometryOf("cube", tone) : capShape;
      const told = toldOf(stuff, capOf, list.length);
      const mesh = new THREE.InstancedMesh(told?.shape ?? capOf, stuff, list.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.raycast = () => {};
      caps.add(mesh);
      capMeshes.set(tone, mesh);
      if (told) capTold.set(tone, told);
    }
    if (marked > 0) {
      markers = new THREE.InstancedMesh(markShape, materialOf("cube", "wood"), marked);
      markers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      markers.raycast = () => {};
      caps.add(markers);
    }
    if (count === 0) return;
    faces = new Float32Array(count * 6);
    const shape = plateShape.clone();
    const data = {
      cell: new THREE.InstancedBufferAttribute(new Float32Array(count), 1),
      fill: new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4),
      edge: new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4),
      glow: new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4),
      fx: new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4),
    };
    data.fx.setUsage(THREE.DynamicDrawUsage);
    for (const b of bodies) {
      if (!b.plates || b.plateAt === undefined || !b.style || b.thing.num === undefined) continue;
      const cell = atlas.cellOf(b.thing.num);
      for (let j = 0; j < b.plates.length; j++) {
        const k = b.plateAt + j;
        data.cell.setX(k, cell);
        // each number a little its own: the pattern of its frost, its cracks, its coming is shifted by the name of its thing
        paint.set(b.style.tint);
        data.fill.setXYZW(k, paint.r, paint.g, paint.b, TILES.indexOf(b.style.tile));
        paint.set(b.style.second);
        data.edge.setXYZW(k, paint.r, paint.g, paint.b, hashOf(b.thing.id));
        paint.set(b.style.glow);
        data.glow.setXYZW(k, paint.r, paint.g, paint.b, hashOf(`${b.thing.id}/`));
      }
    }
    shape.setAttribute("aCell", data.cell);
    shape.setAttribute("aFill", data.fill);
    shape.setAttribute("aEdge", data.edge);
    shape.setAttribute("aGlow", data.glow);
    shape.setAttribute("aFx", data.fx);
    digits = new THREE.InstancedMesh(shape, digitStuff, count);
    digits.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    digits.name = "example-digits";
    digits.renderOrder = DIGIT_ORDER;
    digits.raycast = () => {};
    digits.onBeforeRender = chooseFaces;
    digitData = data;
    group.add(digits);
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
    }
    plates();
    for (const [key, list] of byKey) {
      const { look, tone, cells } = list[0].thing;
      // a bar clicked from the cubes of two numbers is two beams end to end, each of the stuff of its number
      const runs = cells && look === "ten" ? runsOf(cells) : null;
      if (runs) {
        runs.forEach((run, n) => {
          const whole = materialOf("ten", run.tone);
          const stuffRun = key.endsWith(":fade") ? fadeOf(whole) : whole;
          const toldRun = toldOf(stuffRun, beamOf(run.tone, run.from, run.count), list.length);
          const beam = new THREE.InstancedMesh(toldRun?.shape ?? beamOf(run.tone, run.from, run.count), stuffRun, list.length);
          beam.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          beam.raycast = () => {};
          shapes.add(beam);
          pools.push({ mesh: beam, bodies: list, told: toldRun, part: n > 0 });
          if (n === 0) return;
          // where two beams meet they are soldered with gold: a thin gold band round the joint
          const band = new THREE.InstancedMesh(solderOf(run.from), solder, list.length);
          band.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
          band.raycast = () => {};
          shapes.add(band);
          pools.push({ mesh: band, bodies: list, part: true });
        });
        continue;
      }
      // the tray of a crate has a shape of its own (a rim of boards, a tag on its front), by its size
      const tray = isTray(list[0].thing) ? trayOf(list[0].thing.size as Vec3) : null;
      const base = tray ? trayStuff() : materialOf(look, tone, cells);
      const stuff = key.endsWith(":fade") ? fadeOf(base) : base;
      const told = toldOf(stuff, tray ?? geometryOf(look, tone, cells), list.length);
      const mesh = new THREE.InstancedMesh(told?.shape ?? tray ?? geometryOf(look, tone, cells), stuff, list.length);
      if (roundModel(look, tone)) mesh.userData[ROUND] = lookMode() === "new";
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // a cell of snow takes the colour of the grass as it is pressed down: its batch has a colour for each cell
      if (look === "snow") for (let i = 0; i < list.length; i++) mesh.setColorAt(i, white);
      mesh.raycast = () => {};
      // a ghost is drawn after the solid things, so they are seen through it
      if (look === "ghost" || tone === "ghost") mesh.renderOrder = 1;
      shapes.add(mesh);
      pools.push({ mesh, bodies: list, told });
    }
    // the blocks of ice and of heat that stand, side by side as one group: what lives round them (flame, mist, light) belongs to the group (world/blockFx.ts)
    const groupsOf = (tone: Tone): Body[][] => {
      const list = bodies.filter((b) => b.thing.tone === tone && b.leave === null && b.thing.look !== "ghost").sort((a, b) => a.thing.at[0] - b.thing.at[0]);
      const groups: Body[][] = [];
      for (const b of list) {
        const last = groups[groups.length - 1];
        if (last && b.thing.at[0] - last[last.length - 1].thing.at[0] <= FIRE_APART) last.push(b);
        else groups.push([b]);
      }
      while (groups.length > FIRES) {
        // more groups than there is light for: the two nearest are one
        let k = 0;
        for (let i = 1; i < groups.length - 1; i++) if (groups[i + 1][0].thing.at[0] - groups[i][0].thing.at[0] < groups[k + 1][0].thing.at[0] - groups[k][0].thing.at[0]) k = i;
        groups.splice(k, 2, [...groups[k], ...groups[k + 1]]);
      }
      return groups;
    };
    const standing = bodies.filter((b) => b.leave === null && b.thing.look !== "ghost" && b.thing.tone !== "ghost");
    const taken = (p: Vec3, but?: Body): boolean => standing.some((o) => o !== but && (hits(boxOf(o.thing), { lo: p, hi: p }) || (o.cap !== undefined && hits(capBox(o.thing, o.cap), { lo: p, hi: p }))));
    // a block another stands against (over it, beside it) has no chipped corner: a chip is of a corner that stands free
    for (const b of standing) {
      const [x, y, z] = b.thing.at;
      b.joined = b.thing.look !== "cube" || [[0, 0.8, 0], [0.8, 0, 0], [-0.8, 0, 0], [0, 0, 0.8], [0, 0, -0.8]].some(([dx, dy, dz]) => taken([x + dx, y + dy, z + dz], b));
    }
    const boxAll = (list: Body[]): { lo: Vec3; hi: Vec3 } => {
      const lo: [number, number, number] = [Infinity, Infinity, Infinity];
      const hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
      for (const b of list) {
        const box = boxOf(b.thing);
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], box.lo[k]);
          hi[k] = Math.max(hi[k], box.hi[k]);
        }
      }
      return { lo, hi };
    };
    const hot = groupsOf("fire");
    // ice with heat within a block and a half of it is wet already: it shines, and drops run down it
    const heat = standing.filter((b) => b.thing.tone === "fire").map((b) => boxOf(b.thing));
    for (const b of standing) {
      if (b.thing.tone !== "ice") continue;
      const box = boxOf(b.thing);
      b.wet = heat.some((h) => hits({ lo: [box.lo[0] - 1.5, box.lo[1] - 0.5, box.lo[2] - 1.5], hi: [box.hi[0] + 1.5, box.hi[1] + 0.5, box.hi[2] + 1.5] }, h));
    }
    flameHomes = [];
    const flamesOf = (list: Body[]): FxGroup["flames"] => {
      const out: Flame[] = [];
      // each tongue is its block's: where it stands on the block is kept, and it goes with the block frame by frame (advance), so it neither waits for the block where the block is
      // going nor is left where the block was
      const add = (b: Body, at: Vec3, size: number, tall: number) => {
        const flame: Flame = { at, size, tall, seed: hashOf(`${b.thing.id}/${out.length}`), seen: true };
        out.push(flame);
        flameHomes.push({ flame, body: b, off: [at[0] - b.thing.at[0], at[1] - b.thing.at[1], at[2] - b.thing.at[2]] });
      };
      for (const b of list) {
        const t = b.thing;
        const spin = t.spin ?? 0;
        // the cells of the thing, and the cap on the head of a bar
        const cells: { at: Vec3; half: number }[] = t.look === "ten" ? Array.from({ length: TEN }, (_, r) => ({ at: [t.at[0] - Math.sin(spin) * (r - (TEN - 1) / 2), t.at[1] + Math.cos(spin) * (r - (TEN - 1) / 2), t.at[2]] as Vec3, half: 0.45 })) : [{ at: t.at, half: 0.485 }];
        if (b.cap !== undefined) {
          const along = capAlong(t, b.cap);
          cells.push({ at: [t.at[0] - Math.sin(spin) * along, t.at[1] + Math.cos(spin) * along, t.at[2]], half: b.cap / 2 });
        }
        cells.forEach(({ at, half }, k) => {
          const seed = hashOf(`${t.id}/${k}`);
          if (!taken([at[0], at[1] + half + 0.3, at[2]])) {
            // nothing over it: three high tongues on its top
            // (small and low when a block stands right behind it, or behind and one higher: its number is not to be hidden by this flame)
            const hides = taken([at[0], at[1], at[2] - half * 2]) || taken([at[0], at[1] + half * 2, at[2] - half * 2]);
            FLAME_TOPS.forEach(([x, z, size, tall], n) => add(b, [at[0] + x * half * 2, at[1] + half - 0.04, at[2] + z * half * 2], size * (0.85 + 0.3 * ((seed * (n + 3)) % 1)) * (hides ? 0.45 : 1), hides ? 1 : tall));
          } else {
            // under another block: a small tongue at each free side, low, so the number of the block above is not hidden
            for (const side of [-1, 1]) if (!taken([at[0] + side * (half + 0.3), at[1], at[2]])) add(b, [at[0] + side * (half + 0.02), at[1] - 0.1 + 0.3 * seed, at[2] + 0.2], FLAME_SIDE, 1.4);
          }
        });
      }
      return out;
    };
    const groups: FxGroup[] = [...hot.map((list) => ({ kind: "heat" as const, ...boxAll(list), flames: flamesOf(list) })), ...groupsOf("ice").map((list) => ({ kind: "ice" as const, ...boxAll(list), flames: [] }))];
    // the stones that heat and ice are taking away burn until they are gone
    const going = bodies.filter((b) => b.leave === "steam" && b.thing.tone === "fire");
    if (going.length > 0) groups.push({ kind: "heat", ...boxAll(going), flames: flamesOf(going), bare: true });
    // the treasure lights the ground under it: the amber warm, the moonstone blue
    const blocky = (list: Body[]) => list.filter((b) => !b.thing.cells && (b.thing.look === "cube" || b.thing.look === "ten" || b.thing.look === "hundred"));
    for (const tone of new Set(bodies.map((b) => b.thing.tone))) {
      const kind = stuffOfWay(theme, tone)?.kind;
      // (a floe that is ice by the stuff of its number, not by its tone, has the same frost and mist round it)
      if (kind !== "amber" && kind !== "moon" && kind !== "ice") continue;
      for (const list of groupsOf(tone).map(blocky)) if (list.length > 0) groups.push({ kind, ...boxAll(list), flames: [] });
    }
    fx.set(groups, GROUND + PLATFORM_HIGH);
    fires = hot.map((list) => {
      const box = boxAll(list);
      const cells = list.reduce((n, b) => n + (b.thing.look === "ten" ? TEN : 1), 0);
      return { at: [(box.lo[0] + box.hi[0]) / 2, (box.lo[1] + box.hi[1]) / 2, box.hi[2] + 0.3] as Vec3, bright: Math.min(FIRE_MOST, FIRE_LEAST + cells * FIRE_EACH) };
    });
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
      next.push({ thing: t, key: keyOf(t), from: t.at, via: [], moveStart: start, moveTime: 0, turnFrom: t.turn ?? 0, spinFrom: t.spin ?? 0, popStart: start, rise: true, leave: null, leaveStart: 0, label: null, litFrom: start, ...marksOf(t, t0) });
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
      // a number that changed comes anew once the thing has come to its place
      litFrom: b.thing.num !== t.num ? start + time : b.litFrom,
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
      litFrom: start,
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
    const keyOf = (t: Thing) => `${t.look}:${t.tone}${t.cells ? `:${t.cells.join(",")}` : ""}${isTray(t) ? `:tray:${(t.size ?? []).join("x")}` : ""}`;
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
          const first = going.findIndex((o) => (o.thing.order ?? 0) === (b.thing.order ?? 0)) === i;
          if (b.thing.tone === "ice") {
            // it hisses and sinks; a column of white steam stands over it; a puddle is left on the ground, and dries
            later(b.leaveStart, () => fx.steam([at[0], at[1] + 0.3, at[2]]));
            later(b.leaveStart + MELT_TIME, () => fx.puddle([at[0], GROUND, at[2]]));
            if (first) cue(b.leaveStart, "iceMelt");
          } else {
            // the stone has gone out: grey ash that falls apart
            later(b.leaveStart + MELT_TIME, () => debris.burst(at, C.ASH, true));
          }
          if (first) cue(b.leaveStart + MELT_TIME * 0.3, "steam");
        }
        if (leave === "burst" || leave === "crumble") {
          const at = b.thing.at;
          const colour = colourOfTone(theme, b.thing.tone);
          later(b.leaveStart, () => {
            // a bar or a plate bursts all along its length
            const half = (sizeOf(b.thing)[1] - 1) / 2;
            for (let k = -half; k <= half; k += half > 0 ? Math.max(1, half / 2) : 1) debris.burst([at[0], at[1] + k * Math.cos(b.thing.spin ?? 0), at[2]], colour, leave === "crumble");
          });
          if (leave === "burst") cue(b.leaveStart, "burst");
        }
        next.push(b);
      });
    const leftAt = going.length === 0 ? t0 : leave === "burst" ? t0 + (going.length - 1) * burstGap + POP_TIME / 2 : leave === "steam" ? t0 + (pairs.length - 1) * burstGap + MELT_TIME + 0.05 : t0 + leaveTime;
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
      next.push({ ...b, thing: t, key: keyOf(t), from: pose.at, via: t.via ?? [], moveStart: start, moveTime: time, turnFrom: pose.turn, spinFrom: pose.spin, popStart: b.popStart !== null && now - b.popStart < POP_TIME ? b.popStart : null, leave: null, leaveStart: 0, label: null, litFrom: b.thing.num !== t.num ? start + time : b.litFrom });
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
    let landed = 0;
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
      next.push({ thing: t, key: keyOf(t), from, via: t.via ?? [], moveStart, moveTime: time, turnFrom: t.turn ?? 0, spinFrom: t.spin ?? 0, popStart: start, leave: null, leaveStart: 0, label: null, litFrom: start });
      popsEnd = Math.max(popsEnd, goes ? moveStart + time : start + POP_TIME);
      if (!(leave === "merge" && going.length > 0) && leave !== "crumble") cue(start, popOf(t));
      // a floe that lands throws a few chips of ice; a stone of heat a sheaf of embers, and the flames are pressed flat and stand higher after
      if (weighty(t) && !goes && landed++ < LANDS_MOST) {
        const at = t.at;
        if (t.tone === "ice") later(start + LAND_TIME, () => debris.burst([at[0], at[1] - 0.3, at[2] + 0.4], C.ICE_CHIP, true));
        else later(start + LAND_TIME, () => {
          fx.sparks([at[0], at[1] + 0.4, at[2]]);
          fx.flare();
        });
      }
    });
    if (leave === "merge" && going.length > 0 && fresh.length > 0) cue(popFrom, "click");
    for (const t of things) timedEnd = Math.max(timedEnd, beatsOf(t, t0));
    bodies = next;
    // the numbers that come in this step: the picture is drawn until the last has cooled, and the first is heard (one sound a step: the things have their own)
    let firstLit = Infinity;
    let firstTone: Tone | null = null;
    litUntil = t0;
    for (const b of bodies) {
      if (b.thing.num === undefined || b.leave !== null) continue;
      const at = b.numFrom ?? b.litFrom;
      if (at === undefined || at === null || at < t0) continue;
      if (at < firstLit) {
        firstLit = at;
        firstTone = b.thing.tone;
      }
      litUntil = Math.max(litUntil, at + DIGIT_COME + DIGIT_COOL);
    }
    // frost that grows into a number crunches, a crust that cracks into one snaps
    if (Number.isFinite(firstLit)) cue(firstLit + (firstTone === "ice" || firstTone === "fire" ? LAND_TIME : 0), firstTone === "ice" ? "iceFrost" : firstTone === "fire" ? "fireCrack" : "number");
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
    cheap(on) {
      cheapNow = on;
      dirty = true;
    },
    theme(next) {
      theme = next;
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
          digitTime.value = tick.still ? 0 : now;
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
          const burning = fires.length > 0;
          const waver = tick.still ? 1 : fireGlow(now) / FIRE_GLOW_MID;
          // the ice lives too: its glints flash and its drops run
          const icy = !tick.still && bodies.some((b) => b.thing.tone === "ice" && b.leave === null);
          blocks.update(
            tick.still ? 0 : now,
            nightNow,
            !cheapNow,
            fires.map((f) => {
              // the blocks are lit where they stand in the world
              vec.set(f.at[0], f.at[1], f.at[2]).applyMatrix4(group.matrixWorld);
              return { at: [vec.x, vec.y, vec.z], bright: f.bright * waver };
            }),
          );
          // every tongue of flame goes with its block: as the block is stood, moved, or taken away
          for (const h of flameHomes) {
            const pose = poseOf(h.body);
            h.flame.at = [pose.at[0] + h.off[0], pose.at[1] + h.off[1] * pose.height, pose.at[2] + h.off[2]];
            h.flame.seen = pose.scale > 0.5;
          }
          const alive = fx.advance(now, nightNow, tick.still, waver, cheapNow);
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
          // a number that is coming or cooling, the gold of an answer that breathes, and the night that comes (the numbers glow more by night)
          const numbers = !tick.still && (now <= litUntil || glowing);
          const dusk = digits !== null && Math.abs(nightNow - nightWas) > 1e-3;
          const moving = now <= settledAt + POP_TIME || dirty || (burning && !tick.still) || lively || fading || lit || numbers || dusk;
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
          return moving || flying || icy || alive;
        },
        dispose: () => stage.dispose(),
      };
    },
    dispose() {
      clearPools();
      blocks.dispose();
      fx.dispose();
      debris.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      atlas.dispose();
      digitTiles.dispose();
      planks.dispose();
      earth.dispose();
      capShape.dispose();
      markShape.dispose();
      digitStuff.dispose();
      plateShape.dispose();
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
