import { SEA, type FarBox, type Flat, type Rock } from "./far";
import * as P from "./palette";
import { SKY_BODY_SIZE, mountains, skyBodyAt, type Slab } from "./sky";
import { GROUND_TOP } from "./vocabulary";

/**
 * the rock that is far, as a shape and not as boxes with a colour (28.12.2026: mountains of pixels, rich in detail and cheap to draw; scene-quality.md, 0: what is seen
 * is made by its form): the ridge of the sea and the mountains are fields of columns of different heights, so a rock has steps, chips and clefts, and a mountain has sharp peaks,
 * ridges, saddles and gullies. a column's side is cut into pieces by height, and each piece has the colour of its layer: the wet dark foot and the moss at the water, the layers of
 * the stone, the wood of the foot, the snow. over the colour lies the fine picture of the stone, sixteen points to a block as on every block of the world (`rockTiles`: cracks,
 * seams of the layers, specks, moss), which the far land's picture lays by the place and lets go where a point of it is smaller than a point of the screen. only the faces that are
 * seen are told (a top no camera is over is not, nor a side that looks away from the ground that is walked), all of them into the one geometry of the far land (farView.ts), so the
 * whole costs no call to the screen. everything is counted once from the seed.
 */

/** the fine picture of a face: the first of its tiles in the row of `rockTiles` and how many there are to choose from by the place */
export type Skin = readonly [first: number, count: number];
/** a tile of the fine picture is this many points square, as a block of the world is (materials.ts) */
export const TILE = 16;
/** the kinds of the fine picture: none, the side of a rock, its side at the water (moss from the foot up), a bare top, the top of a low rock (stone with patches of moss), leaves and grass, snow */
export const SKINS = { plain: [0, 1], side: [1, 3], water: [4, 2], top: [6, 3], ledge: [9, 3], green: [12, 2], snow: [14, 1] } as const satisfies Record<string, Skin>;
export const TILES = 15;

/** a field of columns: its corner, the side of a column, how many along x and z, the top of each (in the world's heights; at `floor` or under it there is no column), and `floor` */
export type Field = {
  x0: number;
  z0: number;
  cell: number;
  w: number;
  h: number;
  high: Float32Array;
  floor: number;
  /** the heights at which the side of a column is cut into pieces, from the lowest up */
  levels: (i: number, j: number, top: number) => number[];
  /** the colour and the fine picture of a top, or of a piece of a side by the height of its middle; `drop` is how far the side goes down to the next column */
  paint: (y: number, i: number, j: number, top: boolean, drop: number) => Paint;
  /** how much of the colour of the air is in its colours: a far mountain is paler and bluer */
  air: number;
  /** a top over this height is over every camera, so it is never seen and is not told */
  tops: number;
};
/** a face is told by its four corners (x, y, z each, counter-clockwise from outside), its normal, its colour, how light it is, how much air is in it, where its corners are on the fine picture (in blocks) and which picture that is */
export type Face = (corners: readonly number[], normal: readonly [number, number, number], colour: number, light: number, air: number, uv: readonly number[], skin: Skin, glow: number) => void;
/** how a face is painted: its colour, its fine picture, and how much it shines by itself (snow does: it is white under any light, and pale under the moon) */
export type Paint = readonly [colour: number, skin: Skin, glow?: number];

/** how light a face is by the way it looks: the top, the sides along x, the sides along z (so a rock has form under a flat light too, and by night its top is its rim) */
const LIGHT = { top: 1.14, x: 0.9, z: 0.76 } as const;
/** the ground that is walked, with the sea to its ridge and the dwelling of the dragons to its summit: a side that looks away from all of it is never seen and is not told */
const SEEN: Flat = { x0: -253, x1: 92, z0: -90, z1: 70 };
/** a piece of a side thinner than this part of a step is joined to the piece under it */
const SLIVER = 0.3;
const SIDES: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** a number from 0 to 1 for a column and a purpose, the same for ever */
export function hash(i: number, j: number, k: number): number {
  const a = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul(k | 0, 0x9e3779b1);
  const b = Math.imul(a ^ (a >>> 15), 0x85ebca6b);
  const c = Math.imul(b ^ (b >>> 13), 0xc2b2ae35);
  return ((c ^ (c >>> 16)) >>> 0) / 4294967296;
}
/** a soft number from 0 to 1 over the ground: the hashes of the whole points round it, eased between */
export function noise(x: number, z: number, k: number): number {
  const [i, j] = [Math.floor(x), Math.floor(z)];
  const ease = (t: number): number => t * t * (3 - 2 * t);
  const [u, v] = [ease(x - i), ease(z - j)];
  const [a, b, c, d] = [hash(i, j, k), hash(i + 1, j, k), hash(i, j + 1, k), hash(i + 1, j + 1, k)];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const mix = (pair: readonly [number, number], t: number): number => pair[0] + (pair[1] - pair[0]) * t;

/** the faces of a field that are seen */
export function fieldFaces(f: Field, face: Face): void {
  const at = (i: number, j: number): number => (i < 0 || j < 0 || i >= f.w || j >= f.h ? f.floor : Math.max(f.floor, f.high[j * f.w + i]));
  for (let j = 0; j < f.h; j++) {
    for (let i = 0; i < f.w; i++) {
      const top = at(i, j);
      if (top <= f.floor) continue;
      const [x0, x1, z0, z1] = [f.x0 + i * f.cell, f.x0 + (i + 1) * f.cell, f.z0 + j * f.cell, f.z0 + (j + 1) * f.cell];
      if (top <= f.tops) {
        const [colour, skin, glow = 0] = f.paint(top, i, j, true, 0);
        face([x0, top, z1, x1, top, z1, x1, top, z0, x0, top, z0], [0, 1, 0], colour, LIGHT.top, f.air, [x0, z1, x1, z1, x1, z0, x0, z0], skin, glow);
      }
      for (const [di, dj] of SIDES) {
        const low = at(i + di, j + dj);
        if (low >= top) continue;
        if ((di > 0 && x1 > SEEN.x1) || (di < 0 && x0 < SEEN.x0) || (dj > 0 && z1 > SEEN.z1) || (dj < 0 && z0 < SEEN.z0)) continue;
        const cuts = [...f.levels(i, j, top).filter((y) => y > low && y < top), top];
        cuts.reduce((from, to, n) => {
          // (a thin last piece is joined to the one under it)
          if (n < cuts.length - 1 && cuts[cuts.length - 1] - to < SLIVER * (to - from)) return from;
          const corners =
            di > 0 ? [x1, from, z1, x1, from, z0, x1, to, z0, x1, to, z1] : di < 0 ? [x0, from, z0, x0, from, z1, x0, to, z1, x0, to, z0] : dj > 0 ? [x0, from, z1, x1, from, z1, x1, to, z1, x0, to, z1] : [x1, from, z0, x0, from, z0, x0, to, z0, x1, to, z0];
          // (the fine picture of a piece of a side begins at the piece's foot)
          const tall = to - from;
          const uv = di > 0 ? [z1, 0, z0, 0, z0, tall, z1, tall] : di < 0 ? [z0, 0, z1, 0, z1, tall, z0, tall] : dj > 0 ? [x0, 0, x1, 0, x1, tall, x0, tall] : [x1, 0, x0, 0, x0, tall, x1, tall];
          const [colour, skin, glow = 0] = f.paint((from + to) / 2, i, j, false, top - low);
          face(corners, [di, 0, dj], colour, di !== 0 ? LIGHT.x : LIGHT.z, f.air, uv, skin, glow);
          return to;
        }, low);
      }
    }
  }
}

/* ---------- the fine picture of the stone ---------- */

/**
 * how the tiles are drawn. every point of a tile is how much lighter or darker the face's colour is there (1 leaves it), and whether moss lies on it (of the darker or the lighter
 * green). the grain of each kind; the seams of the layers of a side (the rows they lie on in each of its tiles, how dark, how light the lit edge over a seam, how often a seam
 * steps a point and how often it breaks); the cracks (how dark, how often one steps aside); the specks, light and dark; the damp of the side at the water (to `damp` points up) and
 * its moss (`moss` points and up to `mossMore` more, by the place); the patches of moss on the top of a low rock (the middle and the reach of each, in points); the clumps of leaves
 */
const DRAW = {
  grain: { side: 0.26, top: 0.18, green: 0.38, snow: 0.05 },
  seams: [[4, 11], [2, 8, 13], [6, 12]] as readonly (readonly number[])[],
  seam: 0.45,
  lit: 1.22,
  jog: 0.3,
  gap: 0.14,
  crack: 0.46,
  aside: 0.4,
  cracks: { side: 6, top: 15, short: 8 },
  specks: { light: 1.36, dark: 0.7, side: [5, 4] as const, top: [7, 5] as const, snow: [6, 5] as const, snowDark: 0.9, snowLight: 1.06 },
  damp: { rows: 8, dark: 0.74, seam: 11 },
  moss: { rows: 2, more: 4, stray: 0.3 },
  patches: [
    [[5, 6, 4.5], [12, 12, 2.5]],
    [[10, 5, 3.5], [4, 12, 3.2], [13, 13, 1.6]],
    [[8, 9, 5.4], [2, 2, 1.8]],
  ] as readonly (readonly (readonly [number, number, number])[])[],
  ragged: 1.1,
  strays: 5,
  clumps: { dark: [8, 0.72] as const, light: [7, 1.24] as const },
  /** a point is written as a byte: this is 1, and these are the two mosses */
  one: 128,
  mosses: [255, 128] as const,
} as const;
const KEY = { chip: 1, moss: 2, mossTone: 3, layer: 4, grass: 5, bush: 6, snow: 7, shelf: 8, shape: 9, fine: 10, wood: 11, tile: 12, range: 16, bump: 13 } as const;
const CHANNELS = 4;
const BYTE = 255;

/** the tiles of the fine picture in one row, `TILES` of them, each `TILE` points square: four bytes a point (the first three how light it is, the fourth its moss), the rows from the foot up */
export function rockTiles(seed: number): Uint8Array {
  const D = DRAW;
  const wide = TILES * TILE;
  const light = new Float32Array(wide * TILE).fill(1);
  const moss = new Uint8Array(wide * TILE);
  const key = seed + KEY.tile;
  // (a point past the side of a tile comes round to its other side; one past its top or its foot is not there)
  const at = (t: number, x: number, y: number): number => (y < 0 || y >= TILE ? -1 : y * wide + t * TILE + (((Math.round(x) % TILE) + TILE) % TILE));
  const scale = (t: number, x: number, y: number, by: number): void => {
    const n = at(t, x, Math.round(y));
    if (n >= 0) light[n] *= by;
  };
  const grain = (t: number, much: number): void => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) scale(t, x, y, 1 + (hash(x, y, key + t) - 1 / 2) * much);
  };
  const seam = (t: number, row: number): void => {
    for (let x = 0; x < TILE; x++) {
      if (hash(x, row, key + t) < D.gap) continue;
      const y = row + (hash(x >> 2, row, key - t) < D.jog ? 1 : 0);
      scale(t, x, y, D.seam);
      scale(t, x, y + 1, D.lit);
    }
  };
  /** a crack from a point, `long` points along (dx, dy), stepping aside now and then */
  const crack = (t: number, x: number, y: number, dx: number, dy: number, long: number): void => {
    const p = { x, y };
    for (let k = 0; k < long; k++) {
      scale(t, p.x, p.y, D.crack);
      p.x += dx;
      p.y += dy;
      if (hash(k, x + y * TILE, key + t) < D.aside) {
        const way = hash(k, x - y * TILE, key - t) < 1 / 2 ? -1 : 1;
        p.x += dy !== 0 ? way : 0;
        p.y += dx !== 0 ? way : 0;
      }
    }
  };
  const specks = (t: number, count: number, by: number, wide2: boolean, turn: number): void => {
    for (let k = 0; k < count; k++) {
      const [x, y] = [Math.floor(hash(k, turn, key + t) * TILE), Math.floor(hash(turn, k, key - t) * TILE)];
      scale(t, x, y, by);
      if (wide2) scale(t, x + 1, y, by);
    }
  };
  const mossAt = (t: number, x: number, y: number): void => {
    const n = at(t, x, y);
    if (n >= 0) moss[n] = D.mosses[hash(x, y, key + t) < 1 / 2 ? 0 : 1];
  };
  const sideOf = (t: number, v: number): void => {
    grain(t, D.grain.side);
    for (const row of D.seams[v]) seam(t, row);
    crack(t, Math.floor(hash(v, 0, key) * TILE), D.seams[v][D.seams[v].length - 1] - 1, 0, -1, D.cracks.side);
    specks(t, D.specks.side[0], D.specks.light, false, 0);
    specks(t, D.specks.side[1], D.specks.dark, false, 1);
  };
  const topOf = (t: number, v: number): void => {
    grain(t, D.grain.top);
    crack(t, Math.floor(hash(v, 1, key) * TILE), 0, 0, 1, D.cracks.top);
    crack(t, 0, Math.floor(hash(v, 2, key) * TILE), 1, 0, D.cracks.short + v);
    specks(t, D.specks.top[0], D.specks.light, true, 0);
    specks(t, D.specks.top[1], D.specks.dark, false, 1);
  };
  for (let v = 0; v < SKINS.side[1]; v++) sideOf(SKINS.side[0] + v, v);
  for (let v = 0; v < SKINS.water[1]; v++) {
    const t = SKINS.water[0] + v;
    grain(t, D.grain.side);
    seam(t, D.damp.seam + v * 2);
    specks(t, D.specks.side[0], D.specks.light, false, 0);
    for (let x = 0; x < TILE; x++) {
      for (let y = 0; y < D.damp.rows; y++) scale(t, x, y, D.damp.dark);
      const up = D.moss.rows + Math.floor(hash(x >> 1, v, key + t) * D.moss.more) + (hash(x, v, key - t) < D.moss.stray ? 1 : 0);
      for (let y = 0; y < up; y++) mossAt(t, x, y);
    }
  }
  for (let v = 0; v < SKINS.top[1]; v++) topOf(SKINS.top[0] + v, v);
  for (let v = 0; v < SKINS.ledge[1]; v++) {
    const t = SKINS.ledge[0] + v;
    topOf(t, v + SKINS.top[1]);
    for (const [cx, cy, reach] of D.patches[v]) {
      for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (Math.hypot(x - cx, y - cy) < reach - D.ragged * hash(x, y, key - t)) mossAt(t, x, y);
    }
    for (let k = 0; k < D.strays; k++) mossAt(t, Math.floor(hash(k, v, key + t) * TILE), Math.floor(hash(v, k, key - t) * TILE));
  }
  for (let v = 0; v < SKINS.green[1]; v++) {
    const t = SKINS.green[0] + v;
    grain(t, D.grain.green);
    for (const [turn, [count, by]] of [D.clumps.dark, D.clumps.light].entries()) {
      for (let k = 0; k < count; k++) {
        const [x, y] = [Math.floor(hash(k, turn + v, key + t) * TILE), Math.floor(hash(turn + v, k, key - t) * (TILE - 1))];
        for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) scale(t, x + dx, y + dy, by);
      }
    }
  }
  grain(SKINS.snow[0], D.grain.snow);
  specks(SKINS.snow[0], D.specks.snow[0], D.specks.snowDark, true, 0);
  specks(SKINS.snow[0], D.specks.snow[1], D.specks.snowLight, false, 1);
  const out = new Uint8Array(wide * TILE * CHANNELS);
  light.forEach((by, n) => {
    out.fill(Math.max(0, Math.min(BYTE, Math.round(by * D.one))), n * CHANNELS, n * CHANNELS + CHANNELS - 1);
    out[n * CHANNELS + CHANNELS - 1] = moss[n];
  });
  return out;
}

/* ---------- the ridge of the sea ---------- */

/**
 * the ridge as it is drawn: every rock (2 by 2 blocks, a body of the walk from the ground to its top) is four columns a block square. over `reach` (what the hero never touches:
 * it stands in the water or on a low rock beside) a column is chipped lower than the body's top by one of `chips`, or stands `crown` over it; under `reach` and on a low rock the
 * picture is the body. the side is cut at the wet foot (`wet` over the ground), at the damp stone the moss climbs (`moss`, a little higher or lower by the column) and then every
 * `layer`. grass lies on the high tops in patches (`grass` of them, a patch `patch` blocks across), with a bush here and there; the top of a low rock is wet stone with moss
 */
const RIDGE_LOOK = {
  cell: 1,
  pad: 1,
  reach: 1.5,
  chips: [[0.3, 0], [0.46, 0.25], [0.6, 0.5], [0.73, 1], [0.84, 1.75], [0.92, 2.5]] as readonly (readonly [number, number])[],
  crown: -0.5,
  wet: 0.2,
  moss: [0.55, 0.4] as const,
  layer: 1.25,
  layerShift: 1.6,
  grass: 0.5,
  patch: 2.6,
  bush: { every: 0.86, size: [0.62, 0.5, 0.62] as const, bud: [0.34, 0.3, 0.34] as const, off: 0.16 },
} as const;

export type RidgeLook = { field: Field; bushes: FarBox[]; /** a mark for each block of the field's ground: 1 where a rock stands */ taken: Uint8Array };

export function ridgeLook(rocks: readonly Rock[], seed: number): RidgeLook {
  const L = RIDGE_LOOK;
  const x0 = Math.min(...rocks.map((r) => r.x0)) - L.pad;
  const z0 = Math.min(...rocks.map((r) => r.z0)) - L.pad;
  const w = Math.round((Math.max(...rocks.map((r) => r.x1)) + L.pad - x0) / L.cell);
  const h = Math.round((Math.max(...rocks.map((r) => r.z1)) + L.pad - z0) / L.cell);
  // (the foot of a side is a little under the sheet that covers the sea, so no slit is left at the water)
  const floor = GROUND_TOP - L.wet;
  const high = new Float32Array(w * h).fill(floor);
  const low = new Uint8Array(w * h);
  const taken = new Uint8Array(w * h);
  for (const r of rocks) {
    for (let x = r.x0; x < r.x1; x += L.cell) {
      for (let z = r.z0; z < r.z1; z += L.cell) {
        const [i, j] = [Math.round((x - x0) / L.cell), Math.round((z - z0) / L.cell)];
        const luck = hash(i, j, seed + KEY.chip);
        const chip = r.ledge ? 0 : (L.chips.find(([most]) => luck < most)?.[1] ?? L.crown);
        high[j * w + i] = GROUND_TOP + Math.max(r.top - chip, Math.min(r.top, L.reach));
        low[j * w + i] = r.ledge ? 1 : 0;
        taken[j * w + i] = 1;
      }
    }
  }
  const mossAt = (i: number, j: number): number => GROUND_TOP + L.moss[0] + L.moss[1] * hash(i, j, seed + KEY.moss);
  const grassy = (i: number, j: number): boolean => noise(i / L.patch, j / L.patch, seed + KEY.grass) < L.grass;
  const levels = (i: number, j: number, top: number): number[] => {
    const out = [GROUND_TOP + L.wet, mossAt(i, j)];
    for (let y = out[1] + L.layer * (1 + hash(i >> 1, j >> 1, seed + KEY.layer)); y < top; y += L.layer) out.push(y);
    return out;
  };
  const paint = (y: number, i: number, j: number, top: boolean): Paint => {
    if (top) {
      // (the top of a low rock is one wet stone with patches of moss in its fine picture, block after block: no chequer of two colours)
      if (low[j * w + i] === 1) return [P.FAR_ROCK_LEDGE, SKINS.ledge];
      return grassy(i, j) ? [P.MOUNTAIN_HILL[hash(i, j, seed + KEY.mossTone) < 1 / 2 ? 0 : 1], SKINS.green] : [P.FAR_ROCK_TOP, SKINS.top];
    }
    if (y < GROUND_TOP + L.wet) return [P.FAR_ROCK_WET, SKINS.side];
    if (y < mossAt(i, j)) return [P.FAR_ROCK_DAMP, SKINS.water];
    return [P.FAR_ROCK_LAYERS[Math.floor((y - GROUND_TOP) / L.layer + L.layerShift * hash(i >> 1, j >> 1, seed + KEY.layer)) % P.FAR_ROCK_LAYERS.length], SKINS.side];
  };
  // a bush on some of the grassy tops (over the hero's reach): a clump and a smaller one on it
  const bushes: FarBox[] = [];
  const B = L.bush;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const n = j * w + i;
      if (taken[n] === 0 || low[n] === 1 || !grassy(i, j) || hash(i, j, seed + KEY.bush) < B.every) continue;
      const [x, z, y] = [x0 + (i + 1 / 2) * L.cell, z0 + (j + 1 / 2) * L.cell, high[n]];
      bushes.push({ at: [x, y + B.size[1] / 2, z], size: B.size, colour: P.FAR_BUSH[0] });
      bushes.push({ at: [x + B.off * (hash(i, j, seed) - 1 / 2), y + B.size[1] + B.bud[1] / 2, z + B.off * (hash(j, i, seed) - 1 / 2)], size: B.bud, colour: P.FAR_BUSH[1] });
    }
  }
  return { field: { x0, z0, cell: L.cell, w, h, high, floor, levels, paint, air: 0, tops: Infinity }, bushes, taken };
}

/* ---------- the mountains ---------- */

/**
 * a mountain as it is drawn. it stands on the foot the world knows it by (the lowest step of sky.ts: the fence, the river and the sea keep off that), and is `taller` times as tall
 * as its steps, by its luck. it is a ridge of three peaks: the main one near the middle and one on either side along a line through it (`peaks`: how far along, how high beside the
 * main one), with a saddle between two. from each peak the height falls to nothing at its reach, steeper toward the top (`power`), and the reach is longer along the peak's spurs and
 * shorter in the gullies between them (`spur`: how many, how deep, how much they wander). a soft unevenness is on it (`rough`), and a column lower than `least` is not there. its
 * columns are `cell` blocks square (the first size for a foot nearer than `near` to the middle of the world) and their tops go in whole `rise`s.
 *
 * by height: the wood of the foot in patches (to `wood.to` of the height; a column of the wood stands `bump` higher, a crown), grass under it, the layers of the rock (a layer every
 * `layer` blocks, tilted by `tilt` along x and z), the dark of a gully (deeper than `cleft`), and the snow: its line is at `snow.from` of the height and `snow.plus` blocks, uneven
 * (`rough` blocks over `grain`), and it comes down the gullies in tongues (`tongue` of the height). in the snow a side that drops more than `cliff` columns is bare dark rock.
 * the air: `air` of it for every block past `airFrom`, no more than `airMost`. a top over `tops` is over every camera and is not told.
 */
const PEAK = {
  taller: [1.75, 2.55] as const,
  near: 140,
  cell: [2.5, 4] as const,
  rise: 1 / 3,
  power: 1.25,
  peaks: { side: [0.36, 0.54] as const, high: [0.48, 0.78] as const, jitter: 0.12, reach: 0.97 },
  spur: { count: [5, 8] as const, deep: 0.34, wander: 1.4, grain: 17 },
  rough: { grain: 6, high: 4.2, full: 8 },
  least: 1.5,
  wood: { to: 0.3, grain: 9, part: 0.4, bump: 1 },
  grass: 0.12,
  layer: 5,
  tilt: [0.22, 0.13] as const,
  cleft: 0.42,
  snow: { from: 0.3, plus: 5, tongue: 0.3, rough: 5, grain: 5, own: 2, side: 0.5, cliff: 2.9, glow: 1 },
  airFrom: 80,
  air: 0.002,
  airMost: 0.22,
  tops: 48,
} as const;
/**
 * the mountains of the land (the west, the north, the south) are no columns: they are the painted backdrop (farBack.ts), and their feet are left as the world's logic only. a foot
 * the sea washes round is an island, and that is still a field of columns here, low: a rocky isle `tall` blocks high by its luck, with its wood and no snow
 */
const ISLE = { tall: [8, 12] as const } as const;
/**
 * the pass of the sun: the sun and the moon stand low in the north-north-west (sky.ts), and no mountain may hide them from the middle of the world. for one who stands at `from`
 * along z, between `eyes` along x, with the eye `eye` over the ground, a column on the line to the body (and `margin` blocks beside) is no higher than the body's lower edge is
 * seen, less `drop`; beside that way a column may be higher by `wall` for every block. so the body stands in a pass between two ranges
 */
const SUN_PASS = { eyes: [-20, 20] as const, from: -20, eye: 2.5, margin: 3, drop: 1, wall: 2.5 } as const;

export function sunPass(x: number, z: number): number {
  const S = SUN_PASS;
  const [sx, sy, sz] = skyBodyAt();
  const t = (z - S.from) / (sz - S.from);
  if (t <= 0) return Infinity;
  const half = (SKY_BODY_SIZE / 2) * t + S.margin;
  const [west, east] = [S.eyes[0] + (sx - S.eyes[0]) * t - half, S.eyes[1] + (sx - S.eyes[1]) * t + half];
  return S.eye + (sy - SKY_BODY_SIZE / 2 - S.eye) * t - S.drop + Math.max(0, west - x, x - east) * S.wall;
}

/** the steps of each mountain, from its foot up */
function ranges(seed: number): Slab[][] {
  const out: Slab[][] = [];
  for (const s of mountains(seed)) {
    if (s.y < s.h) out.push([]);
    out[out.length - 1].push(s);
  }
  return out;
}

/** a mountain to draw: the middle and the sizes of its foot, the height of its main peak, the side of its columns, its air, whether it is near enough for the fine picture, and its own key */
type Massif = { x: number; z: number; w: number; d: number; tall: number; cell: number; air: number; near: boolean; key: number };

/** whether a foot is an island: the sea washes round it (far.ts tells the same of its sea) */
export const isIsle = (foot: { x: number; z: number; w: number; d: number }): boolean => foot.x + foot.w / 2 > SEA.west && foot.z + foot.d / 2 > SEA.north;

function massifs(seed: number): Massif[] {
  const M = PEAK;
  return ranges(seed).flatMap((steps, n): Massif[] => {
    const foot = steps[0];
    if (!isIsle(foot)) return [];
    const away = Math.hypot(foot.x, foot.z);
    const key = seed + (n + 1) * KEY.range;
    return [{ x: foot.x, z: foot.z, w: foot.w, d: foot.d, tall: mix(ISLE.tall, hash(n, 0, key)), cell: M.cell[away < M.near ? 0 : 1], air: Math.min(M.airMost, Math.max(0, away - M.airFrom) * M.air), near: true, key }];
  });
}

function massifField(m: Massif): Field {
  const M = PEAK;
  const [w, h] = [Math.floor(m.w / m.cell), Math.floor(m.d / m.cell)];
  const [x0, z0] = [m.x - (w * m.cell) / 2, m.z - (h * m.cell) / 2];
  const floor = GROUND_TOP;
  const rise = m.cell * M.rise;
  const key = m.key;
  const midOf = (i: number, j: number): [number, number] => [x0 + (i + 1 / 2) * m.cell, z0 + (j + 1 / 2) * m.cell];
  // the peaks: the main one, and one on either side of it along the ridge
  const turn = hash(1, 0, key) * Math.PI;
  const [ax, az] = [Math.cos(turn), Math.sin(turn)];
  const peaks = [0, 1, -1].map((side, k) => {
    const along = side === 0 ? (hash(2, k, key) - 1 / 2) * M.peaks.jitter : side * mix(M.peaks.side, hash(2, k, key));
    const off = (hash(3, k, key) - 1 / 2) * M.peaks.jitter;
    const [u, v] = [ax * along - az * off, az * along + ax * off];
    return {
      u,
      v,
      high: side === 0 ? m.tall : m.tall * mix(M.peaks.high, hash(4, k, key)),
      reach: (1 - Math.max(Math.abs(u), Math.abs(v))) * M.peaks.reach,
      spurs: M.spur.count[0] + Math.floor(hash(5, k, key) * (M.spur.count[1] - M.spur.count[0] + 1)),
      phase: hash(6, k, key) * Math.PI * 2,
    };
  });
  const wooded = (i: number, j: number, part: number): boolean => {
    const [x, z] = midOf(i, j);
    return part < M.wood.to && noise(x / M.wood.grain, z / M.wood.grain, key + KEY.wood) > M.wood.part + part;
  };
  const high = new Float32Array(w * h).fill(floor);
  const gully = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const [x, z] = midOf(i, j);
      const [u, v] = [(x - m.x) / (m.w / 2), (z - m.z) / (m.d / 2)];
      const wander = (noise(x / M.spur.grain, z / M.spur.grain, key + KEY.shape) - 1 / 2) * M.spur.wander;
      const best = { tall: 0, cut: 0 };
      for (const p of peaks) {
        const [du, dv] = [u - p.u, v - p.v];
        const star = Math.cos(p.spurs * (Math.atan2(dv, du) + wander) + p.phase);
        const inn = 1 - Math.hypot(du, dv) / ((p.reach * (1 + M.spur.deep * star)) / (1 + M.spur.deep));
        const tall = inn > 0 ? p.high * Math.pow(inn, M.power) : 0;
        if (tall > best.tall) Object.assign(best, { tall, cut: (1 - star) / 2 });
      }
      const fine = (noise(x / M.rough.grain, z / M.rough.grain, key + KEY.fine) - 1 / 2) * M.rough.high * Math.min(1, best.tall / M.rough.full);
      // (in the pass of the sun a column is cut down to a whole rise under the line of sight, with the crown of its wood)
      const top = Math.min(Math.round((best.tall + fine) / rise), Math.floor((sunPass(x, z) - M.wood.bump) / rise)) * rise;
      if (top < M.least) continue;
      const crown = wooded(i, j, top / m.tall) && hash(i, j, key + KEY.bump) < 1 / 2 ? M.wood.bump : 0;
      high[j * w + i] = GROUND_TOP + top + crown;
      gully[j * w + i] = best.cut * best.cut * best.cut;
    }
  }
  const S = M.snow;
  const snowAt = (i: number, j: number): number => {
    // (the mountains that are columns now are the low isles of the sea: no snow lies on them)
    if (m.tall <= ISLE.tall[1]) return Infinity;
    const [x, z] = midOf(i, j);
    return GROUND_TOP + m.tall * (S.from - S.tongue * gully[j * w + i]) + S.plus + (noise(x / S.grain, z / S.grain, key + KEY.snow) - 1 / 2) * S.rough + (hash(i, j, key + KEY.snow) - 1 / 2) * S.own;
  };
  const tiltOf = (i: number, j: number): number => {
    const [x, z] = midOf(i, j);
    return x * M.tilt[0] + z * M.tilt[1];
  };
  const levels = (i: number, j: number, top: number): number[] => {
    const out = [snowAt(i, j) + S.side];
    // (a near mountain's side is cut at the layers of its rock too; a far one's is not: that is not seen)
    if (!m.near) return out;
    const lean = tiltOf(i, j);
    for (let y = Math.ceil((GROUND_TOP + lean) / M.layer) * M.layer - lean; y < top; y += M.layer) out.push(y);
    return out.sort((a, b) => a - b);
  };
  const skin = (s: Skin): Skin => (m.near ? s : SKINS.plain);
  const paint = (y: number, i: number, j: number, top: boolean, drop: number): Paint => {
    const part = (y - GROUND_TOP) / m.tall;
    const tone = hash(i, j, key + KEY.shelf) < 1 / 2 ? 0 : 1;
    const deep = gully[j * w + i] > M.cleft;
    if (top) {
      if (y > snowAt(i, j)) return [P.MOUNTAIN_SNOW, skin(SKINS.snow), S.glow];
      if (wooded(i, j, part)) return [P.PEAK_WOOD[tone], skin(SKINS.green)];
      if (part < M.grass) return [P.MOUNTAIN_HILL[tone], skin(SKINS.green)];
      return [deep ? P.PEAK_CLEFT[tone] : P.PEAK_SHELF[tone], skin(SKINS.top)];
    }
    if (y > snowAt(i, j) + S.side) return drop > S.cliff * m.cell ? [P.PEAK_CLIFF[tone], skin(SKINS.side)] : [P.PEAK_SNOW_SHADE[tone], skin(SKINS.snow), S.glow];
    if (wooded(i, j, part)) return [P.PEAK_WOOD_SHADE[tone], skin(SKINS.green)];
    if (deep) return [P.PEAK_CLEFT[tone], skin(SKINS.side)];
    if (part < M.grass / 2) return [P.PEAK_EARTH[tone], skin(SKINS.side)];
    const layer = Math.floor((y + tiltOf(i, j)) / M.layer);
    return [P.PEAK_LAYERS[((layer % P.PEAK_LAYERS.length) + P.PEAK_LAYERS.length) % P.PEAK_LAYERS.length], skin(SKINS.side)];
  };
  return { x0, z0, cell: m.cell, w, h, high, floor, levels, paint, air: m.air, tops: M.tops };
}

const FIELDS = new Map<number, Field[]>();
/** the fields of the mountains that are columns: the isles of the sea; made once for a seed */
export function mountainFields(seed: number): Field[] {
  const known = FIELDS.get(seed);
  if (known) return known;
  const made = massifs(seed).map(massifField);
  FIELDS.set(seed, made);
  return made;
}
