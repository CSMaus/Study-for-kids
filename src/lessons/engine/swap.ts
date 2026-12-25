import { weightOf } from "./account";
import type { Account } from "./account";
import { buildLesson, searchTasks } from "./build";
import { chipOf } from "./damage";
import { candidates, hardClash, listId, splitId } from "./groups";
import { makeRng, mixSeed } from "./rng";
import { choicesOfStep, parseAnswer, stepOf, submit } from "./run";
import type { Fact, Lesson, LessonSpec, Run, Swap, Task } from "./types";

// a new example after a slip (the owner, 23.12.2026: "the part is not built until the right answer is given; after a wrong answer the example is replaced, and the answer may
// be another"). in a house a wrong answer puts the example out of the lesson and brings another for the same part: the blocks of the part that stand already may then be more or
// fewer, and the parts after it, which the child has not seen, are chosen again where they no longer fit; what is built never changes. pure: the new example comes from the seed,
// the step and the number of the replacement, weighed by the account of the device.

/**
 * how many slips on one part are told "another"; after that a slip is told as in a lesson ("advice", the hint pointed to), and its example is replaced all the same. in a house the
 * example is replaced after every slip, with no bound (the owner, 26.12.2026: "the example must always be renewed, whole, with its answers")
 */
export const ANOTHER_PER_TASK = 3;

/** the stream of the draws of a replacement, apart from the streams of the choice of a lesson */
const SWAP_STREAM = 0x5a17;

/** the example a name stands for among the examples of the kind of a place, or null */
function taskOf(spec: LessonSpec, place: number, name: string): Task | null {
  const pool = spec.kinds[spec.plan[place].kind].generator.list?.() ?? [];
  const at = pool.findIndex((_, i) => listId(pool, i) === name);
  return at < 0 ? null : pool[at];
}

/**
 * the lesson and the run after a slip at the step in hand, with the example of the step replaced: an example a slip put out does not come back in the lesson while a fresh one
 * can come, nor one with its three numbers; the examples before the step stay, and those after it stay unless they no longer fit. when no fresh example is left (a piece at the
 * end of a chain, held to one whole by the pieces before it), one that was asked before comes back, never the one in hand (the owner, 26.12.2026). null when the step may not be
 * replaced (a lesson, a step that is not open) or no other example at all can stand in for it
 */
export function swapExample(
  spec: LessonSpec,
  lesson: Lesson,
  run: Run,
  account: Account | null = null,
  options: {
    /**
     * a right answer that mends the house the dragon chipped: the example goes into `mendedOut` and not `swapped`, and the run is told `repaired`, its blocks mended, the part
     * marked as mended once
     */
    readonly mend?: boolean;
    /** the place among the choices of the number the slip was given at: the right answer of the new example is not put there (`Run.missedAt`) */
    readonly missedAt?: number;
  } = {},
): { lesson: Lesson; run: Run } | null {
  const step = stepOf(lesson, run);
  if (lesson.form !== "house" || !step || run.phase !== "asking") return null;
  const mend = options.mend === true;
  const swapped = run.swapped ?? [];
  const mendedOut = run.mendedOut ?? [];
  const index = step.taskIndex;
  const times = swapped.filter((s) => lesson.steps[s.step]?.taskIndex === index).length;
  const from = lesson.tasks[index];
  // the examples that went before, in the order they went (the slips', then the mendings'), by their places
  const went: Task[] = [...swapped, ...mendedOut].flatMap((s) => taskOf(spec, lesson.steps[s.step]?.taskIndex ?? -1, s.key) ?? []);
  const avoid: Task[] = [from, ...went];
  const weight = (fact: Fact) => (account ? weightOf(account, fact) : 1);
  const before = lesson.tasks.slice(0, index);
  const later = lesson.tasks;

  // how loose the choice of the new examples is, tried in turn: 0, none shares its three numbers with an example of the lesson or one a slip put out; 1, the examples that stand
  // may share them; 2, only the very examples the slips put out are kept away; 3, only the example in hand is kept away, and those that went before may come back, the one that
  // went longest ago first. a place near the end of a chain has its whole fixed by the pieces before it, so its examples are few: a slip there still brings another example of the
  // same whole (8 + 4, then 7 + 5 or 9 + 3; another row count of the same rows), rather than none
  const optionsOf = (loose: 0 | 1 | 2 | 3) => (place: number, given: readonly Task[]): Task[] => {
    const kind = spec.kinds[spec.plan[place].kind];
    const pool = kind.generator.list?.() ?? [];
    const rng = makeRng(mixSeed(mixSeed(lesson.seed, SWAP_STREAM + place), swapped.length + mendedOut.length));
    const draws = pool.map(() => rng.next());
    const away = loose === 3 ? [from] : avoid;
    const awayFacts: Fact[] = away.flatMap((task) => (task.fact ? [task.fact] : []));
    const banned = new Set(away.map((task) => task.key));
    const fit = (task: Task): boolean =>
      !banned.has(task.key) && (loose >= 2 || !(task.fact && awayFacts.some((fact) => hardClash(task.fact!, fact)))) && (!kind.fits || kind.fits(task, given, away, loose > 0));
    const keys = new Set(given.map((task) => task.key));
    const ordered = (loose > 0 && place >= index ? candidates(pool, [], draws, weight).filter((option) => !keys.has(option.task.key)) : candidates(pool, given, draws, weight))
      .map((option) => option.task)
      .filter(fit);
    if (place === index) {
      // the place of the slip: another example than the one in hand, spare ones too, the nearest first; of those that went before, the one that went longest ago first
      const rank = (task: Task): number => kind.rank?.(from, task) ?? 0;
      const ago = (task: Task): number => went.map((w) => w.key).lastIndexOf(task.key);
      return ordered.filter((task) => task.key !== from.key).sort((a, b) => ago(a) - ago(b) || rank(a) - rank(b));
    }
    // a place after it: the example it had while it still fits, and then the others of its kind that are chosen for a lesson
    const own = later[place];
    const rest = ordered.filter((task) => task !== own && !kind.spare?.(task));
    return own && fit(own) && ordered.includes(own) ? [own, ...rest] : rest;
  };

  const tasks =
    searchTasks(before, spec.plan.length, optionsOf(0)) ??
    searchTasks(before, spec.plan.length, optionsOf(1)) ??
    searchTasks(before, spec.plan.length, optionsOf(2)) ??
    searchTasks(before, spec.plan.length, optionsOf(3));
  if (!tasks) return null;
  const names = tasks.map((task, place) => {
    const pool = spec.kinds[spec.plan[place].kind].generator.list?.() ?? [];
    return listId(pool, pool.indexOf(task));
  });
  const next = buildLesson(spec, lesson.seed, names);
  const out: Swap = { step: step.index, key: lesson.ids[index], ...(from.fact ? { fact: from.fact.id } : {}), ...(from.fact?.split ? { split: splitId(from.fact.split) } : {}) };
  // the slip was on the example that went: the new one is met afresh, and a slip on it is marked anew
  const slipped = run.slipped.filter((s) => s !== step.index);
  // the words of the slip, the levels of the hint and the place of the last slip among the choices were of the example that went
  const rest: { -readonly [K in keyof Run]: Run[K] } = { ...run };
  delete rest.slip;
  delete rest.hintLevel;
  delete rest.missedAt;
  const base = { ...rest, tasks: next.ids, origin: run.origin ?? run.tasks, slipped, hintShown: false };
  if (!mend) {
    // the first slips of a part are told that another example came; after that the slip is told as in a lesson (the hint pointed to), the example replaced all the same
    const missedAt = options.missedAt !== undefined && options.missedAt >= 0 ? { missedAt: options.missedAt } : {};
    return { lesson: next, run: { ...base, ...missedAt, swapped: [...swapped, out], feedback: times < ANOTHER_PER_TASK ? "another" : run.feedback } };
  }
  // the blocks are mended and the part waits for one more right answer, to the example that came; the wrong answers and the chips of the part stay till the next step
  delete base.chipped;
  return { lesson: next, run: { ...base, mendedOut: [...mendedOut, out], mended: true, dragon: "repair", feedback: "repaired" } };
}

/** a run with the given fields left out */
function without(run: Run, ...keys: readonly ("slip" | "hintLevel" | "chipped" | "dragon")[]): Run {
  const rest: { -readonly [K in keyof Run]: Run[K] } = { ...run };
  for (const key of keys) delete rest[key];
  return rest;
}

/**
 * an answer of the child in a lesson or a house: the engine's `submit`, and in a house, after every wrong number, the example replaced whole, its choices with it (`swapExample`),
 * so that the part waits for a right answer to another example, whose right answer is not at the place of the number just pressed; only where no other example at all can stand
 * in for it does the example stay.
 *
 * a house has the dragon by it as well (the owner, 25.12.2026): a slip nudges the house or chips blocks off the parts that stand (`chipOf`, by the example the slip was made
 * on), and while blocks are off, the first right answer on the part only mends them and brings another example of the same part (`repaired`); the next right answer builds.
 * when the house was mended once on the part, or no other example can come, a right answer mends and builds at once. a lesson is as it was
 */
export function answer(spec: LessonSpec, lesson: Lesson, run: Run, input: string, account: Account | null = null): { lesson: Lesson; run: Run } {
  const step = stepOf(lesson, run);
  const after = submit(lesson, run, input);
  const wrong = after.feedback === "almost" || after.feedback === "advice";
  if (lesson.form !== "house" || !step || run.phase !== "asking") {
    if (!wrong) return { lesson, run: after };
    return swapExample(spec, lesson, after, account) ?? { lesson, run: after };
  }
  if (wrong) {
    const piece = chipOf(lesson, step, run, after.wrong);
    const hit: Run = piece > 0 ? { ...after, chips: (run.chips ?? 0) + 1, chipped: (run.chipped ?? 0) + piece, dragon: "chip" } : { ...after, dragon: "shake" };
    // the place of the number pressed among the choices shown
    const missedAt = choicesOfStep(lesson, step, run.missedAt).indexOf(parseAnswer(input) ?? Number.NaN);
    return swapExample(spec, lesson, hit, account, { missedAt }) ?? { lesson, run: hit };
  }
  if (after.phase === "solved" && (run.chipped ?? 0) > 0) {
    const mended = run.mended ? null : swapExample(spec, lesson, without(run, "slip", "dragon"), account, { mend: true });
    return mended ?? { lesson, run: { ...without(after, "chipped"), dragon: "repair" } };
  }
  return { lesson, run: without(after, "dragon") };
}
