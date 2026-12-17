import { ExhaustedError, choose, factOf } from "./groups";
import type { Group } from "./groups";
import type { Bound, Generator, Numbers, Task } from "./types";

export { ExhaustedError };

/**
 * a generator made from the list of every example a kind of task may have. the list is the bounds written out: a
 * number outside them is not in it, and a repeat cannot come, because an example already given, or one with the
 * same key (the same numbers swapped, when `key` sorts them), is taken off before one is picked.
 *
 * with a `group` the examples are those of the group, each carrying its fact, and the kind takes part in the
 * balance of the lessons: it is chosen by weight, and never gives two examples that are the same fact turned round.
 */
export function fromCandidates(spec: {
  kind: string;
  bounds: readonly Bound[];
  /** every example in the bounds, each as named numbers; called once. with a group, the list of the group */
  candidates?: () => readonly Numbers[];
  /** what makes two examples the same: the numbers, sorted when their order does not matter. with a group, the key of the group */
  key?: (numbers: Numbers) => string;
  /** the group the examples belong to */
  group?: Group;
}): Generator {
  const candidates = spec.candidates ?? spec.group?.list;
  const keyOf = spec.key ?? spec.group?.key;
  if (!candidates || !keyOf) throw new Error(`${spec.kind}: a generator needs its examples and their key, or a group`);
  let all: readonly Task[] | null = null;
  const list = (): readonly Task[] =>
    (all ??= candidates().map((numbers) => ({
      kind: spec.kind,
      numbers,
      key: `${spec.kind}:${keyOf(numbers)}`,
      ...(spec.group ? { fact: factOf(spec.group, numbers) } : {}),
    })));
  return {
    kind: spec.kind,
    bounds: spec.bounds,
    list,
    make: (rng, given) => choose(spec.kind, list(), given, rng),
  };
}

/** how many different examples a generator made by `fromCandidates` can give, counting those with one key once */
export function capacity(generator: Generator): number {
  if (generator.list) return new Set(generator.list().map((task) => task.key)).size;
  const keys = new Set<string>();
  const given: Task[] = [];
  const rng = { next: () => 0, int: (min: number) => min, pick: <T>(items: readonly T[]) => items[0] };
  for (;;) {
    let task: Task;
    try {
      task = generator.make(rng, given);
    } catch (error) {
      if (error instanceof ExhaustedError) return keys.size;
      throw error;
    }
    if (keys.has(task.key)) return keys.size;
    keys.add(task.key);
    given.push(task);
  }
}
