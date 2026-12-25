import { LEVELS } from "./types";
import type { Fact, Lesson, LessonSpec, Step, Task } from "./types";
import { weightOf } from "./account";
import type { Account } from "./account";
import { entryProblem } from "./entry";
import { ExhaustedError, candidates, listId, softCount } from "./groups";
import type { Candidate } from "./groups";
import { makeRng, mixSeed } from "./rng";

/** a lesson that cannot be built: the description is wrong, or the seed is not a seed */
export class LessonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LessonError";
  }
}

/** whether a number can serve as a seed: a whole number, not negative, exact */
export function isSeed(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/**
 * every way a description fails the rules of the engine, as lines for a person to read: a plan entry that names a
 * kind or a level the topic has no steps for, an empty plan, and, for a lesson, a plan that does not go through the
 * three levels in the order visible, covered, numbers
 */
export function specProblems(spec: LessonSpec): string[] {
  const out: string[] = [];
  if (!spec.plan.length) out.push(`${spec.id}: the plan has no tasks`);
  spec.plan.forEach((entry, i) => {
    const kind = spec.kinds[entry.kind];
    if (!kind) {
      out.push(`${spec.id}: task ${i + 1} is of the kind ${entry.kind}, which the topic does not have`);
      return;
    }
    if (!kind.steps[entry.level]?.length) out.push(`${spec.id}: task ${i + 1} is at the level ${entry.level}, and ${entry.kind} has no steps there`);
    if (spec.form === "house" && !entry.part) out.push(`${spec.id}: task ${i + 1} of a house names no part`);
  });
  if (spec.form === "lesson") {
    const rank = (level: string) => LEVELS.findIndex((l) => l === level);
    const levels = spec.plan.map((entry) => entry.level);
    for (const level of LEVELS) if (!levels.includes(level)) out.push(`${spec.id}: the lesson has no step at the level ${level}`);
    levels.forEach((level, i) => {
      if (i > 0 && rank(level) < rank(levels[i - 1])) out.push(`${spec.id}: task ${i + 1} is at ${level}, after ${levels[i - 1]}; the levels must go visible, covered, numbers`);
    });
  }
  return out;
}

/** what a lesson is made from besides its seed: the account of this device, which weighs the choice of examples, or the list of examples, by their keys in the order of the tasks */
export type Source = Account | readonly string[];

/**
 * the lesson a description and a seed make. each task is made from the seed and its place in the plan, from the
 * tasks before it, so the same seed always gives the same lesson and no example comes twice. a description that
 * breaks the rules of the engine is refused, not built.
 *
 * with an account, examples of a group are chosen by weight, the ones seen least first, so the lesson depends on
 * the seed and the account together. with a list of keys the lesson is made of exactly those examples, in that
 * order, and the seed only stays in the lesson as its name. in a lesson, an example of a group is never given
 * twice, nor with its turned round one, nor with another that has the same three numbers; and an example that
 * shares a first or a second number with an earlier one is given only when nothing else is left, and counted in `soft`.
 */
export function buildLesson(spec: LessonSpec, seed: number, from?: Source): Lesson {
  if (!isSeed(seed)) throw new LessonError(`${spec.id}: ${String(seed)} is not a seed`);
  const problems = specProblems(spec);
  if (problems.length) throw new LessonError(problems.join("; "));
  const list = from && Array.isArray(from) ? (from as readonly string[]) : null;
  const account = from && !Array.isArray(from) ? (from as Account) : null;
  if (list && list.length !== spec.plan.length) throw new LessonError(`${spec.id}: the list has ${list.length} examples, and the lesson ${spec.plan.length} tasks`);

  const chosen = list ? listed(spec, list) : pickTasks(spec, seed, account);
  const tasks: Task[] = [];
  const steps: Step[] = [];
  const picks: number[] = [];
  const ids: string[] = [];
  spec.plan.forEach((entry, taskIndex) => {
    const kind = spec.kinds[entry.kind];
    const pool = kind.generator.list?.();
    const task = chosen[taskIndex];
    if (task.kind !== entry.kind) throw new LessonError(`${spec.id}: the generator of ${entry.kind} made a task of ${task.kind}`);
    if (tasks.some((t) => t.key === task.key)) throw new LessonError(`${spec.id}: the example ${task.key} came twice`);
    for (const [name, value] of Object.entries(task.numbers)) {
      if (!Number.isSafeInteger(value)) throw new LessonError(`${spec.id}: ${task.key} has ${name} = ${value}, which is not a whole number`);
    }
    tasks.push(task);
    const place = pool ? pool.indexOf(task) : -1;
    picks.push(place);
    ids.push(pool && place >= 0 ? listId(pool, place) : task.key);
    for (const build of kind.steps[entry.level] ?? []) {
      const made = build(task, chosen.slice(0, taskIndex));
      const answer = task.numbers[made.asks];
      if (answer === undefined) throw new LessonError(`${spec.id}: a step of ${entry.kind} asks for ${made.asks}, which the task does not have`);
      const wrong = made.entry ? entryProblem(made.entry, answer) : null;
      if (wrong) throw new LessonError(`${spec.id}: a step of ${entry.kind} at ${entry.level}: ${wrong}`);
      steps.push({
        ...made,
        index: steps.length,
        taskIndex,
        kind: entry.kind,
        level: entry.level,
        part: entry.part ? { id: entry.part } : null,
        answer,
      });
    }
  });
  return { id: spec.id, form: spec.form, seed, tasks, steps, picks, ids, soft: softCount(tasks), ...(spec.frameBlocks !== undefined ? { frameBlocks: spec.frameBlocks } : {}) };
}

/**
 * the examples a list of names stands for, in the order of the tasks; a list whose examples do not fit one another as the topic asks (`KindSpec.fits`) is no list of the
 * lesson. read loosely: a list a slip has changed (`swapExample`) may keep apart less than a lesson chosen afresh, and it must still read back after a reload
 */
function listed(spec: LessonSpec, names: readonly string[]): Task[] {
  const tasks: Task[] = [];
  spec.plan.forEach((entry, taskIndex) => {
    const kind = spec.kinds[entry.kind];
    const pool = kind.generator.list?.();
    const place = pool ? pool.findIndex((_, i) => listId(pool, i) === names[taskIndex]) : -1;
    if (!pool || place < 0) throw new LessonError(`${spec.id}: the example ${names[taskIndex]} is not one of the kind ${entry.kind}`);
    if (kind.fits && !kind.fits(pool[place], tasks, [], true)) throw new LessonError(`${spec.id}: the example ${names[taskIndex]} does not fit the examples before it`);
    tasks.push(pool[place]);
  });
  return tasks;
}

/** how many choices a search for a lesson may try before it gives up: a topic whose examples fit one another (`fits`) leaves a way out at every place but for a rare clash */
const SEARCH_MOST = 20000;

/**
 * the first list of examples, place after place from `from`, that the options of each place allow: at each place its options are tried in their order, and a place
 * with none left sends the search back to the place before it. null when there is none
 */
export function searchTasks(given: readonly Task[], places: number, optionsAt: (place: number, given: readonly Task[]) => readonly Task[]): Task[] | null {
  let tried = 0;
  const go = (chosen: Task[]): Task[] | null => {
    if (chosen.length === places) return chosen;
    for (const task of optionsAt(chosen.length, chosen)) {
      if (++tried > SEARCH_MOST) return null;
      const done = go([...chosen, task]);
      if (done) return done;
    }
    return null;
  };
  return go([...given]);
}

/**
 * how many of the examples at the head of the weighted order a place looks at for one that shares no first or second
 * number with an earlier example. the balance comes first (the owner, 2026-12-18: the child is to practise the whole
 * base evenly): an example seen less often is not passed over for the sake of different numbers, so only the few
 * examples nearest in weight are compared, and the first of them is taken when each shares a number
 */
const NEAR = 3;

/**
 * the examples a lesson takes, one for each task of the plan, chosen from the seed and the account. a kind whose
 * generator has only `make` gives its example from the stream of its place. a kind with groups chooses by weight
 * (the account's, or even without one): each place has one draw for each example of its pool, from the stream of its
 * place, and the examples are tried in the order of the draws divided by the weights, the first being what a weighted
 * draw gives. the first lesson found in which no example shares a first or second number with another is taken; the
 * search backs out of a place that has none left. when there is no such lesson, the examples that share a number
 * are taken only where nothing else is left.
 */
/**
 * how many draws a lesson whose places depend on one another (a kind with `fits`: the pieces of a chain of a house) is chosen from, with an account: the forced places at the end of
 * a chain take no heed of the account, so the draw whose examples weigh the most together is kept (the first, with no account); the stream of the draws after the first
 */
const CHAIN_TRIES = 24;
const TRY_STREAM = 0x7e57;

function pickTasks(spec: LessonSpec, seed: number, account: Account | null): Task[] {
  const chained = Object.values(spec.kinds).some((kind) => kind.fits);
  if (!chained || !account) return pickOnce(spec, seed, account, 0);
  // the weights multiplied (their logarithms added): a draw that forces one example seen many times weighs little, however fresh the others are
  const weight = (tasks: readonly Task[]): number => tasks.reduce((sum, task) => sum + (task.fact ? Math.log(weightOf(account, task.fact)) : 0), 0);
  // no draw can weigh more than the heaviest example of each place together: a draw that weighs that much is kept at once, as the later ones could only tie with it
  const most = spec.plan.reduce((sum, entry) => {
    const pool = spec.kinds[entry.kind].generator.list?.() ?? [];
    const facts = pool.flatMap((task) => (task.fact ? [Math.log(weightOf(account, task.fact))] : []));
    return sum + (facts.length > 0 ? Math.max(...facts) : 0);
  }, 0);
  let best: Task[] | null = null;
  let bestWeight = -Infinity;
  for (let attempt = 0; attempt < CHAIN_TRIES && bestWeight < most; attempt++) {
    const tasks = pickOnce(spec, seed, account, attempt);
    const w = weight(tasks);
    if (w > bestWeight) {
      best = tasks;
      bestWeight = w;
    }
  }
  return best ?? pickOnce(spec, seed, account, 0);
}

function pickOnce(spec: LessonSpec, seed: number, account: Account | null, attempt: number): Task[] {
  const weight = (fact: Fact) => (account ? weightOf(account, fact) : 1);
  const pools = spec.plan.map((entry) => spec.kinds[entry.kind].generator.list?.());
  const draws = pools.map((pool, i) => {
    if (!pool?.some((task) => task.fact)) return null;
    const rng = makeRng(attempt === 0 ? mixSeed(seed, i) : mixSeed(mixSeed(seed, TRY_STREAM + attempt), i));
    return pool.map(() => rng.next());
  });
  const optionsAt = (place: number, given: readonly Task[]): Candidate[] => {
    const pool = pools[place];
    const uniforms = draws[place];
    const kind = spec.kinds[spec.plan[place].kind];
    const allowed = (task: Task): boolean => !kind.spare?.(task) && (!kind.fits || kind.fits(task, given, []));
    if (pool && uniforms) return candidates(pool, given, uniforms, weight).filter((option) => allowed(option.task));
    try {
      const task = kind.generator.make(makeRng(mixSeed(seed, place)), given);
      return allowed(task) ? [{ task, clash: false }] : [];
    } catch (error) {
      if (error instanceof ExhaustedError) return [];
      throw error;
    }
  };

  // the choice of a place is the first example among the few nearest in weight that shares no first or second number with one given, and the others in order after it, for
  // the rare place that leaves the next ones nothing that fits
  const tasks = searchTasks([], spec.plan.length, (place, given) => {
    const options = optionsAt(place, given);
    const first = options.slice(0, NEAR).find((option) => !option.clash) ?? options[0];
    return first ? [first.task, ...options.filter((option) => option !== first).map((option) => option.task)] : [];
  });
  if (!tasks) throw new ExhaustedError(spec.plan[spec.plan.length - 1].kind);
  return tasks;
}
