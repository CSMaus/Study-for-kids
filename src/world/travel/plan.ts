/**
 * the passage of cubes as numbers (.local/game-design.md, "Подгрузка локаций и телепорт"): the place falls apart into its own blocks, they whirl, and the next place is put together from
 * its blocks. the motion is the owner's approved sample (.local/transition/reference.html, 24.12.2026), here as pure functions: the vertex shader of the passage (shaders.ts) computes
 * the very same, and the checks of this folder hold it to them.
 *
 * the putting together is the falling apart played backwards: a block of the place that is put together stands at the moment `local` of the same flight as a block that falls apart at
 * that moment, `local` running back from the end (`localOf`). so a flight leaves its place from rest (`s = u^3`), and when played back it settles softly into its place, with no bounce.
 * the order is the same: the edges and the tops leave first and the hero last, so the hero comes back first and the place grows out of it, from the ground up.
 *
 * what a point of travel plays is its own: the seed of its simulation comes from its name (`seedOf`), so the order, the delays and the moments of the clicks are the same every time.
 * nothing here keeps time or draws: the world's loop gives the seconds.
 */

/** the motion of the approved sample, in seconds and in blocks: the wave of leaving, the scatter of it, the flight of a block to the whirl, the rise of its arc, its turns, the whirl's height and width, the time two sets cross in the whirl */
export const MOTION = { wave: 0.3, jitter: 0.06, flight: 0.42, arc: 3.5, spin: 1.1, height: 9, width: 5, swap: 0.28 } as const;
/** the hero leaves after every block of the place (its key is past the largest key of a block, 1) */
export const HERO_KEY = 1.08;
/** the last of the hero (its feet) is this much past its key, its head on it */
const HERO_SPAN = 0.02;
/** the scatter lies below 1 (a share of the scatter time) */
const HERO_SCATTER_MOST = 0.999;
/** the swap of the two sets begins this long before the last block of the place has reached the whirl */
const SWAP_LEAD = 0.15;

/**
 * how a passage goes: `time` is the share of the sample's times it takes (a passage across the village is quicker than the sample; the owner's word was that it be quick, and the time to the
 * hero that can be led again is held to the time it took before plus 0.6 s), `size` is the share of the sample's whirl (the whirl of a door is small, in its opening)
 */
export type Pace = {
  readonly time: number;
  readonly size: number;
  /** the breath before the falling apart (s): the world holds still, the light warms, the circle of runes kindles under the hero, the first motes rise */
  readonly breath?: number;
  /** the calm in the whirl (s): everything floats before the putting together begins */
  readonly hold?: number;
};
/**
 * the beats (owner's round 3, 24.12.2026: slower, cinematic): far ~2.6 s from the press to rest (breath 0.35, falling apart 0.7, whirl with its calm 0.6, putting together 0.7, out
 * breath), a door ~1.7 s with the same beats smaller. `soft` (owner, 25.12.2026: «from one room to another, not through the map, there is no sense in putting it all together from
 * cubes, nor when the sandbox opens»): the doors, the signs of the pages and the ways back from them go with no blocks, through a short warm light (engine.ts, SOFT_OUT/SOFT_IN)
 */
export const PACES = { far: { time: 0.85, size: 1, breath: 0.35, hold: 0.55 }, door: { time: 0.55, size: 0.5, breath: 0.22, hold: 0.25 }, soft: { time: 0.4, size: 0.5, breath: 0.1, hold: 0.1 } } as const satisfies Record<string, Pace>;
export type PaceName = keyof typeof PACES;

/**
 * the most blocks a place falls into, and the most instances of the one mesh (the place left, the place come to, the sparks drawn from the same). the real blocks of the world (25.12.2026)
 * are read from the scene's own shapes and placed by the card, so the processor does not touch them per frame: the limit is what the card draws at 844x390 in time (measured, see
 * .local/game-design.md, section 7)
 */
export const PLACE_CAP = 20000;
export const ALL_CAP = 40000;

/** the times of one passage, in seconds, with its pace */
export type Timing = {
  /** the wave of leaving, its scatter, and the flight of a block to the whirl */
  W: number;
  J: number;
  D: number;
  /** from the first block that tears off to the last that reaches the whirl: the length of the falling apart, and of the putting together */
  T: number;
  /** the two sets begin to cross in the whirl here, and take this long */
  swap: number;
  cross: number;
  /** the putting together begins at the earliest here (with nothing to wait for), after the calm in the whirl */
  start: number;
  /** the breath before the falling apart */
  breath: number;
  /** the arc, the turns, the whirl's height and width, in blocks */
  arc: number;
  spin: number;
  height: number;
  width: number;
};

export function timingOf(pace: Pace): Timing {
  const W = MOTION.wave * pace.time;
  const J = MOTION.jitter * pace.time;
  const D = MOTION.flight * pace.time;
  const T = (HERO_KEY + HERO_SPAN) * W + J + D;
  const swap = T - SWAP_LEAD * pace.time;
  const cross = MOTION.swap * pace.time;
  return { W, J, D, T, swap, cross, start: swap + cross / 2 + (pace.hold ?? 0), breath: pace.breath ?? 0, arc: MOTION.arc, spin: MOTION.spin, height: MOTION.height * pace.size, width: MOTION.width * pace.size };
}

/** the moment a block tears off its place, from its key and its scatter (0 to 1 each) */
export const startOf = (key: number, jitter: number, t: Timing): number => key * t.W + jitter * t.J;

/** the share of its flight a block has made at the moment `local` of the falling apart (0 at its place, 1 in the whirl) */
export function flightOf(local: number, start: number, t: Timing): number {
  return Math.min(1, Math.max(0, (local - start) / t.D));
}

/** the share of the way along its arc: it leaves from rest, so played backwards it settles softly */
export const easeOf = (u: number): number => u * u * u;

/**
 * where the putting together stands in the falling apart: a set that is put together from `begin` on stands at the moment `local` of its falling apart, running back from the end. the
 * same flight at `local` of the falling apart and at `begin + T - local` of the putting together is one point: the two are each other's reverse
 */
export const localOf = (g: number, begin: number, t: Timing): number => t.T - (g - begin);

/** the moment a block of the set put together from `begin` comes home (its flight is 0 from then on) */
export const landOf = (start: number, begin: number, t: Timing): number => begin + t.T - start;

export type V3 = [number, number, number];

/** a point of the whirl, in the space of the camera, for a block's two seeds and the whirl's clock: a funnel, wider and slower the higher it is */
export function whirlAt(a1: number, a2: number, g: number, t: Timing, depth: number, out: V3 = [0, 0, 0]): V3 {
  const r = WHIRL.core + a1 * t.width;
  const w = WHIRL.turn - WHIRL.slow * a1;
  const an = a2 * Math.PI * 2 + w * g;
  out[0] = Math.cos(an) * r;
  out[1] = WHIRL.lift * t.height + (a1 - 0.5) * t.width * WHIRL.tall + (a2 - 0.5) * WHIRL.loose + Math.sin(g * WHIRL.bob + a1 * WHIRL.bobSeed) * WHIRL.bobSize;
  out[2] = -depth + Math.sin(an) * r;
  return out;
}

/** the shape of the whirl (the sample's numbers): its narrowest round, how fast it turns at the foot and how much slower at the top, how tall it is for its width, how loose, and its bob */
export const WHIRL = { core: 1.2, turn: 2.6, slow: 1.4, tall: 1.1, loose: 1.2, bob: 1.7, bobSeed: 12, bobSize: 0.3, lift: 0.22, depth: 18 } as const;

/**
 * the point of a block's flight in the space of the camera, at the share `s` of its way: from its place, through a point above it and out from the middle, into the whirl (a curve of three
 * points). `home` and `over` are given in the space of the camera already
 */
export function flightPoint(home: V3, over: V3, whirl: V3, s: number, out: V3 = [0, 0, 0]): V3 {
  const a = (1 - s) * (1 - s);
  const b = 2 * (1 - s) * s;
  const c = s * s;
  for (let k = 0; k < 3; k++) out[k] = a * home[k] + b * over[k] + c * whirl[k];
  return out;
}

/** the point above a block its flight goes through, in the world: up by the arc, out from the middle of the place */
export function overOf(home: V3, origin: V3, seedA: number, seedB: number, t: Timing, out: V3 = [0, 0, 0]): V3 {
  const dx = home[0] - origin[0];
  const dz = home[2] - origin[2];
  const len = Math.max(Math.hypot(dx, dz), OUT_LEAST);
  const reach = OUT_NEAR + OUT_FAR * seedB;
  out[0] = home[0] + (dx / len) * reach;
  out[1] = home[1] + t.arc * (ARC_LEAST + ARC_MORE * seedA);
  out[2] = home[2] + (dz / len) * reach;
  return out;
}
const OUT_LEAST = 0.001;
const OUT_NEAR = 0.8;
const OUT_FAR = 2;
const ARC_LEAST = 0.6;
const ARC_MORE = 0.8;

/* ---------- the simulation of a point: the order, the scatter, the seeds ---------- */

/** a whole number from a name: the seed of a point of travel (its door, its beacon), so what it plays is its own and the same each time */
export function seedOf(name: string): number {
  let h = SEED_BASIS;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), SEED_PRIME);
  return h >>> 0;
}
const SEED_BASIS = 2166136261;
const SEED_PRIME = 16777619;

/** a number from 0 to 1 for three whole numbers and a seed: the same numbers give the same answer */
export function hash4(a: number, b: number, c: number, seed: number): number {
  let h = Math.imul(a | 0, H1) ^ Math.imul(b | 0, H2) ^ Math.imul(c | 0, H3) ^ Math.imul(seed | 0, H4);
  h = Math.imul(h ^ (h >>> H_SHIFT_A), H5);
  h ^= h >>> H_SHIFT_B;
  return (h >>> 0) / H_SPAN;
}
const H1 = 374761393;
const H2 = 668265263;
const H3 = 2147483647;
const H4 = 1274126177;
const H5 = 1103515245;
const H_SHIFT_A = 13;
const H_SHIFT_B = 16;
const H_SPAN = 4294967296;
/** the cells of the blocks are told apart to an eighth of a block */
const CELL_GRAIN = 8;
/** the shares of the key: the distance from the middle of the place, and the height */
const KEY_FAR = 0.7;
const KEY_HIGH = 0.3;
/** the keys of the place end this much under the hero's, its scatter being up to `jitter / wave` of a key: so no block of the place is put together before the hero is whole */
const KEY_ROOM = HERO_KEY - MOTION.jitter / MOTION.wave;

/** the blocks of a place, as the voxels of a frame give them (voxels.ts) */
export type BlockList = { count: number; x: Float32Array; y: Float32Array; z: Float32Array; hero: Uint8Array };

/** the order of one set: for each block its key, its scatter and two seeds, written into the arrays given (four numbers a block) */
export function orderOf(blocks: BlockList, origin: V3, seed: number, into: Float32Array, stride: number, offset: number): { heroes: number } {
  let far = 0;
  let low = Infinity;
  let high = -Infinity;
  let heroLow = Infinity;
  let heroHigh = -Infinity;
  for (let i = 0; i < blocks.count; i++) {
    far = Math.max(far, Math.hypot(blocks.x[i] - origin[0], blocks.z[i] - origin[2]));
    low = Math.min(low, blocks.y[i]);
    high = Math.max(high, blocks.y[i]);
    if (blocks.hero[i]) {
      heroLow = Math.min(heroLow, blocks.y[i]);
      heroHigh = Math.max(heroHigh, blocks.y[i]);
    }
  }
  const span = Math.max(high - low, OUT_LEAST);
  const heroSpan = Math.max(heroHigh - heroLow, OUT_LEAST);
  far = Math.max(far, OUT_LEAST);
  let heroes = 0;
  for (let i = 0; i < blocks.count; i++) {
    const cx = Math.round(blocks.x[i] * CELL_GRAIN);
    const cy = Math.round(blocks.y[i] * CELL_GRAIN);
    const cz = Math.round(blocks.z[i] * CELL_GRAIN);
    const d = Math.hypot(blocks.x[i] - origin[0], blocks.z[i] - origin[2]) / far;
    const h = (blocks.y[i] - low) / span;
    // the hero: after every block of the place, its head first and its feet last (so it is put together from its feet up); the rest, the edges and the tops first
    const below = 1 - (blocks.y[i] - heroLow) / heroSpan;
    const key = blocks.hero[i] ? HERO_KEY + HERO_SPAN * below : KEY_ROOM * (KEY_FAR * (1 - d) + KEY_HIGH * (1 - h));
    if (blocks.hero[i]) heroes++;
    const k = offset + i * stride;
    into[k] = key;
    // the hero's scatter is its height too, so no scatter puts its head before its feet
    into[k + 1] = blocks.hero[i] ? Math.min(below, HERO_SCATTER_MOST) : hash4(cx * 3, cy, cz * 5, seed);
    into[k + 2] = hash4(cx, cy * 11, cz, seed);
    into[k + 3] = hash4(cz, cx * 13, cy, seed);
  }
  return { heroes };
}

/* ---------- the clicks of the putting together, and their notes ---------- */

/** the steps of the scale the clicks climb by (a pentatonic: no two of them clash), in half tones, over two octaves */
export const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21] as const;

/** the note of a click at the share `p` of the putting together: the scale climbed from the first block to the last, as a rate of playing (1 the sound as it is) */
export function noteOf(p: number): { step: number; rate: number } {
  const i = Math.min(PENTATONIC.length - 1, Math.max(0, Math.floor(p * PENTATONIC.length)));
  return { step: i, rate: Math.pow(2, PENTATONIC[i] / SEMITONES) };
}
const SEMITONES = 12;

/** the moments the blocks of a set put together from `begin` come home, sorted (the moments of the clicks), into the array given; the answer is how many */
export function landingsOf(order: Float32Array, stride: number, offset: number, count: number, begin: number, t: Timing, into: Float32Array): number {
  for (let i = 0; i < count; i++) {
    const k = offset + i * stride;
    into[i] = landOf(startOf(order[k], order[k + 1], t), begin, t);
  }
  into.subarray(0, count).sort();
  return count;
}

/** the moments the blocks of a set that falls apart tear off, sorted (the moments of its crackle), into the array given */
export function tearsOf(order: Float32Array, stride: number, offset: number, count: number, t: Timing, into: Float32Array): number {
  for (let i = 0; i < count; i++) {
    const k = offset + i * stride;
    into[i] = startOf(order[k], order[k + 1], t);
  }
  into.subarray(0, count).sort();
  return count;
}

/** how many of the sorted moments from `from` on are at or before `g`: the blocks that tore off or landed in this frame (the answer), and where to look from next frame */
export function passed(moments: Float32Array, count: number, from: number, g: number): number {
  let i = from;
  while (i < count && moments[i] <= g) i++;
  return i;
}

/** the most clicks heard in one frame: more come as one louder click, so the sound is never a mash */
export const VOICES_MOST = 10;
