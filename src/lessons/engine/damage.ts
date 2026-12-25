import { isHard } from "./hard";
import type { Lesson, Run, Step } from "./types";

// the dragon by a house that is being built (the owner, 25.12.2026; .local/sandbox/spec-table-dragon.md, section 3): after a wrong answer it only nudges the house, and from the
// second slip on a simple example, or the fourth on a hard one, every slip chips a piece off what stands above the foot of the house: the blocks of the finished parts and the
// blocks of the frame over its lowest row (the owner, 26.12.2026: the ruin came once and no more, and the house may be brought down to its foot by wrong answers; her words are in
// .local/game-design.md). there is no count of chips a part may have: a slip chips while anything is left to chip, and then only nudges. the next right answer mends all of it, and the slips
// after the mending chip again, as many times as they come. the engine only counts: how many chips on the part in hand and how many blocks are off. which blocks they are is for
// the picture to say; how many blocks of the frame may go is the topic's (`Lesson.frameBlocks`)

/** the most blocks one chip of a part takes */
const PIECE_MOST = 3;
/** the blocks one chip of the frame takes */
const FRAME_PIECE = 3;
/** the slip on a part from which a chip comes: the second on a simple example, the fourth on a hard one */
const SIMPLE_FROM = 2;
const HARD_FROM = 4;

/** the blocks a step puts up, as its topic says (`StepSpec.blocks`; a garden of flowers puts up none): the engine knows no picture */
export function blocksOfStep(step: Step): number {
  const blocks = step.blocks ?? 0;
  return Number.isSafeInteger(blocks) && blocks > 0 ? blocks : 0;
}

/** the blocks each part before the task `taskIndex` put up, in the order of building */
export function builtParts(lesson: Lesson, taskIndex: number): number[] {
  return lesson.tasks.slice(0, taskIndex).map((_, task) => lesson.steps.filter((step) => step.taskIndex === task).reduce((sum, step) => sum + blocksOfStep(step), 0));
}

/** the blocks of the frame of a lesson's house the dragon may chip, as its topic says: none for a lesson, or a value that is not a whole number */
export function frameBlocksOf(lesson: Pick<Lesson, "frameBlocks">): number {
  const n = lesson.frameBlocks ?? 0;
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

/** how many blocks may be off while the task `taskIndex` is in hand: all the parts before it put up and the blocks of the frame above its foot */
export function chippableOf(lesson: Lesson, taskIndex: number): number {
  return builtParts(lesson, taskIndex).reduce((sum, n) => sum + n, 0) + frameBlocksOf(lesson);
}

/**
 * the blocks the next chip takes, with `chipped` off already: counted on the parts from the last built back (a part with no blocks passed over), a piece of the part it falls on,
 * max(1, min(3, floor(size / 2))); past the parts, three of the `frame` blocks. never beyond what stands. 0 when there is nothing left to chip
 */
export function chipPiece(parts: readonly number[], chipped: number, frame = 0): number {
  const room = parts.reduce((sum, n) => sum + n, 0) + Math.max(0, frame) - chipped;
  if (room <= 0) return 0;
  let left = chipped;
  for (let i = parts.length - 1; i >= 0; i--) {
    const size = parts[i];
    if (size <= 0) continue;
    if (left >= size) {
      left -= size;
      continue;
    }
    return Math.min(room, Math.max(1, Math.min(PIECE_MOST, Math.floor(size / 2))));
  }
  return Math.min(room, FRAME_PIECE);
}

/**
 * the blocks a slip chips off, by the rule of the steps: the slip `wrong` on the part (counted from 1, on whichever example) on the example `step` it was made at, a chip when
 * it is the second or later on a simple example or the fourth or later on a hard one and something above the foot of the house stands to be chipped. 0 otherwise: the dragon
 * only nudges the house, and nothing is lost
 */
export function chipOf(lesson: Lesson, step: Step, run: Pick<Run, "chipped">, wrong: number): number {
  if (lesson.form !== "house") return 0;
  if (wrong < (isHard(step) ? HARD_FROM : SIMPLE_FROM)) return 0;
  return chipPiece(builtParts(lesson, step.taskIndex), run.chipped ?? 0, frameBlocksOf(lesson));
}
