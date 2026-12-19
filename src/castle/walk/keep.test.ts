import { describe, expect, it } from "vitest";
import { catAt, catPlan } from "@/world/cat";
import { housePicture } from "@/world/houses";
import { HOUSE_A, HOUSE_B } from "@/world/gallery";
import { insideRects } from "@/world/guest";
import { plants } from "@/world/layout";
import { bunnyAt, bunnyPlan } from "@/world/roam";
import { YARD_MARGIN, blockedBy, yardBlocked } from "@/world/wander";
import { yardOf } from "@/world/vocabulary";
import { FOOTPRINT } from "../outer/site/data";
import { keepAnimalsOff } from "./keep";

/**
 * the ground of the castle's site is kept free of the world's animals while one walks (`keepOut` of a guest, world/guest.ts): the animals of a hundred worlds, five minutes of each, are never
 * in it when the walk's guest is there, and some of them are when it is not (so the check can see what it guards). the world's own rule is `free = blocked || in a guest's keepOut` (world/view.ts).
 */

const SEEDS = 100;
const SPAN = 300;
const SAMPLE = 0.5;

/** the positions of every animal of a world for five minutes, the world's animals asked for by the plans the world makes */
function visits(seed: number, keep: readonly { x0: number; x1: number; z0: number; z1: number }[]): number {
  const set = plants(seed);
  const yard = yardOf(housePicture(seed % 2 === 0 ? HOUSE_A : HOUSE_B, true), YARD_MARGIN);
  const base = blockedBy(set, yardBlocked(yard));
  const blocked = (x: number, z: number): boolean => base(x, z) || insideRects(keep, x, z);
  let inside = 0;
  const count = (at: (t: number) => { mode: string; x: number; z: number } | null) => {
    for (let t = 0; t < SPAN; t += SAMPLE) {
      const s = at(t);
      // an animal that jumps or sits is not on a way (the world's own test of the yards leaves them out the same)
      if (s && s.mode !== "jump" && s.mode !== "sit" && insideRects([FOOTPRINT], s.x, s.z)) inside++;
    }
  };
  for (let i = 0; i < 2; i++) {
    const plan = catPlan(seed, i, set.trees, blocked);
    if (plan.legs.length > 0) count((t) => catAt(plan, t, false));
  }
  for (let i = 0; i < 3; i++) {
    const plan = bunnyPlan(seed, i, blocked);
    if (plan.legs.length > 0) count((t) => bunnyAt(plan, t, false));
  }
  return inside;
}

describe("The ground of the site while one walks", () => {
  it("names the site's ground and nothing else as what the animals keep off, and draws nothing", () => {
    const guest = keepAnimalsOff();
    expect(guest.keepOut).toEqual([FOOTPRINT]);
    expect(guest.footprints).toEqual([]);
    expect(guest.advance({ time: 0, dt: 0.016, still: false, night: 0 })).toBe(false);
    guest.dispose();
  });

  it("is never walked on by an animal of a hundred worlds when the walk's guest is there", () => {
    const guest = keepAnimalsOff();
    let inside = 0;
    for (let seed = 0; seed < SEEDS; seed++) inside += visits(seed, guest.keepOut ?? []);
    expect(inside).toBe(0);
  });

  it("is walked on by the animals of some of those worlds when nothing keeps them off (before the guest, and so before the castle's own ground)", () => {
    let inside = 0;
    for (let seed = 0; seed < SEEDS; seed++) inside += visits(seed, []);
    expect(inside).toBeGreaterThan(0);
  });
});
