import { describe, expect, it } from "vitest";
import { answer, buildLesson, emptyAccount, emptyProgress, learn, occasionKey, parseProgress, resume } from "@/lessons/engine";
import type { Lesson, Progress } from "@/lessons/engine";
import { describe as sceneOf } from "@/world/vocabulary";
import type { Picture } from "@/world/vocabulary";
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
