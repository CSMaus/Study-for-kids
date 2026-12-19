import { describe, expect, it } from "vitest";
import { ANNEX_IDS, CHEST_ROOMS, DOOR_IDS, LINKS, STAGE_IDS, type StageId } from "../ids";
import { DEFAULT_PLAN, PLAN, PLAN_BROKEN, PLAN_PROBLEMS, STEPS, groupsOf, leastStepsOf, loadPlan, readPlan, stepsOf, taskKey, type Plan } from "./plan";
import { REVEALS, apply, back, cursorOf, emptyState, isDone, isTouched, keysOf, next, revert, seriesOf, touchedOf } from "./series";
import { sourceOf } from "./source";
import { readTask } from "./task";
import { castleSearch } from "./search";
import { memoryStore } from "./store";
import plan from "./plan.json";
import towersBack from "./samples/towers-back.json";
import chestLibrary from "./samples/chest-library.json";

const COUNTS = Array.from({ length: STEPS.most - STEPS.least + 1 }, (_, i) => STEPS.least + i);

describe("The plan of the building", () => {
  it("is read from plan.json with nothing wrong, and has the most steps", () => {
    expect(PLAN_PROBLEMS).toEqual([]);
    expect(PLAN.steps).toBe(STEPS.most);
    expect(PLAN.stages).toEqual(STAGE_IDS);
    expect(PLAN.tasks).toEqual({});
  });

  it("is the default plan of twenty steps, with the problem told, when the file is no plan: nothing throws and PLAN_BROKEN is false for the file of the app", () => {
    expect(PLAN_BROKEN).toBe(false);
    for (const wrong of [null, undefined, 7, "plan", [], {}, { ...plan, stages: ["moat"] }, { ...plan, merge: [["moat", "dragon"]] }, { ...plan, tasks: { moat: 3 } }]) {
      const loaded = loadPlan(wrong);
      expect(loaded.broken).toBe(true);
      expect(loaded.plan).toBe(DEFAULT_PLAN);
      expect(loaded.problems.length).toBeGreaterThan(0);
    }
    expect(DEFAULT_PLAN.steps).toBe(STEPS.most);
    expect(stepsOf(DEFAULT_PLAN)).toHaveLength(STEPS.most);
    expect(seriesOf(DEFAULT_PLAN)).toHaveLength(STEPS.most + REVEALS.length);
    expect(leastStepsOf(DEFAULT_PLAN)).toBe(STEPS.most);
    expect(leastStepsOf(PLAN)).toBe(STEPS.least);
  });

  it("is read with the most steps and the problem told when the number of steps is outside 10 to 20: that is not a broken plan", () => {
    for (const steps of [9, 21, 0, -1, 14.5, "14", null]) {
      const loaded = loadPlan({ ...plan, steps });
      expect(loaded.broken).toBe(false);
      expect(loaded.plan.steps).toBe(STEPS.most);
      expect(loaded.problems).toHaveLength(1);
    }
  });

  it.each(COUNTS)("has exactly %i steps when it is told so, each stage in one step, the order of the stages kept, and the dragon last on its own", (steps) => {
    const list = stepsOf(PLAN, steps);
    expect(list).toHaveLength(steps);
    expect(list.map((s) => s.n)).toEqual(list.map((_, i) => i + 1));
    expect(list.flatMap((s) => s.stages)).toEqual(STAGE_IDS);
    for (const stage of STAGE_IDS) expect(list.filter((s) => s.stages.includes(stage))).toHaveLength(1);
    expect(list[list.length - 1].stages).toEqual(["dragon"]);
    // after the last step everything is built
    expect(new Set(list.flatMap((s) => s.stages)).size).toBe(STAGE_IDS.length);
  });

  it("joins the steps as the table of the task says, at the least number of steps and at the ones in between", () => {
    const names = (steps: number) => stepsOf(PLAN, steps).map((s) => s.stages.join("+"));
    expect(names(20)).toEqual([...STAGE_IDS]);
    expect(names(19)).toContain("towers-front+towers-back");
    expect(names(18)).toContain("tower-bedroom+tower-music");
    expect(names(17)).toContain("kitchen+library");
    expect(names(16)).toContain("hall-walls+hall-roof");
    expect(names(15)).toContain("dragon-shaft+dragon-top");
    expect(names(14)).toContain("wall-front+walls");
    expect(names(13)).toContain("gates+lights");
    expect(names(12)).toContain("vestibule+tower-bedroom+tower-music");
    expect(names(11)).toContain("yard+gates+lights");
    expect(names(10)).toEqual(["moat", "wall-front+walls", "towers-front+towers-back", "gate-towers", "hall-walls+hall-roof", "vestibule+tower-bedroom+tower-music", "passages+kitchen+library", "dragon-shaft+dragon-top", "yard+gates+lights", "dragon"]);
  });

  it("says in words why a number of steps outside 10 to 20 is turned down, and takes 20", () => {
    for (const bad of [9, 21, 0, -3, 14.5, "14", null, undefined]) {
      const read = readPlan({ ...plan, steps: bad });
      expect(read.plan?.steps, String(bad)).toBe(STEPS.most);
      expect(read.problems[0], String(bad)).toMatch(/outside 10 to 20; 20 is taken/);
    }
    for (const good of COUNTS) expect(readPlan({ ...plan, steps: good }).problems).toEqual([]);
  });

  it("is no plan when its stages or its pairs or its tasks are wrong", () => {
    expect(readPlan(null).plan).toBeNull();
    expect(readPlan({ ...plan, stages: [...STAGE_IDS].reverse() }).plan).toBeNull();
    expect(readPlan({ ...plan, merge: [["moat", "walls"]] }).problems.join()).toMatch(/side by side/);
    expect(readPlan({ ...plan, merge: [["yard", "dragon"]] }).problems.join()).toMatch(/dragon/);
    expect(readPlan({ ...plan, merge: plan.merge.slice(0, 5) }).plan).toBeNull();
    expect(readPlan({ ...plan, tasks: { nothing: "a.json" } }).plan).toBeNull();
    expect(readPlan({ ...plan, tasks: { moat: "a.txt" } }).plan).toBeNull();
    expect(readPlan({ ...plan, tasks: { moat: "castle/moat.json", "chest:library": "castle/chest-library.json" } }).plan).not.toBeNull();
  });

  it("joins a pair of steps that are not side by side to nothing", () => {
    expect(() => groupsOf(STAGE_IDS, [["moat", "walls"]], 1)).toThrow(/side by side/);
  });
});

describe("The series of the view", () => {
  it.each(COUNTS)("has %i steps and then nineteen openings", (steps) => {
    const items = seriesOf(PLAN, steps);
    expect(items).toHaveLength(steps + 19);
    expect(items.filter((i) => i.kind === "step")).toHaveLength(steps);
  });

  it("has the nineteen openings in the order of the task: three annexes, two doors, seven chests each with its finds", () => {
    expect(REVEALS).toHaveLength(19);
    expect(REVEALS.slice(0, 5).map((i) => (i.kind === "annex" ? `annex:${i.id}:${i.door ?? "-"}` : i.kind === "door" ? `door:${i.id}` : "other"))).toEqual([
      "annex:gardens:-",
      "annex:greenhouse:hall-west",
      "annex:tower:hall-east",
      "door:niche-west",
      "door:niche-east",
    ]);
    expect(REVEALS.slice(5).map((i) => `${i.kind}:${i.kind === "chest" || i.kind === "finds" ? i.room : ""}`)).toEqual(CHEST_ROOMS.flatMap((room) => [`chest:${room}`, `finds:${room}`]));
    expect(CHEST_ROOMS).toEqual(["throne", "bedroom", "music", "library", "kitchen", "greenhouse", "tower"]);
  });

  it.each([10, 14, 20])("goes through at %i steps by next to the end, each item changing the state by what it names, and back to the site", (steps) => {
    const items = seriesOf(PLAN, steps);
    const states = [emptyState()];
    for (let i = 0; i < items.length; i++) {
      const before = states[i];
      const done = next(items, before);
      expect(done.item, `item ${i}`).toBe(items[i]);
      expect(done.state, `item ${i}`).not.toEqual(before);
      expect(isDone(done.state, items[i])).toBe(true);
      expect(cursorOf(items, done.state)).toBe(i + 1);
      expect(touchedOf(items, done.state)).toBe(i);
      states.push(done.state);
    }
    const end = states[states.length - 1];
    expect(end.built).toEqual(STAGE_IDS);
    expect(end.annexes).toEqual(ANNEX_IDS);
    expect(end.chests).toEqual(CHEST_ROOMS);
    expect(end.finds).toEqual(CHEST_ROOMS);
    expect(end.dragonAt).toBe("nest");
    expect(end.unsealed.slice().sort()).toEqual(DOOR_IDS.filter((d) => LINKS[d].sealed).sort());
    // nothing is left to do, and "next" at the end does nothing
    expect(next(items, end)).toEqual({ state: end, item: null });
    // back, step by step, gives each state it had on the way up, as far as the site
    let state = end;
    for (let i = items.length - 1; i >= 0; i--) {
      const undone = back(items, state);
      expect(undone.item, `back ${i}`).toBe(items[i]);
      expect(undone.state, `back ${i}`).toEqual(states[i]);
      state = undone.state;
    }
    expect(state).toEqual(emptyState());
    expect(back(items, state)).toEqual({ state, item: null });
  });

  it("takes an item back to the state it came from, whatever it was", () => {
    const items = seriesOf(PLAN, 14);
    let state = emptyState();
    for (const item of items) {
      const after = apply(state, item);
      expect(revert(after, item)).toEqual(state);
      expect(isTouched(after, item)).toBe(true);
      expect(isTouched(state, item)).toBe(false);
      state = after;
    }
  });

  it("keeps what is built built when the number of steps is changed, and goes on from the first step that has a stage not built", () => {
    // five steps of twenty are done
    let state = emptyState();
    const twenty = seriesOf(PLAN, 20);
    for (let i = 0; i < 5; i++) state = next(twenty, state).state;
    expect(state.built).toEqual(["moat", "wall-front", "walls", "towers-front", "towers-back"]);
    // at fourteen steps the wall and the towers are each one step: the first three steps are done and the fourth (the gate towers) is next
    const fourteen = seriesOf(PLAN, 14);
    expect(cursorOf(fourteen, state)).toBe(3);
    expect(next(fourteen, state).item).toEqual({ kind: "step", n: 4, stages: ["gate-towers"] });
    // at ten steps the same: moat, wall, towers; the gate towers are the fourth
    const ten = seriesOf(PLAN, 10);
    expect(cursorOf(ten, state)).toBe(3);
    // a step that is half built is the next one, and is built to its end
    const half = { ...emptyState(), built: ["moat", "wall-front"] as StageId[] };
    expect(cursorOf(fourteen, half)).toBe(1);
    expect(isTouched(half, fourteen[1])).toBe(true);
    expect(isDone(half, fourteen[1])).toBe(false);
    expect(next(fourteen, half).state.built).toEqual(["moat", "wall-front", "walls"]);
    // "back" takes the half-built step back whole
    expect(back(fourteen, half).state.built).toEqual(["moat"]);
    // the other way: a state of fourteen steps seen at twenty has the stages done, the rest to do
    expect(cursorOf(twenty, { ...emptyState(), built: ["moat", "wall-front", "walls"] })).toBe(3);
  });

  it("brings the dragon with its stage and takes it away with it", () => {
    const items = seriesOf(PLAN, 20);
    const dragon = items[19];
    expect(dragon).toEqual({ kind: "step", n: 20, stages: ["dragon"] });
    const state = apply(emptyState(), dragon);
    expect(state.dragonAt).toBe("nest");
    expect(revert({ ...state, dragonAt: "meadow" }, dragon).dragonAt).toBe("away");
    // a dragon that is on the meadow stays there when its stage is done again
    expect(apply({ ...emptyState(), dragonAt: "meadow" }, dragon).dragonAt).toBe("meadow");
  });

  it("names the keys by which a task is put to an item", () => {
    const items = seriesOf(PLAN, 14);
    expect(keysOf(items[1])).toEqual(["wall-front", "walls"]);
    expect(keysOf(REVEALS[1])).toEqual([taskKey.annex("greenhouse")]);
    expect(keysOf(REVEALS[3])).toEqual(["door:niche-west"]);
    expect(keysOf(REVEALS[11])).toEqual(["chest:library"]);
    expect(keysOf(REVEALS[12])).toEqual(["finds:library"]);
  });
});

describe("What opens a step", () => {
  const withTask: Plan = { ...PLAN, steps: 14, tasks: { "towers-back": "castle/towers-back.json", "chest:library": "castle/chest-library.json" } };

  it("is a button for every step when the plan has no task, and a task for the step that has one in the plan", () => {
    const items = seriesOf(PLAN, 14);
    expect(items.map((i) => sourceOf(PLAN, i).kind)).toEqual(items.map(() => "button"));
    const sources = seriesOf(withTask, 14).map((i) => sourceOf(withTask, i));
    // the towers are one step at fourteen steps: the step of the back towers; and the chest of the library
    expect(sources.filter((s) => s.kind === "task")).toEqual([
      { kind: "task", key: "towers-back", file: "castle/towers-back.json" },
      { kind: "task", key: "chest:library", file: "castle/chest-library.json" },
    ]);
  });

  it("reads a plan with 14 steps and one task, and changes no code to do it: the number is one number and the task is one line", () => {
    expect(readPlan({ ...plan, steps: 14, tasks: { "towers-back": "castle/towers-back.json" } })).toEqual({
      plan: { ...PLAN, steps: 14, tasks: { "towers-back": "castle/towers-back.json" } },
      problems: [],
    });
  });
});

describe("The file of a task", () => {
  it("is the schema of the task: the two samples are read", () => {
    expect(readTask(towersBack)).toEqual({ task: towersBack, problems: [] });
    expect(readTask(chestLibrary).task?.generator).toBe("multiplication");
    expect(readTask(chestLibrary).task?.numbers).toBeUndefined();
  });

  it("is turned down with the reason when its parts are wrong", () => {
    const wrong = (patch: Record<string, unknown>) => readTask({ ...towersBack, ...patch });
    expect(wrong({ id: "" }).problems.join()).toMatch(/no id/);
    expect(wrong({ story: [] }).problems.join()).toMatch(/story/);
    expect(wrong({ asks: 4 }).problems.join()).toMatch(/asks/);
    expect(wrong({ hint: "x" }).problems.join()).toMatch(/hints/);
    expect(wrong({ method: "pow" }).problems.join()).toMatch(/method/);
    expect(wrong({ answer: "15" }).problems.join()).toMatch(/answer/);
    expect(wrong({ numbers: { a: 7 } }).problems.join()).toMatch(/numbers/);
    expect(wrong({ generator: "multiplication" }).problems.join()).toMatch(/both/);
    expect(readTask([]).task).toBeNull();
    expect(readTask(undefined).task).toBeNull();
  });
});

describe("The address of the page", () => {
  it("keeps what it knows and drops the rest", () => {
    expect(castleSearch({})).toEqual({});
    expect(castleSearch({ steps: "14", at: "7", view: "1", night: true, still: "true", dragon: "meadow" })).toEqual({ steps: 14, at: 7, view: true, night: true, still: true, dragon: "meadow" });
    expect(castleSearch({ steps: 9 })).toEqual({});
    expect(castleSearch({ steps: 21, at: -1, dragon: "gone", view: "no" })).toEqual({});
    expect(castleSearch({ steps: "abc", at: "" })).toEqual({});
  });
});

describe("The state kept in memory", () => {
  it("is read, written and heard, and a listener that is stopped hears no more", () => {
    const store = memoryStore(emptyState());
    const heard: number[] = [];
    const stop = store.subscribe(() => heard.push(store.get().built.length));
    store.set({ ...emptyState(), built: ["moat"] });
    store.set(store.get());
    expect(store.get().built).toEqual(["moat"]);
    stop();
    store.set(emptyState());
    expect(heard).toEqual([1]);
  });
});
