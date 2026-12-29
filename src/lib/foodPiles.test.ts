import { describe, expect, it } from "vitest";
import { ANNEX_IDS } from "@/castle/ids";
import { stateAt } from "@/castle/walk/access";
import { BASKET, FOOD_PILES, PILE_REACH, pileNear, pilesOf } from "@/castle/walk/food";
import { heapOf } from "@/castle/walk/foodView";
import { PET_SPOTS, petYards } from "@/castle/walk/pets";
import { reachList, cellOfNode, centreX, centreZ, surfaceOfNode } from "@/castle/walk/grid";
import { worldPlace } from "@/castle/walk/world";
import { emptyProgress } from "@/lessons/engine";
import { insideRects } from "@/world/guest";
import { LIKES } from "@/world/pets";
import { BUILD_PLOTS } from "./build/ground";
import { walkVillage } from "./sandboxYard";
import { villageGates } from "./villageMap";

/** the baskets of carrots and fish, in the village as the child walks it: each stands on free ground, in nothing, and the hero comes up to it */

const HALF = BASKET.wide / 2;
/** the air there must be between a basket and any other body */
const CLEAR = 0.1;

describe("The baskets of food about the world", () => {
  const progress = emptyProgress();
  const picture = walkVillage(progress, false, false);
  const place = worldPlace({ picture, state: stateAt(20, ANNEX_IDS, true), gates: villageGates(progress) });

  it("stand in no other thing, on no yard and no plot, and away from the doors", () => {
    const yards = petYards(picture, HALF);
    const plots = BUILD_PLOTS.map((p) => ({ x0: p.x[0] - HALF, x1: p.x[1] + HALF, z0: p.z[0] - HALF, z1: p.z[1] + HALF }));
    const bad: string[] = [];
    for (const p of FOOD_PILES) {
      for (const { body, part } of place.solids) {
        if (part.startsWith("food.") || body.shape !== "box") continue;
        const [min, max] = [body.min, body.max];
        const by = HALF + CLEAR;
        if (max[1] <= p.floor + 0.01 || min[1] >= p.floor + 1) continue;
        if (min[0] < p.x + by && max[0] > p.x - by && min[2] < p.z + by && max[2] > p.z - by) bad.push(`${p.id} in ${part}`);
      }
      if (insideRects(yards, p.x, p.z)) bad.push(`${p.id} on a yard`);
      if (insideRects(plots, p.x, p.z)) bad.push(`${p.id} on a plot`);
      if (place.gates?.some((g) => Math.hypot(g.at[0] - p.x, g.at[2] - p.z) < 2.5)) bad.push(`${p.id} at a door`);
    }
    expect(bad).toEqual([]);
  });

  it("are walked up to from the village, and the hero there takes the food of that basket", () => {
    const seen = reachList(place.cells, place.spawns.village);
    for (const p of FOOD_PILES) {
      const near = [...seen].some((node) => {
        const n = cellOfNode(node);
        const at = { x: centreX(place.cells, n), z: centreZ(place.cells, n), floor: surfaceOfNode(place.cells, node) };
        return Math.hypot(at.x - p.x, at.z - p.z) < PILE_REACH - 0.3 && pileNear(FOOD_PILES, at)?.id === p.id;
      });
      expect(near, p.id).toBe(true);
    }
  });

  it("have the food of each animal within a short walk of its home, and those of the court only when the court is built", () => {
    for (const s of PET_SPOTS) {
      const [x, z] = [(s.zone.x0 + s.zone.x1) / 2, (s.zone.z0 + s.zone.z1) / 2];
      const far = Math.min(...FOOD_PILES.filter((p) => p.food === LIKES[s.kind] && Math.abs(p.floor - s.floor) < 0.2).map((p) => Math.hypot(p.x - x, p.z - z)));
      expect(far, `${s.kind} ${s.coat}`).toBeLessThan(15);
    }
    expect(pilesOf([]).some((p) => p.needs)).toBe(false);
    expect(pilesOf(["yard"]).length).toBe(FOOD_PILES.length);
  });

  it("are drawn no wider than their body, a heap over the rim, in both looks", () => {
    for (const food of ["carrot", "fish"] as const)
      for (const round of [true, false]) {
        const shape = heapOf(food, 1, round);
        shape.computeBoundingBox();
        const box = shape.boundingBox!;
        expect(box.min.y, food).toBeGreaterThan(-0.01);
        expect(box.max.y, food).toBeGreaterThan(BASKET.high + 0.1);
        expect(Math.max(box.max.x, box.max.z, -box.min.x, -box.min.z), food).toBeLessThan(HALF + 0.2);
        expect(shape.attributes.position.count / 3, food).toBeLessThan(2600);
        shape.dispose();
      }
  });
});
