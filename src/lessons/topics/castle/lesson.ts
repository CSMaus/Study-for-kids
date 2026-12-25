import { parseAnswer } from "@/lessons/engine";
import type { Feedback } from "@/lessons/engine";
import type { CastleTask } from "./castle";
import { CASTLE_TASKS } from "./tasks";

/**
 * the course of one task of the castle, as pure functions, the way the engine of the lessons runs a step (src/lessons/engine/run.ts): what the child does goes in, the new state comes
 * out. a task of the castle is one question, so its course is small: an answer that is no number only asks for a number; a wrong number is told "almost" the first time and, from the
 * second, to press the hint; the right number solves the task, and then the page builds the step. the right answer is never shown, and the hint is no penalty.
 */

/** where the child is in a task: everything the page shows of it */
export type TaskRun = {
  readonly phase: "asking" | "solved";
  /** wrong numbers given so far, for the feedback only */
  readonly wrong: number;
  readonly hintShown: boolean;
  readonly feedback: Feedback | null;
};

/** the start of a task: asking, nothing said yet */
export function startTask(): TaskRun {
  return { phase: "asking", wrong: 0, hintShown: false, feedback: null };
}

/** an answer chosen by the child, as the text of its number */
export function answerTask(task: CastleTask, run: TaskRun, input: string): TaskRun {
  if (run.phase !== "asking") return run;
  const value = parseAnswer(input);
  if (value === null) return { ...run, feedback: "number" };
  if (value === task.answer) return { ...run, phase: "solved", hintShown: false, feedback: "right" };
  const wrong = run.wrong + 1;
  return { ...run, wrong, feedback: wrong < 2 ? "almost" : "advice" };
}

/** the hint asked for; it stays up until the task is solved */
export function hintTask(run: TaskRun): TaskRun {
  return run.phase === "asking" ? { ...run, hintShown: true } : run;
}

/**
 * the task of a step of the castle: the task of the first of the step's keys that has one (a step that joins several stages has the keys of all of them, in order), or null when none
 * has, and then the step is opened by the button
 */
export function taskFor(keys: readonly string[], tasks: readonly CastleTask[] = CASTLE_TASKS): CastleTask | null {
  for (const key of keys) {
    const found = tasks.find((task) => task.key === key);
    if (found) return found;
  }
  return null;
}
