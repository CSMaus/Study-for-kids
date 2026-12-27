import type * as THREE from "three";
import { DIGIT_SHARE, createDigitAtlas } from "@/world/example/digits";
import * as C from "@/world/example/palette";
import * as W from "@/world/palette";
import { dataTexture, raw } from "../../kit/library";
import { paintTexture } from "../../kit/paint";
import type { Live, TextureSpec } from "../../types";
import { BANK, BEAM_SPOT, EDGE } from "./data";
import { rootGeometry } from "./life";
import * as P from "./palette";
import type { RootBlock } from "./roots";
import { BARK, BARK_BLOCKS, EARTH_TILE, TRODDEN_TILE } from "./sheets";
import { BOARD_SHEET, boardPixels } from "./thingSheets";
import { ARCH, ARCH_LIMBS, BOARD, BOARDS, CAP, CELL, CHEST, LEDGE, MUSHROOM, NOTCHES, POLES, POST, SMALL, TIES, poleBlocks, woodBlocks } from "./things";

/**
 * the things of the hall as they are drawn (things.ts has their numbers): the poles of the bridge with their notches and the post with its 7, the five boards in the beam, the dust in
 * the beam, the mushroom lantern and the arch, the ledge with the chest. each kind of stuff is one shape: the wood with the bark of the hall's roots, the boards with their own painted
 * picture, the earth of the ledge, what is painted by a colour to a face and lit, what gives light by itself. the numbers are cut into the wood the way the numbers of the world's
 * blocks are (world/example/digits.ts: the same figures from the same picture, burnt into wood with a scorched rim), drawn here by a small picture of their own, since these things
 * are no blocks of the world. the light of a free notch, of the lantern on the floor and of the lock of the chest are clear sheets laid by addition, no lamps; the lantern alone has a
 * lamp, small, for the arch and the floor by it.
 *
 * nothing here answers the hero yet. with less motion the dust stands and the lock does not glint. by night above the dust is silver with the beam.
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
/** how strong the light of a free notch is, on its seat and on its wall: weaker than the river */
const NOTCH_LIGHT = [0.6, 0.4, 0.3] as const;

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

/** the three ways of a board in the hall: along it (east when it is not turned), up out of its top, across it (south) */
function waysOf(yaw: number, roll: number): { along: V3; up: V3; across: V3 } {
  const [cy, sy, cr, sr] = [Math.cos(yaw * RAD), Math.sin(yaw * RAD), Math.cos(roll * RAD), Math.sin(roll * RAD)];
  const along: V3 = [cy, 0, -sy];
  const flat: V3 = [sy, 0, cy];
  // (tipped about its length, its north edge up)
  return { along, up: [flat[0] * sr, cr, flat[2] * sr], across: [flat[0] * cr, -sr, flat[2] * cr] };
}

/** a number cut into a face: the middle of its plate, the two ways of the plate (to the right of the figure and up it, each half a side long), the number, the colour inside the cut and of its rim */
type Cut = { at: V3; right: V3; up: V3; n: number; inside: number; rim: number };

function boards(three: Three): { geometry: THREE.BufferGeometry; cuts: Cut[] } {
  const faces = new Faces();
  const cuts: Cut[] = [];
  const { width, height, row, side } = BOARD_SHEET;
  // (a row of the picture counted from its top is this far up the texture)
  const v = (r: number): number => 1 - r / height;
  const [s0, s1] = [v(BOARDS.length * row + 0.5), v(BOARDS.length * row + side - 0.5)];
  BOARDS.forEach((b, k) => {
    const w = waysOf(b.yaw, b.roll);
    const [hl, ht, hw] = [(b.n * CELL) / 2, BOARD.thick / 2, BOARD.wide / 2];
    const mid = add(b.at, w.up, ht);
    const p = (l: number, t: number, a: number): V3 => add(add(add(mid, w.along, l * hl), w.up, t * ht), w.across, a * hw);
    const u1 = (b.n * CELL * 16) / width;
    const [t0, t1] = [v(k * row), v((k + 1) * row)];
    faces.face([p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1)], w.up, { uv: [[0, t0], [u1, t0], [u1, t1], [0, t1]] });
    faces.face([p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1)], add([0, 0, 0], w.up, -1), { uv: [[0, s0], [u1, s0], [u1, s1], [0, s1]] });
    for (const a of [-1, 1]) faces.face([p(-1, -1, a), p(1, -1, a), p(1, 1, a), p(-1, 1, a)], add([0, 0, 0], w.across, a), { uv: [[0, s1], [u1, s1], [u1, s0], [0, s0]] });
    for (const l of [-1, 1]) faces.face([p(l, -1, -1), p(l, -1, 1), p(l, 1, 1), p(l, 1, -1)], add([0, 0, 0], w.along, l), { uv: [[0, s1], [0.25, s1], [0.25, s0], [0, s0]] });
    // its number at its west end: 0.6 of the width of the board high, read by one who looks east along it
    const half = (BOARD.wide * 0.6) / DIGIT_SHARE / 2;
    const at = add(add(add(mid, w.along, -hl + 0.12 + half), w.up, ht + 0.008), w.across, 0);
    cuts.push({ at, right: add([0, 0, 0], w.across, half), up: add([0, 0, 0], w.along, half), n: b.n, inside: C.DIGIT_BURNT, rim: W.BLOCK_CRATE_SCORCH });
  });
  return { geometry: faces.geometry(three, { normal: true, uv: true }), cuts };
}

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

const CUT_VERTEX = /* glsl */ `
attribute vec2 own;
attribute vec3 color;
attribute vec3 rim;
varying vec2 vUv;
varying vec2 vCell;
varying vec3 vInside;
varying vec3 vRim;
void main() {
  vUv = uv;
  vCell = own;
  vInside = color;
  vRim = rim;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
/** a number cut into wood: the figure alone, on the steps of its grid, dark inside, darker under its upper wall, with a rim one step wide of the colour told */
const CUT = /* glsl */ `
uniform sampler2D uAtlas;
uniform float uLit;
varying vec2 vUv;
varying vec2 vCell;
varying vec3 vInside;
varying vec3 vRim;
float deep(vec2 at) { return texture2D(uAtlas, (vCell + clamp(at, 0.004, 0.996)) / ${ATLAS_CELLS}.0).r; }
void main() {
  vec2 q = (floor(vUv * ${CUT_GRID}.0) + 0.5) / ${CUT_GRID}.0;
  float d = deep(q);
  float inside = step(0.5, d);
  float rim = (1.0 - inside) * step(0.455, d);
  if (inside + rim < 0.5) discard;
  float shade = inside * (1.0 - step(0.5, deep(q + vec2(0.0, 1.5 / ${CUT_GRID}.0))));
  vec3 colour = inside > 0.5 ? vInside * (1.0 - 0.4 * shade) : vRim;
  gl_FragColor = vec4(colour * uLit, 1.0);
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
varying vec2 vUv;
varying vec2 vOwn;
varying vec3 vTint;
float soft(float t, float edge) { return smoothstep(0.0, edge, t) * smoothstep(1.0, 1.0 - edge, t); }
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float a;
  if (vOwn.x < 0.5) a = soft(vUv.x, 0.15) * soft(vUv.y, 0.3);
  else if (vOwn.x < 1.5) a = pow(max(1.0 - r, 0.0), 1.6);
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
  const sheet = (spec: TextureSpec): { map: THREE.DataTexture; normalMap: THREE.DataTexture | null } => {
    const painted = paintTexture(spec);
    const sharp = { anisotropy: 4 };
    return { map: keep(dataTexture(painted.color, painted.width, painted.height, sharp)), normalMap: painted.normal ? keep(dataTexture(painted.normal, painted.width, painted.height, sharp)) : null };
  };
  const time = { value: 0 };
  const named = <T extends THREE.Object3D>(name: string, thing: T): T => {
    thing.name = name;
    group.add(thing);
    return thing;
  };

  /* ---------- the wood: the poles with their notches, the post, the arch ---------- */
  const bark = sheet(BARK);
  // (dark and wet: darker than the roots of the vault)
  const wet = keep(new three.MeshPhongMaterial({ map: bark.map, normalMap: bark.normalMap, color: new three.Color(WET, WET, WET), shininess: 14, specular: raw(P.EARTH_SPECULAR) }));
  named("hall-wood", new three.Mesh(keep(rootGeometry(three, woodBlocks())), wet));
  named("hall-poles", new three.Mesh(keep(rootGeometry(three, poleBlocks())), keep(new three.MeshPhongMaterial({ map: bark.map, normalMap: bark.normalMap, color: new three.Color(PALE, PALE, PALE), shininess: 6, specular: raw(P.EARTH_SPECULAR) }))));
  // the two roots of the arch: each a row of lengths that bend, on the wall, with the bark along it
  const arch = new Faces();
  let run = 0;
  for (const l of ARCH_LIMBS) {
    const [dx, dy] = [l.to[0] - l.from[0], l.to[1] - l.from[1]];
    const long = Math.hypot(dx, dy);
    const [ux, uy] = [dx / long, dy / long];
    const [nx, ny, half, over] = [-uy, ux, l.thick / 2, l.thick * 0.35];
    const [z0, z1] = [EDGE.north, EDGE.north + ARCH.out * (0.75 + l.thick * 0.5)];
    // (a length goes a little into the next, so the root is whole where it bends)
    const p = (along: number, side: number, z: number): V3 => [l.from[0] + ux * along + nx * side * half, l.from[1] + uy * along + ny * side * half, z];
    const [a, b] = [-over, long + over];
    const [u0, u1] = [(run - over) / BARK_BLOCKS, (run + long + over) / BARK_BLOCKS];
    const across = l.thick / BARK_BLOCKS;
    arch.face([p(a, -1, z1), p(b, -1, z1), p(b, 1, z1), p(a, 1, z1)], [0, 0, 1], { uv: [[u0, 0], [u1, 0], [u1, across], [u0, across]] });
    for (const side of [-1, 1]) arch.face([p(a, side, z0), p(b, side, z0), p(b, side, z1), p(a, side, z1)], [nx * side, ny * side, 0], { uv: [[u0, 0.5], [u1, 0.5], [u1, 0.5 + (z1 - z0) / BARK_BLOCKS], [u0, 0.5 + (z1 - z0) / BARK_BLOCKS]] });
    run += long;
  }
  named("hall-arch", new three.Mesh(keep(arch.geometry(three, { normal: true, uv: true })), wet));

  /* ---------- the boards ---------- */
  const laid = boards(three);
  const wood = keep(dataTexture(boardPixels(), BOARD_SHEET.width, BOARD_SHEET.height, { clamp: true, anisotropy: 4 }));
  named("hall-boards", new three.Mesh(keep(laid.geometry), keep(new three.MeshPhongMaterial({ map: wood, color: new three.Color(IN_BEAM, IN_BEAM, IN_BEAM), shininess: 8, specular: raw(P.EARTH_SPECULAR) }))));

  /* ---------- the numbers cut into the boards and into the post ---------- */
  const atlas = keep(createDigitAtlas());
  const plates = new Faces();
  const rims: number[] = [];
  for (const c of [...laid.cuts, ...postCuts()]) {
    const cell = atlas.cellOf(c.n);
    const corner = (r: number, u: number): V3 => add(add(c.at, c.right, r), c.up, u);
    const n: V3 = [c.right[1] * c.up[2] - c.right[2] * c.up[1], c.right[2] * c.up[0] - c.right[0] * c.up[2], c.right[0] * c.up[1] - c.right[1] * c.up[0]];
    const long = Math.hypot(...n);
    // (the picture of a number has its foot in its first row)
    plates.face([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], [n[0] / long, n[1] / long, n[2] / long], { colour: c.inside, own: [cell % ATLAS_CELLS, Math.floor(cell / ATLAS_CELLS)] });
    const rim = raw(c.rim);
    for (let k = 0; k < 4; k++) rims.push(rim.r, rim.g, rim.b);
  }
  const plateGeometry = keep(plates.geometry(three, { uv: true, colour: true, own: true }));
  plateGeometry.setAttribute("rim", new three.Float32BufferAttribute(rims, 3));
  const lit = { value: 1 };
  named(
    "hall-numbers",
    new three.Mesh(plateGeometry, keep(new three.ShaderMaterial({ vertexShader: CUT_VERTEX, fragmentShader: CUT, uniforms: { uAtlas: { value: atlas.texture }, uLit: lit }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))),
  );

  /* ---------- the ledge: its earth, and its trodden top ---------- */
  const ledge: RootBlock = { min: [LEDGE.x0, 0, LEDGE.z0], max: [LEDGE.x1, LEDGE.top, LEDGE.z1], grain: 1 };
  const [earth, trodden] = [sheet(EARTH_TILE), sheet(TRODDEN_TILE)];
  const ground = (s: { map: THREE.DataTexture; normalMap: THREE.DataTexture | null }): THREE.MeshPhongMaterial => keep(new three.MeshPhongMaterial({ map: s.map, normalMap: s.normalMap, shininess: 4, specular: raw(P.EARTH_SPECULAR) }));
  named("hall-ledge", new three.Mesh(keep(rootGeometry(three, [{ ...ledge, only: [[0, 1], [0, -1], [2, 1]] }])), ground(earth)));
  named("hall-ledge-top", new three.Mesh(keep(rootGeometry(three, [{ ...ledge, only: [[1, 1]] }])), ground(trodden)));

  /* ---------- what is painted a colour to a face and lit: the stem of the mushroom, the chest ---------- */
  const solid = new Faces();
  const [mx, mz] = [MUSHROOM.x, MUSHROOM.z];
  const capFoot = MUSHROOM.high - CAP.reduce((sum, [, high]) => sum + high, 0);
  solid.box([mx - MUSHROOM.stem / 2, 0, mz - MUSHROOM.stem / 2], [mx + MUSHROOM.stem / 2, capFoot + 0.1, mz + MUSHROOM.stem / 2], P.MUSHROOM.stem);
  solid.box([mx - MUSHROOM.stem * 0.7, 0, mz - MUSHROOM.stem * 0.7], [mx + MUSHROOM.stem * 0.7, 0.28, mz + MUSHROOM.stem * 0.7], P.MUSHROOM.stemShade);
  const [cx, cy, cz, cw, cd] = [CHEST.x, LEDGE.top, CHEST.z, CHEST.wide / 2, CHEST.deep / 2];
  solid.box([cx - cw, cy, cz - cd], [cx + cw, cy + CHEST.body, cz + cd], P.CHEST.wood);
  // its round lid, in three layers
  const lid: readonly (readonly [number, number, number])[] = [
    [0, CHEST.lid * 0.46, 1],
    [CHEST.lid * 0.46, CHEST.lid * 0.8, 0.84],
    [CHEST.lid * 0.8, CHEST.lid, 0.56],
  ];
  for (const [from, to, deep] of lid) solid.box([cx - cw, cy + CHEST.body + from, cz - cd * deep], [cx + cw, cy + CHEST.body + to, cz + cd * deep], P.CHEST.woodDark);
  // its gold: two bands over the body and the lid, a rim under the lid
  for (const at of [-0.72, 0.72]) {
    const [x0, x1] = [cx + at * cw - 0.07, cx + at * cw + 0.07];
    solid.box([x0, cy, cz - cd - 0.025], [x1, cy + CHEST.body, cz + cd + 0.025], P.CHEST.band);
    for (const [from, to, deep] of lid) solid.box([x0, cy + CHEST.body + from, cz - cd * deep - 0.025], [x1, cy + CHEST.body + to + 0.025, cz + cd * deep + 0.025], P.CHEST.band);
  }
  solid.box([cx - cw - 0.025, cy + CHEST.body - 0.07, cz - cd - 0.025], [cx + cw + 0.025, cy + CHEST.body + 0.04, cz + cd + 0.025], P.CHEST.bandLight);
  // its lock, on the side toward the hall
  solid.box([cx - 0.13, cy + CHEST.body - 0.3, cz + cd + 0.025], [cx + 0.13, cy + CHEST.body + 0.05, cz + cd + 0.1], P.CHEST.lock);
  // the dark ties from pole to pole between two notches
  for (const z of TIES) solid.box([POLES.west - POLES.thick / 2, POLES.seat - 0.02, z - POLES.tie / 2], [POLES.east + POLES.thick / 2, POLES.top + 0.03, z + POLES.tie / 2], P.POLE.tie);
  // the two planed faces of the post, each in a darker frame
  const [fz0, fz1, fy0, fy1] = [POST.z0 + POST.face.inset, POST.z1 - POST.face.inset, POST.y0 + POST.face.low, POST.y0 + POST.face.high];
  for (const [x0, x1] of [[POST.x1, POST.x1 + FACE_OUT], [POST.x0 - FACE_OUT, POST.x0]] as const) {
    solid.box([x0, fy0, fz0], [x1, fy1, fz1], P.POLE.face);
    solid.box([x0, fy0 - 0.06, fz0 - 0.02], [x1, fy0, fz1 + 0.02], P.POLE.faceEdge);
  }
  named("hall-solid", new three.Mesh(keep(solid.geometry(three, { normal: true, colour: true })), keep(new three.MeshPhongMaterial({ vertexColors: true, shininess: 18, specular: raw(P.EARTH_SPECULAR) }))));

  /* ---------- what gives light by itself: the cap of the lantern, the little mushrooms of the walls; and the dark of the way under the arch ---------- */
  const bright = new Faces();
  const capTones = [P.MUSHROOM.rim, P.MUSHROOM.cap, P.MUSHROOM.cap, P.MUSHROOM.top, P.MUSHROOM.top];
  let foot = capFoot;
  CAP.forEach(([side, high], k) => {
    bright.box([mx - side / 2, foot, mz - side / 2], [mx + side / 2, foot + high, mz + side / 2], capTones[k]);
    foot += high;
  });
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
  hole(ARCH.x0 - 0.45, ARCH.x1 + 0.45, 0, ARCH.high + 0.45, 0.04, P.ARCH_DARK);
  hole(ax - wide * 0.34, ax + wide * 0.34, 0.5, ARCH.high * 0.74, 0.05, P.ARCH_DEEP.wall);
  bright.face([[ARCH.x0 + 0.1, 0, EDGE.north + 0.06], [ARCH.x1 - 0.1, 0, EDGE.north + 0.06], [ax + wide * 0.34, 0.5, EDGE.north + 0.06], [ax - wide * 0.34, 0.5, EDGE.north + 0.06]], [0, 0, 1], { colour: P.ARCH_DEEP.floor });
  named("hall-bright", new three.Mesh(keep(bright.geometry(three, { colour: true })), keep(new three.MeshBasicMaterial({ vertexColors: true }))));

  /* ---------- the sheets of light: the free notches, the lantern on the floor and on the wall, the lock ---------- */
  const light = new Faces();
  const half = POLES.thick / 2;
  // a free pair of notches is a window over the water, lit from below
  for (const z of NOTCHES) {
    const [z0, z1, y] = [z - CELL / 2 + POLES.tie / 2, z + CELL / 2 - POLES.tie / 2, POLES.seat - 0.05];
    light.face([[POLES.west, y, z0], [POLES.east, y, z0], [POLES.east, y, z1], [POLES.west, y, z1]], [0, 1, 0], { colour: P.NOTCH_GLOW, shade: NOTCH_LIGHT[2], own: [3, 0] });
  }
  for (const [x, inner] of [[POLES.west, 1], [POLES.east, -1]] as const) {
    for (const z of NOTCHES) {
      const [z0, z1] = [z - CELL / 2 + POLES.tie / 2, z + CELL / 2 - POLES.tie / 2];
      // the seat of the notch, and the light that comes up past it from the water
      const [xa, xb] = [x - inner * 0.04, x + inner * (half + 0.4)];
      light.face([[xa, POLES.seat + 0.012, z0], [xb, POLES.seat + 0.012, z0], [xb, POLES.seat + 0.012, z1], [xa, POLES.seat + 0.012, z1]], [0, 1, 0], { colour: P.NOTCH_GLOW, shade: NOTCH_LIGHT[0], uv: [[0, 0], [0, 1], [1, 1], [1, 0]] });
      // the wall of the notch: the outer half of the pole, lit from below
      light.face([[x - inner * 0.004, POLES.seat, z0], [x - inner * 0.004, POLES.seat, z1], [x - inner * 0.004, POLES.top, z1], [x - inner * 0.004, POLES.top, z0]], [inner, 0, 0], { colour: P.NOTCH_GLOW, shade: NOTCH_LIGHT[1] });
    }
  }
  const spread = 2.7;
  light.face([[mx - spread, 0.03, mz - 1.2], [mx + spread, 0.03, mz - 1.2], [mx + spread, 0.03, mz + spread * 1.4], [mx - spread, 0.03, mz + spread * 1.4]], [0, 1, 0], { colour: P.MUSHROOM.light, shade: 0.4, own: [1, 0] });
  light.face([[mx - 3.6, 0, EDGE.north + 0.07], [mx + 2.6, 0, EDGE.north + 0.07], [mx + 2.6, 5, EDGE.north + 0.07], [mx - 3.6, 5, EDGE.north + 0.07]], [0, 0, 1], { colour: P.MUSHROOM.light, shade: 0.22, own: [1, 0] });
  const [lx, ly, lz] = [cx, cy + CHEST.body - 0.12, cz + cd + 0.12];
  light.face([[lx - 0.7, ly - 0.7, lz], [lx + 0.7, ly - 0.7, lz], [lx + 0.7, ly + 0.7, lz], [lx - 0.7, ly + 0.7, lz]], [0, 0, 1], { colour: P.CHEST.glint, own: [2, 0] });
  // the chest's own dim warm light: round it on the ledge, and behind it in the air, so the eye finds it in the dark
  light.face([[cx - 1.7, cy + 0.03, LEDGE.z0], [cx + 1.5, cy + 0.03, LEDGE.z0], [cx + 1.5, cy + 0.03, LEDGE.z1 + 0.2], [cx - 1.7, cy + 0.03, LEDGE.z1 + 0.2]], [0, 1, 0], { colour: P.CHEST.warm, shade: 0.4, own: [1, 0] });
  light.face([[cx - 1.5, cy - 0.3, cz - cd - 0.05], [cx + 1.5, cy - 0.3, cz - cd - 0.05], [cx + 1.5, cy + 2.2, cz - cd - 0.05], [cx - 1.5, cy + 2.2, cz - cd - 0.05]], [0, 0, 1], { colour: P.CHEST.warm, shade: 0.3, own: [1, 0] });
  // the planed faces of the post are lit from below as the notches are, and the cold light far in the way under the arch
  for (const [x, side] of [[POST.x1 + FACE_OUT + 0.012, 1], [POST.x0 - FACE_OUT - 0.012, -1]] as const) {
    light.face([[x, POST.y0, POST.z0 - 0.25], [x, POST.y0, POST.z1 + 0.25], [x, POST.y0 + 1.5, POST.z1 + 0.25], [x, POST.y0 + 1.5, POST.z0 - 0.25]], [side, 0, 0], { colour: P.NOTCH_GLOW, shade: 0.55, own: [4, 0] });
  }
  light.face([[ax - 0.7, 0.4, EDGE.north + 0.08], [ax + 0.7, 0.4, EDGE.north + 0.08], [ax + 0.7, 2.4, EDGE.north + 0.08], [ax - 0.7, 2.4, EDGE.north + 0.08]], [0, 0, 1], { colour: P.ARCH_DEEP.light, shade: 0.5, own: [1, 0] });
  const added = { transparent: true, depthWrite: false, blending: three.AdditiveBlending } as const;
  const lights = named("hall-thing-lights", new three.Mesh(keep(light.geometry(three, { uv: true, colour: true, own: true })), keep(new three.ShaderMaterial({ ...added, side: three.DoubleSide, vertexShader: LIGHT_VERTEX, fragmentShader: LIGHT, uniforms: { uTime: time } }))));
  lights.renderOrder = 3;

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
  const lamp = new three.PointLight(raw(P.MUSHROOM.light), 9, 7, 1.4);
  lamp.position.set(mx - 0.4, 1.3, mz + 0.9);
  group.add(lamp);

  const [day, night] = [raw(P.BEAM.day), raw(P.BEAM.night)];
  return {
    object: group,
    frame(tick) {
      beam.value.copy(day).lerp(night, tick.night);
      strength.value = 0.9 - 0.4 * tick.night;
      lit.value = 1 - 0.25 * tick.night;
      if (tick.still) return false;
      time.value += tick.dt;
      return true;
    },
    release() {
      made.forEach((m) => m.dispose());
      lamp.dispose();
    },
  };
}
