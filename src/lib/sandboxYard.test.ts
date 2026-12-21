import { describe, expect, it } from "vitest";
import { FOOTPRINT, PATH, RIVER } from "@/castle/outer/site/data";
import { onMeadow, sitePlan } from "@/castle/outer/site/scatter";
import { stateAt } from "@/castle/walk/access";
import { reach, routeOver, settle, type Stand } from "@/castle/walk/grid";
import { groundAt } from "@/castle/walk/minimap";
import { worldPlace } from "@/castle/walk/world";
import { emptyProgress } from "@/lessons/engine";
import { villagePicture } from "@/lessons/topics/plots";
import { PLATFORM_HALF } from "@/world/layout";
import { GROUND_TOP, describe as itemsOf, extentOf, type Picture } from "@/world/vocabulary";
import { campYard } from "./campYard";
import { SANDBOX_MATERIALS, SEEDS, blocksLeft, emptySandbox, sandboxPicture, seedsLeft } from "./sandbox";
import { SANDBOX_YARD, sandboxYard, walkVillage, yardSandbox } from "./sandboxYard";

/** the yard of the sandbox in the village the castle's walk goes through */

const progress = emptyProgress();
const yard = sandboxYard();
const box = extentOf(yard) as NonNullable<ReturnType<typeof extentOf>>;
const overlap = (a: readonly [number, number], b: readonly [number, number]): boolean => a[0] < b[1] && b[0] < a[1];

describe("The yard of the sandbox", () => {
  it("is added to the village for the walk only: the village's own picture is not changed, and the walk's begins with it", () => {
    for (const night of [false, true]) {
      const village = villagePicture(progress, undefined, night);
      const walked = walkVillage(progress, night);
      expect(walked.slice(0, village.length)).toEqual(village);
      // the sandbox's yard, then the training camp's (src/lib/campYard.ts)
      expect(walked.slice(village.length)).toEqual([...yard, ...campYard()]);
      expect(village.some((word) => word.word === "build" && word.parts.some((p) => p.kind === "box" && p.material === "sand"))).toBe(false);
    }
  });

  it("shows a state of the sandbox made by its own rules: a wall begun of its materials from the supply, and flowers from its seeds", () => {
    const state = yardSandbox();
    expect(state.blocks.length).toBe(8);
    expect(blocksLeft(state)).toBe(emptySandbox().supply - 8);
    expect(new Set(state.blocks.map((b) => b.material))).toEqual(new Set(SANDBOX_MATERIALS));
    expect(state.flowers.length).toBe(8);
    expect(seedsLeft(state)).toBe(SEEDS - 8);
    // every block lies on the ground or on a block: the wall is begun, a row and the start of a second
    for (const b of state.blocks) expect(b.cell[1] === 1 || state.blocks.some((o) => o.cell[0] === b.cell[0] && o.cell[2] === b.cell[2] && o.cell[1] === b.cell[1] - 1)).toBe(true);
    expect(Math.max(...state.blocks.map((b) => b.cell[1]))).toBe(2);
    // the picture of the yard holds the sandbox's own words, moved to the yard
    const own = sandboxPicture(state);
    const blocks = yard.find((word) => word.word === "blocks");
    expect(blocks?.word === "blocks" && blocks.list.length).toBe(own[0].word === "blocks" && own[0].list.length);
    const flowers = itemsOf(yard).items.filter((item) => item.kind === "flower");
    expect(flowers.length).toBe(8);
  });

  it("has a low bed of sand in a rim of planks, a bed of earth under the flowers, and two cats by day and by night", () => {
    const items = itemsOf(yard).items;
    const boxes = items.flatMap((item) => (item.kind === "box" ? [item] : []));
    const sand = boxes.filter((b) => b.material === "sand");
    expect(sand.length).toBe(12);
    for (const b of boxes) {
      // nothing of the beds stops a walker: all of it is lower than what the walk takes for a thing in the way
      expect(b.at[1] + b.size[1] / 2 - GROUND_TOP).toBeLessThan(0.3);
      expect(b.at[1] - b.size[1] / 2).toBeCloseTo(GROUND_TOP);
    }
    expect(boxes.filter((b) => b.material === "planks").length).toBe(14);
    expect(boxes.filter((b) => b.material === "earth").length).toBe(8);
    for (const f of items.filter((item) => item.kind === "flower")) expect(boxes.some((b) => b.material === "earth" && Math.abs(b.at[0] - f.at[0]) < 0.5 && Math.abs(b.at[2] - f.at[2]) < 0.5)).toBe(true);
    const cats = yard.filter((word) => word.word === "finale");
    expect(cats.length).toBe(2);
    for (const cat of cats) expect(cat.word === "finale" && cat.night).toBe(false);
  });

  it("stands on the village's platform where no plot is, off the path to the castle, off the river and off the castle's ground", () => {
    // the beds, the wall and the flowers lie on the platform (its blocks stand a half to the north-west of its middle; the rim of the sand may lie on its edge), and so do the cats
    const edge = PLATFORM_HALF - 0.5;
    const beds = extentOf(yard.filter((word) => word.word !== "finale")) as typeof box;
    expect(beds.x[0]).toBeGreaterThanOrEqual(-edge - 1);
    expect(beds.x[1]).toBeLessThanOrEqual(edge);
    expect(beds.z[0]).toBeGreaterThanOrEqual(-edge - 1);
    expect(beds.z[1]).toBeLessThanOrEqual(edge);
    expect(SANDBOX_YARD.x[0]).toBeGreaterThanOrEqual(beds.x[0]);
    const cats = yard.flatMap((word) => (word.word === "finale" ? [word.cat] : []));
    for (const [x, z] of cats) expect(x > -edge - 1 && x < edge && z > -edge - 1 && z < edge).toBe(true);
    // the round where the dragon alights is left free
    expect(onMeadow({ x0: beds.x[0], x1: beds.x[1], z0: beds.z[0], z1: beds.z[1] })).toBe(false);
    for (const [x, z] of cats) expect(onMeadow({ x0: x - 0.4, x1: x + 0.4, z0: z - 0.4, z1: z + 0.4 })).toBe(false);
    for (const night of [false, true]) {
      const village = extentOf(villagePicture(progress, undefined, night)) as typeof box;
      expect(overlap(box.x, village.x) && overlap(box.z, village.z)).toBe(false);
    }
    for (const [x, z] of PATH.points) expect(x > box.x[0] - 2 && x < box.x[1] + 2 && z > box.z[0] - 2 && z < box.z[1] + 2).toBe(false);
    for (const r of RIVER) expect(overlap(box.x, [r.x0, r.x1]) && overlap(box.z, [r.z0, r.z1])).toBe(false);
    // it lies in the ground the castle's site keeps (no animal of the village walks through its blocks), and nothing of the site stands in it: no tree, bush, flower, bench, lantern or tile
    expect(box.x[0] >= FOOTPRINT.x0 && box.x[1] <= FOOTPRINT.x1 && beds.z[1] <= FOOTPRINT.z1).toBe(true);
    const things = sitePlan().things.filter((t) => t.kind !== "water" && overlap(box.x, [t.box.x0, t.box.x1]) && overlap(box.z, [t.box.z0, t.box.z1]));
    expect(things).toEqual([]);
  });

  it("is walked to from where the walk begins, is walked over, and is named on the small map", () => {
    const picture: Picture = walkVillage(progress, false);
    const place = worldPlace({ picture, state: stateAt(0, [], false) });
    const from = place.spawns.village;
    expect(groundAt(place, from.x, from.z)).toBe("village");
    // the middle of the sand, between the wall and the loose blocks
    const on = settle(place.cells, SANDBOX_YARD.x[0] + 1.5, SANDBOX_YARD.z[0] + 1.5, 0, 1) as Stand;
    expect(on).not.toBeNull();
    expect(routeOver(place.cells, from, on)).not.toBeNull();
    expect(groundAt(place, on.x, on.z)).toBe("sandbox");
    // the wall is in the way and the sand is not
    expect(place.solids.some((s) => s.part === "village.block" && s.body.shape === "box" && s.body.min[0] >= SANDBOX_YARD.x[0] - 0.5 && s.body.max[1] > 1)).toBe(true);    // the yard does not shut the way to the castle
    const far = settle(place.cells, -14, -29.5, 0, 2) as Stand;
    expect(reach(place.cells, from).size).toBeGreaterThan(0);
    expect(routeOver(place.cells, from, far)).not.toBeNull();
    // the village with no yard names no sandbox
    const plain = worldPlace({ picture: villagePicture(progress), state: stateAt(0, [], false) });
    expect(groundAt(plain, on.x, on.z)).toBe("village");
  });
});
