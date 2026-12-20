import { describe, expect, it, vi } from "vitest";
import { STAGE_IDS } from "@/castle/ids";
import { PLAN, TASK_KEYS, readPlan, type Plan } from "@/castle/plan/plan";
import { BUILDING, CASTLE_TASKS, PLACES } from "@/lessons/topics/castle";
import plan from "@/castle/plan/plan.json";
import towersBack from "@/castle/plan/samples/towers-back.json";
import { seriesOf } from "@/castle/plan/series";
import { sourceOf } from "@/castle/plan/source";
import { readTask } from "@/castle/plan/task";
import { offerFor, offerOf, present, taskFile, type Offer } from "./castleTasks";

/**
 * the question of the task `B1`: the owner has decided that the tests have 14 tasks and wants the fifth stage opened by a task from a file. what does the owner change? the one number
 * `steps` and one line of `tasks` in the plan: the plan is read, the step with the task goes through the one function of the engine's side, and every other step through the button.
 */
describe("The place for tasks", () => {
  const read = readPlan({ ...plan, steps: 14, tasks: { "towers-back": "castle/towers-back.json" } });
  const planned = read.plan as Plan;
  const files: Record<string, unknown> = { "castle/towers-back.json": towersBack };

  it("reads a plan with 14 steps and one task", () => {
    expect(read.problems).toEqual([]);
    expect(planned.steps).toBe(14);
    expect(planned.tasks).toEqual({ "towers-back": "castle/towers-back.json" });
    expect(seriesOf(planned)).toHaveLength(14 + 19);
  });

  it("sends the step that has a task through the one function, and all the others by the button", () => {
    const shown = vi.fn((): Offer | null => null);
    const offers = seriesOf(planned).map((item) => offerFor(sourceOf(planned, item), (name) => files[name], shown));
    expect(shown).toHaveBeenCalledTimes(1);
    expect(shown).toHaveBeenCalledWith(readTask(towersBack).task);
    // today no task can be shown, so every step is a button; and the plan with no task asks the function for nothing
    expect(offers.every((o) => o.kind === "button")).toBe(true);
    const none = vi.fn();
    seriesOf(PLAN, 14).forEach((item) => offerFor(sourceOf(PLAN, item), () => undefined, none));
    expect(none).not.toHaveBeenCalled();
  });

  it("shows the task for the step that has it when the function says it can, and for no other", () => {
    const task = readTask(towersBack).task;
    if (!task) throw new Error("the sample is no task");
    const offers = seriesOf(planned).map((item) => offerFor(sourceOf(planned, item), (name) => files[name], (t) => ({ kind: "task", task: t })));
    expect(offers.filter((o) => o.kind === "task")).toEqual([{ kind: "task", task }]);
    expect(offers.filter((o) => o.kind === "button")).toHaveLength(seriesOf(planned).length - 1);
  });

  it("is a button when the file of the task is missing or wrong, and says in `unread` what is wrong, for the view of the owner", () => {
    const shown = vi.fn();
    const source = { kind: "task", key: "towers-back", file: "castle/none.json" } as const;
    const missing = offerFor(source, () => undefined, shown);
    expect(missing).toMatchObject({ kind: "button" });
    expect(missing.kind === "button" ? missing.unread : []).toEqual(["castle/none.json: there is no such file of tasks"]);
    const wrong = offerFor(source, () => ({ id: "x" }), shown);
    expect(wrong).toMatchObject({ kind: "button" });
    expect(wrong.kind === "button" ? (wrong.unread ?? []).length : 0).toBeGreaterThan(0);
    expect(wrong.kind === "button" ? (wrong.unread ?? []).every((line) => line.startsWith("castle/none.json: ")) : false).toBe(true);
    expect(shown).not.toHaveBeenCalled();
    expect(taskFile("castle/none.json")).toBeUndefined();
  });

  it("says nothing of a file that is read, and nothing for a step with no task, even when the task cannot be shown yet", () => {
    expect(offerFor({ kind: "button" })).toEqual({ kind: "button" });
    expect(offerFor({ kind: "task", key: "towers-back", file: "castle/towers-back.json" }, () => towersBack)).toEqual({ kind: "button" });
  });

  it("gives a step the story the topic of the castle has for it, when the plan names no file for the step, and the button to a step with no story", () => {
    const items = seriesOf(PLAN);
    const offers = items.map((item) => offerOf(PLAN, item));
    // every stage, annex, sealed door and chest has a story; what is found in a chest is opened by the button
    expect(offers.filter((o) => o.kind === "story")).toHaveLength(CASTLE_TASKS.length);
    expect(items.filter((_, i) => offers[i].kind === "button").every((item) => item.kind === "finds")).toBe(true);
    expect(offerOf(PLAN, items[0])).toEqual({ kind: "story", task: CASTLE_TASKS[0] });
    // with no stories every step is a button, and a file the plan names comes before a story
    expect(items.every((item) => offerOf(PLAN, item, []).kind === "button")).toBe(true);
    const moat = seriesOf(planned).find((item) => item.kind === "step" && item.stages.includes("towers-back"));
    expect(moat && offerOf(planned, moat).kind).toBe("button");
  });

  it("has the places of the topic's tasks named as the castle names them: every place is a key the plan may put a task to", () => {
    expect(PLACES.filter((place) => !TASK_KEYS.includes(place))).toEqual([]);
    expect(TASK_KEYS.filter((key) => !PLACES.includes(key)).every((key) => key.startsWith("finds:") || key.startsWith("door:"))).toBe(true);
    expect([...BUILDING]).toEqual([...STAGE_IDS]);
  });

  it("says that no task of any kind can be shown yet", () => {
    const task = readTask(towersBack).task;
    if (!task) throw new Error("the sample is no task");
    expect(present(task)).toBeNull();
    expect(offerFor({ kind: "task", key: "towers-back", file: "castle/towers-back.json" }, () => towersBack)).toEqual({ kind: "button" });
  });
});
