import { choicesOf, slipByDistance, slipOf } from "./choices";
import type { ChoiceExample } from "./choices";
import { fillEntry } from "./entry";
import { mixSeed } from "./rng";
import type { Lesson, Op, Run, SlipKind, Slot, Step, Summary, View } from "./types";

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
  const rest = withoutSlip(run);
  if (value === null) return { ...rest, feedback: "number" };
  if (value === step.answer) return { ...withoutHintLevel(rest), phase: "solved", hintShown: false, feedback: "right" };
  const wrong = run.wrong + 1;
  const slipped = run.slipped.includes(step.index) ? run.slipped : [...run.slipped, step.index].sort((a, b) => a - b);
  const kind = slipAt(step, value);
  return { ...rest, wrong, slipped, feedback: wrong < 2 ? "almost" : "advice", ...(kind ? { slip: kind } : {}) };
}

/** the run without the kind of the last slip */
function withoutSlip(run: Run): Run {
  if (run.slip === undefined) return run;
  const rest: { -readonly [K in keyof Run]: Run[K] } = { ...run };
  delete rest.slip;
  return rest;
}

/** the run without the levels of a hint */
function withoutHintLevel(run: Run): Run {
  if (run.hintLevel === undefined) return run;
  const rest: { -readonly [K in keyof Run]: Run[K] } = { ...run };
  delete rest.hintLevel;
  return rest;
}

/**
 * the kind of a wrong answer at a step, when the step has words for it. an entry that asks for its result (`a op b = ?`) is told by every kind of slip; an entry that asks for
 * one of its parts (`8 + ? = 10`) only by how far the answer is from the right one
 */
function slipAt(step: Step, value: number): SlipKind | null {
  if (!step.slips) return null;
  const entry = step.entry;
  const kind =
    step.confused !== undefined && value === step.confused
      ? "op"
      : entry && entry.result === "?" && typeof entry.left === "number" && typeof entry.right === "number"
        ? slipOf({ a: entry.left, op: entry.op, b: entry.right, answer: step.answer }, value)
        : slipByDistance(step.answer, value);
  return kind && step.slips[kind] ? kind : null;
}

/** how many levels the hint of a step has */
export const hintLevels = (step: Step): number => 1 + (step.hints?.length ?? 0);

/** how many levels of the hint of the step in hand are open: none while it is closed, one for a run kept before hints had levels */
const openLevels = (step: Step, run: Run): number => (run.hintShown ? Math.min(hintLevels(step), Math.max(1, run.hintLevel ?? 1)) : 0);

/** the hint asked for: the first level, or the next one when a level is open already. it does not close the field of the answer; it is remembered for the summary */
export function askHint(lesson: Lesson, run: Run): Run {
  const step = stepOf(lesson, run);
  if (!step || run.phase !== "asking") return run;
  const hinted = run.hinted.includes(step.index) ? run.hinted : [...run.hinted, step.index].sort((a, b) => a - b);
  const level = Math.min(hintLevels(step), openLevels(step, run) + 1);
  return { ...withoutDragon(run), hintShown: true, hinted, ...(hintLevels(step) > 1 ? { hintLevel: level } : {}) };
}

/** the run without what the dragon of a house did at the last answer */
function withoutDragon(run: Run): Run {
  if (run.dragon === undefined) return run;
  const rest: { -readonly [K in keyof Run]: Run[K] } = { ...run };
  delete rest.dragon;
  return rest;
}

/** the run of a house without the chips and the mending of the part that is done, and the place of its last slip among the choices */
function withoutPart(run: Run): Run {
  if (run.chips === undefined && run.mended === undefined && run.dragon === undefined && run.missedAt === undefined) return run;
  const rest: { -readonly [K in keyof Run]: Run[K] } = { ...run };
  delete rest.chips;
  delete rest.mended;
  delete rest.dragon;
  delete rest.missedAt;
  return rest;
}

/** on to the next step, or to the end; only after a right answer. the chips of a house and its mending belong to the part, and go with it */
export function next(lesson: Lesson, run: Run): Run {
  if (run.phase !== "solved") return run;
  const step = run.step + 1;
  const rest = withoutPart(withoutHintLevel(withoutSlip(run)));
  if (step >= lesson.steps.length) return { ...rest, step: lesson.steps.length, phase: "finished", wrong: 0, hintShown: false, feedback: null };
  return { ...rest, step, phase: "asking", wrong: 0, hintShown: false, feedback: null };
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
  const open = run.phase === "asking" ? openLevels(step, run) : 0;
  // the levels of the hint, the first being the step's own hint; what is open of them, in order
  const levels = [{ text: step.hint, picture: step.hintPicture, dots: step.hintDots }, ...(step.hints ?? [])].slice(0, open);
  const last = levels[levels.length - 1];
  const hint = last ? { text: last.text, dots: last.dots ?? [], lines: levels.map((level) => level.text), level: open, levels: hintLevels(step) } : null;
  // the picture of the hint is that of the deepest open level that has one
  const hintPicture = [...levels].reverse().find((level) => level.picture)?.picture ?? null;
  const slip = run.phase === "asking" && run.slip ? step.slips?.[run.slip] : undefined;
  // after a slip the step where it went wrong is drawn again, until the hint is asked for
  const picture = solved ? step.after : hintPicture ? hintPicture : slip?.picture ? slip.picture : step.before;
  return {
    phase: solved ? "solved" : "asking",
    form: lesson.form,
    position: { step: step.index + 1, steps: lesson.steps.length, task: step.taskIndex + 1, tasks: lesson.tasks.length },
    part: step.part,
    record: step.record,
    entry: step.entry ? (solved ? fillEntry(step.entry, step.answer) : step.entry) : null,
    example: !solved && step.example ? step.example : null,
    note: step.note ?? null,
    // the words say what is drawn: once the picture shows what the picture before the answer hides, the condition that says it is hidden gives way to its open form
    condition: step.opened && picture !== step.before ? step.opened : step.condition,
    question: step.question,
    picture,
    hint,
    slip: slip && run.slip ? { kind: run.slip, text: slip.text } : null,
    summary: solved ? step.summary : null,
    feedback: run.feedback,
    // every step is answered by a choice, in a lesson as in a house (the owner, 23.12.2026: no answer is typed, the keyboard of a phone breaks the page)
    choices: choicesOfStep(lesson, step, run.missedAt),
    chipped: run.chipped ?? 0,
    dragon: run.dragon ?? null,
    mended: run.mended === true,
  };
}

/** the operation that undoes another: an entry that asks for one of its parts (8 + ? = 10) is the example of the other way (10 − 8) */
const UNDO: Readonly<Record<Op, Op>> = { "+": "−", "−": "+", "·": ":", ":": "·" };

/**
 * the example whose slips the wrong answers of a step are made of: the entry itself when it asks for its result (38 + 27 = ?), else the example that finds the part it asks
 * for (8 + ? = 10 is 10 − 8, ? − 3 = 5 is 5 + 3, 12 − ? = 5 is 12 − 5, 4 · ? = 12 is 12 : 4, 12 : ? = 3 is 12 : 3), so that the numbers of the entry are never among the
 * answers; a step with no entry is taken as its answer alone, and its wrong answers are the numbers near it
 */
export function exampleOfStep(step: Step): ChoiceExample {
  const { answer } = step;
  const confused = step.confused !== undefined ? { confused: step.confused } : {};
  const entry = step.entry;
  if (!entry) return { a: answer, op: "+", b: 0, answer, ...confused };
  const { left, op, right, result } = entry;
  const n = (slot: Slot): number => (typeof slot === "number" ? slot : 0);
  if (result === "?") return { a: n(left), op, b: n(right), answer, ...confused };
  // the part asked for is the second number of a difference or a quotient: found the same way (12 − ? = 5 by 12 − 5)
  if (right === "?" && (op === "−" || op === ":")) return { a: n(left), op, b: n(result), answer, ...confused };
  return { a: n(result), op: UNDO[op], b: n(left === "?" ? right : left), answer, ...confused };
}

/**
 * the answers of a step to choose from: the right one and the slips of its example, in an order of the seed and the example, so the place of the right one tells nothing. every
 * step has them (the owner, 23.12.2026: no answer is typed, in a lesson as in a house)
 */
export function choicesOfStep(lesson: Lesson, step: Step, missedAt?: number): number[] {
  return choicesOf(exampleOfStep(step), mixSeed(lesson.seed, step.index), lesson.ids[step.taskIndex] ?? "", missedAt);
}
