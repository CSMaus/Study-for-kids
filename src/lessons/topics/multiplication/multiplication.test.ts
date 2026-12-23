import { describe, expect, it } from "vitest";
import { askHint, auditBalance, auditSpec, buildLesson, choicesOfStep, emptyProgress, fillEntry, fillLine, holds, idsOf, keep, placesIn, resume, solveEntry, start, submit, viewOf } from "@/lessons/engine";
import type { Lesson, Run, Step } from "@/lessons/engine";
import { TOPICS } from "@/lessons/topics";
import { APPROVED_LANGUAGES, approvedTextProblems } from "@/test/approved";
import en from "@/explain/multiplication/lesson.en.json";
import fr from "@/explain/multiplication/lesson.fr.json";
import ko from "@/explain/multiplication/lesson.ko.json";
import ru from "@/explain/multiplication/lesson.ru.json";
import { formerGroup, hardGroup, middleGroup, multiplicationGroup } from "./groups";
import { multiplicationEnd, multiplicationLesson } from "./lesson";

/**
 * the training of multiplication (the owner, 23.12.2026): the whole table 2 to 9 by 2 to 9, brought in a step at a time: 2 and 5 rows counted row by row, 3 and 4 rows from
 * a known neighbour (3 · 7 = 2 · 7 + 7) or by doubling (4 · 7 = 2 · 7 + 2 · 7), the hard facts from 5 rows and more, doubling of four rows, and the nines as ten less one.
 * every product is written in both orders; a hint opens a step at a time and says the answer at no level; a slip is told by its own words; the choices are four, never absurd
 */

const SEEDS = 300;
const texts: Record<string, Record<string, string>> = { ru: ru.lines, en: en.lines, ko: ko.lines, fr: fr.lines };
const lessons: Lesson[] = Array.from({ length: SEEDS }, (_, seed) => buildLesson(multiplicationLesson, seed));
const filled = (lang: string, ref: { id: string; values?: Readonly<Record<string, number>> }) => fillLine(texts[lang][ref.id], ref.values);
/** a run standing at a step, as a child who came to it */
const at = (lesson: Lesson, step: Step): Run => ({ ...start(lesson), step: step.index });

describe("The training of multiplication", () => {
  it("is started by TOPICS.multiplication.lesson", () => {
    expect(TOPICS.multiplication.lesson).toBe(multiplicationLesson);
  });

  it("has eight tasks: 2 or 5 rows, 3 or 4 rows, two hard facts, all at visible, then rows under a lid, then one of each at numbers", () => {
    for (const lesson of lessons) {
      expect(lesson.tasks.map((t, i) => `${t.kind}:${lesson.steps.find((s) => s.taskIndex === i)!.level}`)).toEqual([
        "rows:visible",
        "mid:visible",
        "hard:visible",
        "hard:visible",
        "rows:covered",
        "rows:numbers",
        "mid:numbers",
        "hard:numbers",
      ]);
    }
  });

  it("covers the whole table 2 to 9 by 2 to 9 with its three groups, each pair of factors once", () => {
    const pairs = [...multiplicationGroup.list(), ...middleGroup.list(), ...hardGroup.list()].map(({ r, c }) => `${Math.min(r, c)}x${Math.max(r, c)}`);
    expect(new Set(pairs).size).toBe(pairs.length);
    const table: string[] = [];
    for (let x = 2; x <= 9; x++) for (let y = x; y <= 9; y++) table.push(`${x}x${y}`);
    expect([...pairs].sort()).toEqual(table.sort());
  });

  it("gives every step an entry that holds with its answer, and the last step of an example its product", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const where = `seed ${lesson.seed} step ${step.index + 1} ${step.kind}`;
        expect(solveEntry(step.entry!), where).toBe(step.answer);
        expect(holds(fillEntry(step.entry!, step.answer)), where).toBe(true);
        const last = lesson.steps.filter((s) => s.taskIndex === step.taskIndex).at(-1)!;
        const { r, c, p } = lesson.tasks[step.taskIndex].numbers;
        expect(last.answer, where).toBe(p);
        expect(r * c, where).toBe(p);
      }
    }
  });

  it("gives the hard facts by their own way: nines as ten less one, eights by doubling, sixes and sevens from five rows", () => {
    for (const lesson of lessons) {
      for (const task of lesson.tasks.filter((t) => t.kind === "hard")) {
        const { r, c, p, way, r1, p1, p2 } = task.numbers;
        const where = `seed ${lesson.seed} ${r} · ${c}`;
        if (c === 9) expect([way, p1 - p2], where).toEqual([3, p]);
        else expect(p1 + p2, where).toBe(p);
        if (c !== 9 && r === 8) expect([way, r1], where).toEqual([2, 4]);
        if (c !== 9 && r !== 8) expect([way, r1], where).toEqual([1, 5]);
      }
    }
  });

  it("passes every rule of the engine in all four languages and keeps the balance of its groups", () => {
    expect(auditSpec(multiplicationLesson, { seeds: SEEDS, texts, requireEntry: true })).toEqual([]);
    expect(
      auditBalance(multiplicationLesson, [
        { group: multiplicationGroup, expected: 15 },
        { group: middleGroup, expected: 11 },
        { group: hardGroup, expected: 10 },
      ]),
    ).toEqual([]);
  });
});

describe("The words of the training of multiplication", () => {
  it("write every product in both orders after the answer: 3 · 4 = 4 · 3 = 12", () => {
    for (const lesson of lessons.slice(0, 100)) {
      for (const step of lesson.steps) {
        const last = lesson.steps.filter((s) => s.taskIndex === step.taskIndex).at(-1)!;
        if (last !== step) continue;
        const { r, c, p } = lesson.tasks[step.taskIndex].numbers;
        for (const lang of Object.keys(texts)) {
          const line = filled(lang, step.summary);
          expect(line, `${lang} ${line}`).toContain(`${r} · ${c} = ${c} · ${r} = `);
          expect(line.endsWith(`= ${p}`), `${lang} ${line}`).toBe(true);
        }
      }
    }
    const three = lessons.find((lesson) => lesson.tasks.some((t) => t.numbers.r === 3 && t.numbers.c === 4));
    const task = three!.tasks.findIndex((t) => t.numbers.r === 3 && t.numbers.c === 4);
    expect(filled("ru", three!.steps.filter((s) => s.taskIndex === task).at(-1)!.summary).startsWith("3 ряда по 4: 3 · 4 = 4 · 3 = ")).toBe(true);
  });

  it("open the hint a level at a time, and no level before the last says the answer", () => {
    for (const lesson of lessons.slice(0, 60)) {
      for (const step of lesson.steps) {
        let run = askHint(lesson, at(lesson, step));
        let view = viewOf(lesson, run);
        if (view.phase === "finished") throw new Error("finished");
        const levels = view.hint!.levels;
        for (let level = 1; level <= levels; level++) {
          const where = `seed ${lesson.seed} step ${step.index + 1} level ${level}/${levels}`;
          expect(view.hint!.level, where).toBe(level);
          for (const lang of Object.keys(texts)) {
            const words = view.hint!.lines.map((line) => filled(lang, line)).join(" ");
            expect(words, `${lang} ${where} ${words}`).not.toMatch(new RegExp(`(^|[^\\d])${step.answer}(?!\\d)`));
          }
          run = askHint(lesson, run);
          view = viewOf(lesson, run);
          if (view.phase === "finished") throw new Error("finished");
        }
      }
    }
  });

  it("says the blocks are out of the chest once the picture of a hint draws them at numbers", () => {
    for (const lesson of lessons.slice(0, 30)) {
      for (const step of lesson.steps.filter((s) => s.level === "numbers")) {
        const before = viewOf(lesson, at(lesson, step));
        const hinted = viewOf(lesson, askHint(lesson, at(lesson, step)));
        if (before.phase === "finished" || hinted.phase === "finished") throw new Error("finished");
        expect(before.condition.id).toBe(step.condition.id);
        expect(filled("ru", before.condition)).toContain("их не видно");
        expect(filled("ru", hinted.condition)).toContain("достали из сундука");
      }
    }
  });
});

describe("The choices of the training of multiplication", () => {
  it("are four different numbers with the answer among them, none absurd: no number far past the answer, none a tiny part of it", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const choices = choicesOfStep(lesson, step);
        const where = `seed ${lesson.seed} step ${step.index + 1} ${step.answer}: ${choices.join(", ")}`;
        expect(choices, where).toHaveLength(4);
        expect(new Set(choices).size, where).toBe(4);
        expect(choices, where).toContain(step.answer);
        for (const choice of choices) {
          expect(choice, where).toBeGreaterThan(0);
          expect(choice, where).toBeLessThanOrEqual(2 * step.answer + 10);
          if (step.answer >= 20) expect(choice * 3, where).toBeGreaterThanOrEqual(step.answer);
        }
      }
    }
  });

  it("tell each slip by its own words, which name the step and never the answer: a row too many or too few, the factors added, one off, the parts", () => {
    const told = new Set<string>();
    for (const lesson of lessons.slice(0, 120)) {
      for (const step of lesson.steps) {
        for (const choice of choicesOfStep(lesson, step)) {
          if (choice === step.answer) continue;
          const view = viewOf(lesson, submit(lesson, at(lesson, step), String(choice)));
          if (view.phase === "finished") throw new Error("finished");
          const where = `seed ${lesson.seed} step ${step.index + 1} ${step.kind} ${choice}`;
          expect(view.feedback, where).not.toBe("right");
          if (!view.slip) continue;
          told.add(view.slip.kind);
          // the factors added are those of the entry of the step: the whole example, or its first part
          if (view.slip.kind === "sum") expect(choice, where).toBe((step.entry!.left as number) + (step.entry!.right as number));
          if (view.slip.kind === "count") expect(Math.abs(choice - step.answer), where).toBe(1);
          for (const lang of Object.keys(texts)) {
            const words = filled(lang, view.slip.text);
            expect(words, `${lang} ${where}`).not.toMatch(/\{\{/);
            expect(words, `${lang} ${where} ${words}`).not.toMatch(new RegExp(`(^|[^\\d])${step.answer}(?!\\d)`));
          }
        }
      }
    }
    expect([...told].sort()).toEqual(expect.arrayContaining(["count", "row", "sum"]));
  });
});

describe("A training of multiplication begun before the whole table", () => {
  it("goes on at its step and with its examples, after the new plan came", () => {
    const older = { ...multiplicationLesson, plan: multiplicationLesson.older![0], older: undefined };
    for (let seed = 0; seed < 20; seed++) {
      const old = buildLesson(older, seed);
      for (const stop of [0, 4, old.steps.length - 1]) {
        const progress = keep(emptyProgress(), multiplicationLesson.id, old, { ...start(old), step: stop });
        const { lesson, run } = resume(progress, multiplicationLesson.id, multiplicationLesson, { freshSeed: 999 });
        const where = `seed ${seed} stop ${stop}`;
        expect(run.step, where).toBe(stop);
        expect(lesson.ids, where).toEqual(old.ids);
        expect(viewOf(lesson, run).phase, where).not.toBe("finished");
      }
    }
  });

  it("keeps the examples of then in the group of the same name, so that what the account knows of them still counts", () => {
    expect(formerGroup.name).toBe(multiplicationGroup.name);
    const now = new Set(multiplicationGroup.list().map((n) => multiplicationGroup.key(n)));
    expect(formerGroup.list().filter((n) => now.has(formerGroup.key(n))).length).toBeGreaterThan(0);
  });

  it("ends with the rows of the last example and flowers", () => {
    for (const lesson of lessons.slice(0, 20)) expect(multiplicationEnd(lesson).length).toBeGreaterThan(0);
  });
});

describe("The texts of the training of multiplication", () => {
  it("are whole in the four languages, use every line, and have no line the training does not use", () => {
    const files = Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, { lines: texts[code] }]));
    expect(approvedTextProblems(files, idsOf(multiplicationLesson, 300))).toEqual([]);
  });

  it("have the same places of values in every language", () => {
    for (const [id, line] of Object.entries(texts.ru)) {
      for (const lang of ["en", "ko", "fr"]) expect(placesIn(texts[lang][id]).sort(), `${lang} ${id}`).toEqual(placesIn(line).sort());
    }
  });

  it("hold no long dash, no Cyrillic outside Russian, and never the word lesson", () => {
    for (const lang of Object.values(texts)) for (const line of Object.values(lang)) expect(line).not.toMatch(/[–—]|урок|lesson|leçon|수업/i);
    for (const lang of ["en", "ko", "fr"]) for (const line of Object.values(texts[lang])) expect(line, lang).not.toMatch(/\p{Script=Cyrillic}/u);
  });
});
