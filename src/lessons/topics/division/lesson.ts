import { fromCandidates } from "@/lessons/engine";
import type { Generator, KindSpec, Lesson, LessonSpec, Numbers, Picture, StepBuilder } from "@/lessons/engine";
import { BY2, BY3, BY4TO6, divisionGroup } from "./groups";
import { allRows, chestOfRows, endRows, lidOverAllRows, rowGapFor } from "./pictures";

/**
 * the training of division (docs/KIDS-TRAINING.md, item 1.5), in the shape of the lesson of multiplication: "p : r" is p
 * blocks shared equally into r rows, and the answer is the blocks in one row. the check is multiplication: r rows of the
 * answer make p. three kinds of task, by the rows:
 *   by2     into 2 rows, 3 to 9 blocks in a row
 *   by3     into 3 rows, 2 to 9 blocks in a row
 *   by4to6  into 4, 5 or 6 rows, 2 to 5 blocks in a row
 * the numbers have these names in the tasks, the texts and the pictures: p (the whole), r (rows), c (blocks in a row, the
 * answer). the texts are in src/explain/division/lesson.<lang>.json.
 *
 * the pictures are the rows of multiplication: at visible the rows stand open and a row can be counted; at covered one lid
 * hides every row (an open row would be the answer); at numbers the blocks are in the chest. the picture of a hint opens the
 * rows, and after the answer the rows are put down one block after another.
 */

const ID = "division/lesson";

const on = (kind: string, examples: readonly Numbers[], bounds: { r: [number, number, string]; c: [number, number, string]; p: [number, number, string] }): Generator =>
  fromCandidates({
    kind,
    bounds: (["r", "c", "p"] as const).map((name) => ({ name, min: bounds[name][0], max: bounds[name][1], reason: bounds[name][2] })),
    candidates: () => examples,
    group: divisionGroup,
  });

const by2 = on("by2", BY2, {
  r: [2, 2, "this kind shares into two rows"],
  c: [3, 9, "a row gets 3 to 9 blocks; 2 is left out, since then the row would hold as many blocks as there are rows"],
  p: [6, 18, "two rows of c, r · c"],
});

const by3 = on("by3", BY3, {
  r: [3, 3, "this kind shares into three rows"],
  c: [2, 9, "a row gets 2 to 9 blocks, but not 3"],
  p: [6, 27, "three rows of c, r · c, no more than 30"],
});

const by4to6 = on("by4to6", BY4TO6, {
  r: [4, 6, "4, 5 or 6 rows: the divisor is at most 6"],
  c: [2, 5, "a row gets 2 to 5 blocks, so that the whole is at most 30"],
  p: [8, 30, "r rows of c, r · c, no more than 30"],
});

// --- the steps: the same at every kind, the three levels of the task's table

/** the words of the world name every number of the whole: the rows, the row, the whole */
const COUNTED = ["r", "c", "p"];

/** the record, the entry, the note and the question of every step: the same at every level */
const common = (p: number, r: number) =>
  ({
    asks: "c",
    record: { id: "div.record", values: { p, r } },
    entry: { left: p, op: ":", right: r, result: "?" },
    note: { id: "div.note", values: { p, r } },
    question: { id: "div.question" },
  }) as const;

const visible: StepBuilder = (task) => {
  const { r, c, p } = task.numbers;
  // the rows stand with a gap between them, so that they read as rows; the same gap before and after the answer
  const gap = rowGapFor(r);
  return {
    ...common(p, r),
    condition: { id: "div.visible.condition", values: { p, r } },
    hint: { id: "div.visible.hint", values: { p, r } },
    before: [allRows(r, c, COUNTED, false, gap)],
    hintPicture: null,
    after: [allRows(r, c, COUNTED, false, gap)],
    summary: { id: "div.summary", values: { p, r, c } },
  };
};

const covered: StepBuilder = (task) => {
  const { r, c, p } = task.numbers;
  return {
    ...common(p, r),
    condition: { id: "div.covered.condition", values: { p, r } },
    hint: { id: "div.covered.hint", values: { p, r } },
    // one lid over every row: the blocks of a row are not to be counted
    before: [allRows(r, c, []), lidOverAllRows(r, c)],
    hintPicture: [allRows(r, c, COUNTED)],
    after: [allRows(r, c, COUNTED, true)],
    summary: { id: "div.summary", values: { p, r, c } },
  };
};

const numbers: StepBuilder = (task) => {
  const { r, c, p } = task.numbers;
  return {
    ...common(p, r),
    condition: { id: "div.numbers.condition", values: { p, r } },
    // the hint of the level of numbers is the one of covered: the rows are laid out and the blocks shared by rows
    hint: { id: "div.covered.hint", values: { p, r } },
    before: [chestOfRows],
    hintPicture: [allRows(r, c, COUNTED)],
    after: [allRows(r, c, COUNTED, true)],
    summary: { id: "div.summary", values: { p, r, c } },
  };
};

const kind = (generator: Generator): KindSpec => ({ generator, steps: { visible: [visible], covered: [covered], numbers: [numbers] } });

/**
 * nine tasks, nine steps, one step to a task: the three kinds at visible, then at covered, then at numbers, as in the
 * lesson of multiplication. started as the others: `TOPICS.division.lesson`
 */
export const divisionLesson: LessonSpec = {
  id: ID,
  form: "lesson",
  kinds: { by2: kind(by2), by3: kind(by3), by4to6: kind(by4to6) },
  plan: [
    { kind: "by2", level: "visible" },
    { kind: "by3", level: "visible" },
    { kind: "by4to6", level: "visible" },
    { kind: "by2", level: "covered" },
    { kind: "by3", level: "covered" },
    { kind: "by4to6", level: "covered" },
    { kind: "by2", level: "numbers" },
    { kind: "by3", level: "numbers" },
    { kind: "by4to6", level: "numbers" },
  ],
};

/** the picture of the end of the training: the rows of its last example, and flowers (the end of multiplication) */
export const divisionEnd = (lesson: Lesson): Picture => {
  const { r, c } = lesson.tasks[lesson.tasks.length - 1].numbers;
  return endRows(r, c);
};
