import { fromCandidates } from "@/lessons/engine";
import type { KindSpec, LessonSpec, Picture, StepBuilder, Task } from "@/lessons/engine";
import { additionAcrossTenGroup, pairsToTenGroup } from "./groups";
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
      record: { id: "add.2.record", values: { b, k } },
      entry: { left: b, op: "−", right: k, result: "?" },
      example: example(task),
      condition: { id: `add.2.${level}.condition`, values: { b, k } },
      question: { id: `add.2.${level}.question` },
      hint: { id: `add.2.${level}.hint` },
      before: covered ? [full, chestBeside] : apart,
      hintPicture: covered ? apart : null,
      after: [full, woodFrame(r, true, ["r"])],
      summary: { id: "add.2.summary", values: { b, k, r } },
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
const chests: StepBuilder = (task) => {
  const { a, b, k, r, sum } = task.numbers;
  const round = turnedRound(task);
  return {
    asks: "sum",
    record: { id: round ? "add.numbers.record.round" : "add.numbers.record", values: { a, b } },
    entry: round ? { left: b, op: "+", right: a, result: "?" } : { left: a, op: "+", right: b, result: "?" },
    // the condition names the numbers in the order of the entry, and the way of working after the answer starts from the larger addend
    condition: { id: round ? "add.numbers.condition.round" : "add.numbers.condition", values: { a, b } },
    question: { id: "add.numbers.question" },
    hint: { id: "add.numbers.hint", values: { a, k, r } },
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
 * seven tasks, eleven steps. the engine takes the levels in the order visible, covered, numbers for the whole lesson
 * (12-ENGINE.md, rule 3), so the pairs at covered come after the first sum, not before it as the table of the task has
 * them; the tasks and their count at each level are the table's.
 */
export const additionLesson: LessonSpec = {
  id: ID,
  form: "lesson",
  kinds: { pair: pairKind, add: addKind },
  plan: [
    { kind: "pair", level: "visible" },
    { kind: "add", level: "visible" },
    { kind: "pair", level: "covered" },
    { kind: "pair", level: "covered" },
    { kind: "add", level: "covered" },
    { kind: "add", level: "numbers" },
    { kind: "add", level: "numbers" },
  ],
};
