import { showRunes, type RuneSlab, type SlabCell } from "@/castle/burrow/cave/runes";
import { GATE, middleAt } from "@/castle/burrow/cave/data";
import { browserSeed } from "@/lib/lessons";
import { cellsOfRune, emptyFill, levelAt, makeRune, type RuneFill, type RunePuzzle } from "@/lib/runePuzzles";

/**
 * the rune gate of the cave behind the mine as the page knows it: which riddle burns on it now, whether the hero stands at it, and the one call that shows a filling on the stone. a riddle
 * stays the same until it is solved, so the one seen on the gate from afar is the one the dialogue asks.
 */

/** each visit of the page has riddles of its own */
let base: number | null = null;
/** far enough apart that the riddles of two lamps have nothing in common */
const APART = 7919;
const seedAt = (solved: number): number => {
  base ??= browserSeed();
  return base + solved * APART;
};
export function riddleAt(solved: number): RunePuzzle {
  const before = solved > 0 ? makeRune(levelAt(solved - 1), seedAt(solved - 1)) : null;
  return makeRune(levelAt(solved), seedAt(solved), before);
}

const slabCells = (puzzle: RunePuzzle, fill: RuneFill): SlabCell[] =>
  cellsOfRune(puzzle, fill).map((cell): SlabCell => {
    if (cell.kind === "equals") return { kind: "equals", text: "=" };
    // (a sign that was cut in the gate from the start is a figure like the numbers, with no stone round it)
    if (cell.kind === "sign") return cell.sign === null ? { kind: "empty", text: "" } : { kind: cell.fixed ? "equals" : "sign", text: cell.sign };
    return cell;
  });

export const showOnGate = (puzzle: RunePuzzle, solved: number, fill: RuneFill = emptyFill(puzzle), mood: RuneSlab["mood"] = "ask"): void => showRunes({ cells: slabCells(puzzle, fill), solved, mood });

/** whether the hero stands at the gate and looks its way (`yaw` as the walk has it: along (sin, cos) of it) */
export function atGate(pose: { place: string; x: number; z: number; yaw: number }): boolean {
  if (pose.place !== "cave") return false;
  const [dx, dz] = [middleAt(GATE.z).x - pose.x, GATE.z - pose.z];
  const far = Math.hypot(dx, dz);
  return far <= GATE.reach && (dx * Math.sin(pose.yaw) + dz * Math.cos(pose.yaw)) / Math.max(far, 0.01) > 0.3;
}
