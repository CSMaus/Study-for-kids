import type { BlockList } from "./plan";

/**
 * the place in a frame as its own blocks (the agent's sketch `.local/transition/voxelize.js`, measured 23.12.2026): a small picture of where each pixel lies in the space of the camera and
 * by which face it is seen, and the picture of the same frame, give the blocks of the world's grid that are seen, each with the mean colour of its pixels. a block is about `px` pixels of the
 * small picture across: 0.25, 0.5, 1, 2 or 4 blocks of the world by how far it is, and nothing past the radius (the far land fades into the sky).
 *
 * the work is done a band of rows at a time (`addRows`), so no step of the page is long; nothing is made per call: the tables are made once for their most blocks and used again.
 */

/** the sizes a block can have, in blocks of the world */
export const LEVELS = [0.125, 0.25, 0.5, 1, 2, 4] as const;
/** a block is the smallest size that is at least this share of the size wanted */
const LEVEL_SLACK = 0.7;
/** the face a pixel is seen by: +x, -x, +y, -y, +z, -z of the world (1 to 6; 0 is nothing) */
const NX = [1, -1, 0, 0, 0, 0];
const NY = [0, 0, 1, -1, 0, 0];
const NZ = [0, 0, 0, 0, 1, -1];
/** a little inside the face: the block the face belongs to */
const INSIDE = 0.25;
/** the keys of the cells: each axis is moved by half its span so it is never below zero */
const SPAN = 4096;
const HALF = 2048;
const P1 = 73856093;
const P2 = 19349663;
const P3 = 83492791;
const P4 = 2654435761;
/** the table of cells has four slots for each block it can hold */
const SLOTS_PER = 4;
/** the sky is told apart by the top third of the picture and the rest */
const SKY_TOP = 3;
const CHANNEL = 255;
/** in the mask of the sky: a pixel no block was made for (the blocks were too many), kept as the picture (the back shader reads the mask with no blending, so the two marks never mix) */
const HELD = 128;

/** how a frame is read: the camera's place in the world (16 numbers, by columns), pixels of the small picture for one block of the world at distance one, the radius, the pixels a block is to be across, the hero's body */
export type Look = { M: ArrayLike<number>; focal: number; R: number; px: number; hero: HeroBody | null };
/** where the hero's body is, in the world: blocks inside it are the hero's */
export type HeroBody = { x: number; z: number; y0: number; y1: number; r: number };

export type Voxels = BlockList & {
  cap: number;
  /** the size of each block, and its colour (0 to 1, as the screen shows it) */
  s: Float32Array;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
  /** the face it was seen by (0 to 5) */
  face: Uint8Array;
  /** the cells were too many for the most blocks: the rest of the picture was left out */
  full: boolean;
  /** the mean colour of the sky: the top third of the picture and the rest (0 to 1, three each), and how many pixels of each */
  sky: Float32Array;
  skyCount: Uint32Array;
  /** the mean colour of the whole picture, the top third and the rest (0 to 1, three each): in a room, with no sky, its ceiling and walls stand behind the blocks */
  whole: Float32Array;
  wholeCount: Uint32Array;
  /* the tables of the work */
  keys: Float64Array;
  slot: Int32Array;
  mask: number;
  n: Uint32Array;
};

export function createVoxels(cap: number): Voxels {
  const slots = 1 << Math.ceil(Math.log2(cap * SLOTS_PER));
  return {
    cap,
    count: 0,
    x: new Float32Array(cap),
    y: new Float32Array(cap),
    z: new Float32Array(cap),
    s: new Float32Array(cap),
    r: new Float32Array(cap),
    g: new Float32Array(cap),
    b: new Float32Array(cap),
    face: new Uint8Array(cap),
    hero: new Uint8Array(cap),
    full: false,
    sky: new Float32Array(6),
    skyCount: new Uint32Array(2),
    whole: new Float32Array(6),
    wholeCount: new Uint32Array(2),
    keys: new Float64Array(slots),
    slot: new Int32Array(slots),
    mask: slots - 1,
    n: new Uint32Array(cap),
  };
}

/** a new frame is begun: nothing is held */
export function beginVoxels(v: Voxels): void {
  v.count = 0;
  v.full = false;
  v.slot.fill(-1);
  v.sky.fill(0);
  v.skyCount.fill(0);
  v.whole.fill(0);
  v.wholeCount.fill(0);
}

/**
 * the rows `y0` to `y1` of the pictures (both `w` by `h`, rows from the bottom, as the screen reads them): `pos` holds four numbers a pixel (where it lies in the space of the camera and its
 * face, 1 to 6, or 0 for nothing), `col` four bytes (the colour as seen); `sky`, when given, is told for each pixel whether it is sky (255) or not (0)
 */
export function addRows(v: Voxels, pos: Float32Array, col: Uint8Array, w: number, h: number, y0: number, y1: number, look: Look, sky: Uint8Array | null = null): void {
  const M = look.M;
  const { R, px, focal } = look;
  const top = h - h / SKY_TOP;
  for (let py = y0; py < y1; py++) {
    for (let x = 0; x < w; x++) {
      const i = (py * w + x) * 4;
      const face = pos[i + 3];
      const vz = pos[i + 2];
      const k = py >= top ? 0 : 1;
      v.wholeCount[k]++;
      v.whole[k * 3] += col[i];
      v.whole[k * 3 + 1] += col[i + 1];
      v.whole[k * 3 + 2] += col[i + 2];
      const open = face < 0.5 || -vz > R;
      // the mask of the sky, one byte a pixel, when it is asked for (the ground behind the blocks shows the sky as it was)
      // a pixel no block is made for (the blocks were too many already) is shown as it was seen too, not as sky: no pale hole where a tower stood
      // (HELD, half: shown as it was, but never carried down as sky in place of a block that flew away)
      if (sky !== null) sky[py * w + x] = open ? CHANNEL : v.full ? HELD : 0;
      if (open) {
        v.skyCount[k]++;
        v.sky[k * 3] += col[i];
        v.sky[k * 3 + 1] += col[i + 1];
        v.sky[k * 3 + 2] += col[i + 2];
        continue;
      }
      if (v.full) continue;
      const vx = pos[i];
      const vy = pos[i + 1];
      // the point in the world
      const wx = M[0] * vx + M[4] * vy + M[8] * vz + M[12];
      const wy = M[1] * vx + M[5] * vy + M[9] * vz + M[13];
      const wz = M[2] * vx + M[6] * vy + M[10] * vz + M[14];
      // the size of the block: about `px` pixels across, a step of the world's grid
      const want = (-vz * px) / focal;
      let L = LEVELS.length - 1;
      for (let k = 0; k < LEVELS.length; k++) {
        if (LEVELS[k] >= want * LEVEL_SLACK) {
          L = k;
          break;
        }
      }
      // the smallest blocks (the hero right before the camera seen from behind) only where their keys still fit the grid of cells
      while (L < LEVELS.length - 1 && Math.max(Math.abs(wx), Math.abs(wy), Math.abs(wz)) >= (HALF - 2) * LEVELS[L]) L++;
      const s = LEVELS[L];
      const fi = Math.min(NX.length - 1, Math.max(0, Math.round(face) - 1));
      const ix = Math.floor((wx - NX[fi] * s * INSIDE) / s);
      const iy = Math.floor((wy - NY[fi] * s * INSIDE) / s);
      const iz = Math.floor((wz - NZ[fi] * s * INSIDE) / s);
      const key = ((L * SPAN + ix + HALF) * SPAN + iy + HALF) * SPAN + iz + HALF;
      let at = Math.imul(ix, P1) ^ Math.imul(iy, P2) ^ Math.imul(iz, P3) ^ Math.imul(L, P4);
      at &= v.mask;
      let found = -1;
      for (;;) {
        const held = v.slot[at];
        if (held < 0) break;
        if (v.keys[at] === key) {
          found = held;
          break;
        }
        at = (at + 1) & v.mask;
      }
      if (found < 0) {
        if (v.count >= v.cap) {
          v.full = true;
          continue;
        }
        found = v.count++;
        v.slot[at] = found;
        v.keys[at] = key;
        v.x[found] = (ix + 0.5) * s;
        v.y[found] = (iy + 0.5) * s;
        v.z[found] = (iz + 0.5) * s;
        v.s[found] = s;
        v.r[found] = 0;
        v.g[found] = 0;
        v.b[found] = 0;
        v.n[found] = 0;
        v.face[found] = fi;
      }
      v.r[found] += col[i];
      v.g[found] += col[i + 1];
      v.b[found] += col[i + 2];
      v.n[found]++;
    }
  }
}

/** the frame is whole: the colours are made means, the blocks inside the hero's body marked; the answer is how many blocks */
export function endVoxels(v: Voxels, hero: HeroBody | null): number {
  for (let k = 0; k < v.count; k++) {
    const n = Math.max(1, v.n[k]) * CHANNEL;
    v.r[k] /= n;
    v.g[k] /= n;
    v.b[k] /= n;
    v.hero[k] = hero !== null && Math.hypot(v.x[k] - hero.x, v.z[k] - hero.z) <= hero.r && v.y[k] >= hero.y0 && v.y[k] <= hero.y1 ? 1 : 0;
  }
  for (let k = 0; k < 2; k++) {
    const n = Math.max(1, v.skyCount[k]) * CHANNEL;
    v.sky[k * 3] /= n;
    v.sky[k * 3 + 1] /= n;
    v.sky[k * 3 + 2] /= n;
    const all = Math.max(1, v.wholeCount[k]) * CHANNEL;
    v.whole[k * 3] /= all;
    v.whole[k * 3 + 1] /= all;
    v.whole[k * 3 + 2] /= all;
  }
  return v.count;
}
