/**
 * the houses the child builds, in the new look. such a house is laid of the same blocks as ever (src/lessons/topics/big-house/plan.ts), and every block stays a block of the task: it is
 * counted, it has its number, it grows in and is chipped off by itself. only its drawing is another: a block of a wall is a piece of masonry, of plaster or of boards, a log is a hewn
 * post or a beam, a window has a frame, bars and shutters, and a block of the roof is a piece of an even slope with its scales. so the house is whole at every step of its building.
 *
 * a house is known by its frame, which stands from the first task: the logs of its corners, of its door and the two of its back wall (no other house has these last ones).
 * the cells of a house: x from -4 to 4, z from -3 to 3, the door in (0, 3) looking toward +z, the layers counted from 1.
 */

import type * as THREE from "three";
import { Color } from "three";
import { Faces, STONES, roofTones } from "./masonry";

type V = readonly [number, number, number];
type Tones = readonly THREE.Color[];
type Point = (x: number, y: number, z: number) => V;

/** a house that is being built or stands: its middle, and how its door is turned (quarter turns from +z) */
export type BuiltHouse = { at: readonly [number, number]; door: number };
/** a thing of the picture, as far as it is asked about here */
export type Part = { kind: string; material?: string; at: readonly number[]; size?: readonly number[] };
/** where the pieces are laid: what takes the light, and the panes, which shine by night */
export type HouseFaces = { solid: Faces; panes: Faces };

const WALL_X = 4;
const WALL_Z = 3;
const ROOF_X = 5;
const BELT_Y = 5;
const RIDGE_Y = 9;
const CHIMNEY_FOOT = 8;
const CHIMNEY_TOP = 10;
const LOG = "log";
const FRAME: readonly (readonly [number, number])[] = [[-4, -3], [4, -3], [-4, 3], [4, 3], [-1, 3], [1, 3], [-3, -3], [3, -3]];

/** a point of a house, from its middle, turned as its door is */
function turned(door: number, x: number, z: number): readonly [number, number] {
  switch (((door % 4) + 4) % 4) {
    case 1:
      return [z, -x];
    case 2:
      return [-x, -z];
    case 3:
      return [-z, x];
    default:
      return [x, z];
  }
}
const placeOf = (x: number, z: number): string => `${Math.round(x * 100)},${Math.round(z * 100)}`;

/** the houses of the child among the things of a picture, found by the feet of their frames */
export function builtHouses(items: readonly Part[]): BuiltHouse[] {
  const feet = items.filter((i) => i.kind === "block" && i.material === LOG && i.at[1] === 1);
  if (feet.length < FRAME.length) return [];
  const logs = new Set(feet.map((i) => placeOf(i.at[0], i.at[2])));
  const found: BuiltHouse[] = [];
  for (const foot of feet)
    for (let door = 0; door < 4; door++) {
      const [cx, cz] = turned(door, FRAME[0][0], FRAME[0][1]);
      const at = [foot.at[0] - cx, foot.at[2] - cz] as const;
      const stands = FRAME.every(([x, z]) => {
        const [dx, dz] = turned(door, x, z);
        return logs.has(placeOf(at[0] + dx, at[1] + dz));
      });
      if (stands) found.push({ at, door });
    }
  return found;
}

/** the cell of a thing in a house, or null when it is no part of its outside */
function cellIn(h: BuiltHouse, item: Part): V | null {
  if (Math.abs(item.at[0] - h.at[0]) > ROOF_X + 1 || Math.abs(item.at[2] - h.at[1]) > ROOF_X + 1) return null;
  const [x, z] = turned(-h.door, item.at[0] - h.at[0], item.at[2] - h.at[1]);
  const y = item.at[1];
  if (item.kind === "block") {
    const cell: V = [Math.round(x), Math.round(y), Math.round(z)];
    if (Math.abs(cell[0] - x) > 0.01 || Math.abs(cell[2] - z) > 0.01) return null;
    const [ax, az] = [Math.abs(cell[0]), Math.abs(cell[2])];
    if (cell[1] >= 1 && cell[1] <= BELT_Y && ((ax === WALL_X && az <= WALL_Z) || (az === WALL_Z && ax <= WALL_X))) return cell;
    if (cell[1] >= BELT_Y && cell[1] <= CHIMNEY_TOP && ax <= ROOF_X && az <= WALL_Z + 1) return cell;
    return null;
  }
  if (item.kind !== "box" || !item.size) return null;
  const front = z > WALL_Z - 0.6 && z < WALL_Z + 1.6 && Math.abs(x) <= WALL_X;
  return front && (item.material === "flowerBox" || item.material === "porch" || item.material === "doorLeaf") ? [x, y, z] : null;
}

/** the house a thing of the picture is a drawn part of */
export const houseOfPart = (houses: readonly BuiltHouse[], item: Part): BuiltHouse | null => houses.find((h) => pieceOf(h, item) !== null) ?? null;

/* ---------------------------------------------------------------- the colours */

const c = (hex: number): THREE.Color => new Color(hex);
const mixed = (hex: number, to: number, share: number): THREE.Color => c(hex).lerp(c(to), share);
type WallLook = { tones: Tones; inside: THREE.Color; shutter: Tones };
const WALLS: Readonly<Record<string, WallLook>> = {
  stone: { tones: [c(0xe9dfd0), c(0xdccfbd), c(0xcfc4b6), c(0xf1e9dc)], inside: c(0xf3e6cf), shutter: [c(0x3f9a93), c(0x37877f), c(0x8fd6c8)] },
  plaster: { tones: [c(0xfff3da), c(0xfdeed2), c(0xfff6e2)], inside: c(0xfbeed6), shutter: [c(0x4f86d0), c(0x4576bb), c(0xa9cdf5)] },
  planks: { tones: [c(0xe0ab6c), c(0xd59d5e), c(0xe8b87c), c(0xcb9254)], inside: c(0xdcab72), shutter: [c(0x5fa65c), c(0x52924f), c(0xb5dd9c)] },
};
const BASES: Readonly<Record<string, Tones>> = { stone: STONES, brick: [c(0xc9705a), c(0xb9604c), c(0xd68169), c(0xc26852)] };
const PATCH: Tones = [c(0xd98d72), c(0xcc7d63), c(0xe29c82)];
const ROOFS: Readonly<Record<string, number>> = { roofPink: 0xf27fa6, roofBlue: 0x4d9be6 };
const WOOD: Tones = [c(0xb27a4a), c(0xa06a3d), c(0xc08a58), c(0xa97143)];
const WOOD_EDGE = c(0x94603a);
const WOOD_END = c(0x7a4e2e);
const DOOR: Tones = [c(0xd99a5b), c(0xcb8b4d), c(0xe3a869)];
const WOOD_UNDER = c(0x7d4f2d);
const TRIM = c(0xfff8ec);
const TRIM_SHADE = c(0xe9dcc6);
const PANE = c(0xffffff);
const IRON = c(0x2b2f4a);
const GOLD = c(0xffcf4a);
const SOIL = c(0x5b3b26);
const LEAF: Tones = [c(0x4fb34a), c(0x6cc95a)];
const PETALS: Tones = [c(0xff8fb8), c(0xffffff), c(0xffd95e), c(0xc79bff)];
const POT = c(0xd98a5f);

const hash = (a: number, b: number, d = 0): number => {
  const s = Math.sin(a * 12.9898 + b * 78.233 + d * 37.719) * 43758.5453;
  return s - Math.floor(s);
};
const pick = (tones: Tones, a: number, b: number, d = 0): THREE.Color => tones[Math.floor(hash(a, b, d) * tones.length)];

/* ---------------------------------------------------------------- the shapes */

/** a box with all its six faces, by its ends along each way */
function box(f: Faces, at: Point, x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], colour: THREE.Color): void {
  const p = (i: 0 | 1, j: 0 | 1, k: 0 | 1): V => at(x[i], y[j], z[k]);
  f.quad(p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), colour);
  f.quad(p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), colour);
  f.quad(p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), colour);
  f.quad(p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), colour);
  f.quad(p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0), colour);
  f.quad(p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), colour);
}

/** the same as seen along a wall: u along it, v up, out of it; `n` is the way the wall looks */
const facing = (at: Point, n: readonly [number, number]): Point => (u, v, out) => at(n[1] * u + n[0] * out, v, -n[0] * u + n[1] * out);

/** a hewn timber along y from -0.5 to 0.5, with cut edges and its sides of two boards, half as wide as `hx` and `hz`; the tones go on from block to block along it */
function timber(f: Faces, at: Point, hx: number, hz: number, salt: number): void {
  const [cut, slot, deep] = [0.1, 0.05, 0.07];
  /** each side is two boards with a slot between them */
  const ring: readonly (readonly [number, number])[] = [
    [hx, -hz + cut], [hx, -slot], [hx - deep, 0], [hx, slot], [hx, hz - cut],
    [hx - cut, hz], [slot, hz], [0, hz - deep], [-slot, hz], [-hx + cut, hz],
    [-hx, hz - cut], [-hx, slot], [-hx + deep, 0], [-hx, -slot], [-hx, -hz + cut],
    [-hx + cut, -hz], [-slot, -hz], [0, -hz + deep], [slot, -hz], [hx - cut, -hz],
  ];
  ring.forEach(([x0, z0], n) => {
    const [x1, z1] = ring[(n + 1) % ring.length];
    const board = n % 5 === 0 || n % 5 === 3;
    f.quad(at(x1, -0.5, z1), at(x0, -0.5, z0), at(x0, 0.5, z0), at(x1, 0.5, z1), board ? pick(WOOD, salt, n, 3) : n % 5 === 4 ? WOOD_EDGE : WOOD_END);
  });
  for (const y of [-0.5, 0.5])
    for (let n = 1; n + 2 < ring.length; n += 2) {
      const [a, b, d, e] = [ring[0], ring[n], ring[n + 1], ring[n + 2]].map(([x, z]) => at(x, y, z));
      if (y > 0) f.quad(e, d, b, a, WOOD_END);
      else f.quad(a, b, d, e, WOOD_END);
    }
}

/** the outer face of a block of a wall by its material, its face half a block from the middle */
function wallFace(f: Faces, on: Point, material: string, along: number, y: number, side: number): void {
  const tones = WALLS[material].tones;
  const brick = (u0: number, u1: number, v0: number, v1: number, tone: THREE.Color): void => f.brick((u, v, out) => on(u, v, 0.5 + out), u0, u1, v0, v1, tone);
  if (material === "planks") {
    // (boards that lie one over another, the lower edge of each out over the one under it)
    for (let n = 0; n < 3; n++) {
      const [v0, v1] = [-0.5 + n / 3, -0.5 + (n + 1) / 3];
      const tone = pick(tones, Math.floor((along + n * 2 + 9) / 3), y * 3 + n, side);
      f.quad(on(-0.5, v0, 0.53), on(0.5, v0, 0.53), on(0.5, v1, 0.47), on(-0.5, v1, 0.47), tone);
      f.quad(on(-0.5, v0, 0.44), on(0.5, v0, 0.44), on(0.5, v0, 0.53), on(-0.5, v0, 0.53), WOOD_UNDER);
    }
    return;
  }
  if (material === "plaster") {
    f.quad(on(-0.5, -0.5, 0.5), on(0.5, -0.5, 0.5), on(0.5, 0.5, 0.5), on(-0.5, 0.5, 0.5), tones[0]);
    // (here and there the bricks are seen through the plaster)
    if (hash(along, y, side) < 0.3) {
      const u = -0.3 + hash(y, along, side) * 0.25;
      const patch = (u0: number, v0: number, long: number, n: number): void => f.brick((a, b, out) => on(a, b, 0.53 + out), u0, u0 + long, v0, v0 + 0.17, pick(PATCH, along + n, y, side));
      patch(u, 0.02, 0.34, 0);
      patch(u - 0.12, -0.16, 0.3, 1);
      patch(u + 0.19, -0.16, 0.24, 2);
    }
    return;
  }
  brick(-0.5, 0.5, -0.5, 0, pick(tones, along, y, side));
  brick(-0.5, 0, 0, 0.5, pick(tones, along - 0.5, y + 0.5, side));
  brick(0, 0.5, 0, 0.5, pick(tones, along + 0.5, y + 0.5, side));
}

/** what of a block of a wall is behind its outer face */
const behind = (f: Faces, on: Point, colour: THREE.Color, out = 0.43): void => box(f, on, [-0.5, 0.5], [-0.5, 0.5], [-0.5, out], colour);

/** the corner between a stepped gable and the slope over it, on the side of the block toward the eave */
function wedge(f: Faces, at: Point, side: number, toward: number, colour: THREE.Color): void {
  for (const x of [0.5, -0.5]) {
    const [a, b, d] = [at(side * x, -0.5, toward * 0.5), at(side * x, -0.5, toward * 1.5), at(side * x, 0.5, toward * 0.5)];
    // (against the clock as it is seen from the side it looks to)
    if (side * x * toward > 0) f.quad(b, a, d, b, colour);
    else f.quad(a, b, d, a, colour);
  }
}

/** a window of one block or of the half of a window two blocks high; `half` says which part of it this block is, `box` whether a box of flowers hangs under it */
function windowPart(to: HouseFaces, on: Point, half: "low" | "high" | "whole", shutter: Tones | null, boxed: boolean): void {
  const f = to.solid;
  const [low, high] = [half !== "high", half !== "low"];
  const rim = 0.12;
  const [v0, v1] = [low ? -0.5 + rim : -0.5, high ? 0.5 - rim : 0.5];
  for (const s of [-1, 1]) box(f, on, s < 0 ? [-0.5, -0.5 + rim] : [0.5 - rim, 0.5], [-0.5, 0.5], [-0.5, 0.56], TRIM);
  if (low) box(f, on, [-0.5 + rim, 0.5 - rim], [-0.5, v0], [-0.5, 0.56], TRIM);
  if (high) box(f, on, [-0.5 + rim, 0.5 - rim], [v1, 0.5], [-0.5, 0.56], TRIM);
  const w = 0.5 - rim;
  to.panes.quad(on(-w, v0, 0.34), on(w, v0, 0.34), on(w, v1, 0.34), on(-w, v1, 0.34), PANE);
  to.panes.quad(on(w, v0, 0.3), on(-w, v0, 0.3), on(-w, v1, 0.3), on(w, v1, 0.3), PANE);
  box(f, on, [-0.035, 0.035], [v0, v1], [0.26, 0.42], TRIM_SHADE);
  if (half === "high") box(f, on, [-w, w], [-0.5, -0.43], [0.26, 0.42], TRIM_SHADE);
  if (half === "whole") box(f, on, [-w, w], [-0.035, 0.035], [0.26, 0.42], TRIM_SHADE);
  if (low && !boxed) box(f, on, [-0.62, 0.62], [-0.5, -0.4], [0.56, 0.7], TRIM_SHADE);
  if (high) box(f, on, [-0.58, 0.58], [0.4, 0.52], [0.56, 0.64], TRIM_SHADE);
  if (!shutter) return;
  for (const s of [-1, 1]) {
    const [a, b] = [low ? -0.46 : -0.5, high ? 0.38 : 0.5];
    for (let n = 0; n < 2; n++) {
      const u = 0.52 + n * 0.17;
      box(f, on, s > 0 ? [u, u + 0.16] : [-u - 0.16, -u], [a, b], [0.57, 0.62], shutter[n]);
    }
    const v = low ? -0.24 : 0.16;
    box(f, on, s > 0 ? [0.54, 0.83] : [-0.83, -0.54], [v - 0.05, v + 0.05], [0.62, 0.65], shutter[2]);
  }
}

const SLOPE = Math.SQRT2;
const SCALE_ROWS = 3;
const SCALES = 3;
const TILE = { under: 0.03, over: 0.15, lift: 0.07 } as const;

/**
 * a block of the slope of the roof: `toward` is the way the slope looks (along z), `share` how much of the slope of a whole block it is (the ridge has a half on each side), `row` the
 * number of its lowest row of scales
 */
function slopePiece(f: Faces, at: Point, x: number, toward: number, hex: number, row: number, share: number): void {
  const tones = roofTones(hex);
  const dark = mixed(hex, 0x1c2350, 0.4);
  /** a point of the slope: along the roof, up from the lower edge, over the plane of the slope */
  const on: Point = (u, s, over) => at(toward * u, -0.5 + (s + over) / SLOPE, toward * (0.5 + (over - s) / SLOPE));
  const long = SLOPE * share;
  box(f, on, [-0.5, 0.5], [0, long], [TILE.under, TILE.over], WOOD_UNDER);
  // (what is seen between the tongues of two scales is dark, and not the wood of the roof)
  f.quad(on(-0.5, 0, TILE.over + 0.005), on(0.5, 0, TILE.over + 0.005), on(0.5, long, TILE.over + 0.005), on(-0.5, long, TILE.over + 0.005), dark);
  const tall = SLOPE / SCALE_ROWS;
  const wide = 1 / SCALES;
  const [left, right] = [toward * x === -ROOF_X, toward * x === ROOF_X];
  for (let r = 0; r * tall < long - 0.01; r++) {
    const odd = (row + r) % 2 === 1;
    const many = odd && right ? SCALES + 1 : SCALES;
    for (let n = 0; n < many; n++) {
      const u = -0.5 + (n + (odd ? 0 : 0.5)) * wide;
      const hold = (v: number): number => Math.min(right ? 0.5 : 1, Math.max(left ? -0.5 : -1, v));
      const s = r * tall;
      const top = Math.min(long, s + tall * 1.3);
      const p = (a: number, b: number, over: number): V => on(hold(u + (a * wide) / 2), Math.min(top, s + b * tall), over);
      const [o, lifted] = [TILE.over, TILE.over + TILE.lift];
      const low: readonly (readonly [number, number])[] = [[-0.97, 0.3], [-0.5, 0.02], [0.5, 0.02], [0.97, 0.3]];
      const rim = low.map(([a, b]) => p(a, b, lifted));
      const foot = low.map(([a, b]) => p(a, b, o));
      const tone = pick(tones, toward * x * SCALES + n, row + r, toward);
      f.quad(rim[0], rim[1], rim[2], rim[3], tone);
      f.quad(rim[0], rim[3], on(hold(u + wide * 0.485), top, o + 0.012), on(hold(u - wide * 0.485), top, o + 0.012), tone);
      for (let k = 0; k < 3; k++) f.quad(foot[k], foot[k + 1], rim[k + 1], rim[k], dark);
    }
  }
  // the board along the end of the roof
  if (left || right) box(f, on, right ? [0.5, 0.62] : [-0.62, -0.5], [0, long], [-0.14, TILE.over + 0.1], TRIM);
}

/* ---------------------------------------------------------------- the pieces of a house */

type Lay = (to: HouseFaces, at: Point) => void;

/** how the block or the box of a house is drawn, about its own middle in the ways of the house; null for what the world draws as ever */
function pieceOf(h: BuiltHouse, item: Part): Lay | null {
  const cell = cellIn(h, item);
  if (!cell || !item.material) return null;
  const [x, y, z] = cell;
  const { material, size } = item;
  if (item.kind === "box" && size) {
    if (material === "doorLeaf") return (to, at) => doorPiece(to.solid, at, size);
    if (material === "flowerBox") return (to, at) => flowerPiece(to.solid, at, size, x);
    return (to, at) => porchPiece(to.solid, at, size);
  }
  const roof = ROOFS[material];
  if (roof !== undefined) {
    if (y === RIDGE_Y)
      return ({ solid }, at) => {
        for (const toward of [1, -1]) slopePiece(solid, at, x, toward, roof, (RIDGE_Y - BELT_Y) * SCALE_ROWS, 0.5);
        const tone = roofTones(roof)[x % 2 === 0 ? 3 : 1];
        const more = (end: number): number => (Math.abs(x) === ROOF_X && Math.sign(x) === end ? 0.66 : 0.5);
        timberCap(solid, at, -more(-1), more(1), tone);
      };
    return ({ solid }, at) => slopePiece(solid, at, x, Math.sign(z), roof, (y - BELT_Y) * SCALE_ROWS, 1);
  }
  const ends = Math.abs(x) === WALL_X;
  const n: readonly [number, number] = ends ? [Math.sign(x), 0] : [0, Math.sign(z)];
  const along = ends ? z : x;
  const side = n[0] * 2 + n[1];
  const corner = ends && Math.abs(z) === WALL_Z;
  if (material === LOG) {
    if (y > BELT_Y)
      return ({ solid }, at) => {
        timber(solid, (a, b, d) => at(b, -a, d), 0.5, 0.5, 40);
        for (const toward of [1, -1]) wedge(solid, at, Math.sign(x), toward, WOOD[0]);
      };
    if (y === BELT_Y)
      return ({ solid }, at) => {
        if (corner) timber(solid, at, 0.58, 0.58, 7);
        // (a beam lies along its wall)
        else if (ends) timber(solid, (a, b, d) => at(a, -d, b), 0.55, 0.5, 11 + side);
        else timber(solid, (a, b, d) => at(b, -a, d), 0.5, 0.55, 11 + side);
      };
    // (a post is as wide as its block along the wall, so it does not reach into the doorway, and stands out of the wall a little)
    return ({ solid }, at) => timber(solid, at, ends ? 0.55 : 0.5, 0.55, x * 5 + z);
  }
  if (material === "brick" && y >= CHIMNEY_FOOT)
    return ({ solid }, at) => {
      const foot = y === CHIMNEY_FOOT ? -1.4 : -0.5;
      box(solid, at, [-0.38, 0.38], [foot, 0.5], [-0.38, 0.38], BASES.brick[1]);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const on = facing(at, [a, b]);
        for (let v = foot, r = 0; v < 0.49; v += 0.25, r++) {
          const [v0, v1] = [v, Math.min(0.5, v + 0.25)];
          const cut = r % 2 === 0 ? 0.1 : -0.1;
          solid.brick((p, q, out) => on(p, q, 0.44 + out), -0.44, cut, v0, v1, pick(BASES.brick, y * 4 + r, a, b));
          solid.brick((p, q, out) => on(p, q, 0.44 + out), cut, 0.44, v0, v1, pick(BASES.brick, y * 4 + r, a + 7, b));
        }
      }
      if (y !== CHIMNEY_TOP) return;
      box(solid, at, [-0.56, 0.56], [0.5, 0.64], [-0.56, 0.56], STONES[1]);
      for (const s of [-1, 1]) box(solid, at, [s * 0.24 - 0.15, s * 0.24 + 0.15], [0.64, 0.94], [-0.15, 0.15], POT);
    };
  if (material === "window") {
    const gable = y > BELT_Y;
    return (to, at) => windowPart(to, facing(at, n), gable ? "whole" : y === 2 ? "low" : "high", gable ? null : shutterOf(h), !ends && z > 0);
  }
  const look = WALLS[material];
  if (y === 1 && BASES[material])
    return ({ solid }, at) => {
      const on = facing(at, n);
      behind(solid, on, WALLS.stone.inside);
      const tones = BASES[material];
      const stone = (u0: number, u1: number, v0: number, v1: number, m: number): void => solid.brick((u, v, out) => on(u, v, 0.55 + out), u0, u1, v0, v1, pick(tones, along * 2 + m, v0 * 4, side));
      stone(-0.5, 0.5, -0.5, 0, 0);
      stone(-0.5, 0, 0, 0.5, 1);
      stone(0, 0.5, 0, 0.5, 2);
      solid.quad(on(-0.5, 0.5, 0.49), on(-0.5, 0.45, 0.55), on(0.5, 0.45, 0.55), on(0.5, 0.5, 0.49), tones[0]);
    };
  if (!look) return null;
  return ({ solid }, at) => {
    const on = facing(at, n);
    behind(solid, on, look.inside, material === "plaster" ? 0.49 : 0.43);
    wallFace(solid, on, material, along, y, side);
    // a gable goes up in steps: the corner between its last block and the slope is filled
    const rise = y - BELT_Y;
    if (rise > 0 && Math.abs(z) === WALL_Z - rise) wedge(solid, at, Math.sign(x), Math.sign(z), look.tones[0]);
  };
}

/** the walls of a house say the colour of its shutters; a window knows only itself, so the house is told when it is found (`noteWalls`) */
const wallsOf = new Map<string, string>();
const nameOf = (h: BuiltHouse): string => `${placeOf(h.at[0], h.at[1])}:${h.door}`;
export function noteWalls(houses: readonly BuiltHouse[], items: readonly Part[]): void {
  for (const h of houses) {
    // (the gables stand from the first task, so their material is known before any wall is laid)
    const wall = items.find((i) => {
      if (i.kind !== "block" || !i.material || !WALLS[i.material]) return false;
      const cell = cellIn(h, i);
      return cell !== null && cell[1] > 1;
    });
    if (wall?.material) wallsOf.set(nameOf(h), wall.material);
  }
}
const shutterOf = (h: BuiltHouse): Tones => WALLS[wallsOf.get(nameOf(h)) ?? "stone"].shutter;

/** the round tiles along the ridge */
function timberCap(f: Faces, at: Point, x0: number, x1: number, tone: THREE.Color): void {
  const ring: readonly (readonly [number, number])[] = [[0.3, 0], [0.24, 0.2], [0.1, 0.3], [-0.1, 0.3], [-0.24, 0.2], [-0.3, 0]];
  // (its edges lie on the scales of both slopes)
  const y = -0.06;
  for (let n = 0; n + 1 < ring.length; n++) {
    const [[z0, v0], [z1, v1]] = [ring[n], ring[n + 1]];
    f.quad(at(x0, y + v0, z0), at(x1, y + v0, z0), at(x1, y + v1, z1), at(x0, y + v1, z1), tone);
  }
  for (const x of [x0, x1]) {
    const p = ring.map(([z, v]) => at(x, y + v, z));
    for (const [a, b, d, e] of [[0, 1, 4, 5], [1, 2, 3, 4]]) {
      if (x === x1) f.quad(p[a], p[e], p[d], p[b], WOOD_END);
      else f.quad(p[a], p[b], p[d], p[e], WOOD_END);
    }
  }
}

/** the leaf of the door: boards, two bands of iron and a gold ring, alike on both its faces */
function doorPiece(f: Faces, at: Point, size: readonly number[]): void {
  const [w, h, t] = size.map((v) => v / 2);
  box(f, at, [-w, w], [-h, h], [-t * 0.5, t * 0.5], WOOD_END);
  for (const face of [1, -1] as const) {
    const on = facing(at, [0, face]);
    const boards = 4;
    for (let n = 0; n < boards; n++) box(f, on, [-w + (n * 2 * w) / boards + (n > 0 ? 0.008 : 0), -w + ((n + 1) * 2 * w) / boards - (n + 1 < boards ? 0.008 : 0)], [-h, h], [t * 0.4, t * 0.8], DOOR[n % DOOR.length]);
    for (const v of [-h * 0.62, h * 0.62]) {
      box(f, on, [-w * 0.94, w * 0.94], [v - 0.06, v + 0.06], [t * 0.8, t], IRON);
      for (const u of [-0.7, 0, 0.7]) box(f, on, [u * w - 0.03, u * w + 0.03], [v - 0.03, v + 0.03], [t, t + 0.015], GOLD);
    }
    // (the ring is on the edge away from the hinge, on both faces)
    const u = face * w * 0.68;
    for (let n = 0; n < 8; n++) {
      const [a, b] = [(n / 8) * Math.PI * 2, ((n + 1) / 8) * Math.PI * 2];
      const p = (k: number, r: number): V => on(u + Math.cos(k) * r, Math.sin(k) * r - 0.1, t + 0.02);
      f.quad(p(a, 0.06), p(a, 0.1), p(b, 0.1), p(b, 0.06), GOLD);
    }
  }
}

/** the same leaf by itself, for a door that turns on its hinge (src/castle/walk/gateLeaves.ts): about its own middle, its front toward +z */
export function leafGeometry(size: readonly number[]): THREE.BufferGeometry {
  const faces = new Faces();
  doorPiece(faces, (x, y, z) => [x, y, z], size);
  return faces.geometry();
}

/** the step before the door: three flat stones on a course of small ones */
function porchPiece(f: Faces, at: Point, size: readonly number[]): void {
  const [w, h, d] = size.map((v) => v / 2);
  box(f, at, [-w + 0.05, w - 0.05], [-h, h * 0.3], [-d, d - 0.05], STONES[2]);
  for (let n = 0; n < 3; n++) box(f, at, [-w + (n * 2 * w) / 3 + 0.015, -w + ((n + 1) * 2 * w) / 3 - 0.015], [h * 0.3, h], [-d, d], STONES[n % 2]);
}

/** a box of flowers under a window */
function flowerPiece(f: Faces, at: Point, size: readonly number[], salt: number): void {
  const [w, h, d] = size.map((v) => v / 2);
  box(f, at, [-w, w], [-h, h * 0.75], [-d, d], WOOD[2]);
  box(f, at, [-w - 0.03, w + 0.03], [h * 0.45, h], [d - 0.03, d + 0.03], WOOD[1]);
  box(f, at, [-w + 0.05, w - 0.05], [h * 0.75, h * 0.9], [-d + 0.04, d - 0.03], SOIL);
  for (let n = 0; n < 5; n++) {
    const x = -w + ((n + 0.5) * 2 * w) / 5;
    const tall = h + 0.08 + hash(n, salt) * 0.09;
    const z = (hash(salt, n) - 0.5) * 0.08;
    box(f, at, [x - 0.085, x + 0.085], [h * 0.7, tall], [z - 0.08, z + 0.08], LEAF[n % 2]);
    box(f, at, [x - 0.06, x + 0.06], [tall, tall + 0.1], [z - 0.05, z + 0.07], PETALS[(n + Math.round(Math.abs(salt))) % PETALS.length]);
    box(f, at, [x - 0.025, x + 0.025], [tall + 0.03, tall + 0.08], [z + 0.07, z + 0.09], GOLD);
  }
}

/** lays the drawing of a thing of a house: about its own middle (`from` is nothing), or where it stands; false when the thing is not of the house */
export function layPart(to: HouseFaces, houses: readonly BuiltHouse[], item: Part, standing: boolean): boolean {
  const h = houseOfPart(houses, item);
  const lay = h && pieceOf(h, item);
  if (!h || !lay) return false;
  const [ox, oy, oz] = standing ? item.at : [0, 0, 0];
  lay(to, (x, y, z) => {
    const [dx, dz] = turned(h.door, x, z);
    return [ox + dx, oy + y, oz + dz];
  });
  return true;
}
