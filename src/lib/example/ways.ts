import type { Example, Op } from "./example";
import type { Step, Way } from "./steps";

/**
 * the ways of showing an example: every file of ways/ that gives a `way` is one, so a new way is one new file and nothing else changes. the ways of an action come in their rank,
 * and a way that does not fit the example is not offered.
 */
const files = import.meta.glob<{ way: Way }>("./ways/*.ts", { eager: true });

/**
 * the numbers of the record at the end of a multiplication or a division of two numbers, given to the last line of every way: a · b = b · a = c, and a : b = q because b · q = a and
 * q · b = a (the owner, 23.12.2026: from the start the game shows that a product is written both ways, so the child meets no conflict between what the game and others write)
 */
export function withRecord(ex: Example, steps: Step[]): Step[] {
  if (ex.terms.length !== 2 || (ex.op !== "mul" && ex.op !== "div") || steps.length === 0) return steps;
  const [a, b] = ex.terms;
  const record = ex.op === "mul" ? { a, b, c: a * b } : { a, b, q: Math.floor(a / b), r: a % b };
  const last = steps[steps.length - 1];
  return [...steps.slice(0, -1), { ...last, say: { ...last.say, params: { ...last.say.params, ...record } } }];
}

export const WAYS: readonly Way[] = Object.values(files)
  .map((f) => f.way)
  .filter((w): w is Way => w !== undefined)
  .map((w): Way => ({ ...w, steps: (ex, things) => withRecord(ex, w.steps(ex, things)) }))
  .sort((a, b) => a.op.localeCompare(b.op) || a.rank - b.rank);

export const waysOf = (op: Op): Way[] => WAYS.filter((w) => w.op === op);

/** the ways that can show an example, in their order */
export const waysFor = (example: Example): Way[] => waysOf(example.op).filter((w) => w.fits(example));

export const wayById = (id: string): Way | undefined => WAYS.find((w) => w.id === id);

/** the key of a way's name for an example */
export const nameOf = (way: Way, example: Example): string => way.name?.(example) ?? way.id;
