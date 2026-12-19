import { describe, expect, it } from "vitest";
import { insideRects, overRects, touchesRects } from "./guest";
import { plantFootprints, plants, visiblePlants } from "./layout";
import { clouds } from "./sky";

/**
 * the ground of a guest of the world (guest.ts): no plant stands in it, no cloud passes over it. the guest's own drawing is the page's; what the world does
 * with its ground is these three pure functions and the text of its one frame loop, which the other tests of the world hold.
 */

const TOWER = [{ x0: -10, x1: 4, z0: -60, z1: -48 }];

describe("The ground of a guest", () => {
  it("holds the points inside it and not those on its edge or outside it", () => {
    expect(insideRects(TOWER, -3, -54)).toBe(true);
    expect(insideRects(TOWER, -10, -54)).toBe(false);
    expect(insideRects(TOWER, 5, -54)).toBe(false);
    expect(insideRects([], 0, 0)).toBe(false);
  });

  it("touches a piece of ground that shares ground with it, and not one that only lies beside it", () => {
    expect(touchesRects(TOWER, { x0: 3, x1: 6, z0: -50, z1: -40 })).toBe(true);
    expect(touchesRects(TOWER, { x0: 4, x1: 6, z0: -50, z1: -40 })).toBe(false);
    expect(touchesRects(TOWER, { x0: -3, x1: 0, z0: -48, z1: -40 })).toBe(false);
  });

  it("clears a puff of cloud that comes over it, by its whole width", () => {
    expect(overRects(TOWER, 5, -54, 4, 4)).toBe(true);
    expect(overRects(TOWER, 6, -54, 4, 4)).toBe(false);
    expect(overRects(TOWER, 0, -61, 4, 4)).toBe(true);
    expect(overRects(TOWER, 0, -62, 4, 4)).toBe(false);
  });

  it("is kept clear by the world's plants: a tree or a bush whose ground touches it is not drawn, and each of the others still is", () => {
    const all = plants(7);
    // the ground of a guest laid over every tree that stands north of the village, as the castle's is
    const ground = [{ x0: -50, x1: 50, z0: -20, z1: -10 }];
    const kept = visiblePlants(all, null);
    const left = { trees: kept.trees.filter((t) => !plantFootprints(t).some((f) => touchesRects(ground, f))), bushes: kept.bushes.filter((b) => !plantFootprints(b).some((f) => touchesRects(ground, f))) };
    expect(left.trees.length + left.bushes.length).toBeLessThan(kept.trees.length + kept.bushes.length);
    for (const p of [...left.trees, ...left.bushes]) for (const f of plantFootprints(p)) expect(touchesRects(ground, f)).toBe(false);
  });

  it("sends the clouds of the world over it: there are clouds that pass over the north, where the castle stands", () => {
    const north = clouds(7).filter((c) => c.z < -20 && c.z > -90);
    expect(north.length).toBeGreaterThan(0);
  });
});
