import type { Vec3 } from "../vocabulary";

/**
 * how a thing of the sandbox moves, as plain functions of the time (the time is the world's, from its one frame loop): a block pops in like a spring, a little past its size and
 * back, a thing goes from place to place on a low arc, hopping through the points on its way. a test reads every number here without a canvas.
 */

/** how long a pop lasts, in seconds, and how far past its size it swings (the overshoot of an ease that springs back) */
export const POP_TIME = 0.42;
const SPRING = 2.2;

/** the size of a thing that began to pop `t` seconds ago: 0 before, a springy rise past 1 and back, then exactly 1 */
export function popScale(t: number): number {
  if (t <= 0) return 0;
  if (t >= POP_TIME) return 1;
  const k = t / POP_TIME - 1;
  return 1 + (SPRING + 1) * k * k * k + SPRING * k * k;
}

/** whether a pop that began `t` seconds ago is still swinging */
export const popping = (t: number): boolean => t >= 0 && t < POP_TIME;

/** a soft start and a soft end, 0 to 1 */
export function ease(p: number): number {
  const k = Math.min(1, Math.max(0, p));
  return k * k * (3 - 2 * k);
}

/** how high a hop rises over its length: a short hop a little, a long one more, never more than a few blocks */
const HOP_SHARE = 0.35;
const HOP_LEAST = 0.6;
const HOP_MOST = 3;
/** a move with no points on the way still rises a little, so it is seen to go over and not through */
const LIFT_SHARE = 0.12;
const LIFT_MOST = 1.2;

/** the height of the arc of one leg of a way, by its length, for a hop or a plain move */
export function arcHeight(length: number, hop: boolean): number {
  return hop ? Math.min(HOP_MOST, Math.max(HOP_LEAST, length * HOP_SHARE)) : Math.min(LIFT_MOST, length * LIFT_SHARE);
}

/** where a thing is at `p` (0 to 1) of its way from `from` through `via` to `to`: each leg takes the same time and is an arc; the legs are hops when there are points on the way, or when told */
export function pointOnWay(from: Vec3, via: readonly Vec3[], to: Vec3, p: number, hop = via.length > 0): Vec3 {
  const points = [from, ...via, to];
  const legs = points.length - 1;
  const k = Math.min(1, Math.max(0, p)) * legs;
  const leg = Math.min(legs - 1, Math.floor(k));
  const a = points[leg];
  const b = points[leg + 1];
  const q = ease(k - leg);
  const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const lift = arcHeight(length, hop) * 4 * q * (1 - q);
  return [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q + lift, a[2] + (b[2] - a[2]) * q];
}

/** the legs of a way: how many hops a thing makes on it */
export const legsOf = (via: readonly Vec3[] | undefined): number => (via?.length ?? 0) + 1;

/* ---------- squash and stretch (the snow field: .local/sandbox/food-snow-ways.md, section 0 "Каждый предмет живой") ---------- */

/** a squash: how deep it goes at first, how fast it dies away, how fast it swings back and forth, and how long it lasts in all */
const SQUASH_DEPTH = 0.3;
const SQUASH_FADE = 7;
const SQUASH_SWING = 19;
export const SQUASH_TIME = 0.75;

/**
 * the height of a live thing `t` seconds after it landed, as a share of its own (its width goes the other way, so it keeps its bulk): first flattened, then a little taller than it
 * is, and back, smaller and smaller; `depth` is how hard it landed
 */
export function squashAt(t: number, depth = SQUASH_DEPTH): number {
  if (t < 0 || t >= SQUASH_TIME) return 1;
  return 1 - depth * Math.exp(-SQUASH_FADE * t) * Math.cos(SQUASH_SWING * t);
}

/** the width that goes with a height, so a squashed thing bulges and a stretched one thins */
export const widthFor = (height: number): number => 1 / Math.sqrt(Math.max(0.2, height));

/** a jump in place: it crouches first, flies up and down, and lands with a squash */
export const CROUCH_TIME = 0.1;
export const AIR_TIME = 0.38;
const CROUCH_DEPTH = 0.22;
const STRETCH = 0.2;

/** where a jump of height `high` is `t` seconds after it began: how high off its place, and its height as a share of its own */
export function jumpAt(t: number, high: number): { lift: number; height: number } {
  if (t < 0) return { lift: 0, height: 1 };
  if (t < CROUCH_TIME) return { lift: 0, height: 1 - CROUCH_DEPTH * Math.sin((Math.PI / 2) * (t / CROUCH_TIME)) };
  const air = t - CROUCH_TIME;
  if (air < AIR_TIME) {
    const p = air / AIR_TIME;
    // stretched as it leaves the ground, round at the top, a little stretched again as it falls
    return { lift: 4 * high * p * (1 - p), height: 1 + STRETCH * Math.abs(1 - 2 * p) * (p < 0.5 ? 1 : 0.6) };
  }
  return { lift: 0, height: squashAt(air - AIR_TIME) };
}

/** how long a jump takes, from the crouch to the end of its squash */
export const JUMP_TIME = CROUCH_TIME + AIR_TIME + SQUASH_TIME;

/**
 * where a thing that rolls through `points` is at `p` (0 to 1) of its roll: each leg takes the same time and is gone along straight, at an even speed, so a way can know when it
 * comes to each point. its distance from the start is given too, for its turn
 */
export function rollAt(points: readonly Vec3[], p: number): { at: Vec3; leg: number; along: number } {
  const legs = points.length - 1;
  if (legs <= 0) return { at: points[0], leg: 0, along: 0 };
  const k = Math.min(1, Math.max(0, p)) * legs;
  const leg = Math.min(legs - 1, Math.floor(k));
  const q = k - leg;
  const a = points[leg];
  const b = points[leg + 1];
  let along = 0;
  for (let i = 0; i < leg; i++) along += Math.hypot(points[i + 1][0] - points[i][0], points[i + 1][2] - points[i][2]);
  along += Math.hypot(b[0] - a[0], b[2] - a[2]) * q;
  return { at: [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q], leg, along };
}

/** the size of a thing that rolls and grows, `t` seconds into a roll of `time` seconds through points with these sizes: it jumps to the next size, springily, as it comes to each point */
export function growAt(scales: readonly number[], time: number, t: number): number {
  const legs = scales.length - 1;
  if (legs <= 0 || time <= 0) return scales[scales.length - 1] ?? 1;
  const leg = time / legs;
  let s = scales[0];
  for (let k = 1; k <= legs; k++) {
    const since = t - k * leg;
    if (since < 0) break;
    s = scales[k - 1] + (scales[k] - scales[k - 1]) * popScale(since);
  }
  return s;
}

/**
 * a thing that pops in and then goes (a snowball made and rolled at once): the pats of the invisible hands come a little after it pops in, one after another, and it goes after
 * the last; with no pats it goes once its pop is mostly done. a way reads this to know when the roll begins, so its sounds fall on the moments they belong to
 */
export const PAT_FIRST = POP_TIME * 0.9;
export const PAT_GAP = 0.3;
export const PAT_DEPTH = 0.26;
/** how long after it pops in a new thing begins to go, by its pats */
export const goesAfter = (pats = 0): number => (pats > 0 ? PAT_FIRST + pats * PAT_GAP : POP_TIME * 0.6);

/** a fall from a height: where it is at `p` (0 to 1) of its fall, faster and faster */
export const fallAt = (from: Vec3, to: Vec3, p: number): Vec3 => {
  const q = Math.min(1, Math.max(0, p));
  const k = q * q;
  return [from[0] + (to[0] - from[0]) * q, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * q];
};
