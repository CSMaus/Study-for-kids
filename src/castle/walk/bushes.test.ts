import { describe, expect, it } from "vitest";
import type { Picture } from "@/world/vocabulary";
import { ANNEX_IDS, STAGE_IDS } from "../ids";
import { castleOf } from "../outer/castle/assemble";
import { TY } from "../outer/castle/data";
import { inWorld } from "../outer/castle/focus";
import { sitePlan } from "../outer/site/scatter";
import { stateAt } from "./access";
import { canStand } from "./grid";
import { worldPlace } from "./world";

/**
 * the bushes are walked through everywhere (the owner's word of 23.12.2026): a bush of the village's picture, a bush of the little wood and of the ring round the castle, and a bush of the
 * castle's court and of its annexes is no solid, and the hero may stand in the middle of it
 */

const BUSHES: Picture = [
  { word: "bush", at: [3, 14] },
  { word: "bush", at: [6, 14], tall: true },
  { word: "bush", at: [9, 14], pink: true },
];

describe("The bushes in the walk", () => {
  const state = stateAt(STAGE_IDS.length, ANNEX_IDS, true);
  const place = worldPlace({ picture: BUSHES, state });

  it("are no solids anywhere in the world", () => {
    expect(place.solids.filter((s) => /bush/.test(s.part)).map((s) => s.part)).toEqual([]);
  });

  it("let the hero stand in the middle of a bush of the village", () => {
    for (const w of BUSHES) if (w.word === "bush") expect(canStand(place.cells, w.at[0], w.at[1], 0), `${w.at.join(",")}`).toBe(true);
  });

  it("let the hero stand in the middle of the bushes of the little wood and of the ring round the castle, wherever no tree or bench stands with them", () => {
    let stood = 0;
    for (const b of sitePlan().bushes) if (canStand(place.cells, b.at[0], b.at[1], 0)) stood++;
    // a bush that leans on a tree's trunk has the trunk in its cell: most stand free
    expect(stood).toBeGreaterThan(sitePlan().bushes.length * 0.8);
  });

  it("are no bodies in the castle: the bushes of the court and of the annexes are drawn and not walked against", () => {
    const castle = castleOf();
    const leaves = castle.plan.pieces.filter((p) => p.name.includes("bush"));
    expect(leaves.length).toBeGreaterThan(0);
    for (const p of leaves) expect(p.body, `${p.part} ${p.name}`).toBe(false);
    // and the hero stands where the biggest cluster of a bush is, on the court's floor: most of them stand free of a tree or a wall
    const feet = leaves.filter((p) => p.size[0] > 1);
    let stood = 0;
    for (const p of feet) {
      const [x, , z] = inWorld([p.at[0], p.at[1], p.at[2]]);
      if (canStand(place.cells, x, z, TY)) stood++;
    }
    expect(stood).toBeGreaterThan(feet.length * 0.6);
  });
});
