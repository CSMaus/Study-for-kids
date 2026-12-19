import { describe, expect, it } from "vitest";
import type { Picture } from "@/world/vocabulary";
import { reportOf } from "@/test/walkCheck";
import { ANNEX_IDS, STAGE_IDS, type AnnexId } from "../ids";
import { stateAt } from "./access";
import { WIDE_RADIUS } from "./tuning";
import { worldPlace } from "./world";

/**
 * the way of 0.9 from the village to the doors, at every point of the building and for every set of annexes (11-EXTERIOR.md, 40-WALK.md section 3): from the gate to every door that stands there is a way
 * the walker of 0.45 radius goes, and nothing a stage or an annex adds shuts a place that was reached before. the doors of the greenhouse and of the star tower are not entrances from outside
 * (their rooms are entered from the throne hall, 20-ROOMS.md section 3; the star tower stands on an islet, the greenhouse's door is in a strip a block wide), so they are named here and not asked for.
 */

const EMPTY: Picture = [{ word: "plot", at: [-8, 6], size: [11, 11], id: "a", state: "empty" }];
const NOT_ENTRANCES = new Set(["door hall-west", "door hall-east"]);

/** every set of the three annexes */
const SETS: AnnexId[][] = [0, 1, 2, 3, 4, 5, 6, 7].map((m) => ANNEX_IDS.filter((_, i) => m & (1 << i)));

describe("The ways of the castle's outside", () => {
  it.each(Array.from({ length: STAGE_IDS.length + 1 }, (_, n) => n))("with %i stages built, for every set of annexes, a way of 0.9 goes from the village to every door and to the court", (stages) => {
    for (const annexes of SETS) {
      const state = stateAt(stages, stages >= 12 ? annexes : [], true);
      const place = worldPlace({ picture: EMPTY, state }, WIDE_RADIUS);
      const report = reportOf(place, NOT_ENTRANCES);
      const label = `${stages} stages, annexes ${annexes.join("+") || "none"}`;
      expect(report.unreachable, label).toEqual([]);
      if (stages > 0) expect(report.apart, label).toEqual([]);
    }
  });
});
