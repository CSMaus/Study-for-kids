import { lineText } from "@/explain/texts";
import { LEVELS, entryText, exprText, parseAccount, splitId } from "@/lessons/engine";
import type { Account, LessonSpec, Split, StepSpec, Task } from "@/lessons/engine";
import { TOPICS } from "@/lessons/topics";
import { ACCOUNT_NAME } from "@/lib/lessons";
import { useStore } from "@/lib/store";

/**
 * the table of examples for the page of the grown-up: every example of every group the lessons have, how many times
 * this device has seen it, and the splits of numbers the examples carry. the groups are not listed here: they are
 * those of the generators of the lessons of the topics (`fromCandidates` with a `group`), read through the facts
 * their examples carry, so a group a topic describes is in the table as soon as the topic gives its kind a group.
 * no mark and no percent: a number of times, and the examples that have not come at all.
 */

/** the groups of the agreement (and division, of the camp's training), told by the way their examples are written; null for a group the page has no name for (it is shown by its own name) */
export type GroupKind = "pairs" | "add" | "sub" | "mult" | "div" | "addRound" | "addTens" | "addOne" | "addCarry" | "subRound" | "subTens" | "subOne" | "subBorrow" | "multMid" | "multHard" | "divHard" | "divRest" | "compare";

/**
 * the groups told by their names: those of the examples within 100 (src/lessons/topics/tens/groups.ts), written as those across ten are, and those of the whole table of
 * multiplication and division (23.12.2026), written as the table of before is, so the way of writing does not tell them
 */
const NAMED: Readonly<Record<string, GroupKind>> = {
  "mult-mid": "multMid",
  "mult-hard": "multHard",
  "div-hard": "divHard",
  "div-rest": "divRest",
  compare: "compare",
  "add-round": "addRound",
  "add-tens": "addTens",
  "add-one": "addOne",
  "add-carry": "addCarry",
  "sub-round": "subRound",
  "sub-tens": "subTens",
  "sub-one": "subOne",
  "sub-borrow": "subBorrow",
};

export type ExampleItem = { readonly id: string; readonly label: string };
export type ExampleGroup = { readonly name: string; readonly kind: GroupKind | null; readonly examples: readonly ExampleItem[] };
export type ExampleTable = { readonly groups: readonly ExampleGroup[]; readonly splits: readonly ExampleItem[] };

/** the first step of a task at the first level its kind has steps at */
function firstStep(spec: LessonSpec, kindName: string, task: Task): StepSpec | null {
  const steps = spec.kinds[kindName]?.steps;
  const level = LEVELS.find((l) => steps?.[l]?.length);
  const build = level ? steps?.[level]?.[0] : undefined;
  return build ? build(task) : null;
}

/** the example as it is written for a grown-up: the larger example the step is a part of, else the entry without its mark of the answer, else the entry whole, else the line of the texts */
function labelOf(spec: LessonSpec, step: StepSpec): string {
  if (step.example) return exprText(step.example);
  if (step.entry) return step.entry.result === "?" ? `${step.entry.left} ${step.entry.op} ${step.entry.right}` : entryText(step.entry);
  return lineText(spec.id, step.record.id, step.record.values);
}

function kindOf(step: StepSpec): GroupKind | null {
  if (step.example) return step.example.op === "+" ? "add" : step.example.op === "−" ? "sub" : null;
  const entry = step.entry;
  if (!entry) return null;
  if (entry.op === "+" && entry.right === "?" && entry.result === 10) return "pairs";
  return entry.op === "·" ? "mult" : entry.op === ":" ? "div" : null;
}

const splitLabel = (split: Split): string => {
  const [a, b] = [...split.parts].sort((x, y) => x - y);
  return `${split.whole} = ${a} + ${b}`;
};

/** the groups of the lessons given, with their examples in the order of the generators, and the splits the examples carry, each once */
export function exampleTable(specs: readonly LessonSpec[]): ExampleTable {
  const groups = new Map<string, { kind: GroupKind | null; examples: ExampleItem[] }>();
  const splits = new Map<string, { split: Split; label: string }>();
  for (const spec of specs) {
    for (const [kindName, kind] of Object.entries(spec.kinds)) {
      for (const task of kind.generator.list?.() ?? []) {
        const fact = task.fact;
        if (!fact) continue;
        const step = firstStep(spec, kindName, task);
        if (!step) continue;
        const group = groups.get(fact.group) ?? { kind: NAMED[fact.group] ?? kindOf(step), examples: [] };
        groups.set(fact.group, group);
        if (!group.examples.some((example) => example.id === fact.id)) group.examples.push({ id: fact.id, label: labelOf(spec, step) });
        if (fact.split && !splits.has(splitId(fact.split))) splits.set(splitId(fact.split), { split: fact.split, label: splitLabel(fact.split) });
      }
    }
  }
  const ordered = [...splits.entries()].sort(([, x], [, y]) => x.split.whole - y.split.whole || Math.min(...x.split.parts) - Math.min(...y.split.parts));
  return {
    groups: [...groups.entries()].map(([name, group]) => ({ name, kind: group.kind, examples: group.examples })),
    splits: ordered.map(([id, item]) => ({ id, label: item.label })),
  };
}

/** the table of the lessons of the topics of the app */
export const registryTable = (): ExampleTable => exampleTable(Object.values(TOPICS).map((topic) => topic.lesson));

/** how many times this device has seen an example or a split, by its id in the account */
export const seenOf = (account: Account, id: string, split = false): number => (split ? account.splits[id]?.seen : account.facts[id]?.seen) ?? 0;

/** the account of examples of this device as the store holds it, and the page that reads it is told when it changes */
export function useAccount(): Account {
  return parseAccount(useStore((s) => s.progress[ACCOUNT_NAME]));
}
