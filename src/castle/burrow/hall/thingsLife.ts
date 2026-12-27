import type * as THREE from "three";
import { DIGIT_SHARE, createDigitAtlas } from "@/world/example/digits";
import * as C from "@/world/example/palette";
import * as W from "@/world/palette";
import { dataTexture, raw } from "../../kit/library";
import type { Live } from "../../types";
import { CELLS, built, covered, lengthOf, record } from "./bridge";
import { laidPoses, lyingPose, overPose, stage, type Pose, type StageSound } from "./bridgeStage";
import { BANK, BEAM_SPOT, EDGE } from "./data";
import { rootGeometry } from "./life";
import * as P from "./palette";
import type { RootBlock } from "./roots";
import { BARK_BLOCKS } from "./sheets";
import { PLANKS, SOFT_BLOCKS, SOFT_RELIEF, softCounted, softLaid, softMaps, type SoftMaps } from "./softHall";
import { BOARD_SHEET, boardPixels } from "./thingSheets";
import { ARCH, ARCH_FEET, ARCH_WAY, BOARD, BOARDS, CELL, CHEST, LEDGE, MUSHROOM, NOTCHES, POLES, POST, RAIL, SMALL, TIES, archOut, capBoxes, chestBoxes, notchBlocks, poleBlocks, stemBoxes, woodBlocks, type ToneBox } from "./things";

/**
 * the things of the hall as they are drawn (things.ts has their numbers): the poles of the bridge with their notches and the post with its 7, the five boards in the beam, the dust in
 * the beam, the mushroom lantern and the arch, the ledge with the chest. each kind of stuff is one shape: the wood with the bark of the hall's roots, the boards with their own painted
 * picture, the earth of the ledge, what is painted by a colour to a face and lit, what gives light by itself. the numbers are cut into the wood the way the numbers of the world's
 * blocks are (world/example/digits.ts: the same figures from the same picture, burnt into wood with a scorched rim), drawn here by a small picture of their own, since these things
 * are no blocks of the world. the light of a free notch, of the lantern on the floor and of the lock of the chest are clear sheets laid by addition, no lamps; the lantern alone has a
 * lamp, small, for the arch and the floor by it.
 *
 * the boards answer the hero (bridgeStage.ts has the riddle): one taken goes up onto the shoulder by an arc, one put down raises dust, one laid into the bridge slides into the poles
 * and is seated end after end, one too long lies as a slope, flashes ginger over the far bank and slides back. the light of a cell goes out under a board. when the seventh cell is
 * shut the lantern flares, the hall is a quarter lighter for good, a wave of light runs along the river (life.ts draws it) and what the bridge was built of is burnt into the rail.
 * with less motion a board is at once where it goes, no wave runs, the dust stands and the lock does not glint. by night above the dust is silver with the beam.
 */

type Three = typeof THREE;
type V3 = readonly [number, number, number];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const RAD = Math.PI / 180;
/** how much of the light the dark wet wood of the poles, the post and the arch gives back, to the roots of the vault */
const WET = 0.72;
/** the boards lie right under the lamp of the beam: they give back this much of it, so their honey is not burnt out to yellow */
const IN_BEAM = 0.74;
/** the poles are old pale wood, lighter than the water under them is: this many times the bark of the roots */
const PALE = 1.9;
/** how strong the light of a free notch is: on its wood (the seat and the wall), and in the window between the two poles; weaker than the river */
const NOTCH_LIGHT = 0.5;
const WINDOW_LIGHT = 0.3;
/** how far a sheet of light hangs before the face it lights (it is no paint on the face: nearer than 0.03 it would flicker against it) */
const LIGHT_OFF = 0.05;

/** a shape being gathered of four-cornered faces: each has its corners, its normal, and may have places on a picture, a colour, and two numbers of its own */
class Faces {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly uv: number[] = [];
  readonly colour: number[] = [];
  readonly own: number[] = [];
  readonly index: number[] = [];

  face(c: readonly V3[], n: V3, o: { uv?: readonly (readonly [number, number])[]; colour?: number; shade?: number; own?: readonly [number, number] } = {}): void {
    // the corners are taken round the way that shows the face from the side its normal points to
    const [e, f] = [add(c[1], c[0], -1), add(c[3], c[0], -1)];
    const facing = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
    const first = this.position.length / 3;
    const plain: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const tint = raw(o.colour ?? 0);
    for (const k of facing >= 0 ? [0, 1, 2, 3] : [0, 3, 2, 1]) {
      this.position.push(...c[k]);
      this.normal.push(...n);
      this.uv.push(...(o.uv ?? plain)[k]);
      this.colour.push(tint.r * (o.shade ?? 1), tint.g * (o.shade ?? 1), tint.b * (o.shade ?? 1));
      this.own.push(...(o.own ?? [0, 0]));
    }
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  /** a box that stands straight, of one colour; its under side is a little darker, its top a little lighter */
  box(min: V3, max: V3, colour: number, shade = 1): void {
    const p = (x: number, y: number, z: number): V3 => [x ? max[0] : min[0], y ? max[1] : min[1], z ? max[2] : min[2]];
    this.face([p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1)], [0, 1, 0], { colour, shade: shade * 1.08 });
    this.face([p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)], [0, -1, 0], { colour, shade: shade * 0.7 });
    this.face([p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)], [1, 0, 0], { colour, shade: shade * 0.92 });
    this.face([p(0, 0, 0), p(0, 1, 0), p(0, 1, 1), p(0, 0, 1)], [-1, 0, 0], { colour, shade: shade * 0.86 });
    this.face([p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)], [0, 0, 1], { colour, shade });
    this.face([p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0)], [0, 0, -1], { colour, shade: shade * 0.8 });
  }

  geometry(three: Three, has: { normal?: boolean; uv?: boolean; colour?: boolean; own?: boolean }): THREE.BufferGeometry {
    const g = new three.BufferGeometry();
    g.setAttribute("position", new three.Float32BufferAttribute(this.position, 3));
    if (has.normal) g.setAttribute("normal", new three.Float32BufferAttribute(this.normal, 3));
    if (has.uv) g.setAttribute("uv", new three.Float32BufferAttribute(this.uv, 2));
    if (has.colour) g.setAttribute("color", new three.Float32BufferAttribute(this.colour, 3));
    if (has.own) g.setAttribute("own", new three.Float32BufferAttribute(this.own, 2));
    g.setIndex(this.index);
    return g;
  }
}

/** a number cut into a face: the middle of its plate, the two ways of the plate (to the right of the figure and up it, each half a side long), the number, the colour inside the cut and of its rim */
type Cut = { at: V3; right: V3; up: V3; n: number; inside: number; rim: number };

/**
 * each board as a shape of its own, since each is taken and carried (bridgeStage.ts says where it is): about the middle of its under side, x along it (east when it is not turned), y up
 * out of its top, z across it (south); and its number, cut at its west end
 */
function boards(three: Three): { geometry: THREE.BufferGeometry; cut: Cut }[] {
  const { width, height, row, side } = BOARD_SHEET;
  // (a row of the picture counted from its top is this far up the texture)
  const v = (r: number): number => 1 - r / height;
  const [s0, s1] = [v(BOARDS.length * row + 0.5), v(BOARDS.length * row + side - 0.5)];
  const joints = softCounted("plank").joints;
  return BOARDS.map((b, k) => {
    const faces = new Faces();
    // (the place of each corner on the old painted picture of the boards: the nicks, the chip and the moss are taken from it, `markPixels`)
    const marks: number[] = [];
    type Places = readonly (readonly [number, number])[];
    const lay = (c: readonly V3[], n: V3, uv: Places, mark: Places): void => {
      faces.face(c, n, { uv });
      marks.push(...mark.flat());
    };
    const [hl, ht, hw] = [(b.n * CELL) / 2, BOARD.thick / 2, BOARD.wide / 2];
    const p = (l: number, t: number, a: number): V3 => [l * hl, ht + t * ht, a * hw];
    const u1 = (b.n * CELL * 16) / width;
    const [t0, t1] = [v(k * row), v((k + 1) * row)];
    // the wood (softHall.ts): a board is one board of the soft sheet, its fibres along it, from past the joint of that board on; its under side is another board of the sheet, its
    // long sides a thin strip of the first, its ends a thin slice across it
    const along = (board: number): readonly [number, number] => {
      const from = joints[board] + GRAIN.clear;
      return [from, from + (b.n * CELL) / GRAIN.long];
    };
    const across = (board: number, share: number): number => (board + GRAIN.edge + (1 - GRAIN.edge * 2) * share) / PLANKS;
    const [top, under] = [k % PLANKS, (k + 2) % PLANKS];
    const [[a0, a1], [b0, b1]] = [along(top), along(under)];
    lay([p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1)], [0, 1, 0], [[across(top, 0), a0], [across(top, 0), a1], [across(top, 1), a1], [across(top, 1), a0]], [[0, t0], [u1, t0], [u1, t1], [0, t1]]);
    lay([p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)], [0, -1, 0], [[across(under, 0), b0], [across(under, 0), b1], [across(under, 1), b1], [across(under, 1), b0]], [[0, s0], [u1, s0], [u1, s1], [0, s1]]);
    for (const a of [-1, 1]) {
      const [e0, e1] = [across(under, 0.5 + a * GRAIN.side), across(under, 0.5 + a * GRAIN.side + GRAIN.thin)];
      lay([p(-1, -1, a), p(1, -1, a), p(1, 1, a), p(-1, 1, a)], [0, 0, a], [[e0, b0], [e0, b1], [e1, b1], [e1, b0]], [[0, s1], [u1, s1], [u1, s0], [0, s0]]);
    }
    for (const l of [-1, 1]) {
      const at = l < 0 ? a0 : a1;
      lay([p(l, -1, -1), p(l, -1, 1), p(l, 1, 1), p(l, 1, -1)], [l, 0, 0], [[across(top, 0), at], [across(top, 1), at], [across(top, 1), at + GRAIN.thin], [across(top, 0), at + GRAIN.thin]], [[0, s1], [0.25, s1], [0.25, s0], [0, s0]]);
    }
    // its number at its west end: 0.6 of the width of the board high, read by one who looks east along it
    const half = (BOARD.wide * 0.6) / DIGIT_SHARE / 2;
    const cut: Cut = { at: [-hl + 0.12 + half, BOARD.thick + 0.008, 0], right: [0, 0, half], up: [half, 0, 0], n: b.n, inside: C.DIGIT_BURNT, rim: W.BLOCK_CRATE_SCORCH };
    const geometry = faces.geometry(three, { normal: true, uv: true });
    geometry.setAttribute("markUv", new three.Float32BufferAttribute(marks, 2));
    return { geometry, cut };
  });
}

/**
 * the wood of a board on the soft sheet: a whole sheet along a board would be `long` blocks of it (the longest board, 8 blocks, with room to begin past a joint: `clear` of the
 * sheet from the joint); `edge` of the width of a board of the sheet is left at each side, where its gap is; a long side of a board is a strip `thin` of that width, `side` from
 * the middle
 */
const GRAIN = { long: 9.5, clear: 0.06, edge: 0.1, side: 0.2, thin: 0.06 } as const;

/** what is cut into the boards and grows on them, alone (thingSheets.ts paints it with the old wood): the nicks at the middle of every cell, the chip, the strip of moss. nothing elsewhere */
function markPixels(): Uint8ClampedArray {
  const painted = boardPixels();
  const out = new Uint8ClampedArray(painted.length);
  const kept: readonly number[] = [P.BOARD.cut, P.MOSS.tip, P.MOSS.light, P.MOSS.body];
  for (let i = 0; i < painted.length; i += 4) {
    if (!kept.includes((painted[i] << 16) | (painted[i + 1] << 8) | painted[i + 2])) continue;
    out.set(painted.subarray(i, i + 3), i);
    out[i + 3] = 255;
  }
  return out;
}

/** the board on the shoulder: how high over the feet it lies, how far to the right of the middle of the body, how far its ends swing (degrees) and how fast, as the hero walks */
const SHOULDER = { high: 1.45, right: 0.25, swing: 6, rate: 9 } as const;
/** how a board lies at a moment: the middle of its under side, how it is turned, tipped about its length and lifted at its far end (radians), how long it is drawn */
type Stance = { x: number; y: number; z: number; yaw: number; roll: number; pitch: number; long: number };
/**
 * how long each move of a board takes (seconds), and how high it swings on its way: taken from the ground and off the bridge onto the shoulder, put on the ground, slid into the poles
 * (its near end is seated at `seat` of the way, its far end at the end of it, lifted by `tip` degrees till then); one too long lies `lie` (it comes there in `come`), flashes twice over
 * the far bank and slides back in `back`
 */
const MOVES = { taken: 0.3, off: 0.3, put: 0.25, laid: 0.4, arc: 0.4, low: 0.15, seat: 0.6, tip: 9, lie: 0.4, come: 0.15, back: 0.3 } as const;
/** the dust a board put down raises: so many crumbs, for so long, so far out and up */
const PUFF = { crumbs: 8, long: 0.45, out: 0.55, up: 0.35 } as const;
/** the built bridge: the lantern flares and settles brighter, the hall comes to its new light in `rise` seconds, the record is burnt from `burn` seconds on */
const BUILT = { rise: 1.8, burn: 0.7, flare: 2.2, lamp: 1.4, done: 1000 } as const;
/** a board nearer to the eye than this is seen through */
const SEEN_THROUGH = 1.5;
const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** how far the planed face of the post stands out of it */
const FACE_OUT = 0.03;
/** the 7 of the post by the first notch, on its two planed faces: the east one (one who comes along the bank from the boards reads it) and the west one (from under the stair) */
function postCuts(): Cut[] {
  const [y, z] = [POST.y0 + (POST.face.low + POST.face.high) / 2, (POST.z0 + POST.z1) / 2];
  const half = POST.figure / DIGIT_SHARE / 2;
  const cut = (at: V3, right: V3, up: V3): Cut => ({ at, right, up, n: POLES.cells, inside: P.POLE.cut, rim: P.POLE.faceEdge });
  return [cut([POST.x1 + FACE_OUT + 0.006, y, z], [0, 0, -half], [0, half, 0]), cut([POST.x0 - FACE_OUT - 0.006, y, z], [0, 0, half], [0, half, 0])];
}

/** the picture of the numbers has this many of them along its side (world/example/digits.ts, `CELLS`: it is not told outside that file) */
const ATLAS_CELLS = 16;
/** the grid a figure is cut on, to a plate (the same file, `GRID`) */
const CUT_GRID = 64;

/** (`order` is which sign of a row it is, for what is burnt sign after sign; a number cut by itself has none, and is the first) */
const CUT_VERTEX = /* glsl */ `
attribute vec2 own;
attribute vec3 color;
attribute vec3 rim;
attribute float order;
varying vec2 vUv;
varying vec2 vCell;
varying vec3 vInside;
varying vec3 vRim;
varying float vOrder;
void main() {
  vUv = uv;
  vCell = own;
  vInside = color;
  vRim = rim;
  vOrder = order;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
/** a sign of a sum is burnt this long after the one before it (seconds) */
const BURN_EVERY = 0.25;
/**
 * what is cut at a place of a plate, 1 inside the cut: a figure out of the picture of the numbers, or a sign drawn here (a plate whose place in the picture is -1 is a plus, -2 an
 * equals), with the rim one step of the grid wide round it. a sign of a row is not there before it is burnt, glows when it is, and its rim smoulders after
 */
const CUT_DEEP = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uBurn;
uniform float uSmoulder;
uniform float uTime;
uniform vec3 uEmber;
varying vec2 vUv;
varying vec2 vCell;
varying float vOrder;
float mark(vec2 at, float grow) {
  vec2 c = abs(at - 0.5);
  if (vCell.x < -1.5) return step(c.x, 0.14 + grow) * step(abs(c.y - 0.07), 0.03 + grow);
  return max(step(c.x, 0.14 + grow) * step(c.y, 0.036 + grow), step(c.y, 0.14 + grow) * step(c.x, 0.036 + grow));
}
float deep(vec2 at) {
  float figure = texture2D(uAtlas, (max(vCell, 0.0) + clamp(at, 0.004, 0.996)) / ${ATLAS_CELLS}.0).r;
  return vCell.x < -0.5 ? 0.47 * mark(at, (1.0 + uSmoulder) / ${CUT_GRID}.0) + 0.53 * mark(at, 0.0) : figure;
}
float age() { return uBurn - vOrder * ${BURN_EVERY}; }
float ember(float hot) { return clamp(hot + uSmoulder * (0.5 + 0.22 * sin(uTime * 2.1 + vOrder * 1.9)), 0.0, 1.0); }`;
/** a number cut into wood: the figure alone, on the steps of its grid, dark inside, darker under its upper wall, with a rim one step wide of the colour told */
const CUT = /* glsl */ `
${CUT_DEEP}
uniform float uLit;
varying vec3 vInside;
varying vec3 vRim;
void main() {
  if (age() < 0.0) discard;
  vec2 q = (floor(vUv * ${CUT_GRID}.0) + 0.5) / ${CUT_GRID}.0;
  float d = deep(q);
  float inside = step(0.5, d);
  // (the rim of what smoulders is wider: it is what glows)
  float rim = (1.0 - inside) * step(0.455 - 0.07 * uSmoulder, d);
  if (inside + rim < 0.5) discard;
  float shade = inside * (1.0 - step(0.5, deep(q + vec2(0.0, 1.5 / ${CUT_GRID}.0))));
  vec3 colour = (inside > 0.5 ? vInside * (1.0 - 0.4 * shade) : vRim) * uLit;
  float hot = exp(-age() * 1.4);
  colour = mix(colour, uEmber * (0.9 + 0.6 * hot), rim * ember(hot)) + uEmber * inside * hot * 0.8;
  gl_FragColor = vec4(colour, 1.0);
}`;
/** the scorch of what was burnt, on the wood round each sign: brown, and ginger while the sign is hot and where it still smoulders (it breathes) */
const CUT_GLOW = /* glsl */ `
${CUT_DEEP}
varying vec3 vRim;
void main() {
  if (age() < 0.0) discard;
  vec2 q = (floor(vUv * ${CUT_GRID}.0) + 0.5) / ${CUT_GRID}.0;
  float near = 0.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.7854;
    vec2 way = vec2(cos(a), sin(a)) / ${CUT_GRID}.0;
    near += step(0.5, deep(q + way * 2.5)) + 0.5 * step(0.5, deep(q + way * 5.0));
  }
  float hot = exp(-age() * 1.4);
  float around = (near / 12.0) * (1.0 - step(0.5, deep(q)));
  gl_FragColor = vec4(mix(vRim * 0.55, uEmber * (1.0 + 0.5 * hot), ember(hot * 1.2) * 0.85), min(1.0, around * 1.5) * 0.9);
}`;

/** the sheets of light of the things: an even soft patch (0), a round glow that fades from its middle (1), the glint of the lock, a star once in 5 seconds (2) */
const LIGHT_VERTEX = /* glsl */ `
attribute vec2 own;
attribute vec3 color;
varying vec2 vUv;
varying vec2 vOwn;
varying vec3 vTint;
void main() {
  vUv = uv;
  vOwn = own;
  vTint = color;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const GLINT_EVERY = 5;
const LIGHT = /* glsl */ `
uniform float uTime;
uniform float uGlow;
varying vec2 vUv;
varying vec2 vOwn;
varying vec3 vTint;
float soft(float t, float edge) { return smoothstep(0.0, edge, t) * smoothstep(1.0, 1.0 - edge, t); }
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a;
  if (vOwn.x < 0.5) a = soft(vUv.x, 0.15) * soft(vUv.y, 0.3);
  else if (vOwn.x < 1.5) a = pow(max(1.0 - r, 0.0), 1.6) * uGlow;
  // (a window between two poles: even, with a soft edge; the light on a face of the post: strongest at its foot)
  else if (vOwn.x > 3.5) a = soft(vUv.x, 0.3) * pow(1.0 - vUv.y, 1.5);
  else if (vOwn.x > 2.5) a = soft(vUv.x, 0.18) * soft(vUv.y, 0.1);
  else {
    float f = fract(uTime / ${GLINT_EVERY}.0);
    float flash = smoothstep(0.0, 0.03, f) * (1.0 - smoothstep(0.05, 0.14, f));
    a = (exp(-r * r * 14.0) + 0.7 * exp(-abs(p.x * p.y) * 70.0) * max(1.0 - r, 0.0)) * flash;
  }
  gl_FragColor = vec4(vTint * a, 1.0);
}`;

/** the dust in the beam: so many motes, each falls slowly from the height of the beam to the ground and begins again, swaying a little */
const DUST = { motes: 26, high: 6.5, fall: [0.028, 0.05], inset: 0.5 } as const;
const DUST_VERTEX = /* glsl */ `
uniform float uTime;
attribute vec3 seed;
varying float vFade;
void main() {
  float t = fract(seed.x + uTime * seed.y);
  vec3 at = position;
  at.y += (1.0 - t) * ${DUST.high.toFixed(1)};
  at.x += sin(uTime * 0.31 + seed.x * 40.0) * 0.18;
  at.z += cos(uTime * 0.23 + seed.x * 23.0) * 0.14;
  // (a mote comes out of nothing at the top and goes out at the ground)
  vFade = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.9, 1.0, t));
  vec4 mv = modelViewMatrix * vec4(at, 1.0);
  gl_PointSize = clamp(seed.z * 70.0 / -mv.z, 2.0, 5.0);
  gl_Position = projectionMatrix * mv;
}`;
const DUST_FRAGMENT = /* glsl */ `
uniform vec3 uBeam;
uniform float uStrength;
varying float vFade;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  gl_FragColor = vec4(uBeam * uStrength * vFade * (1.0 - smoothstep(0.35, 1.0, r)), 1.0);
}`;

export function thingsLife(three: Three): Live {
  const group = new three.Group();
  group.name = "hall-things";
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T): T => {
    made.push(thing);
    return thing;
  };
  /** a soft sheet (softHall.ts) as what a stuff of three.js takes: its colour, its relief as strong as everywhere in the hall, its gloss */
  const soft = (maps: SoftMaps): SoftMaps & { normalScale: THREE.Vector2 } => ({ ...maps, normalScale: new three.Vector2(SOFT_RELIEF, SOFT_RELIEF) });
  const time = { value: 0 };
  const named = <T extends THREE.Object3D>(name: string, thing: T): T => {
    thing.name = name;
    group.add(thing);
    return thing;
  };

  /* ---------- the wood: the poles with their notches, the post, the arch ---------- */
  const bark = soft(softMaps(three, "bark", keep));
  const plankMaps = softMaps(three, "plank", keep);
  // (dark and wet: darker than the roots of the vault)
  const wet = keep(new three.MeshPhongMaterial({ ...bark, color: new three.Color(WET, WET, WET), shininess: 14, specular: raw(P.EARTH_SPECULAR) }));
  // the rail is a planed slab, the wood of the boards with its fibres along it; the rest is bark
  const isRail = (b: RootBlock): boolean => b.min[0] === RAIL.x0 && b.min[2] === RAIL.z0 && b.max[1] === RAIL.y1;
  named("hall-wood", new three.Mesh(keep(rootGeometry(three, woodBlocks().filter((b) => !isRail(b)))), wet));
  const slab = keep(new three.MeshPhongMaterial({ ...soft(softLaid(three, plankMaps, keep, SOFT_BLOCKS.plank, true)), color: new three.Color(IN_BEAM, IN_BEAM, IN_BEAM), shininess: 8, specular: raw(P.EARTH_SPECULAR) }));
  named("hall-rail", new three.Mesh(keep(rootGeometry(three, woodBlocks().filter(isRail))), slab));
  const pale = { ...bark, color: new three.Color(PALE, PALE, PALE), shininess: 6, specular: raw(P.EARTH_SPECULAR) };
  named("hall-poles", new three.Mesh(keep(rootGeometry(three, poleBlocks())), keep(new three.MeshPhongMaterial(pale))));
  // the top and the inner side of each pole are the same wood, lit from below by the water where the cell is free: the light is of the face itself (each corner has how much of it,
  // `lit`), and no sheet laid over it. under a board of the bridge it is out
  const notchGeometry = keep(rootGeometry(three, notchBlocks()));
  const NOTCH_CORNERS = 16;
  const notchLit = new three.Float32BufferAttribute(new Float32Array(POLES.cells * NOTCH_CORNERS).fill(1), 1);
  notchGeometry.setAttribute("lit", notchLit);
  const notchWood = keep(new three.MeshPhongMaterial({ ...pale, emissive: raw(P.NOTCH_GLOW), emissiveIntensity: NOTCH_LIGHT }));
  notchWood.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("void main() {", "attribute float lit;\nvarying float vLit;\nvoid main() {\n  vLit = lit;");
    shader.fragmentShader = shader.fragmentShader.replace("void main() {", "varying float vLit;\nvoid main() {").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vLit;");
  };
  named("hall-notches", new three.Mesh(notchGeometry, notchWood));
  // the root of the arch: one skin on the wall from foot to foot, cut at each point of its way along the line that halves the bend, so no length of it is in the next
  const arch = new Faces();
  const cuts = ARCH_WAY.map((p, k) => {
    const [before, after] = [ARCH_WAY[k - 1], ARCH_WAY[k + 1]];
    const way = (a: (typeof ARCH_WAY)[number], b: (typeof ARCH_WAY)[number]): readonly [number, number] => {
      const long = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]);
      return [(b.at[0] - a.at[0]) / long, (b.at[1] - a.at[1]) / long];
    };
    const half = p.thick / 2;
    // (at a foot it is cut level, so it stands on the foot with its whole end)
    let across: readonly [number, number];
    if (!before || !after) across = [-half / way(before ?? p, after ?? p)[1], 0];
    else {
      const [i, o] = [way(before, p), way(p, after)];
      const mid = Math.hypot(i[0] + o[0], i[1] + o[1]);
      const m: readonly [number, number] = [-(i[1] + o[1]) / mid, (i[0] + o[0]) / mid];
      const lean = m[0] * -i[1] + m[1] * i[0];
      across = [(m[0] * half) / lean, (m[1] * half) / lean];
    }
    return { left: [p.at[0] + across[0], p.at[1] + across[1]] as const, right: [p.at[0] - across[0], p.at[1] - across[1]] as const, out: EDGE.north + archOut(p.thick), wide: p.thick };
  });
  let run = 0;
  cuts.slice(1).forEach((b, k) => {
    const a = cuts[k];
    const long = Math.hypot(ARCH_WAY[k + 1].at[0] - ARCH_WAY[k].at[0], ARCH_WAY[k + 1].at[1] - ARCH_WAY[k].at[1]);
    const [u0, u1] = [run / BARK_BLOCKS, (run + long) / BARK_BLOCKS];
    const at = (p: readonly [number, number], z: number): V3 => [p[0], p[1], z];
    arch.face([at(a.right, a.out), at(b.right, b.out), at(b.left, b.out), at(a.left, a.out)], [0, 0, 1], { uv: [[u0, 0], [u1, 0], [u1, b.wide / BARK_BLOCKS], [u0, a.wide / BARK_BLOCKS]] });
    for (const [side, pa, pb] of [[1, a.left, b.left], [-1, a.right, b.right]] as const) {
      const [dx, dy] = [pb[0] - pa[0], pb[1] - pa[1]];
      const edge = Math.hypot(dx, dy);
      const deep = (z: number): number => 0.5 + (z - EDGE.north) / BARK_BLOCKS;
      arch.face([at(pa, EDGE.north), at(pb, EDGE.north), at(pb, b.out), at(pa, a.out)], [(-dy / edge) * side, (dx / edge) * side, 0], { uv: [[u0, 0.5], [u1, 0.5], [u1, deep(b.out)], [u0, deep(a.out)]] });
    }
    run += long;
  });
  named("hall-arch", new three.Mesh(keep(arch.geometry(three, { normal: true, uv: true })), wet));

  /* ---------- the numbers cut into the boards and into the post ---------- */
  const atlas = keep(createDigitAtlas());
  const platesOf = (cuts: readonly Cut[]): THREE.BufferGeometry => {
    const plates = new Faces();
    const rims: number[] = [];
    for (const c of cuts) {
      // (a plus is -1 and an equals -2: no figures of the picture, drawn by the cut itself)
      const cell = c.n < 0 ? c.n : atlas.cellOf(c.n);
      const corner = (r: number, u: number): V3 => add(add(c.at, c.right, r), c.up, u);
      const n: V3 = [c.right[1] * c.up[2] - c.right[2] * c.up[1], c.right[2] * c.up[0] - c.right[0] * c.up[2], c.right[0] * c.up[1] - c.right[1] * c.up[0]];
      const long = Math.hypot(...n);
      // (the picture of a number has its foot in its first row)
      plates.face([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], [n[0] / long, n[1] / long, n[2] / long], { colour: c.inside, own: cell < 0 ? [cell, 0] : [cell % ATLAS_CELLS, Math.floor(cell / ATLAS_CELLS)] });
      const rim = raw(c.rim);
      for (let k = 0; k < 4; k++) rims.push(rim.r, rim.g, rim.b);
    }
    const geometry = keep(plates.geometry(three, { uv: true, colour: true, own: true }));
    geometry.setAttribute("rim", new three.Float32BufferAttribute(rims, 3));
    // (each plate is the next sign of its row)
    geometry.setAttribute("order", new three.Float32BufferAttribute(cuts.flatMap((_, k) => [k, k, k, k]), 1));
    return geometry;
  };
  const lit = { value: 1 };
  const offset = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } as const;
  const cutUniforms = (burn: { value: number }, smoulder: number) => ({ uAtlas: { value: atlas.texture }, uLit: lit, uBurn: burn, uSmoulder: { value: smoulder }, uTime: time, uEmber: { value: raw(P.BRIDGE.ember) } });
  // (a number of a board or of the post was cut long ago: all of it is there, and nothing of it smoulders)
  const cutInto = keep(new three.ShaderMaterial({ vertexShader: CUT_VERTEX, fragmentShader: CUT, uniforms: cutUniforms({ value: BUILT.done }, 0), ...offset }));
  named("hall-numbers", new three.Mesh(platesOf(postCuts()), cutInto));
  // what the bridge was built of, burnt into the planed face of the rail sign after sign when it is built: the figures of the boards and the signs between them, each with a rim that
  // smoulders, and its glow on the wood round it
  const burn: { value: number } = { value: BUILT.done };
  const burnt = keep(new three.ShaderMaterial({ vertexShader: CUT_VERTEX, fragmentShader: CUT, uniforms: cutUniforms(burn, 1), ...offset }));
  const burntGlow = keep(new three.ShaderMaterial({ vertexShader: CUT_VERTEX, fragmentShader: CUT_GLOW, uniforms: cutUniforms(burn, 1), ...offset, transparent: true, depthWrite: false }));
  let written: { text: string; signs: number; meshes: THREE.Mesh[] } | null = null;
  const write = (text: string): void => {
    if (written?.text === text) return;
    written?.meshes.forEach((m) => group.remove(m));
    const signs = text.split(" ");
    const half = RAIL.figure / DIGIT_SHARE / 2;
    const [mid, y, z] = [(RAIL.x0 + RAIL.x1) / 2, RAIL.y0 + (RAIL.face.low + RAIL.face.high) / 2, RAIL.z1 + FACE_OUT + 0.006];
    const geometry = platesOf(signs.map((s, k): Cut => ({ at: [mid + (k - (signs.length - 1) / 2) * RAIL.pitch, y, z], right: [half, 0, 0], up: [0, half, 0], n: s === "+" ? -1 : s === "=" ? -2 : Number(s), inside: P.POLE.cut, rim: P.POLE.faceEdge })));
    const meshes = [named("hall-record", new three.Mesh(geometry, burnt)), named("hall-record-glow", new three.Mesh(geometry, burntGlow))];
    meshes[1].renderOrder = 3;
    written = { text, signs: signs.length, meshes };
  };

  /* ---------- the boards: each a thing of its own with its number, laid where the riddle has it (bridgeStage.ts) ---------- */
  // the soft wood, and over it what is cut into each board and grows on it (`markPixels`), by the places the old picture of the boards had
  const marks = keep(dataTexture(markPixels(), BOARD_SHEET.width, BOARD_SHEET.height, { clamp: true, anisotropy: 4 }));
  const honey = keep(new three.MeshPhongMaterial({ ...soft(plankMaps), color: new three.Color(IN_BEAM, IN_BEAM, IN_BEAM), shininess: 8, specular: raw(P.EARTH_SPECULAR) }));
  // a board on the shoulder goes by the eye of the one who looks from behind: what of it is nearer to the eye than a block and a half is drawn every other pixel, as a chessboard, so
  // the hero and the hall are seen through it
  honey.onBeforeCompile = (shader) => {
    shader.uniforms.uMarks = { value: marks };
    shader.vertexShader = shader.vertexShader.replace("void main() {", "attribute vec2 markUv;\nvarying vec2 vMarkUv;\nvoid main() {\n  vMarkUv = markUv;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `uniform sampler2D uMarks;\nvarying vec2 vMarkUv;\nvoid main() {\n  if (length(vViewPosition) < ${SEEN_THROUGH.toFixed(1)} && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.0) < 0.5) discard;`,
      )
      // (a mark has nothing where it is not: what is taken between its pixels far off is its colour times how much of it is there. its edge is sharp: a pixel is a mark or is not)
      .replace("#include <map_fragment>", "#include <map_fragment>\n  vec4 hallMark = texture2D(uMarks, vMarkUv);\n  diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * hallMark.rgb / max(hallMark.a, 0.01), step(0.5, hallMark.a));");
  };
  const planks = boards(three).map((b, k) => {
    const plank = named(`hall-board-${k}`, new three.Group());
    plank.rotation.order = "YXZ";
    const [body, number] = [new three.Mesh(keep(b.geometry), honey), new three.Mesh(platesOf([b.cut]), cutInto)];
    [body.name, number.name] = ["hall-boards", "hall-numbers"];
    plank.add(body, number);
    return plank;
  });
  const stanceOf = (pose: Pose): Stance => ({ x: pose.at[0], y: pose.at[1], z: pose.at[2], yaw: pose.yaw * RAD, roll: pose.roll * RAD, pitch: 0, long: pose.long });
  const stand = (k: number, s: Stance): void => {
    planks[k].position.set(s.x, s.y, s.z);
    planks[k].rotation.set(s.roll, s.yaw, s.pitch);
    planks[k].scale.set(s.long / (BOARDS[k].n * CELL), 1, 1);
  };
  const standing = (k: number): Stance => {
    const p = planks[k];
    return { x: p.position.x, y: p.position.y, z: p.position.z, yaw: p.rotation.y, roll: p.rotation.x, pitch: p.rotation.z, long: p.scale.x * BOARDS[k].n * CELL };
  };
  /** between two stances: the board turns the short way round */
  const between = (a: Stance, b: Stance, t: number): Stance => {
    const mix = (from: number, to: number): number => from + (to - from) * t;
    const turn = Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw));
    return { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z), yaw: a.yaw + turn * t, roll: mix(a.roll, b.roll), pitch: mix(a.pitch, b.pitch), long: mix(a.long, b.long) };
  };
  /** where each board that is not on the shoulder lies as the riddle has it */
  const rests = (): Map<number, Stance> =>
    new Map([...Object.entries(stage.bridge.lying).map(([k, l]): [number, Stance] => [Number(k), stanceOf(lyingPose(Number(k), l))]), ...laidPoses(stage.bridge).map(({ board, pose }): [number, Stance] => [board, stanceOf(pose)])]);
  // the light of the free cells: the wood of the poles by them, and the windows between the poles (their sheets are made below)
  let windows: THREE.Mesh | null = null;
  let seen = -1;
  let rest = new Map<number, Stance>();
  const layOut = (): void => {
    seen = stage.version;
    rest = rests();
    rest.forEach((s, k) => stand(k, s));
    const dark = covered(stage.bridge);
    for (let n = 0; n < notchLit.count; n++) notchLit.setX(n, n < dark * NOTCH_CORNERS ? 0 : 1);
    notchLit.needsUpdate = true;
    windows?.geometry.setDrawRange(dark * 6, Infinity);
  };
  let swing = 0;
  /** the board on the shoulder lies along the way the hero faces, a little to its right, and its ends swing as the hero walks */
  const shoulder = (k: number): Stance | null => {
    const hero = stage.hero;
    if (!hero) return null;
    return { x: hero.x - Math.cos(hero.facing) * SHOULDER.right, y: hero.y + SHOULDER.high, z: hero.z + Math.sin(hero.facing) * SHOULDER.right, yaw: hero.facing - Math.PI / 2, roll: 0, pitch: Math.sin(swing) * SHOULDER.swing * RAD, long: BOARDS[k].n * CELL };
  };
  const carry = (dt: number, still: boolean): boolean => {
    const k = stage.bridge.held;
    swing = stage.hero?.walks && !still ? swing + dt * SHOULDER.rate : 0;
    const at = k === null ? null : shoulder(k);
    if (k === null || !at) return false;
    if (move?.board !== k) stand(k, at);
    return true;
  };

  /* ---------- the moves of a board (with less motion there are none: a board is at once where the riddle has it) ---------- */
  const say = (what: StageSound["what"], n?: number): void => {
    if (stage.heard.length < 32) stage.heard.push(n === undefined ? { what } : { what, n });
  };
  // the ginger light of the cells a board is too long by, over the far bank: a sheet a little over the board, carried by it
  const flashTone = raw(P.BRIDGE.over);
  const flash = new three.Mesh(keep(new three.PlaneGeometry(1, 1)), keep(new three.MeshBasicMaterial({ color: flashTone.clone(), transparent: true, depthWrite: false, blending: three.AdditiveBlending, side: three.DoubleSide })));
  flash.name = "hall-over";
  flash.rotation.x = -Math.PI / 2;
  flash.visible = false;
  flash.renderOrder = 3;
  // the dust a board put down raises: crumbs that fly out from under its edge, rise a little and fall
  const puffPlaces = new three.Float32BufferAttribute(new Float32Array(PUFF.crumbs * 3), 3);
  const puffGeometry = keep(new three.BufferGeometry());
  puffGeometry.setAttribute("position", puffPlaces);
  const puffStuff = keep(new three.PointsMaterial({ color: raw(P.BRIDGE.dust), size: 0.11, transparent: true, depthWrite: false }));
  const puff = named("hall-puff", new three.Points(puffGeometry, puffStuff));
  puff.visible = false;
  let puffed: { at: Stance; t: number } | null = null;
  const blow = (dt: number): boolean => {
    if (!puffed) return false;
    puffed.t += dt / PUFF.long;
    const { at, t } = puffed;
    const [cos, sin] = [Math.cos(at.yaw), Math.sin(at.yaw)];
    for (let n = 0; n < PUFF.crumbs; n++) {
      // (round the board: along its length and across it, each crumb its own way out)
      const a = ((n + 0.37 * Math.sin(n * 12.9)) / PUFF.crumbs) * Math.PI * 2;
      const [l, w] = [Math.cos(a) * (at.long / 2 + PUFF.out * t), Math.sin(a) * (BOARD.wide / 2 + PUFF.out * t)];
      puffPlaces.setXYZ(n, at.x + l * cos + w * sin, at.y + 0.06 + PUFF.up * (2.4 * t - 2.6 * t * t) * (0.6 + 0.4 * Math.cos(n * 5.3)), at.z - l * sin + w * cos);
    }
    puffPlaces.needsUpdate = true;
    puffGeometry.computeBoundingSphere();
    puffStuff.opacity = 0.75 * (1 - smooth(t));
    puff.visible = t < 1;
    if (t >= 1) puffed = null;
    return true;
  };
  /** a board on its way: which, from where, for how long (seconds), what of it was already heard */
  let move: { board: number; kind: "taken" | "off" | "put" | "laid" | "over"; from: Stance; t: number; knocked: number; over: number } | null = null;
  let heldWas = stage.bridge.held;
  /** the riddle was changed: the board that was moved begins its way from where it is drawn now */
  const begin = (still: boolean): void => {
    const event = stage.event;
    if (move) end();
    const board = event === "taken" || event === "off" || event === "over" ? stage.bridge.held : heldWas;
    const from = board === null ? null : standing(board);
    layOut();
    if (event === null || board === null || !from) return;
    const kind = event === "built" ? "laid" : event;
    if (kind === "taken" || kind === "off") say("lift");
    if (kind === "over") say("over");
    if (still) {
      // with less motion all of it is at once: the board is where it goes, and what is heard of it is said
      if (kind === "put") say("ground");
      if (kind === "laid") [0, 1].forEach((n) => say("slot", n));
      if (kind === "over") say("slide");
      return;
    }
    move = { board, kind, from, t: 0, knocked: 0, over: kind === "over" ? lengthOf(board) - (CELLS - covered(stage.bridge)) : 0 };
    if (kind === "over") {
      const [hl, over] = [(BOARDS[board].n * CELL) / 2, move.over * CELL];
      planks[board].add(flash);
      flash.position.set(hl - over / 2, BOARD.thick + LIGHT_OFF, 0);
      flash.scale.set(over - 0.16, BOARD.wide - 0.24, 1);
    }
  };
  const end = (): void => {
    flash.visible = false;
    flash.removeFromParent();
    move = null;
  };
  /** the board on its way is drawn a frame further; true while it goes */
  const go = (dt: number): boolean => {
    if (!move) return false;
    const m = move;
    m.t += dt;
    const k = m.board;
    const onShoulder = shoulder(k);
    if (m.kind === "over") {
      // it is laid as a slope from where the boards end onto the far bank, lies there while its cells over the bank flash twice, and slides back onto the shoulder
      const o = overPose(stage.bridge, k);
      const lain: Stance = { x: o.at[0], y: o.at[1], z: o.at[2], yaw: Math.PI / 2, roll: 0, pitch: o.pitch, long: BOARDS[k].n * CELL };
      const back = (m.t - MOVES.lie) / MOVES.back;
      stand(k, back <= 0 || !onShoulder ? between(m.from, lain, smooth(m.t / MOVES.come)) : between(lain, onShoulder, smooth(back)));
      const blink = (m.t - MOVES.come) / (MOVES.lie - MOVES.come);
      flash.visible = blink > 0 && blink < 1;
      (flash.material as THREE.MeshBasicMaterial).color.copy(flashTone).multiplyScalar(0.9 * Math.sin(Math.min(1, Math.max(0, blink)) * Math.PI * 2) ** 2);
      if (back > 0 && m.knocked === 0) {
        m.knocked = 1;
        say("slide");
      }
      if (back >= 1 || !onShoulder) end();
      return true;
    }
    if (m.kind === "taken" || m.kind === "off") {
      // up onto the shoulder by an arc
      const t = m.t / MOVES[m.kind];
      if (t >= 1 || !onShoulder) end();
      else {
        const s = between(m.from, onShoulder, smooth(t));
        stand(k, { ...s, y: s.y + Math.sin(t * Math.PI) * MOVES.arc });
      }
      return true;
    }
    const to = rest.get(k);
    if (!to) {
      end();
      return true;
    }
    if (m.kind === "put") {
      // down before the hero; where it lands the dust flies
      const t = m.t / MOVES.put;
      const s = between(m.from, to, smooth(t));
      stand(k, t >= 1 ? to : { ...s, y: s.y + Math.sin(t * Math.PI) * MOVES.low });
      if (t >= 1) {
        say("ground");
        puffed = { at: to, t: 0 };
        end();
      }
      return true;
    }
    // into the poles: it slides off the shoulder forward, its near end is seated first (a knock), then its far end comes down (a knock)
    const t = m.t / MOVES.laid;
    const slid = smooth(t / MOVES.seat);
    const tip = MOVES.tip * RAD * (1 - smooth((t - MOVES.seat) / (1 - MOVES.seat)));
    const s = between(m.from, to, slid);
    stand(k, t >= 1 ? to : { ...s, pitch: s.pitch * (1 - slid) + tip * slid, y: s.y + (to.long / 2) * Math.sin(tip) * slid });
    if (t >= MOVES.seat && m.knocked === 0) {
      m.knocked = 1;
      say("slot", 0);
    }
    if (t >= 1) {
      say("slot", 1);
      end();
    }
    return true;
  };

  /* ---------- the bridge is built: the light of the hall rises, the lantern flares, the record is burnt into the rail ---------- */
  let since = built(stage.bridge) ? BUILT.done : -1;
  let burntSigns = 0;
  stage.bright = built(stage.bridge) ? 1 : 0;
  stage.wave = -1;
  /** what the built bridge does to the things, a frame further; true while something of it still changes */
  const shine = (dt: number, still: boolean): boolean => {
    const text = record(stage.bridge);
    if (text === null) {
      [since, stage.bright, stage.wave, burn.value] = [-1, 0, -1, BUILT.done];
      written?.meshes.forEach((m) => group.remove(m));
      written = null;
      return false;
    }
    write(text);
    // (it begins when the last board is seated; with less motion all of it is there at once, and no wave runs)
    if (since < 0 && !move) {
      since = still ? BUILT.done : 0;
      burntSigns = 0;
      say("done");
    }
    if (since < 0) {
      burn.value = -1;
      return true;
    }
    if (still) since = BUILT.done;
    const going = since < BUILT.done;
    if (going) since = Math.min(BUILT.done, since + dt);
    stage.bright = smooth(since / BUILT.rise);
    stage.wave = going && since < BUILT.flare + 1 ? since : -1;
    burn.value = since >= 30 ? BUILT.done : since - BUILT.burn;
    if (since >= 30) since = BUILT.done;
    const signs = written?.signs ?? 0;
    while (going && burntSigns < signs && burn.value >= burntSigns * BURN_EVERY) say("burn", burntSigns++);
    return going;
  };

  /* ---------- the ledge: its earth, and its trodden top ---------- */
  const ledge: RootBlock = { min: [LEDGE.x0, 0, LEDGE.z0], max: [LEDGE.x1, LEDGE.top, LEDGE.z1], grain: 1 };
  // (the soft earth of the walls on its sides, the trodden earth of the banks on its top: softHall.ts)
  const [earth, trodden] = [softMaps(three, "earth-wall", keep), softMaps(three, "bank", keep)];
  const ground = (s: SoftMaps): THREE.MeshPhongMaterial => keep(new three.MeshPhongMaterial({ ...soft(s), shininess: 4, specular: raw(P.EARTH_SPECULAR) }));
  named("hall-ledge", new three.Mesh(keep(rootGeometry(three, [{ ...ledge, only: [[0, 1], [0, -1], [2, 1]] }])), ground(earth)));
  named("hall-ledge-top", new three.Mesh(keep(rootGeometry(three, [{ ...ledge, only: [[1, 1]] }])), ground(trodden)));

  /* ---------- what is painted a colour to a face and lit: the stem of the mushroom, the chest ---------- */
  const solid = new Faces();
  const [mx, mz] = [MUSHROOM.x, MUSHROOM.z];
  // the stem of the lantern on its foot, and the chest: boxes that stand on and beside one another, none in another (things.ts)
  const tones: Record<ToneBox["tone"], number> = { stem: P.MUSHROOM.stem, foot: P.MUSHROOM.stemShade, wood: P.CHEST.wood, dark: P.CHEST.woodDark, band: P.CHEST.band, rim: P.CHEST.bandLight, lock: P.CHEST.lock };
  for (const b of [...stemBoxes(), ...chestBoxes()]) solid.box(b.min, b.max, tones[b.tone]);
  const [cx, cy, cz, cd] = [CHEST.x, LEDGE.top, CHEST.z, CHEST.deep / 2];
  // the thin dark vines from pole to pole between two cells: each goes from the inner side of one pole to the inner side of the other, a little under their tops, so a board laid on
  // the poles lies over it and not in it. its ends are against the poles and are not drawn
  const tied = new Faces();
  const [vineIn, vineTop] = [POLES.thick / 2, POLES.seat - 0.04];
  for (const z of TIES) {
    const p = (x: number, y: number, s: number): V3 => [x ? POLES.east - vineIn : POLES.west + vineIn, y ? vineTop : vineTop - POLES.tie, z + (s * POLES.tie) / 2];
    tied.face([p(0, 1, -1), p(1, 1, -1), p(1, 1, 1), p(0, 1, 1)], [0, 1, 0], { colour: P.POLE.tie, shade: 1.08 });
    tied.face([p(0, 0, -1), p(1, 0, -1), p(1, 0, 1), p(0, 0, 1)], [0, -1, 0], { colour: P.POLE.tie, shade: 0.7 });
    for (const s of [-1, 1]) tied.face([p(0, 0, s), p(1, 0, s), p(1, 1, s), p(0, 1, s)], [0, 0, s], { colour: P.POLE.tie, shade: s > 0 ? 1 : 0.8 });
  }
  // the two planed faces of the post, each in a darker frame
  const [fz0, fz1, fy0, fy1] = [POST.z0 + POST.face.inset, POST.z1 - POST.face.inset, POST.y0 + POST.face.low, POST.y0 + POST.face.high];
  for (const [x0, x1] of [[POST.x1, POST.x1 + FACE_OUT], [POST.x0 - FACE_OUT, POST.x0]] as const) {
    solid.box([x0, fy0, fz0], [x1, fy1, fz1], P.POLE.face);
    solid.box([x0, fy0 - 0.06, fz0 - 0.02], [x1, fy0, fz1 + 0.02], P.POLE.faceEdge);
  }
  // the planed south face of the rail, in a darker frame: what the bridge was built of is burnt into it
  {
    const [x0, x1, y0, y1] = [RAIL.x0 + RAIL.face.inset, RAIL.x1 - RAIL.face.inset, RAIL.y0 + RAIL.face.low, RAIL.y0 + RAIL.face.high];
    solid.box([x0, y0, RAIL.z1], [x1, y1, RAIL.z1 + FACE_OUT], P.POLE.face);
    solid.box([x0 - 0.02, y0 - 0.06, RAIL.z1], [x1 + 0.02, y0, RAIL.z1 + FACE_OUT], P.POLE.faceEdge);
  }
  const toned = keep(new three.MeshPhongMaterial({ vertexColors: true, shininess: 18, specular: raw(P.EARTH_SPECULAR) }));
  named("hall-solid", new three.Mesh(keep(solid.geometry(three, { normal: true, colour: true })), toned));
  named("hall-ties", new three.Mesh(keep(tied.geometry(three, { normal: true, colour: true })), toned));

  /* ---------- what gives light by itself: the cap of the lantern, the little mushrooms of the walls; and the dark of the way under the arch ---------- */
  const bright = new Faces();
  const capTones = [P.MUSHROOM.rim, P.MUSHROOM.cap, P.MUSHROOM.cap, P.MUSHROOM.top, P.MUSHROOM.top];
  capBoxes().forEach((c, k) => bright.box(c.min, c.max, capTones[k]));
  for (const [wall, along, high, size] of SMALL) {
    const [h, out] = [size / 2, size * 0.8];
    if (wall === "n") bright.box([along - h, high - h, EDGE.north], [along + h, high + h, EDGE.north + out], P.MUSHROOM.small, 0.8);
    else if (wall === "w") bright.box([EDGE.west, high - h, along - h], [EDGE.west + out, high + h, along + h], P.MUSHROOM.small, 0.8);
    else bright.box([EDGE.east - out, high - h, along - h], [EDGE.east, high + h, along + h], P.MUSHROOM.small, 0.8);
  }
  // the way under the arch: dark, with its floor going in and, smaller and deeper, what is dimly seen of the way
  const hole = (x0: number, x1: number, y0: number, y1: number, off: number, colour: number): void =>
    bright.face([[x0, y0, EDGE.north + off], [x1, y0, EDGE.north + off], [x1, y1, EDGE.north + off], [x0, y1, EDGE.north + off]], [0, 0, 1], { colour });
  const [ax, wide] = [(ARCH.x0 + ARCH.x1) / 2, ARCH.x1 - ARCH.x0];
  // (each is a clear step before the one behind it: two of them nearer than 0.03 would flicker)
  const [dark, deepIn] = [0.04, 0.08];
  // the dark is all that is seen of the wall between the feet and under the root, to their very edges and not behind them: pieces from its middle to each length of that edge
  const [westFoot, eastFoot] = ARCH_FEET;
  {
    const rim: (readonly [number, number])[] = [[westFoot.max[0], 0], [westFoot.max[0], westFoot.max[1]], ...cuts.map((c) => c.right), [eastFoot.min[0], eastFoot.max[1]], [eastFoot.min[0], 0]];
    const on = (p: readonly [number, number]): V3 => [p[0], p[1], EDGE.north + dark];
    const middle: readonly [number, number] = [ax, ARCH.high / 2];
    rim.slice(1).forEach((p, k) => bright.face([on(middle), on(rim[k]), on(p), on(p)], [0, 0, 1], { colour: P.ARCH_DARK }));
    bright.face([on(middle), on(rim[rim.length - 1]), on(rim[0]), on(rim[0])], [0, 0, 1], { colour: P.ARCH_DARK });
  }
  hole(ax - wide * 0.34, ax + wide * 0.34, 0.5, ARCH.high * 0.74, deepIn, P.ARCH_DEEP.wall);
  bright.face([[ARCH.x0 + 0.1, 0, EDGE.north + deepIn], [ARCH.x1 - 0.1, 0, EDGE.north + deepIn], [ax + wide * 0.34, 0.5, EDGE.north + deepIn], [ax - wide * 0.34, 0.5, EDGE.north + deepIn]], [0, 0, 1], { colour: P.ARCH_DEEP.floor });
  const brightStuff = keep(new three.MeshBasicMaterial({ vertexColors: true }));
  named("hall-bright", new three.Mesh(keep(bright.geometry(three, { colour: true })), brightStuff));

  /* ---------- the sheets of light: the free cells of the bridge, the lantern on the floor and on the wall, the lock ---------- */
  const light = new Faces();
  const half = POLES.thick / 2;
  // a free cell is a window over the water, lit from below: a sheet in the air between the two poles, half their thickness under their tops (the light on the wood of the poles is the
  // wood's own). the windows are a shape of their own, in a row from the near bank on: under a board of the bridge a window is not drawn
  const panes = new Faces();
  for (const z of NOTCHES) {
    const [z0, z1, y] = [z - CELL / 2 + POLES.tie / 2, z + CELL / 2 - POLES.tie / 2, POLES.seat - POLES.thick / 2];
    panes.face([[POLES.west + half, y, z0], [POLES.east - half, y, z0], [POLES.east - half, y, z1], [POLES.west + half, y, z1]], [0, 1, 0], { colour: P.NOTCH_GLOW, shade: WINDOW_LIGHT, own: [3, 0] });
  }
  const spread = 2.7;
  light.face([[mx - spread, LIGHT_OFF, mz - 1.2], [mx + spread, LIGHT_OFF, mz - 1.2], [mx + spread, LIGHT_OFF, mz + spread * 1.4], [mx - spread, LIGHT_OFF, mz + spread * 1.4]], [0, 1, 0], { colour: P.MUSHROOM.light, shade: 0.4, own: [1, 0] });
  // (on the wall the lantern's light hangs before the dark of the way under the arch, and the cold light far in the way before that)
  const [onWall, farIn] = [deepIn + LIGHT_OFF, deepIn + LIGHT_OFF * 2];
  light.face([[mx - 3.6, 0, EDGE.north + onWall], [mx + 2.6, 0, EDGE.north + onWall], [mx + 2.6, 5, EDGE.north + onWall], [mx - 3.6, 5, EDGE.north + onWall]], [0, 0, 1], { colour: P.MUSHROOM.light, shade: 0.22, own: [1, 0] });
  const [lx, ly, lz] = [cx, cy + CHEST.body - 0.12, cz + cd + 0.1 + LIGHT_OFF];
  light.face([[lx - 0.7, ly - 0.7, lz], [lx + 0.7, ly - 0.7, lz], [lx + 0.7, ly + 0.7, lz], [lx - 0.7, ly + 0.7, lz]], [0, 0, 1], { colour: P.CHEST.glint, own: [2, 0] });
  // the chest's own dim warm light: round it on the ledge, and behind it in the air, so the eye finds it in the dark
  light.face([[cx - 1.7, cy + LIGHT_OFF, LEDGE.z0], [cx + 1.5, cy + LIGHT_OFF, LEDGE.z0], [cx + 1.5, cy + LIGHT_OFF, LEDGE.z1], [cx - 1.7, cy + LIGHT_OFF, LEDGE.z1]], [0, 1, 0], { colour: P.CHEST.warm, shade: 0.4, own: [1, 0] });
  light.face([[cx - 1.5, cy - 0.3, cz - cd - 0.1], [cx + 1.5, cy - 0.3, cz - cd - 0.1], [cx + 1.5, cy + 2.2, cz - cd - 0.1], [cx - 1.5, cy + 2.2, cz - cd - 0.1]], [0, 0, 1], { colour: P.CHEST.warm, shade: 0.3, own: [1, 0] });
  // the planed faces of the post are lit from below as the notches are, and the cold light far in the way under the arch
  for (const [x, side] of [[POST.x1 + FACE_OUT + LIGHT_OFF, 1], [POST.x0 - FACE_OUT - LIGHT_OFF, -1]] as const) {
    light.face([[x, POST.y0, POST.z0 - 0.25], [x, POST.y0, POST.z1 + 0.25], [x, POST.y0 + 1.5, POST.z1 + 0.25], [x, POST.y0 + 1.5, POST.z0 - 0.25]], [side, 0, 0], { colour: P.NOTCH_GLOW, shade: 0.55, own: [4, 0] });
  }
  light.face([[ax - 0.7, 0.4, EDGE.north + farIn], [ax + 0.7, 0.4, EDGE.north + farIn], [ax + 0.7, 2.4, EDGE.north + farIn], [ax - 0.7, 2.4, EDGE.north + farIn]], [0, 0, 1], { colour: P.ARCH_DEEP.light, shade: 0.5, own: [1, 0] });
  const added = { transparent: true, depthWrite: false, blending: three.AdditiveBlending } as const;
  // (the round glows of the lantern and of the chest are this many times as strong: more when the bridge is built)
  const glowUp = { value: 1 };
  const lightStuff = keep(new three.ShaderMaterial({ ...added, side: three.DoubleSide, vertexShader: LIGHT_VERTEX, fragmentShader: LIGHT, uniforms: { uTime: time, uGlow: glowUp } }));
  const lights = named("hall-thing-lights", new three.Mesh(keep(light.geometry(three, { uv: true, colour: true, own: true })), lightStuff));
  lights.renderOrder = 3;
  windows = named("hall-windows", new three.Mesh(keep(panes.geometry(three, { uv: true, colour: true, own: true })), lightStuff));
  windows.renderOrder = 3;
  layOut();

  /* ---------- the dust in the beam ---------- */
  const [places, seeds]: number[][] = [[], []];
  // (a fixed scatter: each mote has its place over the patch of the beam, its own time and its own slowness)
  const scatter = (n: number, k: number): number => {
    const s = Math.sin(n * 127.1 + k * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let n = 0; n < DUST.motes; n++) {
    places.push(BEAM_SPOT.x0 + DUST.inset + scatter(n, 1) * (BEAM_SPOT.x1 - BEAM_SPOT.x0 - DUST.inset * 2), BANK.top + 0.35, BEAM_SPOT.z0 + DUST.inset + scatter(n, 2) * (BEAM_SPOT.z1 - BEAM_SPOT.z0 - DUST.inset * 2));
    seeds.push(scatter(n, 3), DUST.fall[0] + scatter(n, 4) * (DUST.fall[1] - DUST.fall[0]), 0.7 + scatter(n, 5) * 0.6);
  }
  const dustGeometry = keep(new three.BufferGeometry());
  dustGeometry.setAttribute("position", new three.Float32BufferAttribute(places, 3));
  dustGeometry.setAttribute("seed", new three.Float32BufferAttribute(seeds, 3));
  const beam = { value: raw(P.BEAM.day) };
  const strength = { value: 1 };
  const dust = named("hall-dust", new three.Points(dustGeometry, keep(new three.ShaderMaterial({ ...added, vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT, uniforms: { uTime: time, uBeam: beam, uStrength: strength } }))));
  dust.frustumCulled = false;
  dust.renderOrder = 4;

  /* ---------- the lamp of the lantern: on the arch and on the floor by it ---------- */
  const LAMP = 9;
  const lamp = new three.PointLight(raw(P.MUSHROOM.light), LAMP, 7, 1.4);
  lamp.position.set(mx - 0.4, 1.3, mz + 0.9);
  group.add(lamp);

  const [day, night] = [raw(P.BEAM.day), raw(P.BEAM.night)];
  return {
    object: group,
    frame(tick) {
      beam.value.copy(day).lerp(night, tick.night);
      strength.value = 0.9 - 0.4 * tick.night;
      lit.value = 1 - 0.25 * tick.night;
      // the boards are where the riddle has them now, and the one on the shoulder goes with the hero (with less motion too: it is carried, only its ends do not swing)
      const moved = seen !== stage.version;
      if (moved) begin(tick.still);
      if (tick.still && move) end();
      const dt = tick.dt * stage.pace;
      const going = go(dt);
      const carried = carry(tick.dt, tick.still) || going;
      const dusty = blow(tick.still ? PUFF.long : dt);
      heldWas = stage.bridge.held;
      // the built bridge: the lantern flares up and stays brighter, and its light on the floor and on the wall with it
      const shining = shine(dt, tick.still);
      const flare = since >= 0 && since < BUILT.flare ? Math.sin((since / BUILT.flare) * Math.PI) : 0;
      lamp.intensity = LAMP * (1 + BUILT.lamp * stage.bright + 1.6 * flare);
      glowUp.value = 1 + 0.8 * stage.bright + 0.9 * flare;
      brightStuff.color.setScalar(1 + 0.35 * stage.bright + 0.4 * flare);
      if (tick.still) return moved || carried || shining || dusty;
      time.value += tick.dt;
      return true;
    },
    release() {
      made.forEach((m) => m.dispose());
      lamp.dispose();
    },
  };
}
