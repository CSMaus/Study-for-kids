import type { Item } from "@/lessons/engine";

/**
 * the pictures of the training of division: the rows, the chest, the gaps and the end of multiplication
 * (../multiplication/pictures.ts), which division shares, since p : r = c is the same r rows of c blocks read the other way.
 * division adds one thing: a lid over every row, because here the open row would show the answer.
 */
export { allRows, chestOfRows, endRows, rowGapFor } from "../multiplication/pictures";

/** the lid over all the rows, whole: the blocks of a row cannot be counted under it */
export const lidOverAllRows = (rows: number, perRow: number): Item => ({ word: "lid", params: { over: { rows, perRow, upTo: rows } }, shown: [] });
