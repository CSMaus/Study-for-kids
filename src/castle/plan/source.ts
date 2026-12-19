import { keysOf, type Item } from "./series";
import type { Plan } from "./plan";

/**
 * what opens a step (12-BUILD.md, section 5): the source of the step. a step asks its source one thing, whether it is open. the source is a button when the plan puts no task to the
 * step, and a task when it does (a step of several stages has the task of the first of its stages that has one). the step does not know which, and the code that builds does not either.
 */

export type Source = { kind: "button" } | { kind: "task"; key: string; file: string };

/** the source of an item by the plan */
export function sourceOf(plan: Plan, item: Item): Source {
  for (const key of keysOf(item)) {
    const file = plan.tasks[key];
    if (file !== undefined) return { kind: "task", key, file };
  }
  return { kind: "button" };
}
