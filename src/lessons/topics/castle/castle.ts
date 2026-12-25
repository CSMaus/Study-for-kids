import type { Numbers, TextRef } from "@/lessons/engine";

/**
 * the tasks of the castle (docs/project_overview/01-lessons-topics.md, the part on the castle). the castle is built a step at a time (src/castle/plan/plan.json), and a step is opened by
 * a task: the child reads a short story, answers its question with a number, and the right answer builds the step. the tasks are written by hand, one for each place of the castle, and
 * are not made by a generator: the story is the owner's, and so is the answer.
 *
 * a task is in two files, and both are plain to change:
 *   the numbers and the answer   src/lessons/topics/castle/tasks.ts          (one line for a task)
 *   the words                    src/explain/castle/tasks.<language>.json    (`<key>.story` and `<key>.ask`, and `<key>.hint` when the task has a hint of its own)
 * the words name the numbers by their places, `{{a}}` and `{{b}}`, and the page puts the numbers of the task there; a number may also be written in the words as it is.
 *
 * this file holds the shape of a task and what is read from it; it knows nothing of the page and nothing of the castle's own code (a topic may not import the castle: src/test/boundaries.ts).
 */

/** what the child does with the two numbers: add, take away, multiply, divide */
export const METHODS = ["add", "sub", "mul", "div"] as const;
export type Method = (typeof METHODS)[number];

/** a task of the castle, as `tasks.ts` writes it */
export type CastleTask = {
  /** the place of the castle the task opens: a stage of the building, or an opening (`annex:<id>`, `door:<id>`, `chest:<room>`); the lists are in groups.ts */
  readonly key: string;
  readonly method: Method;
  /** the two numbers of the story, in the order the words name them */
  readonly numbers: { readonly a: number; readonly b: number };
  /** the number the child is to choose (the wrong ones beside it: storyChoices of src/lib/castleTasks.ts) */
  readonly answer: number;
  /**
   * the answer is the owner's own and is not the two numbers put together by the method (a story of two actions, say). without it the tests hold the answer to the numbers:
   * a + b, a - b, a · b or a : b, so that a slip of the hand in the answer is seen
   */
  readonly own?: boolean;
};

/** the name of the file of the words: src/explain/castle/tasks.<language>.json */
export const TASK_TEXTS = "castle/tasks";

/** the answer the two numbers give by the method, or null when they give no whole number (a division with a remainder, or by nothing) */
export function expected(method: Method, { a, b }: { a: number; b: number }): number | null {
  switch (method) {
    case "add":
      return a + b;
    case "sub":
      return a - b;
    case "mul":
      return a * b;
    case "div":
      return b !== 0 && a % b === 0 ? a / b : null;
  }
}

/** the lines of a task in the file of the words: the story, the question, and the hint (the task's own when the file has one, else the hint of its method) */
export function linesOf(task: CastleTask, hasLine: (id: string) => boolean = () => false): { story: TextRef; ask: TextRef; hint: TextRef } {
  const values: Numbers = task.numbers;
  const own = `${task.key}.hint`;
  return {
    story: { id: `${task.key}.story`, values },
    ask: { id: `${task.key}.ask`, values },
    hint: { id: hasLine(own) ? own : `hint.${task.method}`, values },
  };
}

/** every way a task is written wrong, as lines for a person to read; none for a task that can be shown */
export function taskProblems(task: CastleTask, places: readonly string[]): string[] {
  const out: string[] = [];
  const { a, b } = task.numbers;
  if (!places.includes(task.key)) out.push(`${task.key}: the castle has no such place for a task`);
  if (!(METHODS as readonly string[]).includes(task.method)) out.push(`${task.key}: the method ${String(task.method)} is none of ${METHODS.join(", ")}`);
  for (const [name, value] of Object.entries({ a, b, answer: task.answer })) {
    if (!Number.isSafeInteger(value) || value < 0) out.push(`${task.key}: ${name} = ${String(value)} is not a whole number from 0 up`);
  }
  if (!task.own && out.length === 0) {
    const by = expected(task.method, task.numbers);
    if (by !== task.answer) out.push(`${task.key}: the answer is ${task.answer}, and ${a} and ${b} by the method ${task.method} give ${by === null ? "no whole number" : by}; write own: true when the answer is the story's own`);
  }
  return out;
}
