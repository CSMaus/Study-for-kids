import { describe, expect, it } from "vitest";
import type { BuildPart, Picture, Word } from "@/world/vocabulary";
import { indexOfSolids, reportOf, wander } from "@/test/walkCheck";
import { ANNEX_IDS } from "../ids";
import { stateAt } from "./access";
import { worldPlace } from "./world";
import { WIDE_RADIUS } from "./tuning";

/**
 * the checks of the walk for the world outside (40-WALK.md, section 3): the village, the little wood with the path, the site and the court, for the empty village and for one with every house
 * built, at the points of the castle's building where a room is first open (9 stages the vestibule, 12 the passages, 16 the nest, 20 the whole) and with none built.
 */

/** 1000 walks of 400 steps and 3 long ones of 20 000, as in walk.test.ts */
const SEEDS = 1000;
const STEPS = 400;
const LONG_SEEDS = 3;
const LONG_STEPS = 20000;
const STAGES = [0, 9, 12, 16, 20];

/** a plot with a house of planks on it: a ring of walls five blocks across and three high, a doorway on the south, and a porch step (the castle does not read the lessons, so the village is written here) */
function plotWithHouse(id: string, at: readonly [number, number]): Word[] {
  const parts: BuildPart[] = [];
  for (let y = 1; y <= 3; y++) {
    for (let x = -2; x <= 2; x++) {
      for (let z = -2; z <= 2; z++) {
        if (Math.abs(x) !== 2 && Math.abs(z) !== 2) continue;
        if (x === 0 && z === 2 && y <= 2) continue;
        parts.push({ kind: "block", material: "planks", at: [x, y, z] });
      }
    }
  }
  parts.push({ kind: "box", material: "porch", at: [0, 0.75, 3], size: [3, 0.5, 1] });
  return [
    { word: "plot", at, size: [11, 11], id, state: "empty" },
    { word: "build", at, parts, placed: parts.length, building: 0 },
  ];
}

/** the village of a child who has built four houses, and the village of one who has built none */
const FULL: Picture = [
  ...plotWithHouse("a", [-8, 6]),
  ...plotWithHouse("b", [8, 6]),
  ...plotWithHouse("c", [-8, -6]),
  ...plotWithHouse("d", [8, -6]),
];
const EMPTY: Picture = [{ word: "plot", at: [-8, 6], size: [11, 11], id: "a", state: "empty" }, { word: "plot", at: [8, 6], size: [11, 11], id: "b", state: "empty" }];

const VILLAGES = [
  { name: "an empty village", picture: EMPTY },
  { name: "a village with every house built", picture: FULL },
];

describe.each(VILLAGES)("The walk in the world, $name", ({ picture }) => {
  describe.each(STAGES)("with %i stages built", (stages) => {
    const state = stateAt(stages, stages >= 12 ? ANNEX_IDS : [], true);
    const place = worldPlace({ picture, state });
    const report = reportOf(place);

    it("begins on free ground at the village and at the court, in one piece, and reaches every open door and every bench", () => {
      for (const s of report.spawns) {
        expect(s.taken, `near the place of ${s.name}`).toBe(0);
        expect(s.reached, `from the place of ${s.name}`).toBeGreaterThan(0);
      }
      // the court is reached from the village only when the bridge and the terrace stand
      if (stages > 0) expect(report.apart).toEqual([]);
      expect(report.unreachable).toEqual([]);
    });

    it("has a way of 0.9 to every open door and bench", () => {
      const wide = reportOf(worldPlace({ picture, state }, WIDE_RADIUS));
      if (stages > 0) expect(wide.apart).toEqual([]);
      expect(wide.unreachable).toEqual([]);
    });

    it(`keeps a walker that goes at random, on ${SEEDS} seeds for ${STEPS} steps and on ${LONG_SEEDS} for ${LONG_STEPS}, out of every taken cell and every solid, and able to come back`, { timeout: 300000 }, () => {
      const index = indexOfSolids(place.solids);
      for (let seed = 1; seed <= SEEDS; seed++) {
        const w = wander(place, seed, STEPS, report.seen, index);
        expect(w.taken, `seed ${seed}`).toBe(0);
        expect(w.outside, `seed ${seed}`).toBe(0);
        expect(w.hit, `seed ${seed}`).toEqual([]);
        expect(w.home, `seed ${seed}`).toBe(true);
      }
      for (let seed = 1; seed <= LONG_SEEDS; seed++) {
        const w = wander(place, 100000 + seed, LONG_STEPS, report.seen, index);
        expect(w.taken, `long seed ${seed}`).toBe(0);
        expect(w.outside, `long seed ${seed}`).toBe(0);
        expect(w.hit, `long seed ${seed}`).toEqual([]);
        expect(w.home, `long seed ${seed}`).toBe(true);
      }
    });
  });
});
