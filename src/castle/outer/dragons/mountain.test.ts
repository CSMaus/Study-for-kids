import { describe, expect, it } from "vitest";
import { DRAGONS } from "@/world/far";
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

  it("the dragons of the air go round over its rock, clear of it by a wing", () => {
    for (const r of DRAGONS.home)
      for (let a = 0; a < Math.PI * 2; a += 0.05) {
        const [x, z] = [r.at[0] + r.radius * Math.cos(a), r.at[1] + r.radius * Math.sin(a)];
        for (const [dx, dz] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]]) expect(r.high - DRAGONS.bob[0] - mountainHigh(MOUNTAIN_FRONT - x - dx, z + dz), `${r.at} ${a.toFixed(2)}`).toBeGreaterThan(5);
      }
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
