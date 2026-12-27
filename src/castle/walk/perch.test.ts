import { describe, expect, it } from "vitest";
import { PART_IDS } from "../outer/castle/data";
import { stateAt } from "./access";
import { cellOf } from "./grid";
import { NO_INTENT, stepWalker, walkerAt, type Walker } from "./walker";
import { worldPlace } from "./world";

/**
 * the tops of the things of the world outside, with the whole castle built (the owner, 27.12.2026 and 28.12.2026: all that stops the hero is seen; one who stands on the rim of a fountain
 * steps and jumps off it onto the tiles): a hero that stands on the top of a low thing leaves it on foot, and with a jump, by every side that has floor beside it; no top is a trap
 */

const base = stateAt(0, [], false);
const place = worldPlace({ picture: [], state: { ...base, built: [...PART_IDS] as typeof base.built } });
const c = place.cells;

const DT = 1 / 60;
const [SOUTH, EAST, NORTH, WEST] = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
/** a top is low when a jump from the floor beside it comes to it, and is a thing when it is over a step */
const [OVER_STEP, JUMP_MOST] = [0.5, 1.15];
const WIDE = 0.5;
const BESIDE = 0.7;
const SECONDS = 1.5;
const LEFT = 0.2;
const LOWER = 0.3;
/** a thing that stops the hero is within this of its middle, in the height of its body */
const [NEAR, HERO, OVER_FEET] = [0.6, 1.8, 0.05];

/** the hero stands on a top and is asked to go one way for a while; the answer is where it is after */
function leave(x: number, z: number, top: number, yaw: number, jump: boolean): Walker {
  const w = walkerAt({ x, z, floor: top, yaw });
  w.perched = true;
  for (let t = 0; t < SECONDS; t += DT) stepWalker(place, w, { ...NO_INTENT, forward: 1, jump: jump && t < LEFT }, DT, false);
  for (let t = 0; t < 1; t += DT) stepWalker(place, w, NO_INTENT, DT, false);
  return w;
}

describe("The tops of the things of the world", () => {
  it("are left on foot and with a jump by every side that has free floor beside it: the rim of a fountain, a bench, a low wall hold no one", () => {
    const held: string[] = [];
    let tried = 0;
    for (const { body } of place.solids) {
      if (body.shape !== "box" || body.step) continue;
      const [x0, x1, z0, z1, top] = [body.min[0], body.max[0], body.min[2], body.max[2], body.max[1]];
      if (x1 - x0 < WIDE || z1 - z0 < WIDE) continue;
      const [mx, mz] = [(x0 + x1) / 2, (z0 + z1) / 2];
      const n = cellOf(c, mx, mz);
      if (n < 0 || Math.abs((place.heights?.perch[n] ?? 0) - top) > 1e-4) continue;
      for (const [bx, bz, yaw, side] of [[x1 + BESIDE, mz, EAST, "east"], [x0 - BESIDE, mz, WEST, "west"], [mx, z1 + BESIDE, SOUTH, "south"], [mx, z0 - BESIDE, NORTH, "north"]] as const) {
        const m = cellOf(c, bx, bz);
        // (this side has free floor beside the thing, a jump or less under its top, and over a step under it)
        if (m < 0 || c.taken[m] === 1) continue;
        const drop = top - c.floor[m];
        if (drop <= OVER_STEP || drop > JUMP_MOST) continue;
        tried++;
        for (const jump of [false, true]) {
          const w = leave(mx, mz, top, yaw, jump);
          // (it is held when it neither came down nor went on over tops as high: it stands near where it began, and nothing that is seen and higher than its feet is beside it)
          const went = Math.hypot(w.x - mx, w.z - mz);
          const stopped = place.solids.some(({ body: o }) => {
            if (o.shape !== "box" || o.max[1] <= w.floor + OVER_FEET || o.min[1] >= w.floor + HERO) return false;
            return Math.hypot(Math.max(o.min[0] - w.x, 0, w.x - o.max[0]), Math.max(o.min[2] - w.z, 0, w.z - o.max[2])) <= NEAR;
          });
          if (w.floor > top - LOWER && went < BESIDE + 0.5 && !stopped) held.push(`top ${top.toFixed(2)} at ${mx.toFixed(1)}; ${mz.toFixed(1)}, ${jump ? "with a jump" : "on foot"} to the ${side}: still on ${w.floor.toFixed(2)} at ${w.x.toFixed(2)}; ${w.z.toFixed(2)}`);
        }
      }
    }
    expect(held.slice(0, 12)).toEqual([]);
    expect(tried).toBeGreaterThan(10);
  });
});
