import type { Vec2, Vec3 } from "./vocabulary";

/**
 * a touch of a building by something the world does not make (the red dragon by the field of a house's page, .local/sandbox/spec-table-dragon.md 2.3): the things it names sway together
 * about the middle of their foot, and one block of them may slide out of its place and back. the world draws the named things that stand apart from the rest of the picture (still laid into
 * one shape for each material), and the block that may slide by itself, so neither the sway nor the slide makes any shape again, and the block keeps its key: it never goes and comes back
 */
export type Touch = {
  /** the keys of the things that sway together: one building, not the world */
  keys: readonly string[];
  /** the one block that may slide out of its place, drawn by itself; null for none */
  loose: string | null;
  /** how far that block is out of its place, in blocks (half a cell at most); null in its place */
  out: Vec3 | null;
  /** a sway: each new number starts one, as hard as `strength` (0 to 1), from the point of the ground the touch came from (the building tips away from it first); null for none */
  sway: { n: number; strength: number; from: Vec2 } | null;
  /** each new number puts the loose block where `out` asks at once, with no slide (a house begun afresh); left out, none */
  snap?: number;
};

/**
 * the most a building tips in a sway, in radians, at a strength of 1 (its top moves a fifth of a block at a height of four), how long a sway lasts, and how often it swings. 0.055 since
 * 25.12.2026 (work A, task 4.9: 0.035 was hardly seen at 844, a lazy sway half of it); it sways and does not fall apart
 */
export const SWAY_MOST = 0.055;
export const SWAY_LASTS = 1.1;
const SWAY_SWINGS = 3.2;
/** how long a block takes to slide to where it is asked to be, in seconds */
export const OUT_LASTS = 0.35;

/** how far a building is tipped `since` seconds after a touch as hard as `strength`: away from the touch first, then back and forth, less each time, and still at the end */
export function swayAngle(since: number, strength: number): number {
  if (!(since > 0) || since >= SWAY_LASTS) return 0;
  const fade = 1 - since / SWAY_LASTS;
  return SWAY_MOST * Math.max(0, Math.min(1, strength)) * Math.sin(Math.PI * 2 * SWAY_SWINGS * since) * fade * fade;
}

/** the axis a building tips about to lean away from the point `from` of the ground, its foot at `pivot`: level, across the way from the point to the foot (none when they are one point) */
export function swayAxis(pivot: Vec2, from: Vec2): Vec3 {
  const dx = pivot[0] - from[0];
  const dz = pivot[1] - from[1];
  const len = Math.hypot(dx, dz);
  if (len < 1e-6) return [1, 0, 0];
  // a turn about (dz, 0, -dx) moves the top of the building toward (dx, 0, dz): away from the touch
  return [dz / len, 0, -dx / len];
}

/** where a sliding block is `since` seconds after it was asked to go from `from` to `to`: eased, there at the end; with less motion there at once */
export function outAt(from: Vec3, to: Vec3, since: number, still: boolean): Vec3 {
  if (still || since >= OUT_LASTS) return [to[0], to[1], to[2]];
  const c = Math.max(0, Math.min(1, since / OUT_LASTS));
  const k = c * c * (3 - 2 * c);
  return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k];
}
