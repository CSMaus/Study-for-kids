import { describe, expect, it } from "vitest";
import { PATH, RIVER } from "@/castle/outer/site/data";
import { stateAt } from "@/castle/walk/access";
import { routeOver, settle, type Stand } from "@/castle/walk/grid";
import { groundAt } from "@/castle/walk/minimap";
import { worldPlace } from "@/castle/walk/world";
import { emptyProgress } from "@/lessons/engine";
import { villagePicture } from "@/lessons/topics/plots";
import { GROUND_TOP, describe as itemsOf, extentOf, type Picture } from "@/world/vocabulary";
import { campYard } from "./campYard";
import { PLOT, SANDBOX_SIGN, SANDBOX_YARD, sandboxYard, walkVillage } from "./sandboxYard";
import { BUILD_PLOTS, villageDressing } from "./villageMap";

/** the plots of sand of the village (docs/KIDS-TRAINING.md 2.1): six empty beds where the child builds, and the sign of the sandbox by them */

const progress = emptyProgress();
const yard = sandboxYard();
const overlap = (a: readonly [number, number], b: readonly [number, number]): boolean => a[0] < b[1] && b[0] < a[1];
const first = BUILD_PLOTS[0];
const SIDE = 10;
const inFirst = (x: number, z: number): boolean => x > first.x[0] - 0.5 && x < first.x[1] + 0.5 && z > first.z[0] - 0.5 && z < first.z[1] + 0.5;

describe("The plots of sand of the village", () => {
  it("are added to the village for the walk only: the village's own picture is not changed, and the walk's begins with it, then the village round it, the plots and the camp", () => {
    for (const night of [false, true]) {
      const village = villagePicture(progress, undefined, night);
      const walked = walkVillage(progress, night);
      expect(walked.slice(0, village.length)).toEqual(village);
      expect(walked.slice(village.length)).toEqual([...villageDressing(progress), ...yard, ...campYard()]);
      expect(village.some((word) => word.word === "build" && word.parts.some((p) => p.kind === "box" && p.material === "sand"))).toBe(false);
    }
  });

  it("are six, each ten cells by ten (the owner, 28.12.2026: bigger), none on another, and the box of the sandbox holds them all", () => {
    expect(BUILD_PLOTS.length).toBe(6);
    for (const p of BUILD_PLOTS) {
      expect(p.x[1] - p.x[0] + 1).toBe(SIDE);
      expect(p.z[1] - p.z[0] + 1).toBe(SIDE);
      expect(p.x[0] >= SANDBOX_YARD.x[0] && p.x[1] <= SANDBOX_YARD.x[1] && p.z[0] >= SANDBOX_YARD.z[0] && p.z[1] <= SANDBOX_YARD.z[1]).toBe(true);
      for (const o of BUILD_PLOTS) if (o !== p) expect(overlap([p.x[0] - 0.5, p.x[1] + 0.5], [o.x[0] - 0.5, o.x[1] + 0.5]) && overlap([p.z[0] - 0.5, p.z[1] + 0.5], [o.z[0] - 0.5, o.z[1] + 0.5])).toBe(false);
    }
  });

  it("are empty: the wall, the loose blocks, the flowers and the cats of the old yard of the sandbox are gone, and a sign of the sandbox stands by them", () => {
    expect(yard.some((word) => word.word === "blocks" || word.word === "finale" || word.word === "decor")).toBe(false);
    const items = itemsOf(yard).items;
    expect(items.some((item) => item.kind === "flower" || item.kind === "block")).toBe(false);
    // the sign: a post of logs by the road of the south, off every plot
    const post = items.filter((item) => item.kind === "box" && item.material === "log");
    expect(post.length).toBe(1);
    for (const p of post) expect(inFirst(p.at[0], p.at[2])).toBe(false);
    expect(Math.hypot(post[0].at[0] - SANDBOX_SIGN[0], post[0].at[2] - SANDBOX_SIGN[1])).toBeLessThan(0.01);
  });

  it("are low beds of sand in a rim of planks with a bed of earth along the south", () => {
    const items = itemsOf(sandboxYard().slice(0, BUILD_PLOTS.length)).items;
    const boxes = items.flatMap((item) => (item.kind === "box" ? [item] : []));
    expect(boxes.filter((b) => b.material === "sand").length).toBe(6 * SIDE * (SIDE - PLOT.earth));
    expect(boxes.filter((b) => b.material === "earth").length).toBe(6 * SIDE * PLOT.earth);
    expect(boxes.filter((b) => b.material === "planks").length).toBe(6 * SIDE * 4);
    // the sand and the earth are one level: what the child builds stands on either
    expect(new Set(boxes.filter((b) => b.material !== "planks").map((b) => b.size[1])).size).toBe(1);
    for (const b of boxes) {
      // nothing of the beds stops a walker: all of it is lower than what the walk takes for a thing in the way
      expect(b.at[1] + b.size[1] / 2 - GROUND_TOP).toBeLessThan(0.3);
      expect(b.at[1] - b.size[1] / 2).toBeCloseTo(GROUND_TOP);
    }
  });

  it("lie off the path to the castle, the river and the sites of the houses", () => {
    const box = extentOf(yard) as NonNullable<ReturnType<typeof extentOf>>;
    for (const [x, z] of PATH.points) expect(x > box.x[0] - 2 && x < box.x[1] + 2 && z > box.z[0] - 2 && z < box.z[1] + 2).toBe(false);
    for (const r of RIVER) expect(overlap(box.x, [r.x0, r.x1]) && overlap(box.z, [r.z0, r.z1])).toBe(false);
    const village = itemsOf(villagePicture(progress)).items.filter((item) => item.kind === "kerb" || item.kind === "turf");
    for (const p of BUILD_PLOTS) for (const k of village) expect(overlap([p.x[0] - 0.5, p.x[1] + 0.5], [k.at[0] - k.size[0] / 2, k.at[0] + k.size[0] / 2]) && overlap([p.z[0] - 0.5, p.z[1] + 0.5], [k.at[2] - k.size[2] / 2, k.at[2] + k.size[2] / 2])).toBe(false);
  });

  it("are walked to from where the walk begins, are walked over, and are named on the small map", () => {
    const picture: Picture = walkVillage(progress, false);
    const place = worldPlace({ picture, state: stateAt(0, [], false) });
    const from = place.spawns.village;
    expect(groundAt(place, from.x, from.z)).toBe("village");
    for (const p of BUILD_PLOTS) {
      // the middle of each plot: the sand is walked over, nothing on it is in the way
      const on = settle(place.cells, (p.x[0] + p.x[1]) / 2, (p.z[0] + p.z[1]) / 2, 0, 0.5) as Stand;
      expect(on, p.id).not.toBeNull();
      expect(routeOver(place.cells, from, on), p.id).not.toBeNull();
      expect(groundAt(place, on.x, on.z), p.id).toBe("sandbox");
    }
    // the sign of the sandbox is walked up to
    const sign = settle(place.cells, SANDBOX_SIGN[0] + 1, SANDBOX_SIGN[1], 0, 1) as Stand;
    expect(sign).not.toBeNull();
    expect(routeOver(place.cells, from, sign)).not.toBeNull();
    // the plots do not shut the way to the castle
    const far = settle(place.cells, -14, -29.5, 0, 2) as Stand;
    expect(routeOver(place.cells, from, far)).not.toBeNull();
  });
});
