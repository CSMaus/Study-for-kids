import { fillEntry } from "./entry";
import type { Lesson, Run, Step, Summary, View } from "./types";

// the course of a lesson, as pure functions from a lesson and a run to a new run. nothing here reads a clock, a
// browser or the shell: what the child does (an answer, the hint, "next") goes in, the new state comes out, and
// the state is plain data that can be stored and picked up again after a reload.

/** the answer a child typed as a whole number, or null when it is empty or not a number: such an input is no attempt */
export function parseAnswer(input: string): number | null {
  // the keyboards of children give full-width digits too; NFKC makes them plain
  const text = input.normalize("NFKC").trim();
  if (!/^-?\d+$/.test(text)) return null;
  const value = Number(text);
  return Number.isSafeInteger(value) ? value : null;
}

/** the start of a lesson: the first step, asking */
export function start(lesson: Lesson): Run {
  return {
    seed: lesson.seed,
    step: 0,
    phase: lesson.steps.length ? "asking" : "finished",
    wrong: 0,
    hintShown: false,
    hinted: [],
    slipped: [],
    tasks: lesson.ids,
    feedback: null,
  };
}

/** the step in hand, or null when the lesson is over */
export function stepOf(lesson: Lesson, run: Run): Step | null {
  return run.phase === "finished" ? null : (lesson.steps[run.step] ?? null);
}

/**
 * an answer typed by the child. an empty or non-numeric input only asks for a number and counts for nothing.
 * a wrong number is told "almost" the first time and, from the second, to press the hint; the right answer is
 * never shown. a right number closes the step. when the step is not open, nothing changes.
 */
export function submit(lesson: Lesson, run: Run, input: string): Run {
  const step = stepOf(lesson, run);
  if (!step || run.phase !== "asking") return run;
  const value = parseAnswer(input);
  if (value === null) return { ...run, feedback: "number" };
  if (value === step.answer) return { ...run, phase: "solved", hintShown: false, feedback: "right" };
  const wrong = run.wrong + 1;
  const slipped = run.slipped.includes(step.index) ? run.slipped : [...run.slipped, step.index].sort((a, b) => a - b);
  return { ...run, wrong, slipped, feedback: wrong < 2 ? "almost" : "advice" };
}

/** the hint asked for. it does not close the field of the answer; it is remembered for the summary */
export function askHint(lesson: Lesson, run: Run): Run {
  const step = stepOf(lesson, run);
  if (!step || run.phase !== "asking") return run;
  const hinted = run.hinted.includes(step.index) ? run.hinted : [...run.hinted, step.index].sort((a, b) => a - b);
  return { ...run, hintShown: true, hinted };
}

/** on to the next step, or to the end; only after a right answer */
export function next(lesson: Lesson, run: Run): Run {
  if (run.phase !== "solved") return run;
  const step = run.step + 1;
  if (step >= lesson.steps.length) return { ...run, step: lesson.steps.length, phase: "finished", wrong: 0, hintShown: false, feedback: null };
  return { ...run, step, phase: "asking", wrong: 0, hintShown: false, feedback: null };
}

/** what is left of the lesson: the tasks done, each example written out, and where the hint was needed */
export function summaryOf(lesson: Lesson, run: Run): Summary {
  // the steps behind the child: all of them at the end, those before the one in hand, and that one once it is solved
  const behind = run.phase === "finished" ? lesson.steps.length : run.phase === "solved" ? run.step + 1 : run.step;
  const examples = lesson.tasks.flatMap((_, task) => {
    const own = lesson.steps.filter((step) => step.taskIndex === task);
    const last = own[own.length - 1];
    if (last.index >= behind) return [];
    return [{ task, key: lesson.ids[task], record: last.summary, part: own[0].part, hinted: own.some((step) => run.hinted.includes(step.index)) }];
  });
  return { passed: examples.length, examples };
}

/**
 * what the shell shows. the answer is never in it: the summary line (the way of working written out, with the
 * answer in it) comes only once the step is solved, and the hint only while it is asked for.
 */
export function viewOf(lesson: Lesson, run: Run): View {
  const step = stepOf(lesson, run);
  if (!step) return { phase: "finished", form: lesson.form, seed: lesson.seed, summary: summaryOf(lesson, run) };
  const solved = run.phase === "solved";
  const hint = run.phase === "asking" && run.hintShown ? { text: step.hint, dots: step.hintDots ?? [] } : null;
  return {
    phase: solved ? "solved" : "asking",
    form: lesson.form,
    position: { step: step.index + 1, steps: lesson.steps.length, task: step.taskIndex + 1, tasks: lesson.tasks.length },
    part: step.part,
    record: step.record,
    entry: step.entry ? (solved ? fillEntry(step.entry, step.answer) : step.entry) : null,
    example: !solved && step.example ? step.example : null,
    note: step.note ?? null,
    condition: step.condition,
    question: step.question,
    picture: solved ? step.after : hint && step.hintPicture ? step.hintPicture : step.before,
    hint,
    summary: solved ? step.summary : null,
    feedback: run.feedback,
  };
}
