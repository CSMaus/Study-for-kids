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
