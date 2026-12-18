/// <reference types="node" />
import { describe, expect, it } from "vitest";
import { auditSpec, buildLesson, fillLine, idsOf, leaksAnswer, numbersIn, placesIn, start, unnamedNumbers, viewOf } from "@/lessons/engine";
import type { LessonSpec, StepBuilder } from "@/lessons/engine";
import type { TextSets } from "@/lessons/engine";
import { APPROVED_LANGUAGES, approvedTextProblems } from "@/test/approved";
import { trialHouse, trialKinds, trialLesson } from "./lesson";
import { trialHouseTexts, trialLessonTexts } from "./texts";

/**
 * the trial topic, "one more", is built only from a description and texts. these tests hold it to the rules of the
 * engine on 1000 seeds, and show that the same checks catch a topic that breaks a rule.
 */

const SEEDS = 1000;

describe("The trial topic is a description and texts, and the engine knows nothing of it", () => {
  const engine = import.meta.glob<string>("../../engine/*.ts", { query: "?raw", import: "default", eager: true });
  const files = Object.entries(engine).filter(([name]) => !name.endsWith(".test.ts"));

  it("finds the files of the engine", () => {
    expect(files.length).toBeGreaterThan(5);
  });

  it("is not named, and no kind of task is named, anywhere in the engine", () => {
    for (const [name, text] of files) {
      expect(text, name).not.toMatch(/trial|plusone|["']join["']|addition|subtraction|multiplication|сложени|вычитани|умножени/i);
      expect(text, name).not.toMatch(/\bkind\s*[!=]==?\s*["']/);
    }
  });

  it("has no random function of the browser, no clock, and no text of a reader in it", () => {
    for (const [name, text] of files) {
      expect(text, name).not.toMatch(/Math\.random|Date\.now|performance\.now|new Date\(/);
      expect(text, name).not.toMatch(/\p{Script=Cyrillic}|\p{Script=Hangul}/u);
      expect(text, name).not.toMatch(/\b(setTimeout|setInterval|requestAnimationFrame)\b/);
    }
  });

  it("brings the engine nothing of the world, of React or of the shell", () => {
    for (const [name, text] of files) expect(text, name).not.toMatch(/from\s+["'](react|three|zustand|i18next|@kit|@\/world|@\/routes|@\/components|@\/explain)/);
  });
});

describe("The trial lesson and the trial house, on 1000 seeds", () => {
  it("pass every rule of the engine in Russian and in English", () => {
    expect(auditSpec(trialLesson, { seeds: SEEDS, texts: trialLessonTexts })).toEqual([]);
    expect(auditSpec(trialHouse, { seeds: SEEDS, texts: trialHouseTexts })).toEqual([]);
  });

  it("use every line of the texts and need no line that is not there", () => {
    for (const [spec, texts] of [
      [trialLesson, trialLessonTexts],
      [trialHouse, trialHouseTexts],
    ] as const) {
      const ids = idsOf(spec, 200);
      const files = Object.fromEntries(APPROVED_LANGUAGES.filter((code) => texts[code]).map((code) => [code, { lines: texts[code] }]));
      expect(approvedTextProblems(files, ids, ["ru", "en"]), spec.id).toEqual([]);
    }
  });

  it("give every condition and question numbers that stand with their names, in both languages", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const lesson = buildLesson(trialLesson, seed);
      for (const step of lesson.steps) {
        for (const lang of ["ru", "en"]) {
          for (const ref of [step.condition, step.question]) {
            const filled = fillLine(trialLessonTexts[lang][ref.id], ref.values);
            expect(unnamedNumbers(filled), `${lang} ${filled}`).toEqual([]);
            expect(placesIn(filled), filled).toEqual([]);
          }
        }
      }
    }
  });

  it("keep the answer out of every hint, in both languages", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      for (const step of buildLesson(trialLesson, seed).steps) {
        for (const lang of ["ru", "en"]) {
          const filled = fillLine(trialLessonTexts[lang][step.hint.id], step.hint.values);
          expect(leaksAnswer(filled, step.answer), `${lang} ${filled} (${step.answer})`).toBe(false);
        }
      }
    }
  });

  it("never give the number a step asks for to its condition, question or hint, or to the picture before the answer at covered and numbers", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      for (const step of buildLesson(trialLesson, seed).steps) {
        for (const ref of [step.condition, step.question, step.hint]) expect(Object.keys(ref.values ?? {}), `seed ${seed}`).not.toContain(step.asks);
        if (step.level !== "visible") for (const item of step.before) expect(item.shown ?? [], `seed ${seed} ${item.word}`).not.toContain(step.asks);
      }
    }
  });

  it("start with the pictures a child can count at visible, and with none of the asked number at covered and numbers", () => {
    const lesson = buildLesson(trialLesson, 1);
    for (const step of lesson.steps) {
      const counted = step.before.flatMap((item) => item.shown ?? []);
      if (step.level === "visible") expect(counted.length, `step ${step.index + 1}`).toBeGreaterThan(0);
      else expect(counted, `step ${step.index + 1}`).not.toContain(step.asks);
    }
  });

  it("give the levels in order in every lesson", () => {
    const order = ["visible", "covered", "numbers"];
    for (let seed = 0; seed < SEEDS; seed++) {
      const levels = buildLesson(trialLesson, seed).steps.map((s) => order.indexOf(s.level));
      expect(levels, `seed ${seed}`).toEqual([...levels].sort());
      expect(new Set(levels).size).toBe(3);
    }
  });

  it("give a house the parts of its plan, each solved and built in turn, on 1000 seeds", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const house = buildLesson(trialHouse, seed);
      expect(house.tasks.map((t) => t.kind)).toEqual(["plusone", "join", "plusone"]);
      expect(house.steps.map((s) => s.taskIndex)).toEqual([0, 1, 1, 2]);
    }
  });
});

describe("The checks of the engine catch a topic that breaks a rule", () => {
  const swap = (kind: "plusone" | "join", level: "visible" | "covered" | "numbers", at: number, change: (made: ReturnType<StepBuilder>) => object): LessonSpec => {
    const base = trialKinds[kind].steps[level]!;
    const steps = base.map((build, i): StepBuilder => (i === at ? (task) => ({ ...build(task), ...change(build(task)) }) : build));
    return { ...trialLesson, kinds: { ...trialKinds, [kind]: { ...trialKinds[kind], steps: { ...trialKinds[kind].steps, [level]: steps } } } };
  };
  const texts = (extra: Record<string, string>): TextSets => ({ ru: { ...trialLessonTexts.ru, ...extra }, en: { ...trialLessonTexts.en, ...extra } });
  const audit = (spec: LessonSpec, extra: Record<string, string> = {}) => auditSpec(spec, { seeds: 60, texts: texts(extra) });

  it("passes the trial itself", () => {
    expect(audit(trialLesson)).toEqual([]);
  });

  it("names a hint that is given the answer, and a hint whose own words hold it", () => {
    const given = swap("plusone", "visible", 0, (made) => ({ hint: { id: "leaky", values: { m: made.summary.values!.m } } }));
    const found = audit(given, { leaky: "Будет {{m}}." }).join("\n");
    // a hint that is given the answer by name is named by that rule alone: the value check reads only the hint's own words
    // (12-ENGINE.md, rule 7, as settled in the design before code)
    expect(found).toContain("is given the number it asks for");
    // a number written into the words is a leak as well, with no place for it to come through
    const written = swap("plusone", "visible", 0, () => ({ hint: { id: "leaky2" } }));
    expect(leaksAnswer("Получится 7, ведь 6 и ещё один", 7)).toBe(true);
    expect(leaksAnswer("Прибавь один", 7)).toBe(false);
    expect(audit(written, { leaky2: "Получится 4, 5, 6, 7, 8 или 9." }).join("\n")).toContain("holds the answer");
  });

  it("names a condition with a number that has no name before it", () => {
    const spec = swap("plusone", "visible", 0, () => ({ condition: { id: "bare", values: { n: 5 } } }));
    expect(audit(spec, { bare: "Блоков в рамке {{n}}. Кладём ещё один." }).join("\n")).toContain("with no name before it");
    expect(unnamedNumbers("Камней 7, деревянных 6")).toEqual(["7", "6"]);
    expect(unnamedNumbers("Каменных блоков: 7. Деревянных блоков: 6.")).toEqual([]);
    expect(unnamedNumbers("Places dans le cadre : 10")).toEqual([]);
  });

  it("names a condition that is given the number the child is asked for", () => {
    const spec = swap("plusone", "visible", 0, (made) => ({ condition: { id: "plusone.visible.condition", values: { n: made.condition.values!.n, m: 5 } } }));
    expect(audit(spec).join("\n")).toMatch(/is given the number it asks for/);
  });

  it("lets a note name its numbers with no 'name:' before them, and names a note that is given the number asked for or holds the answer in its words", () => {
    // the trial's own note ("a + b reads: ...") has bare numbers and passes
    expect(audit(trialLesson)).toEqual([]);
    const given = swap("join", "visible", 0, (made) => ({ note: { id: "join.1.note", values: { a: made.note!.values!.a, b: made.note!.values!.b, sum: made.summary.values!.sum } } }));
    expect(audit(given).join("\n")).toContain("the note of a step is given the number it asks for");
    const written = swap("join", "visible", 0, () => ({ note: { id: "leaky.note" } }));
    expect(audit(written, { "leaky.note": "Получится 4, 5, 6, 7, 8, 9, 10 или 11." }).join("\n")).toContain("holds the answer");
    // a note that stands in no line of the texts is told as a missing line
    const lost = swap("join", "visible", 0, () => ({ note: { id: "no.such.note" } }));
    expect(audit(lost).join("\n")).toContain("no text for no.such.note");
  });

  it("gives the note of a step to its view before the answer and after it, and none to a step with no note, on 1000 seeds", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const lesson = buildLesson(trialLesson, seed);
      for (const step of lesson.steps) {
        const asking = viewOf(lesson, { ...start(lesson), step: step.index });
        const solved = viewOf(lesson, { ...start(lesson), step: step.index, phase: "solved" });
        for (const view of [asking, solved]) {
          expect(view.phase === "finished" ? null : view.note, `seed ${seed} step ${step.index + 1}`).toEqual(step.note ?? null);
        }
      }
    }
  });

  it("names a covered picture that shows the number asked for", () => {
    const spec = swap("plusone", "covered", 0, (made) => ({ before: [{ word: "frame10", shown: ["m"] }, ...made.before] }));
    expect(audit(spec).join("\n")).toContain("shows m at the level covered");
  });

  it("names a value that is not the task's own, a number out of its bounds, and a line missing in one language", () => {
    const wrong = swap("plusone", "visible", 0, () => ({ summary: { id: "plusone.summary", values: { n: 1, m: 2 } } }));
    expect(audit(wrong).join("\n")).toContain("and the task has");
    const outside = { ...trialLesson, kinds: { ...trialKinds, plusone: { ...trialKinds.plusone, generator: { ...trialKinds.plusone.generator, bounds: [{ name: "n", min: 3, max: 5, reason: "x" }, { name: "m", min: 4, max: 9, reason: "x" }] } } } };
    expect(audit(outside).join("\n")).toMatch(/n of plusone is \d, outside 3 to 5/);
    const missing: TextSets = { ru: trialLessonTexts.ru, en: Object.fromEntries(Object.entries(trialLessonTexts.en).filter(([id]) => id !== "join.2.hint")) };
    expect(auditSpec(trialLesson, { seeds: 60, texts: missing }).join("\n")).toContain("en: no text for join.2.hint");
  });

  it("names a bound with no reason, a number with no bound, and a place that has no value", () => {
    const noReason = { ...trialLesson, kinds: { ...trialKinds, plusone: { ...trialKinds.plusone, generator: { ...trialKinds.plusone.generator, bounds: [{ name: "n", min: 3, max: 8, reason: " " }, { name: "m", min: 4, max: 9, reason: "x" }] } } } };
    expect(audit(noReason).join("\n")).toContain("has no reason");
    const noBound = { ...trialLesson, kinds: { ...trialKinds, plusone: { ...trialKinds.plusone, generator: { ...trialKinds.plusone.generator, bounds: [{ name: "n", min: 3, max: 8, reason: "x" }] } } } };
    expect(audit(noBound).join("\n")).toContain("the number m of plusone has no bound");
    expect(audit(trialLesson, { "plusone.summary": "{{n}} + 1 = {{missing}}" }).join("\n")).toContain("has a place with no value");
  });

  it("finds the numbers a text holds and the places in it", () => {
    expect(numbersIn("3 + 4 = 7, и 12")).toEqual([3, 4, 7, 12]);
    expect(placesIn("{{n}} и {{ m }}")).toEqual(["n", "m"]);
    expect(fillLine("{{n}} и {{m}}", { n: 3 })).toBe("3 и {{m}}");
  });
});
