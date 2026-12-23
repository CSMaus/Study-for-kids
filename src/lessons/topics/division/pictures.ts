import type { Item } from "@/lessons/engine";

/**
 * the pictures of the training of division: the rows, the heap, the chest and the end of the pictures of rows (../multiplication/grid.ts), and for the level of covered the rows
 * and the lid of multiplication (../multiplication/pictures.ts). division adds lids of a size that tells nothing of the answer: the lid over a sharing is as wide as the longest
 * row there may be, and the lid over rows of a grouping as deep as the most rows there may be.
 */
export { allRows } from "../multiplication/pictures";

/** the most blocks in a row, and the most rows, of a division of the table */
const MOST = 9;

/** the lid over `rows` rows of a sharing, as wide as a row of nine: how long a row is cannot be seen from it */
export const lidOverShared = (rows: number): Item => ({ word: "lid", params: { over: { rows, perRow: MOST, upTo: rows } }, shown: ["d"] });

/** the lid over the rows of `perRow` of a grouping, as deep as nine rows: how many rows there are cannot be seen from it */
export const lidOverGrouped = (perRow: number): Item => ({ word: "lid", params: { over: { rows: MOST, perRow, upTo: MOST } }, shown: ["d"] });
