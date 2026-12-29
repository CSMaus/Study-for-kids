import { describe, expect, it } from "vitest";
import { DRAGONS, flyerNow } from "@/world/far";
import { peakTop } from "@/world/farBack";
import { GROUND_TOP } from "@/world/vocabulary";
import { STEP_MOST } from "../../kit/reach";
import { WORLD_SEED } from "../site/data";
import { GRAVITY, JUMP_SPEED } from "../../walk/tuning";
import { LAND, MOUNTAIN_FRONT, PADS, RIM, WAYS, besideWay, mountainHigh, outside, rockAt, walkedHigh, type Pad } from "./mountain";

const everyBlock = (see: (u: number, z: number) => void): void => {
  for (let u = 0.5; u < LAND.deep; u++) for (let z = -LAND.half + 0.5; z < LAND.half; z++) see(u, z);
};
/** the flat place a point is on: the last of those that hold it, for a later one lies in an earlier */
const padAt = (u: number, z: number): Pad | undefined => PADS.filter((p) => outside(p, u, z) < 0).pop();

describe("the mountain of the dragons", () => {
  it("is as high as the sample's: a main peak of about 80 and a lower one on either side", () => {
    // (the hollow of the summit is cut into the main peak's east side, so the top that is left stands a little behind its middle)
    const topOf = (z0: number, z1: number): number => {
      let top = 0;
      everyBlock((u, z) => {
        if (z > z0 && z < z1) top = Math.max(top, mountainHigh(u, z));
      });
      return top;
    };
    expect(rockAt(106, 0).tall).toBeCloseTo(80);
    expect(topOf(-25, 25)).toBeGreaterThan(50);
    expect(topOf(-70, -40)).toBeGreaterThan(48);
    expect(topOf(40, 70)).toBeGreaterThan(44);
  });

  it("comes down to the ground of the world before its bounds at the back and at the sides, so it is not cut off", () => {
    const cut: string[] = [];
    everyBlock((u, z) => {
      if ((u > LAND.deep - 2 || Math.abs(z) > LAND.half - 2) && mountainHigh(u, z) > 2) cut.push(`${u} ${z}: ${mountainHigh(u, z)}`);
    });
    expect(cut).toEqual([]);
  });

  it("stands before the mountains of the backdrop, and none of them stands in it", () => {
    const met: string[] = [];
    everyBlock((u, z) => {
      const x = MOUNTAIN_FRONT - u;
      if (mountainHigh(u, z) > 0 && peakTop(WORLD_SEED, x, z) > GROUND_TOP) met.push(`${x} ${z}`);
    });
    expect(met).toEqual([]);
  });

  it("has every flat place flat, but for the ways that come onto it", () => {
    const uneven: string[] = [];
    everyBlock((u, z) => {
      if (WAYS.some((w) => besideWay(w, u, z).off < w.wide / 2)) return;
      const pad = padAt(u, z);
      if (pad && mountainHigh(u, z) !== pad.high) uneven.push(`${pad.name} ${u} ${z}`);
    });
    expect(uneven).toEqual([]);
  });

  it("has rock beside everything that is walked that is too high to jump onto, so nobody climbs the mountain or falls off a terrace", () => {
    const low: string[] = [];
    everyBlock((u, z) => {
      const from = walkedHigh(u, z);
      if (from === null) return;
      for (const [du, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]])
        // (before the front lies the glade of the gate, which is walked too)
        if (u + du > 0 && walkedHigh(u + du, z + dz) === null && mountainHigh(u + du, z + dz) < from + RIM.high) low.push(`${u} ${z} -> ${u + du} ${z + dz}`);
    });
    expect(low).toEqual([]);
    expect(RIM.high).toBeGreaterThan((JUMP_SPEED * JUMP_SPEED) / (2 * GRAVITY));
  });

  it("the pair of the air flies over its rock clear of it, comes down to its crags, turns with no jerk, and is always far from what is walked", () => {
    const walked: [number, number, number][] = [];
    everyBlock((u, z) => {
      const high = walkedHigh(u, z);
      if (high !== null && Math.floor(u) % 3 === 0 && Math.floor(z) % 3 === 0) walked.push([MOUNTAIN_FRONT - u, high, z]);
    });
    DRAGONS.home.forEach((r, n) => {
      const all = Math.abs(r.period) * r.sit.every;
      let [sat, flew, low, near, jerk] = [0, 0, Infinity, Infinity, 0];
      let last = flyerNow(n, 0, false);
      for (let t = 0.1; t < all; t += 0.1) {
        const f = flyerNow(n, t, false);
        if (f.sits === 1) sat++;
        else if (f.sits === 0) {
          flew++;
          for (const [dx, dz] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4]]) low = Math.min(low, f.y - GROUND_TOP - mountainHigh(MOUNTAIN_FRONT - f.x - dx, f.z + dz));
        }
        // from the wicket gate (3 is the height of the camera there) the whole of it is under the upper edge of the picture
        expect((f.y + 6 - 3) / (-66 - f.x), `${n} at ${t.toFixed(1)} over the road`).toBeLessThan(0.68);
        for (const [x, y, z] of walked) near = Math.min(near, Math.hypot(f.x - x, f.y - y, f.z - z));
        jerk = Math.max(jerk, Math.abs(Math.atan2(Math.sin(f.yaw - last.yaw), Math.cos(f.yaw - last.yaw))));
        expect(Math.hypot(f.x - last.x, f.y - last.y, f.z - last.z) / 0.1, `${n} at ${t.toFixed(1)}`).toBeLessThan(24);
        last = f;
      }
      expect(sat / (sat + flew), `${n} sits`).toBeGreaterThan(0.12);
      expect(sat / (sat + flew), `${n} sits`).toBeLessThan(0.35);
      expect(low, `${n} over the rock`).toBeGreaterThan(3);
      expect(near, `${n} from what is walked`).toBeGreaterThan(50);
      expect(jerk, `${n} turns`).toBeLessThan(0.2);
      // on its crag its feet are on the rock
      const [x, y, z] = r.sit.at;
      expect(y - GROUND_TOP).toBe(mountainHigh(MOUNTAIN_FRONT - x, z));
    });
  });

  it("is walked from the gate to every flat place by steps of half a block", () => {
    const reached = new Set<string>();
    const queue: [number, number][] = [[0.5, 0.5]];
    reached.add("0.5 0.5");
    for (let at = queue.pop(); at; at = queue.pop()) {
      for (const [du, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [u, z] = [at[0] + du, at[1] + dz];
        if (reached.has(`${u} ${z}`) || walkedHigh(u, z) === null) continue;
        if (Math.abs(mountainHigh(u, z) - mountainHigh(at[0], at[1])) > STEP_MOST) continue;
        reached.add(`${u} ${z}`);
        queue.push([u, z]);
      }
    }
    // (the pool is a block under its rim: one jumps into it and out)
    const missed = PADS.filter((p) => p.name !== "pool").filter((p) => {
      let on = false;
      everyBlock((u, z) => {
        if (padAt(u, z) === p && reached.has(`${u} ${z}`)) on = true;
      });
      return !on;
    });
    expect(missed.map((p) => p.name)).toEqual([]);
  });
});
