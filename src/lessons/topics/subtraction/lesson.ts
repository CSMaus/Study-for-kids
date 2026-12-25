import { fromCandidates } from "@/lessons/engine";
import type { KindSpec, LessonSpec, Picture, PlanEntry, StepBuilder, StepSpec } from "@/lessons/engine";
import { slipsOf } from "../addition/hundred";
import { subtractionGroup } from "./groups";
import { borrowKind, oneKind, roundKind, tensKind } from "./hundred";
import { chest, emptiedSecondFrame, emptySecondFrame, fullStoneFrame, leftFrame, markedFrame, secondFrame } from "./pictures";

/**
 * the lesson of subtraction across ten (docs/story-pack-k1/22-subtraction.md, and the addendum 1, sections 4 and 5): a
 * single digit is taken from a number of 11 to 18 by the way "first down to ten, then what is left to take". one kind of task, sub: a stone blocks lie in two
 * frames, ten in the first and e in the second, and b blocks are to be taken away. the blocks of the second frame go
 * first, and k of the first frame go after them.
 * the numbers have these names in the tasks, the texts and the pictures: a (what there was), b (what is taken away),
 * e (what is over ten, the second frame), k (what is still to take from the first frame, b - e), left (what stays in the
 * first frame, 10 - k), diff (what is left at the end, a - b). the texts are in src/explain/subtraction/lesson.<lang>.json.
 */

const ID = "subtraction/lesson";

const sub = fromCandidates({
  kind: "sub",
  bounds: [
    { name: "a", min: 11, max: 18, reason: "what there was is two digits and over ten, so that the second frame is never empty; and at most 18, the largest number a single digit can be taken from across ten" },
    { name: "b", min: 2, max: 9, reason: "what is taken away is one digit, and at least a - 9, so that it is more than what stands over ten" },
    { name: "e", min: 1, max: 8, reason: "what stands over ten, a - 10" },
    { name: "k", min: 1, max: 8, reason: "what is still to take from the first frame after the second is empty, b - e: at least 1 by the bound of b, and at most 9 - 1 = 8" },
    { name: "left", min: 2, max: 9, reason: "what stays in the first frame, 10 - k" },
    { name: "diff", min: 2, max: 9, reason: "what is left in all, a - b: at least 11 - 9 = 2, and at most 9 because b is at least a - 9" },
  ],
  // the 36 examples a - b, a from 11 to 18, b from a - 9 to 9; each carries the split of b into e and k
  group: subtractionGroup,
});

/** step 1: how many blocks are still to be taken from the first frame once the second is empty. it is the same at both levels */
const takeAway: StepBuilder = (task) => {
  const { a, b, e, k } = task.numbers;
  return {
    asks: "k",
    // e + ? = b: what is taken away is taken apart into what the second frame holds and what is still to take, read as 7 = 5 + 2 after the answer
    record: { id: "sub.1.record", values: { b, e } },
    entry: { left: e, op: "+", right: "?", result: b },
    example: { a, op: "−", b },
    // first of all the number is shown as ten and what stands over ten (the owner, 23.12.2026; the audit, point 5)
    note: { id: "sub.note", values: { a, e } },
    condition: { id: "sub.1.condition", values: { a, e, b } },
    question: { id: "sub.1.question" },
    hint: { id: "sub.1.hint", values: { b, e } },
    before: [fullStoneFrame, secondFrame(e, ["e"])],
    hintPicture: null,
    hintDots: [{ rows: 2, cols: 5, filled: b }],
    after: [fullStoneFrame, emptySecondFrame],
    summary: { id: "sub.1.summary", values: { b, e, k } },
    slips: slipsOf({ count: { id: "sub.slip.count1", values: { b, e } } }),
  };
};

/** step 2: how many stone blocks stay in the first frame. at visible the blocks to go are earth, at covered they are only said */
const stay =
  (level: "visible" | "covered"): StepBuilder =>
  (task) => {
    const { a, b, e, k, left, diff } = task.numbers;
    const covered = level === "covered";
    // one frame: the second was taken away at the first step, and the condition says so
    const marked: Picture = [markedFrame(k, ["left", "k"])];
    return {
      asks: "left",
      record: { id: "sub.2.record", values: { k } },
      entry: { left: 10, op: "−", right: k, result: "?" },
      example: { a, op: "−", b },
      // the second frame went at the first step: what is left of the number is ten
      note: { id: "sub.2.note", values: { a, e } },
      condition: { id: `sub.2.${level}.condition`, values: { k } },
      question: { id: "sub.2.question" },
      hint: { id: `sub.2.${level}.hint` },
      before: covered ? [fullStoneFrame] : marked,
      hintPicture: covered ? marked : null,
      after: [leftFrame(left, ["left"])],
      summary: { id: "sub.2.summary", values: { a, b, e, k, diff } },
      slips: slipsOf({ count: { id: "sub.slip.count2", values: { k } } }),
    };
  };

/** the level of numbers: every block lies in a chest, what is left is asked for in one step */
const chests: StepBuilder = (task): StepSpec => {
  const { a, b, e, k, diff } = task.numbers;
  return {
    asks: "diff",
    record: { id: "sub.numbers.record", values: { a, b } },
    entry: { left: a, op: "−", right: b, result: "?" },
    condition: { id: "sub.numbers.condition", values: { a, b } },
    // once the hint, a slip or the check draws the blocks, the condition says they are out of the chest
    opened: { id: "sub.numbers.opened", values: { a, b } },
    question: { id: "sub.numbers.question" },
    // the hint opens in three levels, each the next step of the way: the number as ten and more, down to ten, then what is still to take from the ten
    hint: { id: "sub.numbers.hint", values: { a, e } },
    hints: [
      { text: { id: "sub.numbers.hint.2", values: { a, e, b } }, picture: [fullStoneFrame, emptiedSecondFrame(e)], dots: [{ rows: 2, cols: 5, filled: b }] },
      { text: { id: "sub.numbers.hint.3", values: { b, e, k } }, picture: [markedFrame(k, ["left", "k"])] },
    ],
    slips: slipsOf({
      cross: { id: "sub.slip.cross", values: { e, b, k }, picture: [markedFrame(k, ["left", "k"])] },
      ten: { id: "sub.slip.ten", values: { k }, picture: [markedFrame(k, ["left", "k"])] },
      count: { id: "sub.slip.count", values: { b, e, k }, picture: [markedFrame(k, ["left", "k"])] },
    }),
    before: [chest],
    hintPicture: [fullStoneFrame, secondFrame(e, ["e"])],
    // the blocks of the second frame go first, then the others of the first frame
    after: [leftFrame(diff, ["diff"]), emptiedSecondFrame(e)],
    summary: { id: "sub.numbers.summary", values: { a, b, e, k, diff } },
  };
};

const subKind: KindSpec = { generator: sub, steps: { visible: [takeAway, stay("visible")], covered: [takeAway, stay("covered")], numbers: [chests] } };

/** the plan before the differences within 100 came: four tasks, six steps. a run begun under it goes on in it */
export const PLAN_WITHIN_20: readonly PlanEntry[] = [
  { kind: "sub", level: "visible" },
  { kind: "sub", level: "covered" },
  { kind: "sub", level: "numbers" },
  { kind: "sub", level: "numbers" },
];

/**
 * nine tasks, seventeen steps. the engine takes the levels in the order visible, covered, numbers for the whole lesson (12-ENGINE.md, rule 3). at each level the child meets
 * the subtraction within 20 first and then the differences within 100, in the order of hundred.ts: at visible 15 − 7, then 70 − 40, 58 − 23, 41 − 3 and 52 − 27, each step
 * drawn; at covered 15 − 7; at numbers 15 − 7, 41 − 3 and 52 − 27, each asked whole with a hint that opens step by step (the owner, 23.12.2026)
 */
export const subtractionLesson: LessonSpec = {
  id: ID,
  form: "lesson",
  kinds: { sub: subKind, round: roundKind, tens: tensKind, one: oneKind, borrow: borrowKind },
  plan: [
    { kind: "sub", level: "visible" },
    { kind: "round", level: "visible" },
    { kind: "tens", level: "visible" },
    { kind: "one", level: "visible" },
    { kind: "borrow", level: "visible" },
    { kind: "sub", level: "covered" },
    { kind: "sub", level: "numbers" },
    { kind: "one", level: "numbers" },
    { kind: "borrow", level: "numbers" },
  ],
  older: [PLAN_WITHIN_20],
};
