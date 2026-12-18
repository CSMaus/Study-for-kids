import { fromCandidates } from "@/lessons/engine";
import type { Generator, KindSpec, Lesson, LessonSpec, Picture, StepBuilder } from "@/lessons/engine";
import { multiplicationGroup, multiplicationNumbers } from "./groups";
import { allRows, chestOfRows, endRows, lidOverRows, rowGapFor } from "./pictures";

/**
 * the lesson of multiplication (docs/story-pack-k1/23-multiplication.md, and the addendum 1, sections 4 and 5): "r · c" is r rows
 * of c blocks, and the whole is found by adding the rows. three kinds of task, by what the rows are:
 *   on2  2 rows of 2 to 9 blocks
 *   on3  3 rows of 2 to 5 blocks
 *   on5  2 to 9 rows of 5 blocks
 * the numbers have these names in the tasks, the texts and the pictures: r (rows), c (blocks in a row), p (the whole, r · c).
 * the texts are in src/explain/multiplication/lesson.<lang>.json.
 *
 * the examples are those of the group of multiplication (groups.ts), not of a kind: 2 · 3 as 2 rows of 3 (on2) and as 3 rows of 2 (on3)
 * is one example, and a lesson never has an example twice, nor two examples with one product (2 · 6 and 3 · 4).
 */

const ID = "multiplication/lesson";

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/**
 * 2 · 3 and 3 rows of 2 are one example of the group, and so are 3 · 5 and 3 rows of 5. a lesson takes its examples one after
 * another and never gives two of one example or of one product, and the kind on 3 has four examples to give three times: it would be
 * left with fewer than three whenever on 2 took 2 · 3 or on 5 took 3 rows of 5 (and 2 · 6 already takes the product of 3 · 4). so the
 * kinds on 2 and on 5 leave 3 to the kind on 3. both examples stay in the group and reach the lesson, as 3 rows of 2 and 3 rows of 5.
 */
const LEFT_TO_ON3 = 3;

const on2 = fromCandidates({
  kind: "on2",
  bounds: [
    { name: "r", min: 2, max: 2, reason: "this kind is two rows" },
    { name: "c", min: 2, max: 9, reason: "a row has 2 to 9 blocks" },
    { name: "p", min: 4, max: 18, reason: "two rows of c, r · c" },
  ],
  candidates: () =>
    range(2, 9)
      .filter((c) => c !== LEFT_TO_ON3)
      .map((c) => multiplicationNumbers(2, c)),
  group: multiplicationGroup,
});

const on3 = fromCandidates({
  kind: "on3",
  bounds: [
    { name: "r", min: 3, max: 3, reason: "this kind is three rows" },
    { name: "c", min: 2, max: 5, reason: "a row has 2 to 5 blocks" },
    { name: "p", min: 6, max: 15, reason: "three rows of c, r · c" },
  ],
  candidates: () => range(2, 5).map((c) => multiplicationNumbers(3, c)),
  group: multiplicationGroup,
});

const on5 = fromCandidates({
  kind: "on5",
  bounds: [
    { name: "r", min: 2, max: 9, reason: "2 to 9 rows, so that the rows are a sum of at most nine fives and fit in the picture" },
    { name: "c", min: 5, max: 5, reason: "this kind has five blocks in a row" },
    { name: "p", min: 10, max: 45, reason: "r rows of five, r · c" },
  ],
  candidates: () =>
    range(2, 9)
      .filter((r) => r !== LEFT_TO_ON3)
      .map((r) => multiplicationNumbers(r, 5)),
  group: multiplicationGroup,
});

// --- the steps: the same at every kind, the three levels of the task's table

/** the words of the world name every number of the whole: the rows, the row, the whole */
const COUNTED = ["r", "c", "p"];

/** "{r} · {c} reads: {r} rows of {c}", in the form of the word by the number of rows: 2, 3 and 4 rows, and 5 rows and on (the Russian forms) */
const noteFor = (rows: number): string => (rows <= 4 ? "mult.note.few" : "mult.note.many");

const visible: StepBuilder = (task) => {
  const { r, c, p } = task.numbers;
  // the rows stand with a gap between them, so that they read as rows; the same gap before and after the answer
  const gap = rowGapFor(r);
  return {
    asks: "p",
    record: { id: "mult.record", values: { r, c } },
    entry: { left: r, op: "·", right: c, result: "?" },
    note: { id: noteFor(r), values: { r, c } },
    condition: { id: "mult.visible.condition", values: { r, c } },
    question: { id: "mult.question" },
    hint: { id: `mult.visible.hint.${r}`, values: { r, c } },
    before: [allRows(r, c, COUNTED, false, gap)],
    hintPicture: null,
    after: [allRows(r, c, COUNTED, false, gap)],
    summary: { id: `mult.summary.${r}`, values: { r, c, p } },
  };
};

const covered: StepBuilder = (task) => {
  const { r, c, p } = task.numbers;
  return {
    asks: "p",
    record: { id: "mult.record", values: { r, c } },
    entry: { left: r, op: "·", right: c, result: "?" },
    note: { id: noteFor(r), values: { r, c } },
    condition: { id: "mult.covered.condition", values: { r, c } },
    question: { id: "mult.question" },
    hint: { id: `mult.covered.hint.${r}`, values: { r, c } },
    // the nearest row is open, so its c blocks can be counted; the other rows are under one solid lid
    before: [allRows(r, c, ["c"]), lidOverRows(r, c)],
    hintPicture: [allRows(r, c, COUNTED)],
    after: [allRows(r, c, COUNTED, true)],
    summary: { id: `mult.summary.${r}`, values: { r, c, p } },
  };
};

const numbers: StepBuilder = (task) => {
  const { r, c, p } = task.numbers;
  return {
    asks: "p",
    record: { id: "mult.record", values: { r, c } },
    entry: { left: r, op: "·", right: c, result: "?" },
    note: { id: noteFor(r), values: { r, c } },
    condition: { id: "mult.numbers.condition", values: { r, c } },
    question: { id: "mult.question" },
    // the hint of the level of numbers is the one of covered: the rows are laid out and counted by rows
    hint: { id: `mult.covered.hint.${r}`, values: { r, c } },
    before: [chestOfRows],
    hintPicture: [allRows(r, c, COUNTED)],
    after: [allRows(r, c, COUNTED, true)],
    summary: { id: `mult.summary.${r}`, values: { r, c, p } },
  };
};

const kind = (generator: Generator): KindSpec => ({ generator, steps: { visible: [visible], covered: [covered], numbers: [numbers] } });

/**
 * nine tasks, nine steps, one step to a task: the three kinds at visible, then at covered, then at numbers. the engine takes
 * the levels in the order visible, covered, numbers for the whole lesson, and the table of the task is in that order.
 */
export const multiplicationLesson: LessonSpec = {
  id: ID,
  form: "lesson",
  kinds: { on2: kind(on2), on3: kind(on3), on5: kind(on5) },
  plan: [
    { kind: "on2", level: "visible" },
    { kind: "on3", level: "visible" },
    { kind: "on5", level: "visible" },
    { kind: "on2", level: "covered" },
    { kind: "on3", level: "covered" },
    { kind: "on5", level: "covered" },
    { kind: "on2", level: "numbers" },
    { kind: "on3", level: "numbers" },
    { kind: "on5", level: "numbers" },
  ],
};

/** the picture of the end of the lesson (the topic's own, not the frames of addition): the rows of the last example of the lesson, and flowers */
export const multiplicationEnd = (lesson: Lesson): Picture => {
  const { r, c } = lesson.tasks[lesson.tasks.length - 1].numbers;
  return endRows(r, c);
};
