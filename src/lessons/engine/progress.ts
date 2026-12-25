import { buildLesson, isSeed } from "./build";
import type { Source } from "./build";
import { CHOICES } from "./choices";
import { chippableOf } from "./damage";
import { start, summaryOf } from "./run";
import type { Account } from "./account";
import { SLIP_KINDS } from "./types";
import type { Form, Lesson, LessonSpec, Run, SlipKind, Swap } from "./types";

// what is kept of a child's way through the lessons, as plain data under a version number. the shell keeps the
// record in the browser (lib/store.ts holds it under one name); here it is made, read back and told how to go on.
// a record that is not as expected is read as the part of it that is, never as a failure.

export const PROGRESS_VERSION = 1;

/**
 * an example of a finished lesson: the key it is told by, and the one mark kept of how it went: whether the hint was
 * asked for or a second try was needed on it (`hinted`). no count of wrong tries is kept, and nothing of the mark is
 * put on the child's screen: the account uses it to keep the examples in balance, and the page of the grown-up shows it
 */
export type DoneExample = { readonly key: string; readonly hinted: boolean };

/** a lesson or a house that was finished: which, with what seed, on what day (year-month-day, no time) and which examples */
export type Done = {
  readonly form: Form;
  readonly seed: number;
  readonly day?: string;
  readonly examples?: readonly DoneExample[];
};

export type Progress = {
  readonly version: typeof PROGRESS_VERSION;
  /** the lessons and houses begun and not finished, by occasion: each goes on from the same step */
  readonly open: Readonly<Record<string, Run>>;
  /** the lessons and houses finished, by occasion */
  readonly done: Readonly<Record<string, Done>>;
};

export function emptyProgress(): Progress {
  return { version: PROGRESS_VERSION, open: {}, done: {} };
}

/** the name under which an occasion is kept: the lesson of a topic, a house; a house from an address has its seed (or the code of its examples) in it */
export function occasionKey(base: string, seed?: number | string): string {
  return seed === undefined ? base : `${base}?${seed}`;
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isWhole = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;
const isDay = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);

/** whether every kind of the lesson has a generator with a list of its examples, so that a lesson can be made from keys */
const listed = (spec: LessonSpec): boolean => spec.plan.every((entry) => spec.kinds[entry.kind]?.generator.list !== undefined);

/** a stored run, or null when it cannot be a run of this lesson: it is checked against the lesson its seed, or its examples, build */
function readRun(raw: unknown, spec: LessonSpec): { run: Run; lesson: Lesson } | null {
  if (!isRecord(raw) || !isSeed(raw.seed) || !isWhole(raw.step) || !isWhole(raw.wrong)) return null;
  if (raw.phase !== "asking" && raw.phase !== "solved" && raw.phase !== "finished") return null;
  if (typeof raw.hintShown !== "boolean" || !Array.isArray(raw.hinted) || !raw.hinted.every(isWhole)) return null;
  // a run kept before the examples were kept has neither the steps of second tries nor the examples
  if (raw.slipped !== undefined && (!Array.isArray(raw.slipped) || !raw.slipped.every(isWhole))) return null;
  if (raw.tasks !== undefined && (!Array.isArray(raw.tasks) || !raw.tasks.every((key) => typeof key === "string"))) return null;
  const feedback = raw.feedback;
  if (feedback !== null && feedback !== "number" && feedback !== "almost" && feedback !== "advice" && feedback !== "another" && feedback !== "right" && feedback !== "repaired") return null;
  const swapped = readSwaps(raw.swapped);
  const origin = raw.origin === undefined ? undefined : Array.isArray(raw.origin) && raw.origin.every((key) => typeof key === "string") ? (raw.origin as string[]) : null;
  if (!swapped || origin === null || (raw.carried !== undefined && !isWhole(raw.carried))) return null;
  if (raw.hintLevel !== undefined && !isWhole(raw.hintLevel)) return null;
  const slip = typeof raw.slip === "string" && (SLIP_KINDS as readonly string[]).includes(raw.slip) ? (raw.slip as SlipKind) : undefined;
  let lesson: Lesson | null = null;
  // the examples the run was begun with are the lesson, of the plan of now or of a plan the lesson had before; a lesson none of whose generators has a list comes from its seed alone
  for (const plan of [spec.plan, ...(spec.older ?? [])]) {
    const under = plan === spec.plan ? spec : { ...spec, plan };
    try {
      lesson = buildLesson(under, raw.seed, listed(under) ? (raw.tasks as string[] | undefined) : undefined);
      break;
    } catch {
      // the next plan
    }
  }
  if (!lesson) return null;
  const inside = raw.phase === "finished" ? raw.step === lesson.steps.length : raw.step < lesson.steps.length;
  const steps = lesson.steps.length;
  if (!inside || raw.hinted.some((i) => i >= steps) || (raw.slipped as number[] | undefined)?.some((i) => i >= steps)) return null;
  const sorted = (list: readonly number[]) => [...list].sort((a, b) => a - b);
  // the dragon of a house (25.12.2026): the chips of the part in hand, the blocks off, no more than the parts before it put up, and the mending. a run kept before has none of
  // them, and a value that is not as expected reads as none; a reload mends nothing, and what the dragon did at the last answer is not done again
  const house = lesson.form === "house" && raw.phase !== "finished";
  // (26.12.2026: a part has no count of chips any more, and what may be off is all above the foot of the house; a run kept with two chips and six off at most reads as it did)
  const chips = house && isWhole(raw.chips) ? raw.chips : 0;
  const chipped = house && isWhole(raw.chipped) ? Math.min(raw.chipped, chippableOf(lesson, lesson.steps[raw.step].taskIndex)) : 0;
  const mendedOut = house ? (readSwaps(raw.mendedOut) ?? []).filter((s) => s.step < steps) : [];
  // the place of the last slip among the choices (26.12.2026): the choices stand in the same order after a reload
  const missedAt = house && isWhole(raw.missedAt) && raw.missedAt < CHOICES ? raw.missedAt : undefined;
  return {
    lesson,
    run: {
      seed: raw.seed,
      step: raw.step,
      phase: raw.phase,
      wrong: raw.wrong,
      hintShown: raw.hintShown,
      ...(isWhole(raw.hintLevel) && raw.hintLevel > 0 ? { hintLevel: raw.hintLevel } : {}),
      ...(slip && raw.phase === "asking" ? { slip } : {}),
      hinted: sorted(raw.hinted),
      slipped: sorted((raw.slipped as number[] | undefined) ?? []),
      tasks: lesson.ids,
      feedback,
      ...(swapped.length ? { swapped: swapped.filter((s) => s.step < steps) } : {}),
      ...(origin ? { origin } : {}),
      ...(isWhole(raw.carried) && raw.carried > 0 ? { carried: raw.carried } : {}),
      ...(chips > 0 ? { chips } : {}),
      ...(chipped > 0 ? { chipped } : {}),
      ...(house && raw.mended === true ? { mended: true } : {}),
      ...(mendedOut.length ? { mendedOut } : {}),
      ...(missedAt !== undefined ? { missedAt } : {}),
    },
  };
}

/** the examples a slip put out of a stored run; none for a run kept before examples were replaced, null when the value is not a list of them */
function readSwaps(raw: unknown): Swap[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) return null;
  const out: Swap[] = [];
  for (const item of raw) {
    if (!isRecord(item) || !isWhole(item.step) || typeof item.key !== "string") return null;
    if ((item.fact !== undefined && typeof item.fact !== "string") || (item.split !== undefined && typeof item.split !== "string")) return null;
    out.push({ step: item.step, key: item.key, ...(typeof item.fact === "string" ? { fact: item.fact } : {}), ...(typeof item.split === "string" ? { split: item.split } : {}) });
  }
  return out;
}

/**
 * a stored run of a house that its lesson no longer builds (a house of an older plan, whose parts and examples were others), carried over to the house the address builds now:
 * the child goes on from the very step, the parts before it stand, and their examples, made anew, are not counted. null when the stored value is no run, or its step is not one
 * of the new house
 */
function carryRun(raw: unknown, lesson: Lesson): Run | null {
  if (lesson.form !== "house" || !isRecord(raw) || !isSeed(raw.seed) || !isWhole(raw.step) || !isWhole(raw.wrong) || typeof raw.hintShown !== "boolean") return null;
  if (raw.phase !== "asking" && raw.phase !== "solved") return null;
  const steps = lesson.steps.length;
  if (raw.step >= steps) return null;
  const within = (list: unknown): number[] => (Array.isArray(list) ? list.filter((i): i is number => isWhole(i) && i < (raw.step as number)).sort((a, b) => a - b) : []);
  const behind = raw.phase === "solved" ? raw.step + 1 : raw.step;
  return { ...start(lesson), step: raw.step, phase: raw.phase, hinted: within(raw.hinted), slipped: within(raw.slipped), ...(behind > 0 ? { carried: behind } : {}) };
}

function readExamples(raw: unknown): DoneExample[] | null {
  if (!Array.isArray(raw)) return null;
  const out: DoneExample[] = [];
  for (const item of raw) {
    if (!isRecord(item) || typeof item.key !== "string" || typeof item.hinted !== "boolean") return null;
    out.push({ key: item.key, hinted: item.hinted });
  }
  return out;
}

/** the record a stored value holds; whatever is not as expected is dropped, a different version gives an empty record. never throws */
export function parseProgress(raw: unknown): Progress {
  if (!isRecord(raw) || raw.version !== PROGRESS_VERSION) return emptyProgress();
  const open: Record<string, Run> = {};
  if (isRecord(raw.open)) {
    for (const [key, value] of Object.entries(raw.open)) {
      // a run is held as it was; whether it still fits its lesson is decided when the lesson is known (resume)
      if (isRecord(value) && isSeed(value.seed) && isWhole(value.step) && typeof value.phase === "string") open[key] = value as unknown as Run;
    }
  }
  const done: Record<string, Done> = {};
  if (isRecord(raw.done)) {
    for (const [key, value] of Object.entries(raw.done)) {
      if (isRecord(value) && (value.form === "lesson" || value.form === "house") && isSeed(value.seed)) {
        const examples = readExamples(value.examples);
        done[key] = { form: value.form, seed: value.seed, ...(isDay(value.day) ? { day: value.day } : {}), ...(examples ? { examples } : {}) };
      }
    }
  }
  return { version: PROGRESS_VERSION, open, done };
}

const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((key, i) => key === b[i]);

/**
 * where a child goes on at an occasion. a run kept for it is taken up at the very step it stopped at, with the very
 * examples it was begun with, when the address asks for no seed or for that very one (or, for a list of examples,
 * for that very list); otherwise the lesson is a new one: from the list of the address, or from the seed of the
 * address, or, when the address has none, from `freshSeed`, which the shell makes anew at every entry and at "start
 * over", with the `account` of the device weighing the choice of examples.
 */
export function resume(
  progress: Progress,
  key: string,
  spec: LessonSpec,
  options: { seed?: number; tasks?: readonly string[]; freshSeed: number; account?: Account },
): { lesson: Lesson; run: Run } {
  const raw = progress.open[key];
  const kept = readRun(raw, spec);
  if (kept) {
    // a list of homework is told by the examples the run began with: an example replaced after a slip does not make it another homework
    if (options.tasks) {
      if (sameList(kept.run.origin ?? kept.run.tasks, options.tasks)) return kept;
    } else if (options.seed === undefined || options.seed === kept.run.seed) return kept;
  }
  // a run of a house of an older plan goes on in the house of its own seed as the plan builds it now, from the same step, when the address asks for that house
  const old = !kept && isRecord(raw) && isSeed(raw.seed) && !options.tasks && (options.seed === undefined || options.seed === raw.seed) ? raw.seed : null;
  if (old !== null) {
    const lesson = freshLesson(spec, { ...options, seed: old });
    const carried = carryRun(raw, lesson);
    if (carried) return { lesson, run: carried };
  }
  const lesson = freshLesson(spec, options);
  return { lesson, run: start(lesson) };
}

/**
 * the lesson a shell makes anew, at an entry or at "start over": from the list of examples of the address, or from
 * the seed of the address (which gives the same examples on any device, so no account weighs them), or from a fresh
 * seed with the account of the device weighing the choice. a list has no seed of its own: the lesson is named 0 then
 */
export function freshLesson(spec: LessonSpec, options: { seed?: number; tasks?: readonly string[]; freshSeed: number; account?: Account }): Lesson {
  const source: Source | undefined = options.tasks ?? (options.seed === undefined ? options.account : undefined);
  return buildLesson(spec, options.seed ?? (options.tasks ? 0 : options.freshSeed), source);
}

/**
 * the record with the child's place at an occasion put in it: a finished lesson moves from open to done, with its
 * examples and the hint marks, and with `day` (year-month-day) when the shell gives one: the engine reads no clock
 */
export function keep(progress: Progress, key: string, lesson: Lesson, run: Run, day?: string): Progress {
  const open = { ...progress.open };
  const done = { ...progress.done };
  if (run.phase === "finished") {
    delete open[key];
    const examples = summaryOf(lesson, run).examples.map((example) => ({ key: example.key, hinted: example.hinted }));
    done[key] = { form: lesson.form, seed: lesson.seed, ...(day && isDay(day) ? { day } : {}), examples };
  } else {
    open[key] = run;
  }
  return { version: PROGRESS_VERSION, open, done };
}

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * two records of one device put together, for two tabs that each hold the record and write it: `stored` is what the
 * browser holds, `mine` what the tab that is writing holds. what is finished only grows: every occasion finished in
 * either is finished in the result, and for one finished in both the later day stands (`mine` on the same day, or when
 * one of them has no day: a record made before the day was kept). a run
 * kept open is a place and not a sum, so for one occasion `mine` stands, the tab in hand; a run that only `stored`
 * has stays, unless `mine` has just finished that occasion (it differs from what `stored` holds as finished).
 */
export function mergeProgress(stored: Progress, mine: Progress): Progress {
  const done: Record<string, Done> = { ...stored.done };
  for (const [key, value] of Object.entries(mine.done)) {
    const other = stored.done[key];
    // the later day stands when both have one: a tab that has been open since before the other finished the lesson again holds the older finish
    done[key] = other?.day && value.day && other.day > value.day ? other : value;
  }
  const open: Record<string, Run> = { ...mine.open };
  for (const [key, run] of Object.entries(stored.open)) {
    if (key in open) continue;
    if (key in mine.done && !sameValue(mine.done[key], stored.done[key])) continue;
    open[key] = run;
  }
  return { version: PROGRESS_VERSION, open, done };
}

/** the record without what was kept open at an occasion, for "start over" */
export function forget(progress: Progress, key: string): Progress {
  const open = { ...progress.open };
  delete open[key];
  return { version: PROGRESS_VERSION, open, done: progress.done };
}

/** whether an occasion was ever finished */
export function isDone(progress: Progress, key: string): boolean {
  return key in progress.done;
}

/** the occasions of finished houses: the houses the village shows as built */
export function builtHouses(progress: Progress): string[] {
  return Object.entries(progress.done)
    .filter(([, done]) => done.form === "house")
    .map(([key]) => key);
}
