import { describe, expect, it } from "vitest";
import {
  LessonError,
  PROGRESS_VERSION,
  askHint,
  buildLesson,
  builtHouses,
  capacity,
  emptyProgress,
  forget,
  isDone,
  keep,
  makeRng,
  mixSeed,
  next,
  occasionKey,
  parseAnswer,
  parseProgress,
  resume,
  specProblems,
  start,
  submit,
  summaryOf,
  viewOf,
} from "@/lessons/engine";
import type { LessonSpec, Run, StepView } from "@/lessons/engine";
import { fillLine } from "@/lessons/engine";
import { trialHouse, trialKinds, trialLesson } from "./lesson";
import { trialLessonTexts } from "./texts";

const SEEDS = 1000;
const seeds = Array.from({ length: SEEDS }, (_, i) => i * 7919 + 3);
const ru = trialLessonTexts.ru;
const say = (ref: { id: string; values?: Record<string, number> }) => fillLine(ru[ref.id], ref.values);

/** the lesson at a seed, with a run that has got right the first `n` steps and stands at the next one, asking */
function standingAt(spec: LessonSpec, seed: number, n: number) {
  const lesson = buildLesson(spec, seed);
  let run = start(lesson);
  for (let i = 0; i < n; i++) run = next(lesson, submit(lesson, run, String(lesson.steps[i].answer)));
  return { lesson, run };
}

describe("The seeded source of numbers", () => {
  it("gives the same stream for the same seed and a different one for another", () => {
    const a = makeRng(mixSeed(5, 0));
    const b = makeRng(mixSeed(5, 0));
    const c = makeRng(mixSeed(5, 1));
    const first = Array.from({ length: 8 }, () => a.next());
    expect(Array.from({ length: 8 }, () => b.next())).toEqual(first);
    expect(Array.from({ length: 8 }, () => c.next())).not.toEqual(first);
  });

  it("stays in 0 to 1, and an int stays between its ends and reaches both, over 1000 seeds", () => {
    const seen = new Set<number>();
    for (const seed of seeds) {
      const rng = makeRng(mixSeed(seed, 0));
      const x = rng.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      const n = rng.int(3, 8);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(8);
      seen.add(n);
    }
    expect([...seen].sort()).toEqual([3, 4, 5, 6, 7, 8]);
  });

  it("takes seeds beyond 32 bits apart: two seeds that differ only high do not give one lesson", () => {
    expect(mixSeed(1, 0)).not.toBe(mixSeed(1 + 2 ** 32, 0));
  });
});

describe("The description of a lesson, held to the rules of the engine", () => {
  it("builds the trial lesson: five tasks, seven steps, the levels in order", () => {
    const lesson = buildLesson(trialLesson, 1);
    expect(lesson.tasks).toHaveLength(5);
    expect(lesson.steps).toHaveLength(7);
    expect(lesson.steps.map((s) => s.level)).toEqual(["visible", "visible", "visible", "covered", "covered", "covered", "numbers"]);
    expect(lesson.steps.map((s) => s.index)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("refuses a lesson without all three levels, or with them out of order, and says which", () => {
    const without: LessonSpec = { ...trialLesson, plan: trialLesson.plan.filter((entry) => entry.level !== "covered") };
    expect(specProblems(without).join(" ")).toContain("no step at the level covered");
    expect(() => buildLesson(without, 1)).toThrow(LessonError);
    const swapped: LessonSpec = { ...trialLesson, plan: [...trialLesson.plan].reverse() };
    expect(specProblems(swapped).join(" ")).toContain("the levels must go visible, covered, numbers");
    expect(() => buildLesson(swapped, 1)).toThrow(LessonError);
    expect(specProblems(trialLesson)).toEqual([]);
  });

  it("refuses a plan that names a kind or a level the topic has no steps for, an empty plan, and a house part with no name", () => {
    expect(specProblems({ ...trialLesson, plan: [{ kind: "nothing", level: "visible" }] }).join(" ")).toContain("does not have");
    const noSteps: LessonSpec = { ...trialLesson, kinds: { ...trialKinds, plusone: { ...trialKinds.plusone, steps: { visible: trialKinds.plusone.steps.visible } } } };
    expect(specProblems(noSteps).join(" ")).toContain("has no steps there");
    expect(specProblems({ ...trialLesson, plan: [] }).join(" ")).toContain("no tasks");
    expect(specProblems({ ...trialHouse, plan: [{ kind: "plusone", level: "visible" }] }).join(" ")).toContain("names no part");
  });

  it("builds a house without the three levels, each task with the name of its part", () => {
    const house = buildLesson(trialHouse, 4);
    expect(house.steps.map((s) => s.part?.id)).toEqual(["part.floor", "part.wall", "part.wall", "part.roof"]);
    expect(house.tasks).toHaveLength(3);
  });

  it("refuses what is not a seed", () => {
    for (const bad of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 60]) expect(() => buildLesson(trialLesson, bad)).toThrow(LessonError);
  });

  it("refuses a step that asks for a number the task does not have", () => {
    const broken: LessonSpec = {
      ...trialLesson,
      kinds: { ...trialKinds, plusone: { ...trialKinds.plusone, steps: { ...trialKinds.plusone.steps, visible: [(task) => ({ ...trialKinds.plusone.steps.visible![0](task), asks: "zz" })] } } },
    };
    expect(() => buildLesson(broken, 1)).toThrow(/asks for zz/);
  });

  it("refuses a generator that gives an example twice", () => {
    // a generator with only `make`: one with a list is chosen from its list, so the stuck one has none
    const { kind, bounds, make } = trialKinds.plusone.generator;
    const stuck = { kind, bounds, make: () => make(makeRng(1), []) };
    const broken: LessonSpec = { ...trialLesson, kinds: { ...trialKinds, plusone: { ...trialKinds.plusone, generator: stuck } } };
    expect(() => buildLesson(broken, 1)).toThrow(/came twice/);
  });
});

describe("The generators of a lesson", () => {
  it("keep every number in its bounds, over 1000 seeds", () => {
    for (const seed of seeds) {
      for (const task of buildLesson(trialLesson, seed).tasks) {
        for (const [name, value] of Object.entries(task.numbers)) {
          const bound = trialKinds[task.kind as keyof typeof trialKinds].generator.bounds.find((b) => b.name === name)!;
          expect(value, `${task.kind} ${name}`).toBeGreaterThanOrEqual(bound.min);
          expect(value, `${task.kind} ${name}`).toBeLessThanOrEqual(bound.max);
        }
      }
    }
  });

  it("give no example twice in a lesson, numbers swapped included, over 1000 seeds", () => {
    for (const seed of seeds) {
      const { tasks } = buildLesson(trialLesson, seed);
      const keys = tasks.map((t) => t.key);
      expect(new Set(keys).size, `seed ${seed}`).toBe(keys.length);
      for (const kind of ["join"]) {
        const sets = tasks.filter((t) => t.kind === kind).map((t) => [t.numbers.a, t.numbers.b].sort().join());
        expect(new Set(sets).size, `seed ${seed}`).toBe(sets.length);
      }
    }
  });

  it("give the same lesson for the same seed, and not the same for all seeds, over 1000 seeds", () => {
    const seen = new Set<string>();
    for (const seed of seeds) {
      const a = JSON.stringify(buildLesson(trialLesson, seed));
      expect(JSON.stringify(buildLesson(trialLesson, seed))).toBe(a);
      seen.add(a);
    }
    expect(seen.size).toBeGreaterThan(SEEDS * 0.9);
  });

  it("have a reason written for every bound, and tell how many different examples they can give", () => {
    for (const kind of Object.values(trialKinds)) for (const bound of kind.generator.bounds) expect(bound.reason.trim(), bound.name).not.toBe("");
    expect(capacity(trialKinds.plusone.generator)).toBe(6);
    // 4 values of a and 3 of b, where 3 and 4 is the same example as 4 and 3
    expect(capacity(trialKinds.join.generator)).toBe(9);
  });

  it("give the answer as a whole number that is not negative", () => {
    for (const seed of seeds) for (const step of buildLesson(trialLesson, seed).steps) expect(Number.isInteger(step.answer) && step.answer >= 0, `seed ${seed}`).toBe(true);
  });
});

describe("The answer of a child", () => {
  it("is a whole number: digits, with spaces round them allowed, and a minus sign", () => {
    expect(parseAnswer("7")).toBe(7);
    expect(parseAnswer("  12 ")).toBe(12);
    expect(parseAnswer("007")).toBe(7);
    expect(parseAnswer("-3")).toBe(-3);
    expect(parseAnswer("７")).toBe(7);
  });

  it("is no attempt when it is empty or not a whole number", () => {
    for (const bad of ["", "   ", "abc", "3.5", "3,5", "1e3", "7 8", "семь", "--1", "9".repeat(30)]) expect(parseAnswer(bad), JSON.stringify(bad)).toBeNull();
  });
});

describe("The steps of a lesson, one action of the child at a time", () => {
  it("start at the first step, asking, with nothing said and no hint", () => {
    const lesson = buildLesson(trialLesson, 9);
    const run = start(lesson);
    expect(run).toMatchObject({ step: 0, phase: "asking", wrong: 0, hintShown: false, hinted: [], feedback: null });
    const view = viewOf(lesson, run) as StepView;
    expect(view.position).toEqual({ step: 1, steps: 7, task: 1, tasks: 5 });
    expect(view.hint).toBeNull();
    expect(view.summary).toBeNull();
  });

  it("an empty or non-numeric input asks for a number and is no attempt, on 1000 seeds", () => {
    for (const seed of seeds) {
      const lesson = buildLesson(trialLesson, seed);
      let run = start(lesson);
      for (const bad of ["", "  ", "abc", "3.5"]) run = submit(lesson, run, bad);
      expect(run, `seed ${seed}`).toMatchObject({ phase: "asking", wrong: 0, feedback: "number", step: 0 });
    }
  });

  it("tells the first wrong answer 'almost' and from the second to press the hint, and counts nothing else", () => {
    const lesson = buildLesson(trialLesson, 9);
    const wrong = String(lesson.steps[0].answer + 1);
    let run = submit(lesson, start(lesson), wrong);
    expect(run).toMatchObject({ wrong: 1, feedback: "almost", phase: "asking" });
    run = submit(lesson, run, wrong);
    expect(run).toMatchObject({ wrong: 2, feedback: "advice", phase: "asking" });
    run = submit(lesson, run, wrong);
    expect(run).toMatchObject({ wrong: 3, feedback: "advice" });
    // a non-number between two slips does not undo or add one
    run = submit(lesson, run, "x");
    expect(run).toMatchObject({ wrong: 3, feedback: "number" });
  });

  it("never shows the right answer however many times the child is wrong: not in the view, the feedback, or the hint, on 1000 seeds", () => {
    for (const seed of seeds) {
      const lesson = buildLesson(trialLesson, seed);
      const step = lesson.steps[0];
      let run = start(lesson);
      for (let i = 0; i < 5; i++) run = submit(lesson, run, String(step.answer + 1 + i));
      run = askHint(lesson, run);
      const view = viewOf(lesson, run) as StepView;
      expect(view.summary).toBeNull();
      expect(JSON.stringify(view)).not.toContain('"answer"');
      expect(view.phase).toBe("asking");
      const shown = [view.hint && say(view.hint.text), view.feedback].join(" ");
      expect(shown.match(/\d+/g)?.map(Number) ?? [], `seed ${seed}`).not.toContain(step.answer);
    }
  });

  it("opens the hint without closing the field of the answer, and a right answer still goes through after it", () => {
    const lesson = buildLesson(trialLesson, 9);
    let run = askHint(lesson, start(lesson));
    expect(run).toMatchObject({ hintShown: true, phase: "asking", hinted: [0] });
    expect((viewOf(lesson, run) as StepView).hint).not.toBeNull();
    run = submit(lesson, run, String(lesson.steps[0].answer));
    expect(run.phase).toBe("solved");
  });

  it("remembers each step where the hint was asked for once, in order of steps", () => {
    const { lesson, run: at2 } = standingAt(trialLesson, 9, 2);
    let run = askHint(lesson, at2);
    run = askHint(lesson, run);
    expect(run.hinted).toEqual([2]);
    run = next(lesson, submit(lesson, run, String(lesson.steps[2].answer)));
    run = askHint(lesson, run);
    expect(run.hinted).toEqual([2, 3]);
  });

  it("shows the hint's picture while the hint is up when the step has one, and the picture before the answer otherwise", () => {
    const covered = standingAt(trialLesson, 9, 3);
    const step = covered.lesson.steps[3];
    expect(step.hintPicture).not.toBeNull();
    expect((viewOf(covered.lesson, covered.run) as StepView).picture).toEqual(step.before);
    expect((viewOf(covered.lesson, askHint(covered.lesson, covered.run)) as StepView).picture).toEqual(step.hintPicture);
    const visible = standingAt(trialLesson, 9, 0);
    expect((viewOf(visible.lesson, askHint(visible.lesson, visible.run)) as StepView).picture).toEqual(visible.lesson.steps[0].before);
  });

  it("closes the step on a right answer: the picture is the check, the summary line appears, the field and the hint are closed", () => {
    const lesson = buildLesson(trialLesson, 9);
    let run = askHint(lesson, start(lesson));
    run = submit(lesson, run, String(lesson.steps[0].answer));
    const view = viewOf(lesson, run) as StepView;
    expect(view.phase).toBe("solved");
    expect(view.picture).toEqual(lesson.steps[0].after);
    expect(view.summary).toEqual(lesson.steps[0].summary);
    expect(view.hint).toBeNull();
    expect(view.feedback).toBe("right");
    // nothing opens a closed step again
    expect(submit(lesson, run, "999")).toBe(run);
    expect(askHint(lesson, run)).toBe(run);
  });

  it("goes on only after a right answer: 'next' on an open step changes nothing, so no step is skipped", () => {
    const lesson = buildLesson(trialLesson, 9);
    const run = start(lesson);
    expect(next(lesson, run)).toBe(run);
    const wrong = submit(lesson, run, String(lesson.steps[0].answer + 1));
    expect(next(lesson, wrong)).toBe(wrong);
    const solved = submit(lesson, run, String(lesson.steps[0].answer));
    const moved = next(lesson, solved);
    expect(moved).toMatchObject({ step: 1, phase: "asking", wrong: 0, hintShown: false, feedback: null });
    // a second "next" at once finds the next step open, and changes nothing
    expect(next(lesson, moved)).toBe(moved);
  });

  it("ends after the last step with the summary of the lesson: the tasks done, each example written out, where the hint was needed", () => {
    const lesson = buildLesson(trialLesson, 9);
    let run = start(lesson);
    lesson.steps.forEach((step, i) => {
      if (i === 3) run = askHint(lesson, run);
      run = next(lesson, submit(lesson, run, String(step.answer)));
    });
    expect(run).toMatchObject({ phase: "finished", step: 7 });
    const view = viewOf(lesson, run);
    if (view.phase !== "finished") throw new Error("not finished");
    expect(view.summary.passed).toBe(5);
    expect(view.summary.examples.map((e) => e.task)).toEqual([0, 1, 2, 3, 4]);
    // the hint was asked for on the step with index 3, and only the task that step belongs to is marked
    expect(view.summary.examples.map((e) => e.hinted)).toEqual(lesson.tasks.map((_, i) => i === lesson.steps[3].taskIndex));
    expect(submit(lesson, run, "1")).toBe(run);
    expect(next(lesson, run)).toBe(run);
  });

  it("counts the tasks done while a lesson goes on, a task of two steps once both are right", () => {
    const lesson = buildLesson(trialLesson, 9);
    expect(summaryOf(lesson, start(lesson)).passed).toBe(0);
    const one = standingAt(trialLesson, 9, 1);
    expect(summaryOf(one.lesson, one.run).passed).toBe(1);
    const two = standingAt(trialLesson, 9, 2);
    expect(summaryOf(two.lesson, two.run).passed).toBe(1);
    const three = standingAt(trialLesson, 9, 3);
    expect(summaryOf(three.lesson, three.run).passed).toBe(2);
    const solved = submit(three.lesson, three.run, String(three.lesson.steps[3].answer));
    expect(summaryOf(three.lesson, solved).passed).toBe(3);
  });
});

describe("The record of progress", () => {
  const key = occasionKey("trial/lesson");

  it("is empty at the start, has a version, and survives a round trip through text", () => {
    const empty = emptyProgress();
    expect(empty).toEqual({ version: PROGRESS_VERSION, open: {}, done: {} });
    const { lesson, run } = standingAt(trialLesson, 9, 3);
    const kept = keep(empty, key, lesson, run);
    expect(parseProgress(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
  });

  it("reads anything that is not a record of this version as an empty one, and never throws", () => {
    for (const junk of [null, undefined, 5, "x", [], {}, { version: 2, open: {}, done: {} }, { version: 1, open: 7, done: "a" }]) {
      const read = parseProgress(junk);
      expect(read.version).toBe(PROGRESS_VERSION);
      expect(read.open).toEqual({});
      expect(read.done).toEqual({});
    }
  });

  it("drops the parts of a record that are broken and keeps the rest", () => {
    const run = start(buildLesson(trialLesson, 9));
    const read = parseProgress({ version: 1, open: { good: run, bad: 7, worse: { seed: -1 } }, done: { a: { form: "lesson", seed: 4 }, b: { form: "x", seed: 1 }, c: 3 } });
    expect(Object.keys(read.open)).toEqual(["good"]);
    expect(read.done).toEqual({ a: { form: "lesson", seed: 4 } });
  });

  it("goes on at the very step, with the very seed, after a reload, on 1000 seeds", () => {
    for (const seed of seeds) {
      const stop = seed % 7;
      const { lesson, run } = standingAt(trialLesson, seed, stop);
      const hinted = askHint(lesson, run);
      const stored = JSON.parse(JSON.stringify(keep(emptyProgress(), key, lesson, hinted)));
      // the reload: a new seed is offered, and the kept place is taken instead
      const again = resume(parseProgress(stored), key, trialLesson, { freshSeed: seed + 1 });
      expect(again.lesson.seed, `seed ${seed}`).toBe(seed);
      expect(again.run).toEqual(hinted);
      expect(again.lesson).toEqual(lesson);
    }
  });

  it("goes on at a solved step as it stood: answered, waiting for 'next'", () => {
    const { lesson, run } = standingAt(trialLesson, 9, 2);
    const solved = submit(lesson, run, String(lesson.steps[2].answer));
    const again = resume(keep(emptyProgress(), key, lesson, solved), key, trialLesson, { freshSeed: 77 });
    expect(again.run.phase).toBe("solved");
    expect(again.run.step).toBe(2);
  });

  it("starts a new lesson from the fresh seed when nothing is kept, and from the address's seed when it has one", () => {
    expect(resume(emptyProgress(), key, trialLesson, { freshSeed: 41 }).lesson.seed).toBe(41);
    expect(resume(emptyProgress(), key, trialLesson, { seed: 5, freshSeed: 41 }).lesson.seed).toBe(5);
    const { lesson, run } = standingAt(trialLesson, 9, 2);
    const kept = keep(emptyProgress(), key, lesson, run);
    // an address with another seed is another lesson, from its first step
    const other = resume(kept, key, trialLesson, { seed: 10, freshSeed: 41 });
    expect(other.lesson.seed).toBe(10);
    expect(other.run.step).toBe(0);
    // an address with the same seed goes on
    expect(resume(kept, key, trialLesson, { seed: 9, freshSeed: 41 }).run.step).toBe(2);
  });

  it("does not trust a kept run that cannot be a run of the lesson: it starts anew", () => {
    const lesson = buildLesson(trialLesson, 9);
    const bad: Run[] = [
      { ...start(lesson), step: 99 },
      { ...start(lesson), phase: "finished" },
      { ...start(lesson), hinted: [50] },
      { ...start(lesson), seed: 1.5 },
    ];
    for (const run of bad) {
      const progress = parseProgress({ version: 1, open: { [key]: run }, done: {} });
      const read = resume(progress, key, trialLesson, { freshSeed: 33 });
      expect(read.lesson.seed).toBe(33);
      expect(read.run.step).toBe(0);
    }
    const nonsense = parseProgress({ version: 1, open: { [key]: { seed: 9, step: 0, phase: "asking", wrong: "x", hintShown: false, hinted: [], feedback: null } }, done: {} });
    expect(resume(nonsense, key, trialLesson, { freshSeed: 33 }).lesson.seed).toBe(33);
  });

  it("moves a finished lesson from open to done with its seed, and lists finished houses as built", () => {
    const lesson = buildLesson(trialHouse, 6);
    let run = start(lesson);
    for (const step of lesson.steps) run = next(lesson, submit(lesson, run, String(step.answer)));
    const houseKey = occasionKey("trial/house/b", 6);
    const mid = keep(emptyProgress(), houseKey, lesson, start(lesson));
    expect(Object.keys(mid.open)).toEqual([houseKey]);
    const end = keep(mid, houseKey, lesson, run);
    expect(end.open).toEqual({});
    // the finished house keeps its form and seed, and the examples it had with the mark of the hint, and a day when the shell gives one
    expect(end.done[houseKey]).toEqual({ form: "house", seed: 6, examples: lesson.ids.map((id) => ({ key: id, hinted: false })) });
    expect(keep(mid, houseKey, lesson, run, "2026-12-17").done[houseKey]).toEqual({ form: "house", seed: 6, day: "2026-12-17", examples: lesson.ids.map((id) => ({ key: id, hinted: false })) });
    expect(isDone(end, houseKey)).toBe(true);
    expect(builtHouses(end)).toEqual([houseKey]);
    const lessonEnd = keep(end, key, buildLesson(trialLesson, 2), { ...start(buildLesson(trialLesson, 2)), phase: "finished", step: 7 });
    expect(builtHouses(lessonEnd)).toEqual([houseKey]);
    expect(isDone(lessonEnd, key)).toBe(true);
  });

  it("forgets the place at an occasion and keeps the rest", () => {
    const { lesson, run } = standingAt(trialLesson, 9, 2);
    const kept = keep(emptyProgress(), key, lesson, run);
    expect(forget(kept, key).open).toEqual({});
    expect(forget(kept, "other").open).toEqual(kept.open);
  });

  it("names an occasion by its base, with the seed of the address when there is one", () => {
    expect(occasionKey("addition/house/b")).toBe("addition/house/b");
    expect(occasionKey("addition/house/b", 12)).toBe("addition/house/b?12");
  });
});
