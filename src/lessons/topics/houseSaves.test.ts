import { describe, expect, it } from "vitest";
import {
  PROGRESS_VERSION,
  answer,
  buildLesson,
  builtParts,
  chippableOf,
  emptyAccount,
  emptyProgress,
  forget,
  keep,
  learn,
  next,
  occasionKey,
  parseProgress,
  resume,
  start,
  stepOf,
  viewOf,
} from "@/lessons/engine";
import type { Lesson, Progress, Run, StepView } from "@/lessons/engine";
import { describe as sceneOf } from "@/world/vocabulary";
import type { Picture } from "@/world/vocabulary";
import { frameChippable } from "./big-house/plan";
import { houseOf } from "./index";
import { HOUSE_WHICH, PLOTS, housePartsOf, villagePicture } from "./plots";

/**
 * the saves of before the houses grew to the size of the village (23.12.2026): a house begun goes on at the same step, a house finished stands in the village as the big
 * house, and a link of homework made for the house of six tasks still opens a house
 */

const TOPICS = ["addition", "multiplication"] as const;
const blocks = (picture: Picture | null) => sceneOf(picture ?? []).items.filter((item) => item.kind === "block").length;

/** a run kept by the app before 23.12.2026: six tasks, examples of names the houses of now do not have */
const oldRun = (seed: number, step: number, phase: "asking" | "solved") => ({
  seed,
  step,
  phase,
  wrong: 1,
  hintShown: false,
  hinted: [0],
  slipped: [1],
  tasks: ["part1:9+4", "part2:15-7", "part3:8+6", "part4:16-9", "part5:7+5", "part6:13-8"],
  feedback: null,
});

describe("A house begun before the houses grew", () => {
  it("goes on at the very step, in the house of its own seed, with the parts before the step standing and their examples not counted", () => {
    for (const topic of TOPICS) {
      for (const which of HOUSE_WHICH) {
        const spec = houseOf(topic, which)!;
        for (const [step, phase] of [
          [0, "asking"],
          [3, "asking"],
          [4, "solved"],
        ] as const) {
          const key = occasionKey(`${topic}/house/${which}`, 41);
          const progress = parseProgress({ ...emptyProgress(), open: { [key]: oldRun(41, step, phase) } });
          for (const seed of [undefined, 41]) {
            const { lesson, run } = resume(progress, key, spec, { seed, freshSeed: 999 });
            const label = `${topic} ${which} ${step} ${String(seed)}`;
            expect(lesson.seed, label).toBe(41);
            expect(lesson.ids, label).toEqual(buildLesson(spec, 41).ids);
            expect(run.step, label).toBe(step);
            expect(run.phase, label).toBe(phase);
            expect(run.carried ?? 0, label).toBe(phase === "solved" ? step + 1 : step);
            expect(run.hinted.every((i) => i < step)).toBe(true);
          }
          // another seed in the address is another house: it starts at its beginning
          const other = resume(progress, key, spec, { seed: 7, freshSeed: 999 });
          expect(other.run.step).toBe(0);
          expect(other.lesson.seed).toBe(7);
        }
      }
    }
  });

  it("counts into the account of the device only the examples the child met in the new house", () => {
    const spec = houseOf("addition", "a")!;
    const key = occasionKey("addition/house/a", 41);
    const progress = parseProgress({ ...emptyProgress(), open: { [key]: oldRun(41, 3, "asking") } });
    let { lesson, run } = resume(progress, key, spec, { freshSeed: 999 });
    let now: Lesson = lesson;
    // the child goes on to the end, with a slip on the first task it meets
    ({ lesson: now, run } = answer(spec, now, run, "0"));
    for (let step = run.step; step < now.steps.length; step++) {
      const done = answer(spec, now, { ...run, step, phase: "asking", feedback: null, hintShown: false }, String(now.steps[step].answer));
      now = done.lesson;
      run = done.run;
    }
    lesson = now;
    const account = learn(emptyAccount(), lesson, { ...run, phase: "finished", step: lesson.steps.length });
    const seen = Object.values(account.facts).reduce((sum, tally) => sum + tally.seen, 0);
    // three tasks were carried over, unseen: five are met, and the one a slip put out is met as well
    expect(seen).toBe(lesson.steps.length - 3 + 1);
  });
});

describe("A house the dragon chipped, kept and read back (25.12.2026)", () => {
  const spec = houseOf("addition", "a")!;
  const key = occasionKey("addition/house/a", 12);
  /** the house at the second part after five slips there: two chips, blocks off */
  const chippedHouse = () => {
    let lesson = buildLesson(spec, 12);
    let run = start(lesson);
    ({ lesson, run } = answer(spec, lesson, run, String(stepOf(lesson, run)!.answer)));
    run = next(lesson, run);
    for (let i = 0; i < 5; i++) ({ lesson, run } = answer(spec, lesson, run, String(stepOf(lesson, run)!.answer + 1)));
    return { lesson, run };
  };
  const reload = (lesson: Lesson, run: Run, seed: number | undefined = 12) => {
    const stored = JSON.parse(JSON.stringify(keep(emptyProgress(), key, lesson, run))) as unknown;
    return resume(parseProgress(stored), key, spec, { seed, freshSeed: 999 });
  };

  it("keeps the chips, the blocks off, the mending and the examples that went at it over a reload, which mends nothing; the version of the record is the same", () => {
    expect(PROGRESS_VERSION).toBe(1);
    const chipped = chippedHouse();
    expect(chipped.run.chips).toBe(2);
    expect(chipped.run.chipped).toBeGreaterThan(0);
    const back = reload(chipped.lesson, chipped.run);
    expect(back.lesson.ids).toEqual(chipped.lesson.ids);
    expect(back.run.chips).toBe(2);
    expect(back.run.chipped).toBe(chipped.run.chipped);
    // what the dragon did at the last answer is not done again
    expect(chipped.run.dragon).toBe("chip");
    expect(back.run.dragon).toBeUndefined();
    // mended, and read back as mended, with the example that went
    const mended = answer(spec, back.lesson, back.run, String(stepOf(back.lesson, back.run)!.answer));
    expect(mended.run.feedback).toBe("repaired");
    const again = reload(mended.lesson, mended.run);
    expect(again.run.feedback).toBe("repaired");
    expect(again.run.mended).toBe(true);
    expect(again.run.chipped).toBeUndefined();
    expect(again.run.mendedOut).toEqual(mended.run.mendedOut);
    expect(again.lesson.ids).toEqual(mended.lesson.ids);
    expect(again.run.wrong).toBe(5);
    // the next right answer builds, as it would have without the reload
    expect(answer(spec, again.lesson, again.run, String(stepOf(again.lesson, again.run)!.answer)).run.phase).toBe("solved");
  });

  // 26.12.2026 (the owner: «дом до основания может быть разрушен неправильными ответами!!»): what may be off is all the finished parts put up and the frame above its foot, and a part
  // has no count of chips; before, six off and two chips at most were read
  it("reads the blocks off as no more than the parts before the step put up and the frame above its foot, and a value that is not as expected as none", () => {
    const { lesson, run } = chippedHouse();
    const most = chippableOf(lesson, 1);
    expect(most).toBe(builtParts(lesson, 1)[0] + frameChippable("a").length);
    const read = (extra: Record<string, unknown>) => {
      const stored = { ...(JSON.parse(JSON.stringify(run)) as Record<string, unknown>), ...extra };
      return resume(parseProgress({ ...emptyProgress(), open: { [key]: stored } }), key, spec, { seed: 12, freshSeed: 999 }).run;
    };
    expect(read({ chipped: 9999 }).chipped).toBe(most);
    expect(read({ chipped: most - 1 }).chipped).toBe(most - 1);
    expect(read({ chips: 9 }).chips).toBe(9);
    expect(read({ chipped: -1, chips: "x", mended: "yes", mendedOut: 3 })).toMatchObject({ step: 1 });
    const bad = read({ chipped: -1, chips: "x", mended: "yes", mendedOut: 3 });
    for (const field of ["chipped", "chips", "mended", "mendedOut"]) expect(bad, field).not.toHaveProperty(field);
    // on the first part only the frame stands: as many as it has above its foot may be off
    const first = resume(parseProgress({ ...emptyProgress(), open: { [key]: { ...start(buildLesson(spec, 12)), chipped: 9999, chips: 1 } } }), key, spec, { seed: 12, freshSeed: 999 }).run;
    expect(first.chipped).toBe(frameChippable("a").length);
    expect(first.chips).toBe(1);
  });

  it("reads a run kept under the old rule, six off and two chips, as it was", () => {
    const { lesson, run } = chippedHouse();
    const stored = { ...(JSON.parse(JSON.stringify(run)) as Record<string, unknown>), chipped: 6, chips: 2 };
    const back = resume(parseProgress({ ...emptyProgress(), open: { [key]: stored } }), key, spec, { seed: 12, freshSeed: 999 });
    expect(back.run.chipped).toBe(6);
    expect(back.run.chips).toBe(2);
    expect(back.lesson.ids).toEqual(lesson.ids);
    expect((viewOf(back.lesson, back.run) as StepView).chipped).toBe(6);
  });

  it("reads a run kept before the dragon as one with no chips", () => {
    const { lesson, run } = chippedHouse();
    const old = JSON.parse(JSON.stringify(run)) as Record<string, unknown>;
    for (const field of ["chips", "chipped", "mended", "mendedOut", "dragon"]) delete old[field];
    const back = resume(parseProgress({ ...emptyProgress(), open: { [key]: old } }), key, spec, { seed: 12, freshSeed: 999 });
    expect(back.lesson.ids).toEqual(lesson.ids);
    expect(back.run.step).toBe(1);
    const view = viewOf(back.lesson, back.run) as StepView;
    expect([view.chipped, view.dragon, view.mended]).toEqual([0, null, false]);
  });

  it("starts afresh with nothing chipped on 'start over', and a run carried to a house of a newer plan has nothing chipped", () => {
    const { lesson, run } = chippedHouse();
    const progress = keep(emptyProgress(), key, lesson, run);
    const fresh = resume(forget(progress, key), key, spec, { seed: 12, freshSeed: 999 });
    for (const field of ["chips", "chipped", "mended", "mendedOut"]) expect(fresh.run, field).not.toHaveProperty(field);
    expect(fresh.run.step).toBe(0);
    // a run of an older plan: its examples are not of the house of now, and its chips are not either
    const carried = resume(parseProgress({ ...emptyProgress(), open: { [key]: { ...oldRun(12, 3, "asking"), chips: 2, chipped: 5, mended: true } } }), key, spec, { seed: 12, freshSeed: 999 });
    expect(carried.run.carried).toBe(3);
    for (const field of ["chips", "chipped", "mended", "mendedOut"]) expect(carried.run, field).not.toHaveProperty(field);
  });
});

describe("A house finished before the houses grew", () => {
  it("stands in the village as the big house of now, whatever its examples were called", () => {
    for (const plot of PLOTS) {
      for (const which of HOUSE_WHICH) {
        const old = housePartsOf(plot, which, 41, ["part1:9+4", "part2:15-7", "p1:2x5", "house-mult-a:p1:2x5"]);
        const now = housePartsOf(plot, which, 41);
        expect(old, `${plot.id} ${which}`).not.toBeNull();
        // the frame, the walls, the roof, the back slope and the chimney: 257 blocks, and the gardens of a house of multiplication by default
        expect(blocks(old), `${plot.id} ${which}`).toBeGreaterThanOrEqual(257);
        expect(blocks(old), `${plot.id} ${which}`).toBe(blocks(now));
      }
    }
  });

  it("is in the village of a record of before, every one of them", () => {
    const record: Progress = parseProgress({
      ...emptyProgress(),
      done: Object.fromEntries(
        TOPICS.flatMap((topic) =>
          HOUSE_WHICH.map((which) => [occasionKey(`${topic}/house/${which}`, 5), { form: "house", seed: 5, day: "2026-12-01", examples: [{ key: "part1:9+4", hinted: false }] }]),
        ),
      ),
    });
    const words = villagePicture(record).filter((word) => word.word === "build");
    const empty = villagePicture(emptyProgress()).filter((word) => word.word === "build");
    expect(words.length - empty.length).toBeGreaterThanOrEqual(4);
  });
});
