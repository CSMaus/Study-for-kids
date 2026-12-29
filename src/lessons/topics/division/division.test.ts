import { describe, expect, it } from "vitest";
import { askHint, auditBalance, auditSpec, buildLesson, choicesOfStep, emptyProgress, fillEntry, fillLine, holds, idsOf, keep, placesIn, resume, solveEntry, start, submit, viewOf } from "@/lessons/engine";
import type { Lesson, Run, Step } from "@/lessons/engine";
import { TOPICS } from "@/lessons/topics";
import { PLOTS } from "@/lessons/topics/plots";
import { APPROVED_LANGUAGES, approvedTextProblems } from "@/test/approved";
import en from "@/explain/division/lesson.en.json";
import fr from "@/explain/division/lesson.fr.json";
import ko from "@/explain/division/lesson.ko.json";
import ru from "@/explain/division/lesson.ru.json";
import { compareGroup, divisionGroup, formerGroup, hardDivisionGroup, restGroup } from "./groups";
import { FORMER_PLAN, divisionEnd, divisionLesson } from "./lesson";

/**
 * the training of division (the owner, 23.12.2026): the whole table, by 2 to 9, in both meanings, sharing ("поровну на 3", round after round) and grouping ("по 3", row after row),
 * a division with a remainder (17 : 5 = 3, the remainder 2), and a comparison: "на сколько больше" and "во сколько раз больше" on the same blocks, the answer of the one the
 * typical slip at the other. the check of a division is written with both products; a hint opens a step at a time; the choices are four, never absurd
 */

const SEEDS = 300;
const texts: Record<string, Record<string, string>> = { ru: ru.lines, en: en.lines, ko: ko.lines, fr: fr.lines };
const lessons: Lesson[] = Array.from({ length: SEEDS }, (_, seed) => buildLesson(divisionLesson, seed));
const filled = (lang: string, ref: { id: string; values?: Readonly<Record<string, number>> }) => fillLine(texts[lang][ref.id], ref.values);
const at = (lesson: Lesson, step: Step): Run => ({ ...start(lesson), step: step.index });
const levelOf = (lesson: Lesson, task: number) => lesson.steps.find((s) => s.taskIndex === task)!.level;

describe("The training of division", () => {
  it("is started by TOPICS.division.lesson, and since 28.12.2026 has a plot of its own, the last of the village, with its two houses", () => {
    expect(TOPICS.division.lesson).toBe(divisionLesson);
    expect(PLOTS.filter((plot) => plot.id === "division" || plot.lessons.includes("division")).map((plot) => plot.id)).toEqual(["division"]);
    expect(PLOTS[PLOTS.length - 1].id).toBe("division");
  });

  it("has eight tasks: sharing, grouping, a remainder and a comparison at visible, the hard table under a lid, then at numbers", () => {
    for (const lesson of lessons) {
      expect(lesson.tasks.map((t, i) => `${t.kind}:${levelOf(lesson, i)}`)).toEqual([
        "share:visible",
        "group:visible",
        "rest:visible",
        "compare:visible",
        "shareHard:covered",
        "groupHard:covered",
        "share:numbers",
        "groupHard:numbers",
      ]);
    }
  });

  it("covers the whole table: every divisor 2 to 9 with every quotient 2 to 9 but the divisor itself", () => {
    const all = [...divisionGroup.list(), ...hardDivisionGroup.list()];
    expect(all).toHaveLength(56);
    for (const { p, d, q } of all) {
      expect(d * q).toBe(p);
      expect(q).not.toBe(d);
    }
    for (let d = 2; d <= 9; d++) for (let q = 2; q <= 9; q++) if (q !== d) expect(all.some((n) => n.d === d && n.q === q), `${d * q} : ${d}`).toBe(true);
  });

  it("gives every step an entry that holds with its answer; a division divides, a remainder is less than the divisor, and a comparison is k times", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const where = `seed ${lesson.seed} step ${step.index + 1} ${step.kind}`;
        expect(solveEntry(step.entry!), where).toBe(step.answer);
        expect(holds(fillEntry(step.entry!, step.answer)), where).toBe(true);
        const n = lesson.tasks[step.taskIndex].numbers;
        if (step.kind === "rest") {
          expect(n.d * n.q + n.rem, where).toBe(n.p);
          expect(n.rem, where).toBeGreaterThan(0);
          expect(n.rem, where).toBeLessThan(n.d);
        } else if (step.kind === "compare") {
          expect([n.b * n.k, n.a - n.b], where).toEqual([n.a, n.dd]);
          expect(n.k, where).not.toBe(n.dd);
        } else {
          expect(n.d * n.q, where).toBe(n.p);
          expect(step.answer, where).toBe(n.q);
        }
      }
    }
  });

  it("passes every rule of the engine in all four languages and keeps the balance of its groups", () => {
    expect(auditSpec(divisionLesson, { seeds: SEEDS, texts, requireEntry: true })).toEqual([]);
    expect(
      auditBalance(divisionLesson, [
        { group: divisionGroup, expected: 28 },
        { group: hardDivisionGroup, expected: 28 },
        { group: restGroup, expected: restGroup.list().length },
        { group: compareGroup, expected: compareGroup.list().length },
      ]),
    ).toEqual([]);
  });
});

describe("The words of the training of division", () => {
  it("check every division by both products: 12 : 3 = 4, потому что 3 · 4 = 12 и 4 · 3 = 12", () => {
    for (const lesson of lessons.slice(0, 100)) {
      for (const step of lesson.steps.filter((s) => s.kind !== "rest" && s.kind !== "compare")) {
        const { p, d, q } = lesson.tasks[step.taskIndex].numbers;
        expect(filled("ru", step.summary)).toBe(`${p} : ${d} = ${q}, потому что ${d} · ${q} = ${p} и ${q} · ${d} = ${p}`);
      }
    }
  });

  it("say sharing as 'поровну на' rounds and grouping as rows 'по', in the note under the entry", () => {
    for (const lesson of lessons.slice(0, 50)) {
      for (const step of lesson.steps) {
        const { p, d } = lesson.tasks[step.taskIndex].numbers;
        if (step.kind.startsWith("share")) expect(filled("ru", step.note!)).toContain("поровну");
        if (step.kind.startsWith("group")) expect(filled("ru", step.note!)).toContain(`по ${d} в ряд`);
        if (step.kind.startsWith("share") || step.kind.startsWith("group")) expect(filled("ru", step.note!).startsWith(`${p} : ${d}`)).toBe(true);
      }
    }
  });

  it("write a remainder with both products and the remainder: 17 : 5 = 3, остаток 2: 5 · 3 + 2 = 3 · 5 + 2 = 17", () => {
    for (const lesson of lessons.slice(0, 50)) {
      const step = lesson.steps.filter((s) => s.kind === "rest").at(-1)!;
      const { p, d, q, rem } = lesson.tasks[step.taskIndex].numbers;
      expect(filled("ru", step.summary)).toBe(`${p} : ${d} = ${q}, остаток ${rem}: ${d} · ${q} + ${rem} = ${q} · ${d} + ${rem} = ${p}`);
    }
  });

  it("ask 'на сколько' first and 'во сколько раз' second, on the same blocks", () => {
    for (const lesson of lessons.slice(0, 50)) {
      const [more, times] = lesson.steps.filter((s) => s.kind === "compare");
      expect(filled("ru", more.question)).toMatch(/^На сколько/);
      expect(filled("ru", times.question)).toMatch(/^Во сколько раз/);
      expect(more.entry!.op).toBe("−");
      expect(times.entry!.op).toBe(":");
    }
  });

  it("open the hint a level at a time, and no level before the last says the answer", () => {
    for (const lesson of lessons.slice(0, 60)) {
      for (const step of lesson.steps) {
        let run = askHint(lesson, at(lesson, step));
        let view = viewOf(lesson, run);
        if (view.phase === "finished") throw new Error("finished");
        const levels = view.hint!.levels;
        for (let level = 1; level <= levels; level++) {
          const where = `seed ${lesson.seed} step ${step.index + 1} ${step.kind} level ${level}/${levels}`;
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

  it("say the blocks were taken out of the chest once the picture of a hint draws them at numbers", () => {
    for (const lesson of lessons.slice(0, 30)) {
      for (const step of lesson.steps.filter((s) => s.level === "numbers")) {
        const before = viewOf(lesson, at(lesson, step));
        const hinted = viewOf(lesson, askHint(lesson, at(lesson, step)));
        if (before.phase === "finished" || hinted.phase === "finished") throw new Error("finished");
        expect(filled("ru", before.condition)).toContain("их не видно");
        expect(filled("ru", hinted.condition)).not.toContain("их не видно");
      }
    }
  });
});

describe("The choices of the training of division", () => {
  it("are four different numbers with the answer among them, none absurd", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const choices = choicesOfStep(lesson, step);
        const where = `seed ${lesson.seed} step ${step.index + 1} ${step.kind} ${step.answer}: ${choices.join(", ")}`;
        expect(choices, where).toHaveLength(4);
        expect(new Set(choices).size, where).toBe(4);
        expect(choices, where).toContain(step.answer);
        for (const choice of choices) {
          expect(choice, where).toBeGreaterThan(0);
          // the answer of the other question of a comparison is the very slip the step is about, whatever its size
          if (choice !== step.confused) expect(choice, where).toBeLessThanOrEqual(2 * step.answer + 10);
        }
      }
    }
  });

  it("hold, at a comparison, the answer of the other question, and tell it by its own words", () => {
    for (const lesson of lessons.slice(0, 100)) {
      for (const step of lesson.steps.filter((s) => s.kind === "compare")) {
        const n = lesson.tasks[step.taskIndex].numbers;
        const other = step.answer === n.dd ? n.k : n.dd;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        expect(choicesOfStep(lesson, step), where).toContain(other);
        const view = viewOf(lesson, submit(lesson, at(lesson, step), String(other)));
        if (view.phase === "finished") throw new Error("finished");
        expect(view.slip?.kind, where).toBe("op");
        expect(filled("ru", view.slip!.text), where).toMatch(step.answer === n.dd ? /во сколько раз/ : /на сколько/);
      }
    }
  });

  it("tell each slip by its own words, never with the answer in them", () => {
    const told = new Set<string>();
    for (const lesson of lessons.slice(0, 120)) {
      for (const step of lesson.steps) {
        for (const choice of choicesOfStep(lesson, step)) {
          if (choice === step.answer) continue;
          const view = viewOf(lesson, submit(lesson, at(lesson, step), String(choice)));
          if (view.phase === "finished") throw new Error("finished");
          if (!view.slip) continue;
          told.add(view.slip.kind);
          const where = `seed ${lesson.seed} step ${step.index + 1} ${step.kind} ${choice}`;
          for (const lang of Object.keys(texts)) {
            const words = filled(lang, view.slip.text);
            expect(words, `${lang} ${where}`).not.toMatch(/\{\{/);
            expect(words, `${lang} ${where} ${words}`).not.toMatch(new RegExp(`(^|[^\\d])${step.answer}(?!\\d)`));
          }
        }
      }
    }
    expect([...told]).toEqual(expect.arrayContaining(["count", "op"]));
  });
});

describe("A training of division begun before the whole table", () => {
  it("goes on at its step and with its examples, after the new plan came", () => {
    const older = { ...divisionLesson, plan: FORMER_PLAN, older: undefined };
    for (let seed = 0; seed < 20; seed++) {
      const old = buildLesson(older, seed);
      for (const stop of [0, 4, old.steps.length - 1]) {
        const progress = keep(emptyProgress(), divisionLesson.id, old, { ...start(old), step: stop });
        const { lesson, run } = resume(progress, divisionLesson.id, divisionLesson, { freshSeed: 999 });
        const where = `seed ${seed} stop ${stop}`;
        expect(run.step, where).toBe(stop);
        expect(lesson.ids, where).toEqual(old.ids);
        expect(viewOf(lesson, run).phase, where).not.toBe("finished");
      }
    }
  });

  it("keeps the examples of then in the group of the same name and keys", () => {
    expect(formerGroup.name).toBe(divisionGroup.name);
    const now = new Set(divisionGroup.list().map((n) => divisionGroup.key(n)));
    for (const n of formerGroup.list()) if (n.d <= 5) expect(now.has(formerGroup.key(n)), formerGroup.key(n)).toBe(true);
  });

  it("ends with the rows of the last example and flowers", () => {
    for (const lesson of lessons.slice(0, 20)) expect(divisionEnd(lesson).length).toBeGreaterThan(0);
  });
});

describe("The texts of the training of division", () => {
  it("are whole in the four languages, use every line, and have no line the training does not use", () => {
    const files = Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, { lines: texts[code] }]));
    expect(approvedTextProblems(files, idsOf(divisionLesson, 300))).toEqual([]);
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
