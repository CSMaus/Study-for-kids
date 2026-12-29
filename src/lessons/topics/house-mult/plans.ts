import type { BuildPart, FlowerVariety } from "@/world/vocabulary";
import { COLUMNS, RING, columnBlocks, frontThings, roofChain, stretchBlocks, withLast, WALL_LAYERS } from "../big-house/plan";
import type { Chain, Stretch, Style, Which } from "../big-house/plan";

export type { Which };

/**
 * the house of multiplication (.local/lesson-houses.md, section 2.2): the house of the village's size (../big-house/plan.ts), every part of it rows of blocks. the walls
 * between the logs are rows: the right wall, the back wall between its posts and the left wall are five cells each, so the three layers the child fills are nine rows of five;
 * the front is four cells, two each side of the door, so three rows of four. the front slope of the roof is laid in columns down the slope, eaves to ridge, each a row of five
 * on a line of its own (one x): eleven rows of five. two gardens of flowers: the big one two rows along the right wall, the small one three rows in front on the left. the
 * tasks share the rows out: the walls in two pieces (a rows and 9 - a), the front, the roof in two pieces (b rows and 11 - b), the big garden and the small one.
 */

/** the parts of a house in the order they are built, which is the order of the tasks */
export const PART_KINDS = ["walls1", "walls2", "front", "roof1", "roof2", "garden", "small"] as const;
export type PartKind = (typeof PART_KINDS)[number];

/**
 * the kinds of the tasks as the engine and the record of a device name them: part1 to part7, in the order of the parts. the code of a save (src/lib/save.ts, KS3) writes the
 * beginnings of the names of the examples from a table that may never change, and these are in it
 */
export const KIND_IDS: Readonly<Record<PartKind, string>> = { walls1: "part1", walls2: "part2", front: "part3", roof1: "part4", roof2: "part5", garden: "part6", small: "part7" };
export const partOfKind = (id: string): PartKind | undefined => PART_KINDS.find((kind) => KIND_IDS[kind] === id);

/** what a part is a piece of: the walls, the front, the roof, a garden */
export type Family = "walls" | "front" | "roof" | "garden" | "small";
export const FAMILY: Readonly<Record<PartKind, Family>> = { walls1: "walls", walls2: "walls", front: "front", roof1: "roof", roof2: "roof", garden: "garden", small: "small" };
/** the parts that are the last piece of their family: their rows are what is left of it */
export const LAST_PIECE: Readonly<Partial<Record<PartKind, PartKind>>> = { walls2: "walls1", roof2: "roof1" };

/** the rows of the walls and of the roof, and the blocks of a row of each; the rows of the front, and its blocks in a row */
export const WALL_ROWS = 9;
export const ROOF_ROWS = 11;
export const ROW = 5;
export const FRONT_ROWS = 3;
export const FRONT_ROW = 4;
/** the rows of the big garden and of the small one, and the flowers a row of each may have */
export const GARDEN_ROWS = 2;
export const SMALL_ROWS = 3;
export const GARDEN_SIZES: readonly number[] = [3, 4, 7];
export const SMALL_SIZES: readonly number[] = [2, 3];
/** the gardens a house has when the lesson that built it is not known (a house finished before the houses grew) */
export const DEFAULT_GARDENS = { garden: 7, small: 2 } as const;

/** the stretches of a layer that are rows of five, in the order of the walk, and the layer whose rows go the way back */
const SIDE_STRETCHES: readonly Stretch[] = RING.filter((s) => s !== "frontRight" && s !== "frontLeft");

/** the rows of the walls, the second layer round the house from the right wall, the third back the other way, the fourth round again: each row a stretch of five */
export function wallRows(which: Style): BuildPart[][] {
  return WALL_LAYERS.flatMap((y, n) => {
    const back = n % 2 === 1;
    const stretches = back ? [...SIDE_STRETCHES].reverse() : SIDE_STRETCHES;
    return stretches.map((s) => stretchBlocks(which, s, y, back));
  });
}

/** the rows of the front, a layer each, left of the door and then right of it; the door, the porch and the boxes grow with the last block */
export function frontRows(which: Style): BuildPart[][] {
  return WALL_LAYERS.map((y) => [...stretchBlocks(which, "frontLeft", y), ...stretchBlocks(which, "frontRight", y)]);
}

/** the rows of the roof: the columns from the right end, each from the eaves to the ridge */
export const roofRows = (which: Style): BuildPart[][] => COLUMNS.map((i) => columnBlocks(which, i));

/** the nearest flower of the big garden, and the x of its two rows: along the right wall, outside the eaves; the small garden's rows in front of the house on the left */
const GARDEN_NEAR = 3;
const GARDEN_X = 6;
const SMALL_NEAR = 4;
const SMALL_X = -3;
const variety = (row: number): FlowerVariety => (row % 3) as FlowerVariety;

/** the rows of the big garden of `c` flowers a row: two rows along the right wall, from the front corner back */
export function gardenRows(c: number): BuildPart[][] {
  return Array.from({ length: GARDEN_ROWS }, (_, row) => Array.from({ length: c }, (_, n): BuildPart => ({ kind: "flower", at: [GARDEN_X + row, GARDEN_NEAR - n], variety: variety(row) })));
}

/** the rows of the small garden of `c` flowers a row: three rows in front of the house on the left, from the path out */
export function smallRows(c: number): BuildPart[][] {
  return Array.from({ length: SMALL_ROWS }, (_, row) => Array.from({ length: c }, (_, n): BuildPart => ({ kind: "flower", at: [SMALL_X - n, SMALL_NEAR + row], variety: variety(row + 1) })));
}

/** rows as a chain: the parts row after row, and what grows with the last block */
const rowsChain = (rows: readonly (readonly BuildPart[])[]): Chain => ({ parts: rows.flat(), extras: [] });

/** the chains of a house, by family: the walls, the front with the door, the porch and the boxes, the roof with its back slope and chimney, and the two gardens of a size */
export function chainsOf(which: Style, garden: number, small: number): Readonly<Record<Family, Chain>> {
  return {
    walls: rowsChain(wallRows(which)),
    front: withLast(rowsChain(frontRows(which)), frontThings(which)),
    roof: roofChain(which, roofRows(which), COLUMNS),
    garden: rowsChain(gardenRows(garden)),
    small: rowsChain(smallRows(small)),
  };
}
