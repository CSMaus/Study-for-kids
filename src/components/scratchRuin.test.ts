import { describe, expect, it } from "vitest";
import { answer, buildLesson, next, start, stepOf, viewOf } from "@/lessons/engine";
import type { Lesson, LessonSpec, Run, StepView } from "@/lessons/engine";
import { HOUSES } from "@/lessons/topics";
import { builtBlocks, worldPicture } from "@/lib/picture";
import { chipQueueOf } from "./houseDragon";

// 26.12.2026 (run 9): every slip on a house brings another example, and the part in hand (the rabbits' blocks of the example) may hide other blocks; the order of the chips is worked out
// of the picture of now, so a new example may shift which blocks are off (HouseWorld.tsx then shows the order of now, as a reload would). it must be rare: measured on the second and fifth
// parts of both houses, seeds 1 to 39, eight slips running. (this file was a measuring sketch of run 9; it may well move into houseDragon.test.ts)

function atPart(spec: LessonSpec, seed: number, part: number): { lesson: Lesson; run: Run } {
  let lesson = buildLesson(spec, seed);
  let run = start(lesson);
  for (let i = 0; i < part; i++) {
    ({ lesson, run } = answer(spec, lesson, run, String(stepOf(lesson, run)!.answer)));
    run = next(lesson, run);
  }
  return { lesson, run };
}

describe("The holes of a house over the examples of a part", () => {
  for (const [name, spec] of [
    ["addition", HOUSES.addition.a],
    ["multiplication", HOUSES.multiplication.a],
  ] as const) {
    it(`stay the same blocks at nine slips of ten and more on the house of ${name}`, () => {
      let swaps = 0;
      let shifted = 0;
      for (let seed = 1; seed < 40; seed++) {
        for (const part of [1, 4]) {
          let s = atPart(spec, seed, part);
          let was: string[] | null = null;
          for (let w = 0; w < 8; w++) {
            const queue = chipQueueOf(worldPicture(stepOf(s.lesson, s.run)!.before), builtBlocks(s.lesson, part));
            const off = (viewOf(s.lesson, s.run) as StepView).chipped;
            if (was && off > 0) {
              swaps++;
              if ([...was.slice(0, off)].sort().join() !== [...queue.slice(0, off)].sort().join()) shifted++;
            }
            was = queue;
            s = answer(spec, s.lesson, s.run, String(stepOf(s.lesson, s.run)!.answer + 1));
          }
        }
      }
      expect(swaps).toBeGreaterThan(100);
      expect(shifted / swaps).toBeLessThan(0.1);
    }, 120000);
  }
});
