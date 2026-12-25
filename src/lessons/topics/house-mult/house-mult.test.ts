import { describe, expect, it } from "vitest";
import { CHOICES, answer, auditBalance, buildLesson, decodeTasks, encodeTasks, idsOf, placesIn, solveEntry, start, viewOf } from "@/lessons/engine";
import type { Lesson } from "@/lessons/engine";
import { APPROVED_LANGUAGES, approvedTextProblems } from "@/test/approved";
import type { BuildPart, BuildWord } from "@/world/vocabulary";
import enA from "@/explain/multiplication/house-a.en.json";
import frA from "@/explain/multiplication/house-a.fr.json";
import koA from "@/explain/multiplication/house-a.ko.json";
import ruA from "@/explain/multiplication/house-a.ru.json";
import enB from "@/explain/multiplication/house-b.en.json";
import frB from "@/explain/multiplication/house-b.fr.json";
import koB from "@/explain/multiplication/house-b.ko.json";
import ruB from "@/explain/multiplication/house-b.ru.json";
import { ROOF_BLOCKS, WALL_BLOCKS } from "../big-house/plan";
import { DEFAULT_GARDENS, KIND_IDS, FRONT_ROW, FRONT_ROWS, GARDEN_SIZES, PART_KINDS, ROOF_ROWS, ROW, SMALL_SIZES, WALL_ROWS, frontRows, houseA, houseB, houseFinale, houseGroup, houseParts, houseSize, roofRows, wallRows } from "./index";
import type { Which } from "./index";

/**
 * the houses of multiplication of the village's size (.local/lesson-houses.md, section 2.2): the walls between the logs nine rows of five, the front three rows of four, the
 * roof eleven columns of five, two gardens; seven tasks, every product of a house another, every block of every part counted against the plan, and a slip that brings another
 * example, the last piece of the walls or the roof keeping its rows and having some of them laid by the rabbits.
 */

const SEEDS = 1000;
const HOUSES = { a: houseA, b: houseB } as const;
const WHICH: readonly Which[] = ["a", "b"];
const TEXTS: Record<Which, Record<string, Record<string, string>>> = {
  a: { ru: ruA.lines, en: enA.lines, ko: koA.lines, fr: frA.lines },
  b: { ru: ruB.lines, en: enB.lines, ko: koB.lines, fr: frB.lines },
};
const lessons: Record<Which, Lesson[]> = {
  a: Array.from({ length: SEEDS }, (_, seed) => buildLesson(houseA, seed)),
  b: Array.from({ length: SEEDS }, (_, seed) => buildLesson(houseB, seed)),
};
const cell = (p: BuildPart): string => (p.kind === "block" ? p.at.join(",") : p.kind === "flower" ? `f${p.at.join(",")}` : "");
const answerOf = (lesson: Lesson, step: number): number => solveEntry(lesson.steps[step].entry!)!;

describe("The rows of the big house of multiplication", () => {
  it("are the walls between the logs as nine rows of five and the front as three rows of four (57 blocks), and the roof as eleven columns of five (55)", () => {
    for (const which of WHICH) {
      const walls = wallRows(which);
      const front = frontRows(which);
      const roof = roofRows(which);
      expect(walls.map((r) => r.length)).toEqual(Array(WALL_ROWS).fill(ROW));
      expect(front.map((r) => r.length)).toEqual(Array(FRONT_ROWS).fill(FRONT_ROW));
      expect(roof.map((r) => r.length)).toEqual(Array(ROOF_ROWS).fill(ROW));
      const all = [...walls.flat(), ...front.flat()].map(cell);
      expect(new Set(all).size).toBe(WALL_BLOCKS);
      expect(new Set(roof.flat().map(cell)).size).toBe(ROOF_BLOCKS);
    }
  });

  it("put every row on a line of its own: one layer of the walls along one wall, one column of the roof at one x", () => {
    for (const which of WHICH) {
      for (const row of wallRows(which)) {
        const ats = row.map((p) => (p.kind === "block" ? p.at : [0, 0, 0]));
        expect(new Set(ats.map((a) => a[1])).size).toBe(1);
        expect(new Set(ats.map((a) => a[0])).size === 1 || new Set(ats.map((a) => a[2])).size === 1).toBe(true);
      }
      for (const row of roofRows(which)) expect(new Set(row.map((p) => (p.kind === "block" ? p.at[0] : 0))).size).toBe(1);
    }
  });
});

describe("The tasks of the houses of multiplication, on 1000 seeds", () => {
  it("are seven in the order of building, the walls in two pieces of 9 rows of 5, the roof in two of 11 rows of 5, the front 3 rows of 4, and the gardens of their sizes", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which]) {
        expect(lesson.tasks.map((t) => t.kind)).toEqual(PART_KINDS.map((part) => KIND_IDS[part]));
        const [w1, w2, front, r1, r2, garden, small] = lesson.tasks.map((t) => t.numbers);
        expect(w1.all + w2.all).toBe(WALL_ROWS);
        expect(r1.all + r2.all).toBe(ROOF_ROWS);
        for (const n of [w1, w2, r1, r2]) expect([n.c, n.k]).toEqual([ROW, 0]);
        expect([front.all, front.c]).toEqual([FRONT_ROWS, FRONT_ROW]);
        expect(GARDEN_SIZES).toContain(garden.c);
        expect(SMALL_SIZES).toContain(small.c);
        for (const t of lesson.tasks) expect(t.numbers.total).toBe(t.numbers.r * t.numbers.c);
      }
    }
  });

  it("have every product of a house another (agreement 29)", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which]) {
        const totals = lesson.tasks.map((t) => t.numbers.total);
        expect(new Set(totals).size, `${which} ${lesson.seed}`).toBe(totals.length);
      }
    }
  });

  it("have the answer r times c, and put up exactly that many parts after it, in rows of c, after the parts built", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 100)) {
        lesson.steps.forEach((step, i) => {
          const { r, c, total } = lesson.tasks[i].numbers;
          expect(answerOf(lesson, i)).toBe(total);
          const own = step.after[step.after.length - 1].params as unknown as BuildWord;
          expect(own.parts.length).toBe(r * c);
          expect(own.building).toBe(r * c);
          expect(own.rowSize).toBe(c);
        });
      }
    }
  });

  it("write what the picture lays: the blocks of a row first, then the rows, in the entry and in every text of every language; the total shows both records of the same rows (23.12.2026)", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 100)) {
        lesson.steps.forEach((step, i) => {
          const own = step.after[step.after.length - 1].params as unknown as BuildWord;
          const rows = own.parts.length / own.rowSize!;
          expect(step.entry, `${which} ${i}`).toMatchObject({ left: own.rowSize, op: "·", right: rows });
          for (const lang of APPROVED_LANGUAGES) {
            const say = (id: string, values: Record<string, number | string> = {}) => TEXTS[which][lang][id].replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(values[name]));
            const product = `${own.rowSize} · ${rows}`;
            for (const line of [step.record, step.note!, step.summary]) expect(say(line.id, line.values as Record<string, number>), `${which} ${lang} ${line.id}`).toContain(product);
            // the line of the total: the rows first and then the row, equal to the record of the task, and the total, so either way of writing it is met with no conflict
            expect(say(step.summary.id, step.summary.values as Record<string, number>), `${which} ${lang}`).toMatch(new RegExp(`: ${rows} · ${own.rowSize} = ${product} = ${rows * own.rowSize!}$`));
          }
        });
      }
    }
  });

  it("take the examples of the group of the house, held level by the engine's own check (E14, E15, E18)", () => {
    for (const which of WHICH) {
      const group = houseGroup(which);
      expect(auditBalance(HOUSES[which], [{ group, expected: group.list().length }]), which).toEqual([]);
    }
  });
});

describe("A slip in a house of multiplication", () => {
  it("brings another example after one slip, on whichever step it is, on 300 seeds", () => {
    for (const which of WHICH) {
      const missed: string[] = [];
      let alike = 0;
      for (let seed = 0; seed < 300; seed++) {
        const built = buildLesson(HOUSES[which], seed);
        for (let at = 0; at < PART_KINDS.length; at++) {
          const run = { ...start(built), step: at };
          const after = answer(HOUSES[which], built, run, String(answerOf(built, at) + 1));
          if (after.run.feedback !== "another") missed.push(`${seed}:${at}:${built.ids[at]}`);
          const totals = after.lesson.tasks.map((t) => t.numbers.total);
          if (new Set(totals).size < totals.length) alike++;
        }
      }
      expect(missed, which).toEqual([]);
      // the products of the house stay all apart but for a few slips, most of them on the small garden, which has two examples only (3 · 2 after 2 · 3 in the big one):
      // measured on 23.12.2026, 113 of 2100 in the house a
      expect(alike / (300 * PART_KINDS.length), which).toBeLessThan(0.07);
    }
  });

  it("builds nothing and brings another example; the last piece of the walls or the roof, and the front, keep their rows and have some laid by the rabbits, so the answer is another; a slip on every step of 30 houses", () => {
    for (const which of WHICH) {
      let rest = 0;
      let swaps = 0;
      // a house whose products are no longer all apart: only when a slip found no other example under agreement 29, and never the product of an example a slip put out
      let alike = 0;
      // every first slip on a step brings another example (the owner, 23.12.2026)
      const missed: string[] = [];
      for (const seed of Array.from({ length: 30 }, (_, n) => n + 1)) {
        let lesson = buildLesson(HOUSES[which], seed);
        let run = start(lesson);
        for (let step = 0; step < PART_KINDS.length; step++) {
          const right = answerOf(lesson, step);
          const after = answer(HOUSES[which], lesson, run, String(right + 1));
          expect(after.run.phase).toBe("asking");
          if (after.run.feedback !== "another") missed.push(`${seed}:${step}:${lesson.ids[step]}`);
          if (after.run.feedback === "another") {
            const now = after.lesson.tasks[step].numbers;
            expect(after.lesson.ids.slice(0, step)).toEqual(lesson.ids.slice(0, step));
            expect(answerOf(after.lesson, step)).not.toBe(right);
            swaps++;
            const totals = after.lesson.tasks.map((t) => t.numbers.total);
            if (new Set(totals).size < totals.length) alike++;
            const put = after.run.swapped!.map((s) => s.key);
            for (const key of put) expect(after.lesson.ids).not.toContain(key);
            if (now.k > 0) {
              rest++;
              expect(["walls2", "front", "roof2"]).toContain(PART_KINDS[step]);
              expect(now.all).toBe(lesson.tasks[step].numbers.all);
            }
          }
          lesson = after.lesson;
          run = after.run;
          const done = answer(HOUSES[which], lesson, run, String(answerOf(lesson, step)));
          expect(done.run.phase).toBe("solved");
          lesson = done.lesson;
          // on to the next step as `next` goes: the slips of a part are counted afresh (25.12.2026: a second slip on one part may chip the house, so they must not run on)
          run = { ...done.run, phase: "asking", step: step + 1, wrong: 0, hintShown: false, feedback: null };
          if (step === PART_KINDS.length - 1) break;
        }
      }
      // a slip on every step uses up the few examples of the small parts: then the slip is told as in a lesson and the hint is pointed to (measured on 23.12.2026: 24 of
      // 210 in the house a, every one of them on a part with two examples or fewer left)
      expect(missed.length / (30 * PART_KINDS.length), which).toBeLessThan(0.15);
      expect(swaps + missed.length, which).toBe(30 * PART_KINDS.length);
      expect(alike, which).toBeLessThanOrEqual(swaps);
      expect(rest, which).toBeGreaterThan(20);
    }
  });
});

describe("The answers of a house of multiplication", () => {
  it("are four to choose from on every step, the answer among them, all apart", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 100)) {
        for (let step = 0; step < PART_KINDS.length; step++) {
          const view = viewOf(lesson, { ...start(lesson), step });
          if (view.phase === "finished") break;
          expect(view.choices).toHaveLength(CHOICES);
          expect(view.choices).toContain(answerOf(lesson, step));
          expect(new Set(view.choices).size).toBe(CHOICES);
        }
      }
    }
  });
});

describe("The finished house of multiplication", () => {
  it("has the gardens of its lesson, the default gardens for a lesson of an older plan, and fits the site of the village, 16 by 13", () => {
    for (const which of WHICH) {
      const lesson = lessons[which][3];
      const flowers = houseParts(which, lesson.seed).flatMap((w) => (w.word === "build" ? w.parts.filter((p) => p.kind === "flower") : []));
      const [garden, small] = [lesson.tasks[5].numbers, lesson.tasks[6].numbers];
      expect(flowers.length).toBe(garden.total + small.total);
      const old = houseParts(which, 1, ["p1:2x5", "nothing"]).flatMap((w) => (w.word === "build" ? w.parts.filter((p) => p.kind === "flower") : []));
      expect(old.length).toBe(2 * DEFAULT_GARDENS.garden + 3 * DEFAULT_GARDENS.small);
      expect(houseFinale(which, 1).some((w) => w.word === "finale")).toBe(true);
      const [w, d] = houseSize(which);
      expect(w).toBeLessThanOrEqual(16);
      expect(d).toBeLessThanOrEqual(13);
    }
  });
});

describe("The links of homework of a house of multiplication", () => {
  it("give back the same examples", () => {
    const lesson = lessons.a[17];
    const code = encodeTasks(lesson);
    expect(decodeTasks(HOUSES.a, code)).toEqual(lesson.ids);
  });
});

describe("The texts of the houses of multiplication", () => {
  it("are whole in the four languages, use every line, and have no line the houses do not use", () => {
    for (const which of WHICH) {
      const files = Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, { lines: TEXTS[which][code] }]));
      const ids = new Set(idsOf(HOUSES[which], 300));
      // the lines of the rows left after a slip: a lesson is never made with them, a replaced example is
      for (const id of ["condition.walls.rest", "condition.front.rest", "condition.roof.rest", "question.rest"]) ids.add(id);
      for (let r = 2; r <= 9; r++) ids.add(`hint.${r}`).add(`summary.${r}`);
      expect(approvedTextProblems(files, [...ids]), which).toEqual([]);
    }
  });

  it("have the same places of values in every language", () => {
    for (const which of WHICH) {
      for (const [id, line] of Object.entries(TEXTS[which].ru)) {
        for (const lang of ["en", "ko", "fr"]) expect(placesIn(TEXTS[which][lang][id]).sort(), `${which} ${lang} ${id}`).toEqual(placesIn(line).sort());
      }
    }
  });
});
