import { describe, expect, it } from "vitest";
import { CHOICES, buildLesson, start, viewOf } from "@/lessons/engine";
import type { LessonSpec } from "@/lessons/engine";
import { HOUSES, TOPICS } from "./index";

/**
 * no answer is typed (the owner, 23.12.2026: the keyboard of a phone breaks the page): every step of every training and every house is answered by choosing one of four
 * numbers. the right one is among them, they are all different, and none of the wrong ones is obvious: no number written in the entry of the step, and no 1
 */
const SPECS: [string, LessonSpec][] = [
  ...Object.entries(TOPICS).map(([id, topic]) => [`${id}/lesson`, topic.lesson] as [string, LessonSpec]),
  ...Object.entries(HOUSES).flatMap(([id, house]) => [[`${id}/house/a`, house.a] as [string, LessonSpec], [`${id}/house/b`, house.b] as [string, LessonSpec]]),
];

describe("Every step of every training is answered by choosing", () => {
  for (const [name, spec] of SPECS) {
    it(`${name}: four different numbers at every step, the answer among them, no wrong one obvious, on 100 seeds`, () => {
      for (let seed = 0; seed < 100; seed++) {
        const lesson = buildLesson(spec, seed);
        for (const step of lesson.steps) {
          const view = viewOf(lesson, { ...start(lesson), step: step.index });
          if (view.phase === "finished") throw new Error("finished");
          const where = `${name} seed ${seed} step ${step.index + 1}`;
          expect(view.choices, where).toHaveLength(CHOICES);
          expect(new Set(view.choices).size, where).toBe(CHOICES);
          expect(view.choices, where).toContain(step.answer);
          const written = [step.entry?.left, step.entry?.right, step.entry?.result].filter((n): n is number => typeof n === "number");
          for (const choice of view.choices.filter((c) => c !== step.answer)) {
            expect(Number.isSafeInteger(choice) && choice > 0, `${where}: ${choice}`).toBe(true);
            expect(written.includes(choice) || choice === 1, `${where}: ${choice} of ${view.choices.join(", ")}`).toBe(false);
          }
          // the same step always offers the same answers in the same order
          expect(viewOf(lesson, { ...start(lesson), step: step.index }).phase !== "finished" && (viewOf(lesson, { ...start(lesson), step: step.index }) as typeof view).choices, where).toEqual(view.choices);
        }
      }
    });
  }
});
