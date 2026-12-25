import { splitId } from "./groups";
import type { Fact, Lesson, Run } from "./types";

// the account of examples: what this device has seen of each example and of each split of a number, kept beside
// the progress. the lessons are balanced by it: an example seen less often is taken more often. the child is
// never shown it. a record that is not as expected reads as an empty one.

export const ACCOUNT_VERSION = 1;

/** how many of the last meetings with an example are remembered for the extra weight of a help */
export const RECENT = 3;

/** what is known of one example, or one split: how often it came, how often a hint or a second try was needed, the number of the lesson it came in last, and whether help was needed in each of its last meetings (the newest last) */
export type Tally = {
  readonly seen: number;
  readonly helped: number;
  readonly last: number;
  readonly recent: readonly boolean[];
};

export type Account = {
  readonly version: typeof ACCOUNT_VERSION;
  /** the number of lessons that were finished and counted */
  readonly lessons: number;
  /** by the id of the example (its group and key) */
  readonly facts: Readonly<Record<string, Tally>>;
  /** by the id of the split (the number and its two parts) */
  readonly splits: Readonly<Record<string, Tally>>;
};

export function emptyAccount(): Account {
  return { version: ACCOUNT_VERSION, lessons: 0, facts: {}, splits: {} };
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isWhole = (x: unknown): x is number => typeof x === "number" && Number.isSafeInteger(x) && x >= 0;

function readTally(raw: unknown): Tally | null {
  if (!isRecord(raw) || !isWhole(raw.seen) || !isWhole(raw.helped) || !isWhole(raw.last)) return null;
  if (!Array.isArray(raw.recent) || raw.recent.length > RECENT || !raw.recent.every((x) => typeof x === "boolean")) return null;
  return { seen: raw.seen, helped: raw.helped, last: raw.last, recent: raw.recent as boolean[] };
}

function readTallies(raw: unknown): Record<string, Tally> {
  const out: Record<string, Tally> = {};
  if (!isRecord(raw)) return out;
  for (const [id, value] of Object.entries(raw)) {
    const tally = readTally(value);
    if (tally) out[id] = tally;
  }
  return out;
}

/** the account a stored value holds; another version or a value that is no account gives an empty one. never throws */
export function parseAccount(raw: unknown): Account {
  if (!isRecord(raw) || raw.version !== ACCOUNT_VERSION || !isWhole(raw.lessons)) return emptyAccount();
  return { version: ACCOUNT_VERSION, lessons: raw.lessons, facts: readTallies(raw.facts), splits: readTallies(raw.splits) };
}

/** of two tallies of one example, the one that has seen it more often (`mine` when equally often): a tally only grows */
const further = (stored: Tally | undefined, mine: Tally | undefined): Tally | undefined => {
  if (!stored || !mine) return mine ?? stored;
  return stored.seen > mine.seen || (stored.seen === mine.seen && stored.last > mine.last) ? stored : mine;
};

const furtherAll = (stored: Readonly<Record<string, Tally>>, mine: Readonly<Record<string, Tally>>): Record<string, Tally> => {
  const out: Record<string, Tally> = {};
  for (const id of new Set([...Object.keys(stored), ...Object.keys(mine)])) out[id] = further(stored[id], mine[id])!;
  return out;
};

/**
 * two accounts of one device put together, for two tabs that each hold the account and write it: `stored` is what
 * the browser holds, `mine` what the tab that is writing holds. nothing in an account goes down: for each example and
 * each split the tally that has seen it more often stands, and the number of lessons is the greater of the two
 */
export function mergeAccount(stored: Account, mine: Account): Account {
  return { version: ACCOUNT_VERSION, lessons: Math.max(stored.lessons, mine.lessons), facts: furtherAll(stored.facts, mine.facts), splits: furtherAll(stored.splits, mine.splits) };
}

/** what is known of an example or a split by its id, or null when it has never come */
export function tallyOf(account: Account, id: string): Tally | null {
  return account.facts[id] ?? account.splits[id] ?? null;
}

/**
 * how steeply the weight falls with the times an example came. the square first agreed left the commonest example of a
 * group of 36 up to six times as frequent as the rarest over 30 lessons; with the eighth power an example that came one
 * time more is taken several times less often, so the examples seen least come first and the 30 lessons stay even
 */
const STEEPNESS = 8;

/**
 * the weight of an example in the choice: one over the power STEEPNESS of one more than the times it came, so one that
 * has never come weighs most; doubled when help was needed in one of the last three lessons it came in
 */
export function weightOf(account: Account, fact: Fact): number {
  const tally = account.facts[fact.id];
  const seen = tally?.seen ?? 0;
  const base = 1 / (1 + seen) ** STEEPNESS;
  return tally?.recent.includes(true) ? base * 2 : base;
}

const met = (before: Tally | undefined, lesson: number, helped: boolean): Tally => ({
  seen: (before?.seen ?? 0) + 1,
  helped: (before?.helped ?? 0) + (helped ? 1 : 0),
  last: lesson,
  recent: [...(before?.recent ?? []), helped].slice(-RECENT),
});

/**
 * the account with a finished lesson counted in: every example and every split it had comes once more, with a help
 * noted where a hint was asked for or a wrong number was given on a step of the example. the lessons counter goes up
 */
export function learn(account: Account, lesson: Lesson, run: Run): Account {
  const number = account.lessons + 1;
  const facts = { ...account.facts };
  const splits = { ...account.splits };
  // an example a slip put out of the lesson was met, and help was needed on it
  for (const out of run.swapped ?? []) {
    if (out.fact) facts[out.fact] = met(facts[out.fact], number, true);
    if (out.split) splits[out.split] = met(splits[out.split], number, true);
  }
  // an example that went when a right answer mended the house was met and answered with no help
  for (const out of run.mendedOut ?? []) {
    if (out.fact) facts[out.fact] = met(facts[out.fact], number, false);
    if (out.split) splits[out.split] = met(splits[out.split], number, false);
  }
  lesson.tasks.forEach((task, taskIndex) => {
    // the tasks done in a house of an older plan were made anew when the run was carried over: the child never saw them
    if (!task.fact || taskIndex < (run.carried ?? 0)) return;
    const own = lesson.steps.filter((step) => step.taskIndex === taskIndex);
    const helped = own.some((step) => run.hinted.includes(step.index) || run.slipped.includes(step.index));
    facts[task.fact.id] = met(facts[task.fact.id], number, helped);
    if (task.fact.split) {
      const id = splitId(task.fact.split);
      splits[id] = met(splits[id], number, helped);
    }
  });
  return { version: ACCOUNT_VERSION, lessons: number, facts, splits };
}
