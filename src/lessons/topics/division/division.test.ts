import { describe, expect, it } from "vitest";
import { auditBalance, auditSpec, buildLesson, capacity, decodeTasks, encodeTasks, entryText, fillEntry, fillLine, holds, idsOf, numbersIn, placesIn, solveEntry } from "@/lessons/engine";
import type { Lesson, Picture } from "@/lessons/engine";
import { TOPICS } from "@/lessons/topics";
import { PLOTS } from "@/lessons/topics/plots";
import { APPROVED_LANGUAGES, approvedTextProblems } from "@/test/approved";
import { cameraFor, screenOf } from "@/world/cameras";
import { countItems, describe as sceneOf, rowPlace } from "@/world/vocabulary";
import type { Item, Picture as WorldPicture, Word } from "@/world/vocabulary";
import en from "@/explain/division/lesson.en.json";
import fr from "@/explain/division/lesson.fr.json";
import ko from "@/explain/division/lesson.ko.json";
import ru from "@/explain/division/lesson.ru.json";
import { divisionGroup } from "./groups";
import { divisionEnd, divisionLesson } from "./lesson";
import { rowGapFor } from "./pictures";

/**
 * the training of division, on 1000 seeds: every example divides evenly, the dividend is at most 30 and the divisor 2 to 6,
 * nine steps at the three levels, the entry reads p : r = ? and is solved by the blocks in a row, a picture before the answer
 * at covered and numbers shows nothing to count a row by, the rows fit the lesson's camera, a hint never holds the answer and
 * leads to a check by multiplication, and the texts are whole in four languages.
 */

const SEEDS = 1000;
const texts: Record<string, Record<string, string>> = { ru: ru.lines, en: en.lines, ko: ko.lines, fr: fr.lines };
const lessons: Lesson[] = Array.from({ length: SEEDS }, (_, seed) => buildLesson(divisionLesson, seed));
const filled = (lang: string, ref: { id: string; values?: Readonly<Record<string, number>> }) => fillLine(texts[lang][ref.id], ref.values);

const worldPicture = (picture: Picture): WorldPicture => picture.map(({ word, params }) => ({ word, ...params }) as unknown as Word);
type Block = Extract<Item, { kind: "block" }>;
const scene = (picture: Picture) => sceneOf(worldPicture(picture));
const blocksOf = (picture: Picture): Block[] => scene(picture).items.filter((i): i is Block => i.kind === "block");

describe("The training of division in the registry", () => {
  it("is started as the others, by TOPICS.division.lesson, and has no plot and no houses in the village", () => {
    expect(TOPICS.division.lesson).toBe(divisionLesson);
    expect(TOPICS.division.lesson.id).toBe("division/lesson");
    expect(PLOTS.some((plot) => plot.id === "division" || plot.lessons.includes("division"))).toBe(false);
  });
});

describe("The numbers of the training of division", () => {
  it("have nine tasks and nine steps: the three kinds at visible, at covered and at numbers, in that order", () => {
    for (const lesson of lessons) {
      expect(lesson.tasks).toHaveLength(9);
      expect(lesson.steps.map((s) => `${s.kind}:${s.level}`)).toEqual([
        "by2:visible",
        "by3:visible",
        "by4to6:visible",
        "by2:covered",
        "by3:covered",
        "by4to6:covered",
        "by2:numbers",
        "by3:numbers",
        "by4to6:numbers",
      ]);
    }
  });

  it("always divide evenly, with a dividend up to 30, a divisor of 2 to 6, and ask for the blocks in a row, on 1000 seeds", () => {
    const rows = { by2: [2, 2], by3: [3, 3], by4to6: [4, 6] } as const;
    for (const lesson of lessons) {
      for (const task of lesson.tasks) {
        const { r, c, p } = task.numbers;
        const where = `seed ${lesson.seed} ${task.kind}`;
        expect(p % r, where).toBe(0);
        expect(p / r, where).toBe(c);
        expect(p, where).toBeLessThanOrEqual(30);
        expect(r, where).toBeGreaterThanOrEqual(rows[task.kind as keyof typeof rows][0]);
        expect(r, where).toBeLessThanOrEqual(rows[task.kind as keyof typeof rows][1]);
        expect(c, where).toBeGreaterThanOrEqual(2);
        // the answer is never the number of rows, so that it never stands in a hint
        expect(c, where).not.toBe(r);
      }
      for (const step of lesson.steps) expect(step.answer).toBe(lesson.tasks[step.taskIndex].numbers.c);
    }
  });

  it("have 24 examples in the group, each divides evenly, and every kind enough of them for a lesson", () => {
    expect(divisionGroup.list()).toHaveLength(24);
    for (const { p, r, c } of divisionGroup.list()) expect(r * c).toBe(p);
    expect(capacity(divisionLesson.kinds.by2.generator)).toBe(7);
    expect(capacity(divisionLesson.kinds.by3.generator)).toBe(7);
    expect(capacity(divisionLesson.kinds.by4to6.generator)).toBe(10);
  });

  it("never give an example twice in a lesson", () => {
    for (const lesson of lessons) {
      const keys = lesson.tasks.map((t) => `${t.numbers.p}:${t.numbers.r}`);
      expect(new Set(keys).size, `seed ${lesson.seed}`).toBe(keys.length);
    }
  });

  it("pass every rule of the engine on 1000 seeds, in all four languages, with an entry at every step", () => {
    expect(auditSpec(divisionLesson, { seeds: SEEDS, texts, requireEntry: true })).toEqual([]);
  });

  it("hold the balance of 30 lessons on the group", () => {
    expect(auditBalance(divisionLesson, [{ group: divisionGroup, expected: 24 }])).toEqual([]);
    expect(auditBalance(divisionLesson, [{ group: divisionGroup, expected: 24 }], { runs: 10, seeds: 50 })).toEqual([]);
  });

  it("name every example of a lesson in a list and give it back from the list", () => {
    for (const lesson of lessons.slice(0, 100)) {
      const names = decodeTasks(divisionLesson, encodeTasks(lesson));
      expect(names, `seed ${lesson.seed}`).toEqual(lesson.ids);
      expect(buildLesson(divisionLesson, 0, names!).tasks.map((t) => t.numbers)).toEqual(lesson.tasks.map((t) => t.numbers));
    }
  });
});

describe("The entry of every step of the training of division", () => {
  it("reads p : r = ?, the record says the same in every language, and only the blocks of a row make it true", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const { r, c, p } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        expect(step.asks, where).toBe("c");
        expect(step.entry, where).toEqual({ left: p, op: ":", right: r, result: "?" });
        expect(entryText(step.entry!), where).toBe(`${p} : ${r} = ?`);
        expect(solveEntry(step.entry!), where).toBe(c);
        expect(holds(fillEntry(step.entry!, c)), where).toBe(true);
        expect(holds(fillEntry(step.entry!, c + 1)), where).toBe(false);
        for (const lang of Object.keys(texts)) expect(filled(lang, step.record), lang).toBe(`${p} : ${r} = ?`);
        expect(filled("ru", step.question)).toBe("Сколько блоков в каждом ряду?");
      }
    }
  });
});

describe("The pictures of the training of division", () => {
  it("draw, at visible, r rows of c blocks with the gap of multiplication, every number open", () => {
    for (const lesson of lessons.slice(0, 200)) {
      for (const step of lesson.steps.filter((s) => s.level === "visible")) {
        const { r, c } = lesson.tasks[step.taskIndex].numbers;
        const blocks = blocksOf(step.before);
        expect(blocks).toHaveLength(r * c);
        expect(new Set(blocks.map((b) => b.at[2])).size).toBe(r);
        expect(step.before[0].params).toMatchObject({ rows: r, perRow: c, gap: rowGapFor(r) });
        expect(step.before.flatMap((item) => item.shown ?? []).sort()).toEqual(["c", "p", "r"]);
      }
    }
  });

  it("show, at covered, one lid over every row and not one block, and at numbers one chest only, naming nothing", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.level !== "visible")) {
        const shown = scene(step.before);
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        expect(blocksOf(step.before), where).toHaveLength(0);
        if (step.level === "covered") expect([countItems(shown, "lid"), countItems(shown, "chest")], where).toEqual([1, 0]);
        else expect([shown.items.length, countItems(shown, "chest")], where).toEqual([1, 1]);
        for (const item of step.before) expect(item.shown ?? [], where).toEqual([]);
      }
    }
  });

  it("open every row in the picture of a hint and put the rows down after the answer, one block after another", () => {
    for (const lesson of lessons.slice(0, 200)) {
      for (const step of lesson.steps.filter((s) => s.level !== "visible")) {
        const { p } = lesson.tasks[step.taskIndex].numbers;
        expect(blocksOf(step.hintPicture!)).toHaveLength(p);
        const after = blocksOf(step.after);
        expect(after.map((b) => b.order ?? -1).sort((a, b) => a - b)).toEqual(Array.from({ length: p }, (_, i) => i));
      }
    }
  });

  it("end with the rows of the last example and flowers", () => {
    for (const lesson of lessons.slice(0, 50)) {
      const { r, c } = lesson.tasks[lesson.tasks.length - 1].numbers;
      const end = divisionEnd(lesson);
      expect(end.map((item) => item.word)).toEqual(["rows", "decor"]);
      expect(blocksOf(end)).toHaveLength(r * c);
    }
  });

  it("fit whole in the lesson's camera, with the gap of visible and without, for every example of the group", () => {
    const ASPECTS = [760 / 835, 390 / 350, 1.8];
    const problems: string[] = [];
    for (const { r, c } of divisionGroup.list()) {
      for (const gap of [0, rowGapFor(r)]) {
        for (const aspect of ASPECTS) {
          const screen = screenOf(cameraFor("lesson", aspect), aspect, 1);
          const [x0, z0] = rowPlace(r, c, 0, 0, gap);
          const [, zLast] = rowPlace(r, c, r - 1, 0, gap);
          for (const x of [x0 - 0.5, x0 + c - 0.5])
            for (const z of [z0 - 0.5, zLast + 0.5])
              for (const y of [0.5, 1.5]) {
                const spot = screen([x, y, z]);
                if (!spot || spot.x < 0 || spot.x > aspect || spot.y < 0 || spot.y > 1) problems.push(`${r} rows of ${c}, gap ${gap}, at ${aspect.toFixed(2)}`);
              }
        }
      }
    }
    expect([...new Set(problems)]).toEqual([]);
  });
});

describe("The hints and the summaries of the training of division", () => {
  it("never hold the answer, in any language, on 1000 seeds, and lead to a check by multiplication: r · ? = p", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const { r, p } = lesson.tasks[step.taskIndex].numbers;
        for (const lang of Object.keys(texts)) {
          const line = filled(lang, step.hint);
          expect(numbersIn(line), `${lang} ${line}`).not.toContain(step.answer);
          expect(line.endsWith(`${r} · ? = ${p}`), `${lang} ${line}`).toBe(true);
        }
        expect(step.hint.values).toEqual({ p, r });
      }
    }
  });

  it("write, after a right answer, p : r = c and its check r · c = p, in every language", () => {
    for (const lesson of lessons.slice(0, 200)) {
      for (const step of lesson.steps) {
        const { r, c, p } = lesson.tasks[step.taskIndex].numbers;
        for (const lang of Object.keys(texts)) {
          const line = filled(lang, step.summary);
          expect(line.startsWith(`${p} : ${r} = ${c}`), `${lang} ${line}`).toBe(true);
          expect(line, `${lang} ${line}`).toContain(`${r} · ${c} = ${p}`);
        }
      }
    }
  });

  it("name, in the condition, the whole and the rows: a line of what the blocks do, then the numbers", () => {
    for (const lesson of lessons.slice(0, 50)) {
      for (const step of lesson.steps) {
        const { r, p } = lesson.tasks[step.taskIndex].numbers;
        const [intro, numbers, ...rest] = filled("ru", step.condition).split("\n");
        expect(rest).toEqual([]);
        expect(intro).not.toMatch(/\d/);
        expect(numbers).toBe(`Всего блоков: ${p}. Рядов: ${r}.`);
        expect(filled("ru", step.note!)).toBe(`${p} : ${r} читается так: ${p} разделить на ${r}`);
      }
    }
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

  it("name every number with its name before it in the condition, in every language", () => {
    for (const lang of Object.keys(texts)) {
      for (const id of ["div.visible.condition", "div.covered.condition", "div.numbers.condition"]) {
        const line = fillLine(texts[lang][id], { p: 12, r: 3 });
        expect(line.replace(/\p{L}\s*[:：]\s*\d+/gu, ""), `${lang} ${id}`).not.toMatch(/\d/);
      }
    }
  });
});
