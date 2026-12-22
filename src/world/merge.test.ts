import * as THREE from "three";
import { describe, expect, it } from "vitest";
import budgets from "./budgets.json";
import { FACE_STEPS, blockGroup, cellsOf, hiddenBy, mergeBoxes, neighbourTable, placeKey, sidedUnitBox, type Laid } from "./merge";
import { plants, treeBlocks } from "./layout";
import { costOf, layStanding, standingOf } from "./standing";
import { GROUND_TOP, describe as describePicture } from "./vocabulary";

const unit = (x: number, y: number, z: number): Laid => ({ at: [x, y, z], size: [1, 1, 1] });
const triangles = (g: THREE.BufferGeometry) => (g.getIndex()?.count ?? 0) / 3;

describe("Boxes laid into one shape", () => {
  it("draws a lone box as three.js draws a box: the same corners, normals and corners of the picture, moved and scaled", () => {
    const box: Laid = { at: [2, 3, -1], size: [0.5, 2, 1] };
    const { geometry, owners } = mergeBoxes([box], () => false);
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const p = unitBox.getAttribute("position");
    const q = geometry.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      expect(q.getX(i)).toBeCloseTo(box.at[0] + p.getX(i) * box.size[0]);
      expect(q.getY(i)).toBeCloseTo(box.at[1] + p.getY(i) * box.size[1]);
      expect(q.getZ(i)).toBeCloseTo(box.at[2] + p.getZ(i) * box.size[2]);
    }
    expect(Array.from(geometry.getAttribute("uv").array)).toEqual(Array.from(unitBox.getAttribute("uv").array));
    expect(Array.from(geometry.getAttribute("normal").array)).toEqual(Array.from(unitBox.getAttribute("normal").array));
    expect(triangles(geometry)).toBe(12);
    expect(Array.from(owners)).toEqual(new Array(12).fill(0));
  });

  it("leaves out the two faces two blocks press together, and nothing of blocks apart", () => {
    const pair = [unit(0, 0.5, 0), unit(1, 0.5, 0)];
    expect(triangles(mergeBoxes(pair, hiddenBy(pair, cellsOf(pair))).geometry)).toBe(20);
    const apart = [unit(0, 0.5, 0), unit(2, 0.5, 0)];
    expect(triangles(mergeBoxes(apart, hiddenBy(apart, cellsOf(apart))).geometry)).toBe(24);
    // a cube of 3 x 3 x 3 shows only its skin: 9 faces on each of 6 sides
    const cube: Laid[] = [];
    for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) for (let z = 0; z < 3; z++) cube.push(unit(x, y + 0.5, z));
    expect(triangles(mergeBoxes(cube, hiddenBy(cube, cellsOf(cube))).geometry)).toBe(9 * 6 * 2);
  });

  it("hides a face only behind a box of the same size that covers it whole, and only behind what is solid", () => {
    const big = { at: [1.5, 0.5, 0], size: [2, 1, 1] } as Laid;
    const mixed = [unit(0, 0.5, 0), big];
    expect(triangles(mergeBoxes(mixed, hiddenBy(mixed, cellsOf(mixed))).geometry)).toBe(24);
    const glass = [unit(0, 0.5, 0), unit(1, 0.5, 0)];
    // the second is seen through: the face of the first behind it stays, the face of the second against the first goes
    const cells = cellsOf(glass, (b) => b === 0);
    expect(triangles(mergeBoxes(glass, hiddenBy(glass, cells)).geometry)).toBe(22);
  });

  it("leaves out the faces that look down from the ground, and keeps those of a thing above it", () => {
    const low = [unit(0, 0.5, 0)];
    expect(triangles(mergeBoxes(low, hiddenBy(low, cellsOf(low), 0)).geometry)).toBe(10);
    const high = [unit(0, 2.5, 0)];
    expect(triangles(mergeBoxes(high, hiddenBy(high, cellsOf(high), 0)).geometry)).toBe(12);
  });

  it("finds the box behind each face, and none past the edge of the numbered world", () => {
    const row = [unit(0, 0, 0), unit(1, 0, 0), unit(0, 1, 0)];
    const table = neighbourTable(row, cellsOf(row));
    expect(Array.from(table.subarray(0, FACE_STEPS.length))).toEqual([1, -1, 2, -1, -1, -1]);
    expect(placeKey(500, 0, 0)).toBeNull();
    expect(placeKey(0.0005, 0, 0)).toBe(placeKey(0, 0, 0));
    expect(placeKey(0.01, 0, 0)).not.toBe(placeKey(0, 0, 0));
  });

  it("puts the faces in groups by their material, in the order of the groups, and keeps colours on the corners", () => {
    const red = new THREE.Color(1, 0, 0);
    const { geometry } = mergeBoxes([{ ...unit(0, 0, 0), colour: red }], () => false, blockGroup, true);
    expect(geometry.groups.map((g) => [g.start, g.count, g.materialIndex])).toEqual([
      [0, 24, 0],
      [24, 6, 2],
      [30, 6, 3],
    ]);
    expect(Array.from(geometry.getAttribute("color").array.slice(0, 3))).toEqual([1, 0, 0]);
    const sided = sidedUnitBox();
    expect(sided.groups.map((g) => g.materialIndex)).toEqual([0, 2, 3]);
    expect(sided.getIndex()?.count).toBe(36);
  });
});

describe("What the world asks of the screen (budgets.json)", () => {
  it("lays the trees of the world with fewer triangles than their blocks would have", () => {
    const blocks = plants(7).trees.flatMap(treeBlocks);
    const boxes = blocks.map((b): Laid => ({ at: b.at, size: [1, 1, 1] }));
    const laid = mergeBoxes(boxes, hiddenBy(boxes, cellsOf(boxes), GROUND_TOP));
    expect(triangles(laid.geometry)).toBeLessThan(boxes.length * 12 * 0.8);
  });

  it("lays a house of the lessons within its share: a standing block costs fewer than twelve triangles", () => {
    const parts = Array.from({ length: 27 }, (_, i) => ({ kind: "block" as const, material: "stone" as const, at: [i % 3, Math.floor(i / 9) + GROUND_TOP + 0.5, Math.floor(i / 3) % 3] as [number, number, number] }));
    const items = describePicture([{ word: "build", parts, placed: parts.length, building: 0 }]).items;
    const cost = costOf(layStanding(standingOf(items), GROUND_TOP));
    expect(cost.triangles).toBeLessThan(27 * 12);
    expect(cost.draws).toBeLessThanOrEqual(3);
    expect(budgets.village.triangles).toBeGreaterThan(0);
  });
});
