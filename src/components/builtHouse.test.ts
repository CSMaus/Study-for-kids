import { describe, expect, it } from "vitest";
import { STYLES, allOf, frameParts, frontThings, type Style } from "@/lessons/topics/big-house/plan";
import { chainsOf } from "@/lessons/topics/house-mult/plans";
import { builtHouses, houseOfPart, layPart, noteWalls, type Part } from "@/look/builtHouse";
import { emptyProgress } from "@/lessons/engine";
import { VILLAGE_HOUSES, villageDressing } from "@/lib/villageMap";
import { fountainsIn, housesIn } from "@/look/houses";
import { Faces } from "@/look/masonry";
import { shellParts } from "@/world/houseShell";
import { describe as describeWorld, type BuildPart } from "@/world/vocabulary";

/** the things of a house where it stands: its middle at (x, z), its door turned by quarter turns */
const stood = (parts: readonly BuildPart[], x: number, z: number, door: number): Part[] =>
  parts.flatMap((p) => {
    if (p.kind !== "block" && p.kind !== "box") return [];
    let [px, pz] = [p.at[0], p.at[2]];
    for (let n = 0; n < door; n++) [px, pz] = [pz, -px];
    const size = p.kind === "box" ? (door % 2 === 1 ? [p.size[2], p.size[1], p.size[0]] : p.size) : undefined;
    return [{ kind: p.kind, material: p.material, at: [px + x, p.at[1], pz + z], size }];
  });
const wholeOf = (style: Style): BuildPart[] => {
  const chains = chainsOf(style, 3, 2);
  return [...frameParts(style), ...allOf(chains.walls), ...allOf(chains.front), ...allOf(chains.roof), ...frontThings(style)];
};

describe("the houses the child builds, in the new look", () => {
  it("knows a house by its frame alone, wherever it stands and however its door is turned", () => {
    for (let door = 0; door < 4; door++) {
      const found = builtHouses(stood(frameParts("a"), 20.5, -13, door));
      expect(found).toEqual([{ at: [20.5, -13], door }]);
    }
  });

  it("does not take a house of the village for one of them", () => {
    const village = shellParts({ walls: "plaster", base: "stone", roof: "roofPink" }).map((p) => p.part);
    expect(builtHouses(stood(village, 0, 0, 0))).toEqual([]);
  });

  it("has no house, fountain or bed of the village in its picture, though the village was open before it", () => {
    const things = describeWorld(villageDressing(emptyProgress())).items as unknown as Part[];
    // the village itself has them all
    expect(housesIn(things)).toHaveLength(VILLAGE_HOUSES.length);
    expect(fountainsIn(things)).toHaveLength(1);
    for (const style of STYLES) {
      const own = stood(wholeOf(style), 0, 0, 0);
      expect(housesIn(own)).toEqual([]);
      expect(fountainsIn(own)).toEqual([]);
    }
  });

  it("draws every part of a house but its floor, by itself about its own middle and where it stands", () => {
    for (const style of STYLES) {
      const parts = stood(wholeOf(style), 7, 9, 1);
      const houses = builtHouses(parts);
      noteWalls(houses, parts);
      for (const part of parts) {
        const floor = part.kind === "box" && part.material === "planks";
        expect(houseOfPart(houses, part) === null, `${style} ${part.material} ${part.at.join()}`).toBe(floor);
        if (floor) continue;
        for (const standing of [true, false]) {
          const faces = { solid: new Faces(), panes: new Faces() };
          expect(layPart(faces, houses, part, standing)).toBe(true);
          const box = faces.solid.geometry();
          box.computeBoundingBox();
          const middle = standing ? part.at : [0, 0, 0];
          for (const [n, axis] of (["x", "y", "z"] as const).entries()) {
            expect(box.boundingBox!.min[axis]).toBeGreaterThan(middle[n] - 2);
            expect(box.boundingBox!.max[axis]).toBeLessThan(middle[n] + 2);
          }
        }
      }
    }
  });
});
