import { describe, expect, it } from "vitest";
import type { Picture } from "@/world/vocabulary";
import { ANNEX_IDS, STAGE_IDS } from "../ids";
import { gapOf, type Steps } from "../kit/reach";
import { stateAt } from "./access";
import { reach, reachList, settle } from "./grid";
import { worldPlace, worldPlaceSteps } from "./world";

/**
 * the world's place made in pieces (the start of the walk makes it a piece in each free moment of the page, WalkView.tsx `inPieces`) is the very place made at once, and the quick ways it
 * is counted by give the very numbers of the slow ones: the distance to a box (`gapOf` and `Math.hypot`) and the nodes reached in their order (`reachList` and `reach`). the class this
 * closes: a walk that is changed by making it faster
 */

const EMPTY: Picture = [{ word: "plot", at: [-8, 6], size: [11, 11], id: "a", state: "empty" }];
const ALL = stateAt(STAGE_IDS.length, [...ANNEX_IDS], true);

describe("The world's place made in pieces", () => {
  const whole = worldPlace({ picture: EMPTY, state: ALL });

  it("is the place made at once, and is made in many pieces", () => {
    const steps: Steps<ReturnType<typeof worldPlace>> = worldPlaceSteps({ picture: EMPTY, state: ALL });
    let pieces = 0;
    let step = steps.next();
    while (!step.done) {
      pieces++;
      step = steps.next();
    }
    expect(pieces).toBeGreaterThan(10);
    const made = step.value;
    expect(Array.from(made.cells.taken)).toEqual(Array.from(whole.cells.taken));
    expect(Array.from(made.cells.floor)).toEqual(Array.from(whole.cells.floor));
    expect(Array.from(made.cells.deck)).toEqual(Array.from(whole.cells.deck));
    expect(Array.from(made.cells.deckTaken)).toEqual(Array.from(whole.cells.deckTaken));
    expect(Array.from(made.heights?.perch ?? [])).toEqual(Array.from(whole.heights?.perch ?? []));
    expect(Array.from(made.heights?.roof ?? [])).toEqual(Array.from(whole.heights?.roof ?? []));
    expect(made.spawns).toEqual(whole.spawns);
  });

  it("finds the nodes `reach` finds, in its order", () => {
    const from = settle(whole.cells, whole.spawns.village.x, whole.spawns.village.z, whole.spawns.village.floor, 1);
    expect(from).not.toBeNull();
    if (!from) return;
    expect(Array.from(reachList(whole.cells, from))).toEqual([...reach(whole.cells, from)]);
  });

  it("counts the distance to a box as Math.hypot does", () => {
    const sides = [0, 0.125, 0.1, 0.35, 0.375, 1 / 3, 0.7, 2.5, 10.125];
    for (const dx of sides) for (const dz of sides) expect(gapOf(dx, dz)).toBe(Math.hypot(dx, dz));
  });
});
