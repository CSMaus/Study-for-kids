import { CASTLE_AT } from "../place";
import { GROUND_TOP } from "@/world/vocabulary";
import type { PartId, Vec3 } from "./data";
import type { Plan } from "./plan";

/**
 * where each part of the castle is, so the camera of the fly-round can turn to what is growing and take it in the frame (11-EXTERIOR.md: the camera turns to the growing part
 * for the time of the stage and gives the control back). the box of a part is the box round its blocks; the point to look at is its middle and the radius is half its diagonal,
 * both in the world's own blocks.
 */

export type Focus = { at: Vec3; radius: number; low: Vec3; high: Vec3 };

/** a point of the castle (the prototype's block) as a point of the world */
export function inWorld(p: Vec3): Vec3 {
  return [CASTLE_AT.x + p[0], GROUND_TOP + p[1], CASTLE_AT.z + p[2]];
}

/** the box and the middle of every part that has blocks; the dragon's stage has none of its own (its dragon is the dragon's) */
export function focusOf(plan: Plan): Map<PartId, Focus> {
  const low = new Map<PartId, number[]>();
  const high = new Map<PartId, number[]>();
  for (const p of plan.pieces) {
    const lo = low.get(p.part) ?? [Infinity, Infinity, Infinity];
    const hi = high.get(p.part) ?? [-Infinity, -Infinity, -Infinity];
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], p.at[k] - (k === 1 ? 0 : p.size[k] / 2));
      hi[k] = Math.max(hi[k], p.at[k] + (k === 1 ? p.size[1] : p.size[k] / 2));
    }
    low.set(p.part, lo);
    high.set(p.part, hi);
  }
  const out = new Map<PartId, Focus>();
  for (const [part, lo] of low) {
    const hi = high.get(part) as number[];
    const mid: Vec3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    out.set(part, { at: inWorld(mid), radius: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, low: inWorld([lo[0], lo[1], lo[2]]), high: inWorld([hi[0], hi[1], hi[2]]) });
  }
  return out;
}
