import { fromCandidates } from "@/lessons/engine";
import type { KindSpec, LessonSpec, Picture, PlanEntry, StepBuilder, StepSpec, Task } from "@/lessons/engine";
import { additionAcrossTenGroup, pairsToTenGroup } from "./groups";
import { carryKind, oneKind, roundKind, slipsOf, tensKind } from "./hundred";
import { chestBeside, fullFrame, lidOnFrame, stoneFrame, twoChests, woodFrame, woodPile } from "./pictures";

/**
 * the lesson of addition across ten (docs/story-pack-k1/21-addition.md, with the addendum 1 above it): two one-digit
 * numbers whose sum is over ten are added by the way "top the first frame up to ten, then add what is left", from the
 * larger addend. two kinds of task:
 *   pair  n stone blocks in a frame of ten: how many places are free (k = 10 - n)
 *   add   a stone blocks (the larger addend) and b wood blocks: k wood blocks fill the frame, r = b - k are left,
 *         the whole is a + b
 * the numbers have these names in the tasks, the texts and the pictures: n, k (the places to fill), a, b, r (what is
 * left), sum (a + b). the texts are in src/explain/addition/lesson.<lang>.json. the examples are the groups of
 * ./groups.ts, nine pairs and twenty sums, so that the account of the device can keep them level.
 */

const ID = "addition/lesson";

// --- pair

const pair = fromCandidates({
  kind: "pair",
  bounds: [
    { name: "n", min: 1, max: 9, reason: "every pair to ten is practised, from 1 + 9 to 9 + 1" },
    { name: "k", min: 1, max: 9, reason: "the places left free in the frame, 10 - n" },
  ],
  group: pairsToTenGroup,
});

/**
 * the hint "in every row of the frame there are 5 places" would name the answer of the pair 5 and 5, so that one
 * example is given the hint without its second sentence (the owner's decision, 21-addition.md section 5, point 5)
 */
const pairHint = (level: "visible" | "covered", k: number): string => (k === 5 ? `pair.${level}.hint.plain` : `pair.${level}.hint`);

const pairStep =
  (level: "visible" | "covered"): StepBuilder =>
  (task) => {
    const { n, k } = task.numbers;
    const counted: Picture = [stoneFrame(n, ["n", "k"])];
    const covered = level === "covered";
    return {
      asks: "k",
      record: { id: "pair.record", values: { n } },
      entry: { left: n, op: "+", right: "?", result: 10 },
      condition: { id: `pair.${level}.condition`, values: { n } },
      question: { id: `pair.${level}.question` },
      hint: { id: pairHint(level, k) },
      before: covered ? [stoneFrame(n, []), lidOnFrame] : counted,
      hintPicture: covered ? counted : null,
      after: [fullFrame(n, true, ["n", "k"])],
      summary: { id: "pair.summary", values: { n, k } },
      slips: slipsOf({ count: { id: "slip.count" } }),
    };
  };

const pairKind: KindSpec = { generator: pair, steps: { visible: [pairStep("visible")], covered: [pairStep("covered")] } };

// --- add

const add = fromCandidates({
  kind: "add",
  bounds: [
    { name: "a", min: 6, max: 9, reason: "the larger addend of a sum over ten is 6 to 9, so the frame has 1 to 4 free places to fill" },
    { name: "b", min: 2, max: 9, reason: "the smaller addend is a single digit, at least 11 - a so that it fills the frame and leaves something over, and at most a" },
    { name: "k", min: 1, max: 4, reason: "the wood blocks that fill the frame, 10 - a" },
    { name: "r", min: 1, max: 8, reason: "what is left after the frame is full, b - k: at least 1 by the bound of b, and at most 9 - 1 = 8" },
    { name: "sum", min: 11, max: 18, reason: "the sum of a and b, over ten and under twenty" },
  ],
  group: additionAcrossTenGroup,
});

/** the example written small under the entry: the sum, the larger addend first */
const example = (task: Task) => ({ a: task.numbers.a, op: "+" as const, b: task.numbers.b });

/** step 1: how many wood blocks fill the frame */
const fill =
  (level: "visible" | "covered"): StepBuilder =>
  (task) => {
    const { a, b, k, r } = task.numbers;
    const covered = level === "covered";
    // the frame as it is once the lid is off, or as it stands when it is open from the start. one frame: the condition names one,
    // and the second comes into the picture only when the wood that is left is put into it
    const opened: Picture = [stoneFrame(a, ["a", "k"]), woodPile(b, ["b"])];
    return {
      asks: "k",
      record: { id: "add.1.record", values: { a } },
      entry: { left: a, op: "+", right: "?", result: 10 },
      example: example(task),
      condition: { id: `add.1.${level}.condition`, values: { a, b } },
      question: { id: "add.1.question" },
      hint: { id: `add.1.${level}.hint` },
      before: covered ? [stoneFrame(a, []), lidOnFrame, chestBeside] : opened,
      hintPicture: covered ? opened : null,
      after: covered ? [fullFrame(a, true, ["a", "k"]), chestBeside] : [fullFrame(a, true, ["a", "k"]), woodPile(r, ["r"])],
      summary: { id: "add.1.summary", values: { k } },
      slips: slipsOf({ count: { id: "slip.count" } }),
    };
  };

/** step 2: how many wood blocks are left over, and they go into the second frame */
const left =
  (level: "visible" | "covered"): StepBuilder =>
  (task) => {
    const { a, b, k, r } = task.numbers;
    const covered = level === "covered";
    const full = fullFrame(a, false, ["a", "k"]);
    const apart: Picture = [full, woodPile(r, ["r"])];
    return {
      asks: "r",
      // the wood taken apart into what went into the frame and what is left: 2 + ? = 5, read as 5 = 2 + 3 after the answer
      record: { id: "add.2.record", values: { b, k } },
      entry: { left: k, op: "+", right: "?", result: b },
      example: example(task),
      condition: { id: `add.2.${level}.condition`, values: { b, k } },
      question: { id: `add.2.${level}.question` },
      hint: { id: `add.2.${level}.hint` },
      before: covered ? [full, chestBeside] : apart,
      hintPicture: covered ? apart : null,
      after: [full, woodFrame(r, true, ["r"])],
      summary: { id: "add.2.summary", values: { b, k, r } },
      slips: slipsOf({ count: { id: "slip.count" } }),
    };
  };

/** step 3: how many blocks in the two frames. it is the same at both levels, and the picture is there to be counted */
const whole: StepBuilder = (task) => {
  const { a, b, k, r, sum } = task.numbers;
  const frames: Picture = [fullFrame(a, false, ["a", "k"]), woodFrame(r, false, ["r"])];
  return {
    asks: "sum",
    record: { id: "add.3.record", values: { r } },
    entry: { left: 10, op: "+", right: r, result: "?" },
    example: example(task),
    condition: { id: "add.3.condition", values: { r } },
    question: { id: "add.3.question" },
    hint: { id: "add.3.hint" },
    before: frames,
    hintPicture: null,
    after: frames,
    summary: { id: "add.3.summary", values: { a, b, k, r, sum } },
    slips: slipsOf({ turned: { id: "slip.turned" }, ten: { id: "add.slip.ten3", picture: frames }, count: { id: "add.slip.count3", values: { r }, picture: frames } }),
  };
};

/**
 * whether the sum of the level of numbers is written with its smaller addend first. the way of working goes from the
 * larger addend in the hint and after the answer, and the entry may stand either way: the child sees that 3 + 9 and
 * 9 + 3 are one fact. a description of a step knows its task and not the seed, so which of the two is told by the
 * example itself: half of the examples are written turned round, and the same example is always written the same way
 */
export const turnedRound = (task: Task): boolean => (task.numbers.a + task.numbers.b) % 2 === 1;

/** the level of numbers: both addends in chests, the whole asked for in one step */
const chests: StepBuilder = (task): StepSpec => {
  const { a, b, k, r, sum } = task.numbers;
  const round = turnedRound(task);
  return {
    asks: "sum",
    record: { id: round ? "add.numbers.record.round" : "add.numbers.record", values: { a, b } },
    entry: round ? { left: b, op: "+", right: a, result: "?" } : { left: a, op: "+", right: b, result: "?" },
    // the condition names the numbers in the order of the entry, and the way of working after the answer starts from the larger addend
    condition: { id: round ? "add.numbers.condition.round" : "add.numbers.condition", values: { a, b } },
    // once the hint, a slip or the check draws the blocks, the condition says they are out of the chests
    opened: { id: round ? "add.numbers.opened.round" : "add.numbers.opened", values: { a, b } },
    question: { id: "add.numbers.question" },
    // the hint opens in three levels, each the next step of the way: up to ten, the smaller addend taken apart, ten and what is left
    hint: { id: "add.numbers.hint", values: { a } },
    hints: [
      { text: { id: "add.numbers.hint.2", values: { a, b, k } }, picture: [fullFrame(a, true, ["a", "k"]), woodPile(r, ["r"])] },
      { text: { id: "add.numbers.hint.3", values: { b, k, r } }, picture: [fullFrame(a, false, ["a", "k"]), woodFrame(r, true, ["r"])] },
    ],
    slips: slipsOf({
      turned: { id: "slip.turned" },
      cross: { id: "add.slip.cross", values: { r }, picture: [fullFrame(a, false, ["a", "k"]), woodFrame(r, true, ["r"])] },
      ten: { id: "add.slip.ten", picture: [fullFrame(a, false, ["a", "k"]), woodFrame(r, false, ["r"])] },
      count: { id: "add.slip.count", values: { b, k, r }, picture: [fullFrame(a, false, ["a", "k"]), woodPile(r, ["r"])] },
    }),
    before: twoChests,
    hintPicture: [stoneFrame(a, ["a", "k"]), woodPile(b, ["b"])],
    after: [fullFrame(a, true, ["a", "k"]), woodFrame(r, true, ["r"])],
    summary: { id: round ? "add.numbers.summary.round" : "add.numbers.summary", values: { a, b, k, r, sum } },
  };
};

const addKind: KindSpec = {
  generator: add,
  steps: { visible: [fill("visible"), left("visible"), whole], covered: [fill("covered"), left("covered"), whole], numbers: [chests] },
};

/**
 * eleven tasks, twenty-two steps. the engine takes the levels in the order visible, covered, numbers for the whole lesson (12-ENGINE.md, rule 3). at each level the child
 * meets the sums within 20 first and then those within 100, in the order of hundred.ts: at visible a pair, 8 + 5, then 40 + 30, 34 + 25, 47 + 5 and 38 + 27, each
 * step drawn; at covered a pair and 8 + 5; at numbers 8 + 5, 47 + 5 and 38 + 27, each asked whole with a hint that opens step by step (the owner, 23.12.2026)
 */
const PLAN_23_12: readonly PlanEntry[] = [
  { kind: "pair", level: "visible" },
  { kind: "add", level: "visible" },
  { kind: "round", level: "visible" },
  { kind: "tens", level: "visible" },
  { kind: "one", level: "visible" },
  { kind: "carry", level: "visible" },
  { kind: "pair", level: "covered" },
  { kind: "add", level: "covered" },
  { kind: "add", level: "numbers" },
  { kind: "one", level: "numbers" },
  { kind: "carry", level: "numbers" },
];

/** the plan before the sums within 100 came: seven tasks, eleven steps. a run begun under it goes on in it */
export const PLAN_WITHIN_20: readonly PlanEntry[] = [
  { kind: "pair", level: "visible" },
  { kind: "add", level: "visible" },
  { kind: "pair", level: "covered" },
  { kind: "pair", level: "covered" },
  { kind: "add", level: "covered" },
  { kind: "add", level: "numbers" },
  { kind: "add", level: "numbers" },
];

export const additionLesson: LessonSpec = {
  id: ID,
  form: "lesson",
  kinds: { pair: pairKind, add: addKind, round: roundKind, tens: tensKind, one: oneKind, carry: carryKind },
  plan: PLAN_23_12,
  older: [PLAN_WITHIN_20],
};
