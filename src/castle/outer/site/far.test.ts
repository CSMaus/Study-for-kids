import { describe, expect, it } from "vitest";
import { SEA, SEA_COVER, SEA_LEVEL, farLand, inFarShore, inSea } from "@/world/far";
import { GROUND_TOP } from "@/world/vocabulary";
import { WATER_DROP } from "../place";
import { BANK, CROWN, RIVER, RIVER_BEYOND, WORLD_SEED } from "./data";
import { fenceOf, onShore } from "./fence";
import { sitePlan } from "./scatter";

/** the far sea of the world (world/far.ts) and the site: the fence and its wood stand before the sand, and the river of the site goes out to the sea through the mouth left for it */

describe("The far sea and the site", () => {
  it("begins behind the fence of the world's edge and behind the wood that stands behind the fence", () => {
    const fence = fenceOf(sitePlan().trees);
    // the wattle stands on no sand and in no water but its two end posts by the sea; along the shore it is left out, and nothing of it is there
    for (const s of fence.stakes) if (!s.post) expect(inFarShore(WORLD_SEED, s.at[0], s.at[1]) && inSea(WORLD_SEED, s.at[0], s.at[1]), JSON.stringify(s.at)).toBe(false);
    const open = fence.line.filter(onShore);
    expect(open.length).toBeGreaterThan(0);
    for (const s of fence.stakes) expect(open.some((p) => Math.hypot(p[0] - s.at[0], p[1] - s.at[1]) < 0.2) && s.at[1] > SEA.north && s.at[1] < SEA.south - 1, JSON.stringify(s.at)).toBe(false);
    expect(fence.arches.every((a) => a.middle[0] < 0)).toBe(true);
    for (const t of [...fence.trees.inner, ...fence.trees.outer]) {
      for (const [dx, dz] of [[-CROWN, -CROWN], [CROWN, -CROWN], [-CROWN, CROWN], [CROWN, CROWN]]) expect(inFarShore(WORLD_SEED, t.at[0] + dx, t.at[1] + dz), JSON.stringify(t.at)).toBe(false);
    }
  });

  it("meets the river of the site at one edge: the river's water ends where the sea's sheet begins, at one level, and neither lies in the other", () => {
    const east = RIVER_BEYOND.filter((r) => r.x1 > 0);
    expect(east.length).toBe(1);
    expect(east[0].x1).toBe(SEA.west);
    expect([east[0].z0, east[0].z1]).toEqual([...SEA.mouth]);
    expect(SEA_LEVEL).toBe(GROUND_TOP - WATER_DROP);
    expect(SEA_COVER).toBeLessThanOrEqual(GROUND_TOP);
    expect(SEA_COVER).toBeGreaterThan(SEA_LEVEL);
    const land = farLand(WORLD_SEED);
    const lies = (f: { x0: number; x1: number; z0: number; z1: number }, r: { x0: number; x1: number; z0: number; z1: number }): boolean => f.x0 < r.x1 && f.x1 > r.x0 && f.z0 < r.z1 && f.z1 > r.z0;
    // no piece of the sea and no sand lies over any water of the river, nor over its bank
    for (const r of [...RIVER, ...RIVER_BEYOND]) {
      for (const f of land.sea) expect(lies(f, r)).toBe(false);
      for (const f of land.sand) expect(lies(f, r)).toBe(false);
    }
    expect(BANK).toBeGreaterThan(0);
  });

  it("has nothing of the site's scatter in it", () => {
    const plan = sitePlan();
    for (const t of [...plan.trees, ...plan.bushes]) expect(inFarShore(WORLD_SEED, t.at[0], t.at[1])).toBe(false);
  });
});
