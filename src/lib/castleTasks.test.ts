import { describe, expect, it, vi } from "vitest";
import { STAGE_IDS } from "@/castle/ids";
import { PLAN, TASK_KEYS, readPlan, type Plan } from "@/castle/plan/plan";
import { BUILDING, CASTLE_TASKS, PLACES, type CastleTask } from "@/lessons/topics/castle";
import plan from "@/castle/plan/plan.json";
import towersBack from "@/castle/plan/samples/towers-back.json";
import { seriesOf } from "@/castle/plan/series";
import { sourceOf } from "@/castle/plan/source";
import { readTask } from "@/castle/plan/task";
import { offerFor, offerOf, present, storyChoices, taskFile, type Offer } from "./castleTasks";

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

/** the seeds the answers of every story are tried on */
const SEEDS = Array.from({ length: 300 }, (_, i) => i * 7919 + 1);

describe("The answers of a story of the castle", () => {
  it("are four different whole numbers with the right one among them, for every story on every seed", () => {
    for (const task of CASTLE_TASKS) {
      for (const seed of SEEDS) {
        const choices = storyChoices(task, seed);
        expect(choices, task.key).toHaveLength(4);
        expect(new Set(choices).size, task.key).toBe(4);
        expect(choices, task.key).toContain(task.answer);
        expect(choices.every((n) => Number.isSafeInteger(n) && n > 0), task.key).toBe(true);
      }
    }
  });

  it("have no wrong answer that is struck out at a glance: no number of the story, no 1, none far from the answer", () => {
    for (const task of CASTLE_TASKS) {
      const wrong = storyChoices(task, 1).filter((n) => n !== task.answer);
      expect(wrong, task.key).toHaveLength(3);
      for (const n of wrong) {
        expect([task.numbers.a, task.numbers.b, 1], `${task.key}: ${n}`).not.toContain(n);
        // the figures of the answer turned (14 as 41) are the one slip that may stand far from it
        const turned = Number(String(task.answer).split("").reverse().join(""));
        if (n !== turned) expect(Math.abs(n - task.answer), `${task.key}: ${n}`).toBeLessThanOrEqual(Math.max(10, task.answer));
      }
    }
  });

  it("are the same wrong answers on every seed, only in another order, and the right one stands at every place", () => {
    for (const task of CASTLE_TASKS) {
      const first = [...storyChoices(task, 1)].sort((x, y) => x - y);
      const places = new Set<number>();
      for (const seed of SEEDS) {
        const choices = storyChoices(task, seed);
        expect([...choices].sort((x, y) => x - y), task.key).toEqual(first);
        places.add(choices.indexOf(task.answer));
      }
      expect(places.size, task.key).toBe(4);
    }
  });

  it("are the slips a child makes: a ten lost or counted twice, one too many, the sum of the factors for their product", () => {
    const sorted = (task: CastleTask) => [...storyChoices(task, 1)].sort((x, y) => x - y);
    // 8 + 7: the units added the other way (11), one counted too many, the ten counted twice (25)
    expect(sorted({ key: "moat", method: "add", numbers: { a: 8, b: 7 }, answer: 15 })).toEqual([11, 14, 15, 25]);
    // 4 · 6: a row too many (30), the sum of the factors (10), a row too few (20)
    expect(sorted({ key: "walls", method: "mul", numbers: { a: 4, b: 6 }, answer: 24 })).toEqual([10, 20, 24, 30]);
  });

  it("give a story with an answer of its own the slips of its numbers, the answer of one action of two", () => {
    const task: CastleTask = { key: "moat", method: "add", numbers: { a: 8, b: 7 }, answer: 20, own: true };
    const choices = storyChoices(task, 5);
    expect(choices).toHaveLength(4);
    expect(choices).toContain(20);
    expect(choices.some((n) => n === 8 || n === 7 || n === 1)).toBe(false);
  });
});
