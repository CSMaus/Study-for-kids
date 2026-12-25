import { describe, expect, it } from "vitest";
import { askHint, auditBalance, auditSpec, buildLesson, emptyProgress, fillEntry, holds, keep, resume, solveEntry, start, submit, viewOf } from "@/lessons/engine";
import type { Lesson, LessonSpec, Run, Step } from "@/lessons/engine";
import addEn from "@/explain/addition/lesson.en.json";
import addFr from "@/explain/addition/lesson.fr.json";
import addKo from "@/explain/addition/lesson.ko.json";
import addRu from "@/explain/addition/lesson.ru.json";
import subEn from "@/explain/subtraction/lesson.en.json";
import subFr from "@/explain/subtraction/lesson.fr.json";
import subKo from "@/explain/subtraction/lesson.ko.json";
import subRu from "@/explain/subtraction/lesson.ru.json";
import { additionAcrossTenGroup, pairsToTenGroup } from "../addition/groups";
import { PLAN_WITHIN_20 as ADD_WITHIN_20, additionLesson } from "../addition/lesson";
import { subtractionGroup } from "../subtraction/groups";
import { PLAN_WITHIN_20 as SUB_WITHIN_20, subtractionLesson } from "../subtraction/lesson";
import { borrowDiffGroup, carrySumGroup, oneDiffGroup, oneSumGroup, roundDiffGroup, roundSumGroup, tensDiffGroup, tensSumGroup } from "./groups";

/**
 * the examples within 100 of the trainings of addition and subtraction (the owner, 23.12.2026): after the crossing within 20, round numbers (40 + 30, 70 − 40), no ten crossed
 * (34 + 25, 58 − 23), two digits and one across ten (47 + 5, 41 − 3), and two digits across ten (38 + 27, 52 − 27), each kind with steps of its own and each place counted in its own column
 */
const addTexts = { ru: addRu.lines, en: addEn.lines, fr: addFr.lines, ko: addKo.lines };
const subTexts = { ru: subRu.lines, en: subEn.lines, fr: subFr.lines, ko: subKo.lines };
const NEW_KINDS = ["round", "tens", "one", "carry", "borrow"];
const SEEDS = 200;

type Texts = Record<"ru" | "en" | "fr" | "ko", Record<string, string>>;
type Case = { name: string; spec: LessonSpec; sign: 1 | -1; result: "sum" | "diff"; texts: Texts; older: LessonSpec };
const CASES: Case[] = [
  { name: "addition", spec: additionLesson, sign: 1, result: "sum", texts: addTexts, older: { ...additionLesson, plan: ADD_WITHIN_20, older: undefined } },
  { name: "subtraction", spec: subtractionLesson, sign: -1, result: "diff", texts: subTexts, older: { ...subtractionLesson, plan: SUB_WITHIN_20, older: undefined } },
];

/** the steps of the new kinds in a lesson, with the numbers of their task */
const newSteps = (lesson: Lesson) => lesson.steps.filter((step) => NEW_KINDS.includes(step.kind));
/** a run standing at a step, as a child who came to it */
const at = (lesson: Lesson, step: Step): Run => ({ ...start(lesson), step: step.index });

describe("The examples within 100", () => {
  for (const { name, spec, sign, result, texts } of CASES) {
    it(`${name}: every kind within 100 is in the training, and its examples are right, under 100, with two digits where they should be`, () => {
      const seen = new Set<string>();
      for (let seed = 0; seed < SEEDS; seed++) {
        const lesson = buildLesson(spec, seed);
        for (const task of lesson.tasks) {
          if (!NEW_KINDS.includes(task.kind)) continue;
          seen.add(task.kind);
          const { a, b } = task.numbers;
          const value = task.numbers[result];
          const where = `${name} seed ${seed} ${task.kind} ${a} ${sign > 0 ? "+" : "−"} ${b}`;
          expect(value, where).toBe(a + sign * b);
          expect(a, where).toBeGreaterThanOrEqual(10);
          expect(a, where).toBeLessThan(100);
          expect(value, where).toBeGreaterThan(0);
          expect(value, where).toBeLessThanOrEqual(100);
          if (task.kind === "round") expect([a % 10, b % 10, value % 10], where).toEqual([0, 0, 0]);
          // no ten crossed: the ones are counted in their own column and stay within it
          if (task.kind === "tens") expect(sign > 0 ? (a % 10) + (b % 10) < 10 : a % 10 >= b % 10, where).toBe(true);
          if (task.kind === "one") expect(b, where).toBeLessThan(10);
          if (task.kind === "one" || task.kind === "carry" || task.kind === "borrow") expect(sign > 0 ? (a % 10) + (b % 10) >= 10 : a % 10 < b % 10, where).toBe(true);
          if (task.kind === "carry" || task.kind === "borrow") expect(b, where).toBeGreaterThanOrEqual(10);
        }
      }
      expect([...seen].sort()).toEqual((name === "addition" ? ["carry", "one", "round", "tens"] : ["borrow", "one", "round", "tens"]).sort());
    });

    it(`${name}: every step of a new kind is an example that holds with its answer, and the last step of an example answers the whole example`, () => {
      for (let seed = 0; seed < SEEDS; seed++) {
        const lesson = buildLesson(spec, seed);
        for (const step of newSteps(lesson)) {
          const where = `${name} seed ${seed} step ${step.index + 1} ${step.kind}`;
          expect(step.entry, where).toBeDefined();
          expect(solveEntry(step.entry!), where).toBe(step.answer);
          expect(holds(fillEntry(step.entry!, step.answer)), where).toBe(true);
          const last = lesson.steps.filter((s) => s.taskIndex === step.taskIndex).at(-1)!;
          const task = lesson.tasks[step.taskIndex];
          expect(last.answer, where).toBe(task.numbers[result]);
        }
      }
    });

    it(`${name}: the steps of an example go one after the other, each with words that are in the texts`, () => {
      const lesson = buildLesson(spec, 7);
      for (const step of newSteps(lesson)) {
        for (const ref of [step.question, step.condition, step.hint]) expect((texts.ru as Record<string, string>)[ref.id], `${step.kind} ${ref.id}`).toBeTruthy();
      }
      // steps of one example stand together
      const order = lesson.steps.map((s) => s.taskIndex);
      for (let i = 1; i < order.length; i++) expect(order[i], `step ${i + 1}`).toBeGreaterThanOrEqual(order[i - 1]);
    });
  }

  it("passes the audit of the engine and keeps the balance of the groups", () => {
    for (const { spec, texts } of CASES) expect(auditSpec(spec, { seeds: 300, texts, requireEntry: true })).toEqual([]);
    expect(
      auditBalance(
        additionLesson,
        [
          { group: pairsToTenGroup, expected: 9 },
          { group: additionAcrossTenGroup, expected: 20 },
          { group: roundSumGroup, expected: 20 },
          { group: tensSumGroup, expected: 20 },
          { group: oneSumGroup, expected: 36 },
          { group: carrySumGroup, expected: 20 },
        ],
        { seeds: SEEDS },
      ),
    ).toEqual([]);
    expect(
      auditBalance(
        subtractionLesson,
        [
          { group: subtractionGroup, expected: 36 },
          { group: roundDiffGroup, expected: 20 },
          { group: tensDiffGroup, expected: 20 },
          { group: oneDiffGroup, expected: 36 },
          { group: borrowDiffGroup, expected: 36 },
        ],
        { seeds: SEEDS },
      ),
    ).toEqual([]);
  });
});

describe("The hint of a step, one level at a time", () => {
  for (const { name, spec, texts } of CASES) {
    it(`${name}: a step with levels opens them in order, a level at a time, and says the answer only at the last one`, () => {
      let withLevels = 0;
      for (let seed = 0; seed < 50; seed++) {
        const lesson = buildLesson(spec, seed);
        for (const step of lesson.steps) {
          let run = at(lesson, step);
          let view = viewOf(lesson, run);
          if (view.phase === "finished") throw new Error("finished");
          expect(view.hint, `${name} seed ${seed} step ${step.index + 1}`).toBeNull();
          run = askHint(lesson, run);
          view = viewOf(lesson, run);
          if (view.phase === "finished") throw new Error("finished");
          const levels = view.hint!.levels;
          if (levels > 1) withLevels++;
          for (let level = 1; level <= levels; level++) {
            const where = `${name} seed ${seed} step ${step.index + 1} level ${level}/${levels}`;
            expect(view.hint!.level, where).toBe(level);
            expect(view.hint!.lines, where).toHaveLength(level);
            // no level before the last solves the step: the answer after "=" is not in its words
            if (level < levels) {
              const words = view.hint!.lines.map((line) => fillOf(texts.ru, line.id, line.values ?? {})).join(" ");
              expect(words, where).not.toMatch(new RegExp(`= ${step.answer}(?!\\d)`));
            }
            run = askHint(lesson, run);
            view = viewOf(lesson, run);
            if (view.phase === "finished") throw new Error("finished");
          }
          expect(view.hint!.level, `${name} seed ${seed} step ${step.index + 1}: no level past the last`).toBe(levels);
        }
      }
      expect(withLevels).toBeGreaterThan(0);
    });
  }
});

/** the words of a line, its marks filled */
function fillOf(lines: Record<string, string>, id: string, values: Record<string, unknown>): string {
  return (lines[id] ?? "").replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key: string) => String(values[key]));
}

describe("What a slip is told", () => {
  /** the wrong number of each kind of slip, for the step: the digits turned, a ten forgotten, ten off, one off */
  const slipsOf = (step: Step, sign: 1 | -1) => {
    const answer = step.answer;
    const turned = answer >= 10 && answer % 10 !== Math.floor(answer / 10) && answer % 10 !== 0 ? Number(String(answer).split("").reverse().join("")) : null;
    const { left, right } = step.entry!;
    const crossed = typeof left === "number" && typeof right === "number" && step.entry!.result === "?" && (sign > 0 ? (left % 10) + (right % 10) >= 10 : left % 10 < right % 10);
    // the ten across which the ones went is forgotten: a sum a ten short; a difference whose ones were taken the other way round (52 − 27: 50 − 20 and 7 − 2, 35)
    const forgot = !crossed ? null : sign > 0 ? answer - 10 : Math.floor((left as number) / 10) * 10 - Math.floor((right as number) / 10) * 10 + ((right as number) % 10) - ((left as number) % 10);
    return { turned, cross: forgot, ten: answer + 10, count: answer + 1 };
  };

  for (const { name, spec, sign, texts } of CASES) {
    it(`${name}: each kind of slip at a step of numbers is told by its own words, which name the step, and is not told for another kind`, () => {
      const told = new Set<string>();
      for (let seed = 0; seed < 60; seed++) {
        const lesson = buildLesson(spec, seed);
        for (const step of lesson.steps.filter((s) => s.level === "numbers" && s.slips)) {
          for (const [kind, value] of Object.entries(slipsOf(step, sign))) {
            if (value === null || value <= 0 || value === step.answer) continue;
            const run = submit(lesson, at(lesson, step), String(value));
            const view = viewOf(lesson, run);
            if (view.phase === "finished") throw new Error("finished");
            const where = `${name} seed ${seed} step ${step.index + 1} ${kind} ${value}`;
            expect(view.feedback, where).not.toBe("right");
            if (!view.slip) continue;
            // the kind told is the kind of the number: a forgotten ten is told before ten off, as the engine reads it
            if (kind === "count") expect(view.slip.kind, where).toBe("count");
            if (kind === "turned") expect(view.slip.kind, where).toBe("turned");
            if (kind === "cross") expect(view.slip.kind, where).toBe("cross");
            told.add(view.slip.kind);
            const words = fillOf(texts.ru, view.slip.text.id, view.slip.text.values ?? {});
            expect(words, where).not.toBe("");
            expect(words, where).not.toMatch(/\{\{/);
            // the words of a slip do not give the answer away
            expect(words, where).not.toMatch(new RegExp(`= ${step.answer}(?!\\d)`));
          }
        }
      }
      expect([...told].sort()).toEqual(["count", "cross", "ten", "turned"]);
    });
  }

  it("is not told for a wrong number of no known kind", () => {
    const lesson = buildLesson(additionLesson, 3);
    const step = lesson.steps.find((s) => s.level === "numbers" && s.slips)!;
    const view = viewOf(lesson, submit(lesson, at(lesson, step), String(step.answer + 37)));
    if (view.phase === "finished") throw new Error("finished");
    expect(view.slip).toBeNull();
  });
});

describe("A training begun before the examples within 100", () => {
  for (const { name, spec, older } of CASES) {
    it(`${name}: a run of the old plan kept in the browser goes on, at its step and with its examples, after the new plan came`, () => {
      for (let seed = 0; seed < 20; seed++) {
        const old = buildLesson(older, seed);
        for (const stop of [0, 1, Math.floor(old.steps.length / 2), old.steps.length - 1]) {
          const run: Run = { ...start(old), step: stop };
          const progress = keep(emptyProgress(), spec.id, old, run);
          const { lesson, run: resumed } = resume(progress, spec.id, spec, { freshSeed: 999 });
          const where = `${name} seed ${seed} stop ${stop}`;
          expect(resumed.seed, where).toBe(seed);
          expect(resumed.step, where).toBe(stop);
          expect(lesson.steps.length, where).toBe(old.steps.length);
          expect(lesson.ids, where).toEqual(old.ids);
          const view = viewOf(lesson, resumed);
          expect(view.phase, where).not.toBe("finished");
        }
      }
    });

    it(`${name}: a run of now keeps its hint level and its slip across a reload, and a slip the record cannot hold is dropped`, () => {
      const lesson = buildLesson(spec, 5);
      const step = lesson.steps.find((s) => s.level === "numbers" && s.slips)!;
      let run = askHint(lesson, askHint(lesson, at(lesson, step)));
      run = submit(lesson, run, String(step.answer + 1));
      const kept = keep(emptyProgress(), spec.id, lesson, run);
      const back = resume(kept, spec.id, spec, { freshSeed: 1 });
      expect(back.run.hintLevel).toBe(run.hintLevel);
      expect(back.run.slip).toBe(run.slip);
      const broken = { ...kept, open: { [spec.id]: { ...kept.open[spec.id], slip: "nonsense" } } } as unknown as typeof kept;
      const again = resume(broken, spec.id, spec, { freshSeed: 1 });
      expect(again.run.slip).toBeUndefined();
    });
  }
});

describe("The texts of the trainings", () => {
  for (const { name, texts } of CASES) {
    it(`${name}: the same lines in the four languages`, () => {
      const keys = Object.keys(texts.ru).sort();
      for (const lang of ["en", "fr", "ko"] as const) expect(Object.keys(texts[lang]).sort(), `${name} ${lang}`).toEqual(keys);
    });
  }
});
