import { weightOf } from "./account";
import type { Account } from "./account";
import { buildLesson, searchTasks } from "./build";
import { candidates, hardClash, listId, splitId } from "./groups";
import { makeRng, mixSeed } from "./rng";
import { stepOf, submit } from "./run";
import type { Fact, Lesson, LessonSpec, Run, Swap, Task } from "./types";

// a new example after a slip (the owner, 23.12.2026: "the part is not built until the right answer is given; after a wrong answer the example is replaced, and the answer may
// be another"). in a house a wrong answer puts the example out of the lesson and brings another for the same part: the blocks of the part that stand already may then be more or
// fewer, and the parts after it, which the child has not seen, are chosen again where they no longer fit; what is built never changes. pure: the new example comes from the seed,
// the step and the number of the replacement, weighed by the account of the device.

/** how many times the example of one task may be replaced after a slip; after that a slip is told "almost" and the hint is pointed to, as in a lesson */
export const SWAPS_PER_TASK = 3;

/** the stream of the draws of a replacement, apart from the streams of the choice of a lesson */
const SWAP_STREAM = 0x5a17;

/** the example a name stands for among the examples of the kind of a place, or null */
function taskOf(spec: LessonSpec, place: number, name: string): Task | null {
  const pool = spec.kinds[spec.plan[place].kind].generator.list?.() ?? [];
  const at = pool.findIndex((_, i) => listId(pool, i) === name);
  return at < 0 ? null : pool[at];
}

/**
 * the lesson and the run after a slip at the step in hand, with the example of the step replaced: the example a slip put out never comes back in the lesson, nor one with
 * its three numbers; the examples before the step stay, and those after it stay unless they no longer fit. null when the step may not be replaced (a lesson, a step that is
 * not open, a task replaced as often as it may be) or no example can stand in for it
 */
export function swapExample(spec: LessonSpec, lesson: Lesson, run: Run, account: Account | null = null): { lesson: Lesson; run: Run } | null {
  const step = stepOf(lesson, run);
  if (lesson.form !== "house" || !step || run.phase !== "asking") return null;
  const swapped = run.swapped ?? [];
  const index = step.taskIndex;
  const times = swapped.filter((s) => lesson.steps[s.step]?.taskIndex === index).length;
  if (times >= SWAPS_PER_TASK) return null;
  const from = lesson.tasks[index];
  const avoid: Task[] = [from, ...swapped.flatMap((s) => taskOf(spec, lesson.steps[s.step]?.taskIndex ?? -1, s.key) ?? [])];
  const avoidFacts: Fact[] = avoid.flatMap((task) => (task.fact ? [task.fact] : []));
  const banned = new Set(avoid.map((task) => task.key));
  const weight = (fact: Fact) => (account ? weightOf(account, fact) : 1);
  const before = lesson.tasks.slice(0, index);
  const later = lesson.tasks;

  // how loose the choice of the new examples is, tried in turn: 0, none shares its three numbers with an example of the lesson or one a slip put out; 1, the examples that stand
  // may share them; 2, only the very examples the slips put out are kept away. a place near the end of a chain has its whole fixed by the pieces before it, so its examples are
  // few: a slip there still brings another example rather than none, and the example a slip put out never comes back
  const optionsOf = (loose: 0 | 1 | 2) => (place: number, given: readonly Task[]): Task[] => {
    const kind = spec.kinds[spec.plan[place].kind];
    const pool = kind.generator.list?.() ?? [];
    const rng = makeRng(mixSeed(mixSeed(lesson.seed, SWAP_STREAM + place), swapped.length));
    const draws = pool.map(() => rng.next());
    const fit = (task: Task): boolean =>
      !banned.has(task.key) && (loose === 2 || !(task.fact && avoidFacts.some((fact) => hardClash(task.fact!, fact)))) && (!kind.fits || kind.fits(task, given, avoid, loose > 0));
    const keys = new Set(given.map((task) => task.key));
    const ordered = (loose > 0 && place >= index ? candidates(pool, [], draws, weight).filter((option) => !keys.has(option.task.key)) : candidates(pool, given, draws, weight))
      .map((option) => option.task)
      .filter(fit);
    if (place === index) {
      // the place of the slip: another example than the one put out, spare ones too, the nearest first
      const rank = (task: Task): number => kind.rank?.(from, task) ?? 0;
      return ordered.filter((task) => task.key !== from.key).sort((a, b) => rank(a) - rank(b));
    }
    // a place after it: the example it had while it still fits, and then the others of its kind that are chosen for a lesson
    const own = later[place];
    const rest = ordered.filter((task) => task !== own && !kind.spare?.(task));
    return own && fit(own) && ordered.includes(own) ? [own, ...rest] : rest;
  };

  const tasks = searchTasks(before, spec.plan.length, optionsOf(0)) ?? searchTasks(before, spec.plan.length, optionsOf(1)) ?? searchTasks(before, spec.plan.length, optionsOf(2));
  if (!tasks) return null;
  const names = tasks.map((task, place) => {
    const pool = spec.kinds[spec.plan[place].kind].generator.list?.() ?? [];
    return listId(pool, pool.indexOf(task));
  });
  const next = buildLesson(spec, lesson.seed, names);
  const out: Swap = { step: step.index, key: lesson.ids[index], ...(from.fact ? { fact: from.fact.id } : {}), ...(from.fact?.split ? { split: splitId(from.fact.split) } : {}) };
  // the slip was on the example that went: the new one is met afresh, and a slip on it is marked anew
  const slipped = run.slipped.filter((s) => s !== step.index);
  // the words of the slip and the levels of the hint were of the example that went
  const rest: { -readonly [K in keyof Run]: Run[K] } = { ...run };
  delete rest.slip;
  delete rest.hintLevel;
  return { lesson: next, run: { ...rest, tasks: next.ids, origin: run.origin ?? run.tasks, swapped: [...swapped, out], slipped, hintShown: false, feedback: "another" } };
}

/**
 * an answer of the child in a lesson or a house: the engine's `submit`, and in a house, after a wrong number, the example replaced (`swapExample`) so that the part waits for
 * a right answer to another example; where none can stand in for it, the slip is told as in a lesson
 */
export function answer(spec: LessonSpec, lesson: Lesson, run: Run, input: string, account: Account | null = null): { lesson: Lesson; run: Run } {
  const after = submit(lesson, run, input);
  const wrong = after.feedback === "almost" || after.feedback === "advice";
  if (!wrong) return { lesson, run: after };
  return swapExample(spec, lesson, after, account) ?? { lesson, run: after };
}
