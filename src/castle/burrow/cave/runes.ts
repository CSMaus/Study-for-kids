/**
 * what the rune gate at the end of the cave shows: the riddle as it stands in the dialogue, how many lamps burn, and whether the last filling was right. the page writes it here and the drawing
 * of the gate (gate.ts) reads it each frame, so the stone the child puts in the dialogue stands in the gate in the same moment. it knows no rules of the riddles and keeps nothing.
 */
export type SlabCell = { kind: "number" | "sign" | "empty" | "bracket" | "equals"; text: string };
export type RuneSlab = { cells: readonly SlabCell[]; solved: number; mood: "ask" | "right" | "wrong" };

let slab: RuneSlab = { cells: [], solved: 0, mood: "ask" };
/** grows with every change, so the drawing knows there is something new without comparing */
let turn = 0;

export function showRunes(next: RuneSlab): void {
  slab = next;
  turn++;
}
export const runeSlab = (): RuneSlab => slab;
export const runeTurn = (): number => turn;
