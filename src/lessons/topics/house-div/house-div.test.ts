import { describe, expect, it } from "vitest";
import { CHOICES, answer, buildLesson, decodeTasks, encodeTasks, idsOf, placesIn, solveEntry, start, viewOf } from "@/lessons/engine";
import type { Lesson } from "@/lessons/engine";
import { APPROVED_LANGUAGES, approvedTextProblems } from "@/test/approved";
import type { BuildWord, Picture } from "@/world/vocabulary";
import enA from "@/explain/division/house-a.en.json";
import frA from "@/explain/division/house-a.fr.json";
import koA from "@/explain/division/house-a.ko.json";
import ruA from "@/explain/division/house-a.ru.json";
import enB from "@/explain/division/house-b.en.json";
import frB from "@/explain/division/house-b.fr.json";
import koB from "@/explain/division/house-b.ko.json";
import ruB from "@/explain/division/house-b.ru.json";
import { ROOF_BLOCKS } from "../big-house/plan";
import { houseParts as addsubParts } from "../house-addsub";
import { GARDEN_SIZES, KIND_IDS, PART_KINDS, SMALL_SIZES, houseParts as multParts } from "../house-mult";
import { DIVISORS, FRONT_TOTAL, MEASURE, WALLS_TOTAL, houseA, houseB, houseFinale, houseParts, houseSize } from "./index";

/**
 * the houses of division (28.12.2026): seven parts as the house of multiplication has them, each a division within the table, the house a by 2, 5 and 10, the house b by 3, 4,
 * 6, 7, 8 and 9; the pieces of the walls close 45 blocks and those of the roof 55; every dividend of a house another; a slip brings another example; the houses look like no
 * other house of the village
 */

type Which = "a" | "b";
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
const answerOf = (lesson: Lesson, step: number): number => solveEntry(lesson.steps[step].entry!)!;
/** the lines only a replaced example uses: a house is never begun with them */
const AFTER_A_SLIP = ["walls", "front", "roof", "small"].flatMap((family) => ["measure", "share"].map((form) => `condition.${family}.${form}.rest`));

describe("The tasks of the houses of division, on 1000 seeds", () => {
  it("are seven in the order of building, each a division within the table by a divisor of its house, with no rest", () => {
    for (const which of WHICH) {
      const met = new Set<number>();
      for (const lesson of lessons[which]) {
        expect(lesson.tasks.map((t) => t.kind)).toEqual(PART_KINDS.map((part) => KIND_IDS[part]));
        for (const t of lesson.tasks) {
          const { whole, k, total, d, q, c, r } = t.numbers;
          expect(k).toBe(0);
          expect(total).toBe(whole);
          expect(DIVISORS[which]).toContain(d);
          expect(d * q).toBe(total);
          expect(q).toBeGreaterThanOrEqual(2);
          expect(q).toBeLessThanOrEqual(10);
          expect(r * c).toBe(total);
          met.add(d);
        }
      }
      // every divisor of the house is met
      expect([...met].sort((x, y) => x - y), which).toEqual([...DIVISORS[which]]);
    }
  });

  it("close the walls (45 blocks) and the roof (55) in two pieces, take the front whole (12), and give the gardens true rows", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which]) {
        const [w1, w2, front, r1, r2, garden, small] = lesson.tasks.map((t) => t.numbers);
        expect(w1.whole + w2.whole).toBe(WALLS_TOTAL);
        expect(r1.whole + r2.whole).toBe(ROOF_BLOCKS);
        expect(front.whole).toBe(FRONT_TOTAL);
        expect(GARDEN_SIZES).toContain(garden.c);
        expect(garden.r).toBe(2);
        expect(SMALL_SIZES).toContain(small.c);
        expect(small.r).toBe(3);
      }
    }
  });

  it("have every dividend of a house another, and both forms of division in the houses", () => {
    for (const which of WHICH) {
      const forms = new Set<number>();
      for (const lesson of lessons[which]) {
        const totals = lesson.tasks.map((t) => t.numbers.total);
        expect(new Set(totals).size, `${which} ${lesson.seed}`).toBe(totals.length);
        for (const t of lesson.tasks) forms.add(t.numbers.form);
      }
      expect(forms.size, which).toBe(2);
    }
  });

  it("write the division asked, total : d, with the quotient for the answer, and put up exactly the dividend, in groups the form names", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 100)) {
        lesson.steps.forEach((step, i) => {
          const { total, d, q, form } = lesson.tasks[i].numbers;
          expect(step.entry).toMatchObject({ left: total, op: ":", right: d, result: "?" });
          expect(answerOf(lesson, i)).toBe(q);
          expect(step.answer).toBe(q);
          const own = step.after[step.after.length - 1].params as unknown as BuildWord;
          expect(own.parts.length).toBe(total);
          expect(own.building).toBe(total);
          expect(own.rowSize).toBe(form === MEASURE ? d : q);
          for (const lang of APPROVED_LANGUAGES) {
            const say = (id: string, values: Record<string, number> = {}) => TEXTS[which][lang][id].replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(values[name]));
            expect(say(step.summary.id, step.summary.values as Record<string, number>), `${which} ${lang}`).toContain(`${total} : ${d} = ${q}`);
            expect(say(step.condition!.id, step.condition!.values as Record<string, number>), `${which} ${lang}`).toContain(String(total));
          }
        });
      }
    }
  });
});

describe("A slip in a house of division", () => {
  it("builds nothing and brings another example, with another answer where the part has one; a slip on every step of 30 houses", () => {
    for (const which of WHICH) {
      let swaps = 0;
      let rest = 0;
      const missed: string[] = [];
      let sameAnswer = 0;
      for (const seed of Array.from({ length: 30 }, (_, n) => n + 1)) {
        let lesson = buildLesson(HOUSES[which], seed);
        let run = start(lesson);
        for (let step = 0; step < PART_KINDS.length; step++) {
          const right = answerOf(lesson, step);
          const after = answer(HOUSES[which], lesson, run, String(right + 1));
          expect(after.run.phase).toBe("asking");
          if (after.run.feedback === "another") {
            swaps++;
            expect(after.lesson.ids.slice(0, step)).toEqual(lesson.ids.slice(0, step));
            expect(after.lesson.ids[step]).not.toBe(lesson.ids[step]);
            if (answerOf(after.lesson, step) === right) sameAnswer++;
            const now = after.lesson.tasks[step].numbers;
            expect(DIVISORS[which]).toContain(now.d);
            expect(now.d * now.q).toBe(now.total);
            if (now.k > 0) {
              rest++;
              expect(["walls2", "front", "roof2", "small"]).toContain(PART_KINDS[step]);
              expect(now.whole).toBe(lesson.tasks[step].numbers.whole);
            }
          } else missed.push(`${seed}:${step}:${lesson.ids[step]}`);
          lesson = after.lesson;
          run = after.run;
          const done = answer(HOUSES[which], lesson, run, String(answerOf(lesson, step)));
          expect(done.run.phase).toBe("solved");
          lesson = done.lesson;
          run = { ...done.run, phase: "asking", step: step + 1, wrong: 0, hintShown: false, feedback: null };
          if (step === PART_KINDS.length - 1) break;
        }
      }
      console.log(`house-div ${which}: ${swaps} swaps, ${rest} with blocks laid, ${sameAnswer} with the same answer, ${missed.length} with no other example`);
      expect(missed.length / (30 * PART_KINDS.length), which).toBeLessThan(0.15);
      expect(swaps + missed.length, which).toBe(30 * PART_KINDS.length);
      expect(sameAnswer / swaps, which).toBeLessThan(0.2);
    }
  });
});

describe("The answers of a house of division", () => {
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

describe("The finished house of division", () => {
  const materials = (picture: Picture): string => {
    const seen = new Set<string>();
    for (const word of picture) if (word.word === "build") for (const part of word.parts) if (part.kind === "block") seen.add(part.material);
    return [...seen].sort().join(",");
  };

  it("has the gardens of its tasks, the cat at its end, and fits the site of the village, 16 by 13", () => {
    for (const which of WHICH) {
      const lesson = lessons[which][3];
      const flowers = houseParts(which, lesson.seed).flatMap((w) => (w.word === "build" ? w.parts.filter((p) => p.kind === "flower") : []));
      expect(flowers.length).toBe(lesson.tasks[5].numbers.whole + lesson.tasks[6].numbers.whole);
      expect(houseFinale(which, 1).some((w) => w.word === "finale")).toBe(true);
      const [w, d] = houseSize(which);
      expect(w).toBeLessThanOrEqual(16);
      expect(d).toBeLessThanOrEqual(13);
    }
  });

  it("looks like no house of addition or multiplication: other materials of the walls and the roof together, with no material the world did not have", () => {
    const others = new Set(WHICH.flatMap((which) => [materials(addsubParts(which)), materials(multParts(which, 1))]));
    const own = WHICH.map((which) => materials(houseParts(which, 1)));
    for (const look of own) expect(others.has(look), look).toBe(false);
    expect(new Set(own).size).toBe(2);
    expect(own[0]).toContain("roofBlue");
    expect(own[1]).toContain("roofPink");
  });
});

describe("The links of homework of a house of division", () => {
  it("give back the same examples", () => {
    for (const which of WHICH) {
      const lesson = lessons[which][17];
      expect(decodeTasks(HOUSES[which], encodeTasks(lesson))).toEqual(lesson.ids);
    }
  });
});

describe("The texts of the houses of division", () => {
  it("are whole in the four languages, use every line, and have no line the houses do not use", () => {
    const ids = new Set([...idsOf(houseA, 300), ...idsOf(houseB, 300), ...AFTER_A_SLIP]);
    for (const which of WHICH) {
      const files = Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, { lines: TEXTS[which][code] }]));
      expect(approvedTextProblems(files, [...ids]), which).toEqual([]);
    }
  });

  it("have the same places of values in every language, no long dash, and are the same in both houses", () => {
    for (const which of WHICH) {
      for (const [id, line] of Object.entries(TEXTS[which].ru)) {
        for (const lang of ["en", "ko", "fr"]) expect(placesIn(TEXTS[which][lang][id]).sort(), `${which} ${lang} ${id}`).toEqual(placesIn(line).sort());
      }
      for (const lang of APPROVED_LANGUAGES) for (const line of Object.values(TEXTS[which][lang])) expect(line).not.toMatch(/[—–]/);
    }
    for (const lang of APPROVED_LANGUAGES) expect(TEXTS.a[lang]).toEqual(TEXTS.b[lang]);
  });
});
