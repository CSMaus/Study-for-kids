import { fromCandidates } from "@/lessons/engine/generators";
import type { Group } from "@/lessons/engine/groups";
import type { Item, KindSpec, Level, LessonSpec, Numbers, Picture, StepBuilder, StepSpec, Task } from "@/lessons/engine/types";

/**
 * the trial topic: "one more". it exists to show that a topic is a description and texts and nothing else, and to
 * hold the engine to that (trial.test.ts). it is built only from what the engine's index offers; the engine knows
 * nothing of it. two kinds of task:
 *   plusone  n blocks and one more: m = n + 1, one step at each level
 *   join     a blocks and b blocks: the whole, then the part, two steps at each level
 */

const stoneFrame = (filled: number, shown: readonly string[]): Item => ({ word: "frame10", params: { frame: 0, filled, material: "stone" }, shown });
const lidOnFrame: Item = { word: "lid", params: { over: "frame10", frame: 0 } };
const chests: Item = { word: "chest", params: { holds: "stone" } };
const woodPile = (count: number, shown: readonly string[]): Item => ({ word: "pile", params: { count, material: "wood" }, shown });

// --- plusone

/** the group of the examples "n and one more": n from 3 to 8, six examples; the trial's own, for the tests of the balance */
export const moreGroup: Group = {
  name: "trial-more",
  list: () => Array.from({ length: 6 }, (_, i): Numbers => ({ n: 3 + i, m: 4 + i })),
  key: (numbers) => String(numbers.n),
  triple: (numbers) => [numbers.n, 1, numbers.m].sort((x, y) => x - y).join(","),
  // the numbers as written, n and the whole it makes. these are not the addends of the joins, though they look like them,
  // so they are told apart (by 100) and the two groups do not take examples from each other when numbers are held apart
  operands: (numbers) => [100 + numbers.n, 100 + numbers.m],
};

const plusone = fromCandidates({
  kind: "plusone",
  bounds: [
    { name: "n", min: 3, max: 8, reason: "with fewer than 3 the example is too easy to ask, and with more than 8 the answer does not fit one frame row of 10 with room to spare" },
    { name: "m", min: 4, max: 9, reason: "one more than n, so it follows the bounds of n" },
  ],
  group: moreGroup,
});

const plusoneStep =
  (level: Level): StepBuilder =>
  (task: Task): StepSpec => {
    const { n, m } = task.numbers;
    const visible: Picture = [stoneFrame(n, ["n"])];
    return {
      asks: "m",
      record: { id: "plusone.record", values: { n } },
      entry: { left: n, op: "+", right: 1, result: "?" },
      condition: { id: `plusone.${level}.condition`, values: { n } },
      question: { id: `plusone.${level}.question` },
      hint: { id: `plusone.${level}.hint` },
      before: level === "visible" ? visible : level === "covered" ? [stoneFrame(n, []), lidOnFrame] : [chests],
      hintPicture: level === "visible" ? null : visible,
      hintDots: level === "visible" ? [{ rows: 2, cols: 5, filled: n }] : [],
      after: [stoneFrame(m, ["m"])],
      summary: { id: "plusone.summary", values: { n, m } },
    };
  };

const plusoneKind: KindSpec = {
  generator: plusone,
  steps: { visible: [plusoneStep("visible")], covered: [plusoneStep("covered")], numbers: [plusoneStep("numbers")] },
};

// --- join

/** the group of the examples "a blocks and b blocks": the larger first, a from 2 to 5, b from 2 to 4, nine examples, each taking the whole into a and b */
export const joinGroup: Group = {
  name: "trial-join",
  list: () => {
    const out: Numbers[] = [];
    for (let a = 2; a <= 5; a++) for (let b = 2; b <= Math.min(a, 4); b++) out.push({ a, b, sum: a + b });
    return out;
  },
  key: (numbers) => `${numbers.a}+${numbers.b}`,
  triple: (numbers) => [numbers.a, numbers.b, numbers.sum].sort((x, y) => x - y).join(","),
  operands: (numbers) => [numbers.a, numbers.b],
  split: (numbers) => ({ whole: numbers.sum, parts: [numbers.a, numbers.b] }),
};

const join = fromCandidates({
  kind: "join",
  bounds: [
    { name: "a", min: 2, max: 5, reason: "two blocks is the least that is a pile, and five fills one row of the frame" },
    { name: "b", min: 2, max: 4, reason: "up to four keeps the whole, a + b, below 10 and inside one frame" },
    { name: "sum", min: 4, max: 9, reason: "the sum of a and b, which follows from their bounds" },
  ],
  group: joinGroup,
});

const joinSteps = (level: Level): StepBuilder[] => {
  const whole: StepBuilder = (task) => {
    const { a, b, sum } = task.numbers;
    return {
      asks: "sum",
      record: { id: "join.1.record", values: { a, b } },
      entry: { left: a, op: "+", right: b, result: "?" },
      example: { a, op: "+", b },
      // a line under the entry that says how it is read, with the given numbers only
      note: { id: "join.1.note", values: { a, b } },
      condition: { id: "join.1.condition", values: { a, b } },
      question: { id: "join.1.question" },
      hint: { id: "join.1.hint" },
      before: level === "visible" ? [stoneFrame(a, ["a"]), woodPile(b, ["b"])] : level === "covered" ? [stoneFrame(a, []), lidOnFrame, chests] : [chests, chests],
      hintPicture: level === "visible" ? null : [stoneFrame(a, ["a"]), woodPile(b, ["b"])],
      after: [stoneFrame(sum, ["sum"])],
      summary: { id: "join.1.summary", values: { a, b, sum } },
    };
  };
  const part: StepBuilder = (task) => {
    const { a, b, sum } = task.numbers;
    return {
      asks: "b",
      record: { id: "join.2.record", values: { sum, a } },
      entry: { left: sum, op: "−", right: a, result: "?" },
      condition: { id: "join.2.condition", values: { sum, a } },
      question: { id: "join.2.question" },
      hint: { id: "join.2.hint" },
      before: level === "visible" ? [stoneFrame(sum, ["sum"])] : [chests],
      hintPicture: level === "visible" ? null : [stoneFrame(sum, ["sum"])],
      after: [stoneFrame(a, ["a"]), woodPile(b, ["b"])],
      summary: { id: "join.2.summary", values: { sum, a, b } },
    };
  };
  return [whole, part];
};

const joinKind: KindSpec = {
  generator: join,
  steps: { visible: joinSteps("visible"), covered: joinSteps("covered"), numbers: joinSteps("numbers") },
};

/** the two kinds of task of the trial, for the tests that break them on purpose */
export const trialKinds = { plusone: plusoneKind, join: joinKind };
const kinds = trialKinds;

/** a lesson: three levels in order, five tasks, seven steps */
export const trialLesson: LessonSpec = {
  id: "trial/lesson",
  form: "lesson",
  kinds,
  plan: [
    { kind: "plusone", level: "visible" },
    { kind: "join", level: "visible" },
    { kind: "plusone", level: "covered" },
    { kind: "join", level: "covered" },
    { kind: "plusone", level: "numbers" },
  ],
};

/** a house: three parts, each a task of its own, each built when it is solved */
export const trialHouse: LessonSpec = {
  id: "trial/house",
  form: "house",
  kinds,
  plan: [
    { kind: "plusone", level: "visible", part: "part.floor" },
    { kind: "join", level: "visible", part: "part.wall" },
    { kind: "plusone", level: "visible", part: "part.roof" },
  ],
};
