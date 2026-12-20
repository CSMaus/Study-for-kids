import type { Plan } from "@/castle/plan/plan";
import { keysOf, type Item } from "@/castle/plan/series";
import { sourceOf, type Source } from "@/castle/plan/source";
import { readTask, type Task } from "@/castle/plan/task";
import { CASTLE_TASKS, taskFor, type CastleTask } from "@/lessons/topics/castle";

/**
 * the one place where the castle touches the engine of the lessons (12-BUILD.md, section 5). a step that the plan puts a task to asks for it here: the file of the task is read, checked
 * by its schema, and handed to `present`, the one function that says whether a task of that kind can be shown. today none can: the showing of a task, the check of its answer and its
 * hints come with the pack of tasks, and until then `present` says there is no task of that kind yet, and the step shows its button. when the pack comes, `present` is what changes.
 */

/**
 * what a step is opened by: the button, or a task that is shown with the call that opens the step. a button that stands where the plan put a task whose file is missing or wrong says why in
 * `unread` (for the grown-up's view; the child sees the button and nothing else)
 */
export type Offer = { kind: "button"; unread?: readonly string[] } | { kind: "task"; task: Task } | { kind: "story"; task: CastleTask };

/**
 * what opens an item of the series. the plan may name a file of a task for it (`tasks` of plan.json: the way of 12-BUILD.md, which no page can show yet, so it is a button); when it
 * names none, the item is opened by the task the topic of the castle has for it (src/lessons/topics/castle/tasks.ts), a story with its answer written by hand, and by the button when
 * the topic has none
 */
export function offerOf(plan: Plan, item: Item, tasks: readonly CastleTask[] = CASTLE_TASKS): Offer {
  const source = sourceOf(plan, item);
  if (source.kind === "task") return offerFor(source);
  const story = taskFor(keysOf(item), tasks);
  return story ? { kind: "story", task: story } : { kind: "button" };
}

/** the files of tasks, by the name the plan gives them (the folder of the tasks is src/castle/plan/tasks/) */
const files = import.meta.glob<unknown>("../castle/plan/tasks/**/*.json", { eager: true, import: "default" });

/** the file of a task by its name, or nothing when there is none */
export function taskFile(name: string): unknown {
  return files[`../castle/plan/tasks/${name}`];
}

/** the task of a kind that can be shown, or null while no task of that kind can: no task of this kind yet */
export function present(task: Task): Offer | null {
  // no task of any kind can be shown yet
  void task;
  return null;
}

/**
 * what opens the step with this source: a button, or a task that `show` takes on; a task that cannot be shown yet is a button. a file of a task that is missing or wrong is a button too,
 * but it is not silent: the button carries what is wrong with the file in `unread`
 */
export function offerFor(source: Source, load: (name: string) => unknown = taskFile, show: (task: Task) => Offer | null = present): Offer {
  if (source.kind === "button") return { kind: "button" };
  const file = load(source.file);
  if (file === undefined) return { kind: "button", unread: [`${source.file}: there is no such file of tasks`] };
  const { task, problems } = readTask(file);
  if (!task) return { kind: "button", unread: problems.map((problem) => `${source.file}: ${problem}`) };
  return show(task) ?? { kind: "button" };
}
