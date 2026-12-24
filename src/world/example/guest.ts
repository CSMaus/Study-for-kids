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
import { FOOD_SCALE, modelParts } from "./models";
import { POP_TIME, ease, legsOf, pointOnWay, popScale } from "./motion";
import * as C from "./palette";
import { FACE_OUT, GROUND, LABEL_LIFT, LABEL_SIZE, TEN, onFace, onTopCell, sizeOf, type Leave, type Look, type Thing, type Tone } from "./scene";

/**
 * the drawing of the examples of the sandbox: a guest of the world (guest.ts) that shows one scene of an example after another. a thing keeps its name from scene to scene, so a
 * thing that is in both goes from its first place to its second on a low arc (or hopping through the points on its way), a new thing pops in like a spring, and a thing that is gone
 * leaves as the step says: it bursts into pieces, clicks into the bar that takes its place, crumbles, shrinks or walks away. the things of one look and one colour are one pool of
 * instances, one call to the screen; the numbers over them are small round signs. the time is the world's, given each frame; with less motion every scene stands at once.
 *
 * what happens is told out as cues (a pop, a burst, a click, a crumble, a move, a hop) for the page to give a sound to, and when the scene has come to rest the page is told so.
 */

export type Cue = "pop" | "burst" | "click" | "crumble" | "move" | "hop" | "steam";

export type ExampleListener = { cue?: (cue: Cue) => void; settled?: () => void };

export type ExampleStage = {
  /** the group of the scene, which the world adds as a guest */
  object: THREE.Group;
  /** shows a scene: what is gone leaves by `leave`; `instant` stands it at once */
  show(things: readonly Thing[], leave: Leave, instant: boolean): void;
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
  leave: Leave | null;
  leaveStart: number;
  label: THREE.Sprite | null;
};

type Pool = { mesh: THREE.InstancedMesh; bodies: Body[] };

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
const same = (a: Vec3, b: Vec3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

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

  const geometryOf = (look: Look, tone: Tone, cells?: readonly Tone[]): THREE.BufferGeometry => {
    const parts = modelParts(look, tone);
    const key = cells ? `cells:${cells.join(",")}` : parts ? `${look}:${tone}` : look;
    let g = geometries.get(key);
    if (g) return g;
    if (cells) g = cellsBar(cells);
    else if (parts) {
      // a model stands on its feet at 0: it is lowered by half its height, so its place is its middle, as a cube's is
      g = modelGeometry(parts, look === "bunny" || look === "cat" ? 1 : FOOD_SCALE);
      g.translate(0, -sizeOf({ look })[1] / 2, 0);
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
    const key = cells ? "cells" : model ? "model" : element ?? `${seeThrough ? "ghost" : "toy"}:${tone}`;
    let m = materials.get(key);
    if (m) return m;
    if (cells) m = new THREE.MeshLambertMaterial({ map: toy, vertexColors: true });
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

  /** where a body is now, how it is turned and how large it is */
  const poseOf = (b: Body): { at: Vec3; turn: number; spin: number; scale: number } => {
    const t = b.thing;
    const p = b.moveTime > 0 ? (now - b.moveStart) / b.moveTime : 1;
    let at = p >= 1 ? t.at : p <= 0 ? b.from : pointOnWay(b.from, b.via, t.at, p, b.via.length > 0 || t.hop === true);
    const k = ease(p);
    const turn = b.turnFrom + ((t.turn ?? 0) - b.turnFrom) * k;
    const spin = b.spinFrom + ((t.spin ?? 0) - b.spinFrom) * k;
    let scale = b.popStart === null ? 1 : popScale(now - b.popStart);
    if (b.leave !== null) {
      const gone = now - b.leaveStart;
      if (gone >= 0) {
        if (b.leave === "burst" || b.leave === "crumble" || b.leave === "steam") scale = 0;
        else if (b.leave === "walk") {
          const q = Math.min(1, gone / WALK_TIME);
          at = pointOnWay(t.at, [], [t.at[0] + WALK_AWAY, t.at[1], t.at[2]], q);
          scale = q > 1 - FROM_WAIT / 2 ? Math.max(0, (1 - q) / (FROM_WAIT / 2)) : 1;
        } else scale = Math.max(0, 1 - gone / (b.leave === "merge" ? MERGE_TIME : SHRINK_TIME));
      }
    }
    return { at, turn, spin, scale };
  };

  const write = () => {
    for (const pool of pools) {
      pool.bodies.forEach((b, i) => {
        const { at, turn, spin, scale } = poseOf(b);
        const size = b.thing.look === "plank" ? sizeOf(b.thing) : ([1, 1, 1] as Vec3);
        dummy.position.set(...at);
        dummy.rotation.set(0, turn, spin, "YXZ");
        const s = Math.max(scale, GONE);
        dummy.scale.set(size[0] * s, size[1] * s, size[2] * s);
        dummy.updateMatrix();
        pool.mesh.setMatrixAt(i, dummy.matrix);
        if (b.label) {
          const half = (sizeOf(b.thing)[1] * Math.abs(Math.cos(spin)) + sizeOf(b.thing)[0] * Math.abs(Math.sin(spin))) / 2;
          // a cube's sign on its front face (scene.ts labelPoint), so in a tower each number is on its own cube; the others over the top
          if (onFace(b.thing.look)) b.label.position.set(at[0], at[1], at[2] + (sizeOf(b.thing)[2] / 2) * Math.max(scale, 0) + FACE_OUT);
          else if (onTopCell(b.thing) && Math.abs(spin) < 1e-3) b.label.position.set(at[0], at[1] + (sizeOf(b.thing)[1] / 2 - 0.5) * Math.max(scale, 0), at[2] + (sizeOf(b.thing)[2] / 2) * Math.max(scale, 0) + FACE_OUT);
          else b.label.position.set(at[0], at[1] + half * Math.max(scale, 0) + SIGN_LIFT, at[2]);
          b.label.visible = scale > GONE && (b.popStart === null || now >= b.popStart);
          b.label.scale.setScalar(SIGN_SIZE * Math.min(1, Math.max(scale, 0)) * ((b.label.userData.grow as number | undefined) ?? 1));
        }
      });
      pool.mesh.instanceMatrix.needsUpdate = true;
      pool.mesh.boundingSphere = null;
    }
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
      const list = byKey.get(b.key) ?? [];
      list.push(b);
      byKey.set(b.key, list);
      b.label = null;
      if (b.thing.num !== undefined) {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTexture(b.thing.num, b.thing.answer === true && b.thing.look !== "tile"), depthTest: false, transparent: true, fog: false }));
        sprite.renderOrder = SIGN_ORDER;
        sprite.onBeforeRender = growSign;
        sprite.visible = false;
        signs.add(sprite);
        b.label = sprite;
      }
    }
    for (const list of byKey.values()) {
      const { look, tone, cells } = list[0].thing;
      const mesh = new THREE.InstancedMesh(geometryOf(look, tone, cells), materialOf(look, tone, cells), list.length);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.raycast = () => {};
      // a ghost is drawn after the solid things, so they are seen through it
      if (look === "ghost" || tone === "ghost") mesh.renderOrder = 1;
      shapes.add(mesh);
      pools.push({ mesh, bodies: list });
    }
  };

  const later = (at: number, run: () => void) => events.push({ at, run });
  const cue = (at: number, name: Cue) => later(at, () => listener.cue?.(name));

  const show = (things: readonly Thing[], leave: Leave, instant: boolean) => {
    const t0 = now;
    events = [];
    const before = new Map(bodies.filter((b) => b.leave === null).map((b) => [b.thing.id, b]));
    const keyOf = (t: Thing) => `${t.look}:${t.tone}${t.cells ? `:${t.cells.join(",")}` : ""}`;
    const next: Body[] = [];
    // a thing is the same thing by its name: when its colour or its look changes, it changes in its place
    const names = new Set(things.map((t) => t.id));
    const going = [...before.values()].filter((b) => !names.has(b.thing.id));
    if (instant) {
      bodies = things.map((t) => ({ thing: t, key: keyOf(t), from: t.at, via: [], moveStart: t0, moveTime: 0, turnFrom: t.turn ?? 0, spinFrom: t.spin ?? 0, popStart: null, leave: null, leaveStart: 0, label: null }));
      pool();
      write();
      settledAt = t0;
      settledSent = false;
      dirty = true;
      return;
    }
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
    if (moving.length > 0 && !hopped) cue(moveFrom, "move");
    // what is new pops in, one after another; after the moves, or at once when it takes the place of what clicked or crumbled
    const fresh = things.filter((t) => !staying.includes(t));
    const popGap = clamp(POP_SPAN / Math.max(1, fresh.length), POP_GAP);
    const popFrom = leave === "merge" && going.length > 0 ? t0 + MERGE_TIME : leave === "crumble" ? t0 : moving.length > 0 ? movesEnd : leftAt;
    let popsEnd = popFrom;
    fresh.forEach((t, i) => {
      const start = popFrom + (t.order ?? i) * (leave === "crumble" || (leave === "merge" && going.length > 0) ? 0 : popGap);
      const from = t.from ?? t.at;
      const goes = t.from !== undefined && !same(t.from, t.at);
      const moveStart = start + POP_TIME * FROM_WAIT;
      const time = goes ? (t.via?.length ? HOP_TIME * legsOf(t.via) : MOVE_TIME) : 0;
      next.push({ thing: t, key: keyOf(t), from, via: t.via ?? [], moveStart, moveTime: time, turnFrom: t.turn ?? 0, spinFrom: t.spin ?? 0, popStart: start, leave: null, leaveStart: 0, label: null });
      popsEnd = Math.max(popsEnd, goes ? moveStart + time : start + POP_TIME);
      if (!(leave === "merge" && going.length > 0) && leave !== "crumble") cue(start, "pop");
    });
    if (leave === "merge" && going.length > 0 && fresh.length > 0) cue(popFrom, "click");
    bodies = next;
    settledAt = Math.max(leftAt, movesEnd, popsEnd);
    settledSent = false;
    pool();
    write();
    dirty = true;
  };

  const stage: ExampleStage = {
    object: group,
    show,
    burst(at, colour) {
      debris.burst(at, colour);
      listener.cue?.("burst");
      dirty = true;
    },
    setListener(next) {
      listener = next;
    },
    heads(list) {
      words.children.forEach((s) => (s as THREE.Sprite).material.dispose());
      words.clear();
      for (const head of list) {
        const map = wordTexture(head.text);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, fog: false }));
        sprite.renderOrder = SIGN_ORDER;
        sprite.userData.text = head.text;
        sprite.position.set(head.at[0], GROUND + WORD_LIFT, head.at[2]);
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
          if (tick.still && (events.length > 0 || settledAt > now)) {
            // less motion: nothing goes or grows, the scene stands as it ends, and no sound is made for what is not seen
            events = [];
            show(
              bodies.filter((b) => b.leave === null).map((b) => b.thing),
              "shrink",
              true,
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
          const moving = now <= settledAt + POP_TIME || dirty || (burning && !tick.still);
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
    },
  };
  return stage;
}
