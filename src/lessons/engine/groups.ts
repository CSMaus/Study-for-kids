import type { Fact, Numbers, Rng, Split, Task } from "./types";

// the examples of a topic come in groups: all the examples of one kind of fact, which the balance counts. a topic
// describes its groups; the engine knows none of them. a group lists its examples by going through them all, and
// says for an example what makes it the same example, which examples are the same fact turned round, which three
// numbers it holds, and its two numbers as written.

export type Group = {
  /** the name of the group; an example is told by it and by its key, whatever kind of task it appears in */
  readonly name: string;
  /** every example of the group, each as named numbers, by going through them all; called once */
  readonly list: () => readonly Numbers[];
  /** what makes two examples of the group one: the numbers, sorted when their order does not matter */
  readonly key: (numbers: Numbers) => string;
  /** the keys, in this group, of the examples that are the same fact turned round (11 − 2 and 11 − 9); none when there are none */
  readonly mirrors?: (numbers: Numbers) => readonly string[];
  /** the three numbers an example holds, as a text that is the same for all the examples with them, in any group (9 + 2, 2 + 9 and 11 − 2) */
  readonly triple: (numbers: Numbers) => string;
  /** the first and the second number of an example as written: for a sum, the larger addend first */
  readonly operands: (numbers: Numbers) => readonly [number, number];
  /** the split an example carries (8 + 5 takes 5 into 2 and 3), or null */
  readonly split?: (numbers: Numbers) => Split | null;
};

/** the id of an example in the account: its group and its key */
export const factId = (group: string, key: string): string => `${group}:${key}`;

/** the id of a split in the account: the number and its two parts, the smaller first */
export const splitId = (split: Split): string => {
  const [a, b] = [...split.parts].sort((x, y) => x - y);
  return `${split.whole}=${a}+${b}`;
};

/** what the balance knows of an example of a group */
export function factOf(group: Group, numbers: Numbers): Fact {
  return {
    group: group.name,
    id: factId(group.name, group.key(numbers)),
    mirrors: (group.mirrors?.(numbers) ?? []).map((key) => factId(group.name, key)),
    triple: group.triple(numbers),
    operands: [...group.operands(numbers)] as [number, number],
    split: group.split?.(numbers) ?? null,
  };
}

/** two examples that may never stand in one lesson: the same example, an example and its turned round one, two with the same three numbers */
export function hardClash(a: Fact, b: Fact): boolean {
  return a.id === b.id || a.mirrors.includes(b.id) || b.mirrors.includes(a.id) || a.triple === b.triple;
}

/** two examples that should not stand in one lesson: the first numbers are the same, or the second numbers */
export function softClash(a: Fact, b: Fact): boolean {
  return a.operands[0] === b.operands[0] || a.operands[1] === b.operands[1];
}

/** a pool with no example left that the lesson may take */
export class ExhaustedError extends Error {
  constructor(kind: string) {
    super(`the generator of ${kind} has no example left that the lesson has not used`);
    this.name = "ExhaustedError";
  }
}

/** an example a lesson may take next, and whether it shares a first or a second number with one it has */
export type Candidate = { readonly task: Task; readonly clash: boolean };

/**
 * the examples a lesson may take next from the pool of a kind, given the examples it has, in the order of a weighted
 * draw: the first is the one a draw with these weights would give, the second the one it would give with the first
 * struck out, and so on. an example already given is out, and so is one that clashes hard with a given one. each
 * example has its own draw (`uniforms`, one number from 0 to 1 for each example of the pool, from the stream of the
 * seed) and `weight`; the order is that of the draws divided by the weights, the least first.
 */
export function candidates(pool: readonly Task[], given: readonly Task[], uniforms: readonly number[], weight: (fact: Fact) => number): Candidate[] {
  const used = new Set(given.map((task) => task.key));
  const facts = given.flatMap((task) => (task.fact ? [task.fact] : []));
  const out: { candidate: Candidate; order: number; index: number }[] = [];
  pool.forEach((task, index) => {
    if (used.has(task.key)) return;
    const fact = task.fact;
    if (fact && facts.some((other) => hardClash(fact, other))) return;
    const clash = fact !== undefined && facts.some((other) => softClash(fact, other));
    const u = Math.max(uniforms[index], Number.MIN_VALUE);
    out.push({ candidate: { task, clash }, order: -Math.log(u) / (fact ? weight(fact) : 1), index });
  });
  return out.sort((a, b) => a.order - b.order || a.index - b.index).map((item) => item.candidate);
}

/**
 * the example a generator gives when it is asked for one outright, from the pool of its kind and the examples given:
 * one that was not given and does not clash hard with one given, preferring one that shares no first or second
 * number with a given one, evenly at random. a lesson is not built from this but from `candidates`, which weighs
 */
export function choose(kind: string, pool: readonly Task[], given: readonly Task[], rng: Rng): Task {
  const used = new Set(given.map((task) => task.key));
  const free = pool.filter((task) => !used.has(task.key));
  if (!free.length) throw new ExhaustedError(kind);
  if (!free.some((task) => task.fact)) return rng.pick(free);
  const facts = given.flatMap((task) => (task.fact ? [task.fact] : []));
  const allowed = free.filter((task) => !task.fact || !facts.some((fact) => hardClash(task.fact!, fact)));
  if (!allowed.length) throw new ExhaustedError(kind);
  const apart = allowed.filter((task) => !task.fact || !facts.some((fact) => softClash(task.fact!, fact)));
  return rng.pick(apart.length ? apart : allowed);
}

/** the name of the example at `place` of the list of the examples of a kind, which a list of examples knows it by: the key, and `#n` after it when other examples of the kind have the same key (n counts those before it) */
export function listId(pool: readonly Task[], place: number): string {
  const key = pool[place].key;
  const same = pool.filter((task) => task.key === key);
  return same.length === 1 ? key : `${key}#${same.indexOf(pool[place])}`;
}

/** how many tasks of a list share a first or a second number with one before it */
export function softCount(tasks: readonly Task[]): number {
  return tasks.filter((task, i) => task.fact && tasks.slice(0, i).some((other) => other.fact && softClash(task.fact!, other.fact))).length;
}
