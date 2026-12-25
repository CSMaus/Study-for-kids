import { describe, expect, it } from "vitest";
import { CHOICES, answer, auditBalance, buildLesson, decodeTasks, encodeTasks, factId, fillEntry, holds, idsOf, placesIn, solveEntry, start, stepOf, viewOf } from "@/lessons/engine";
import type { BalanceGroup, Lesson } from "@/lessons/engine";
import { APPROVED_LANGUAGES, approvedTextProblems } from "@/test/approved";
import type { BuildPart, BuildWord, Picture as WorldPicture } from "@/world/vocabulary";
import enA from "@/explain/addition/house-a.en.json";
import frA from "@/explain/addition/house-a.fr.json";
import koA from "@/explain/addition/house-a.ko.json";
import ruA from "@/explain/addition/house-a.ru.json";
import enB from "@/explain/addition/house-b.en.json";
import frB from "@/explain/addition/house-b.fr.json";
import koB from "@/explain/addition/house-b.ko.json";
import ruB from "@/explain/addition/house-b.ru.json";
import { additionAcrossTenGroup } from "../addition/groups";
import { BACK_POSTS, COLUMN, ROOF_BLOCKS, WALL_BLOCKS, columnBack, frameParts, frontThings } from "../big-house/plan";
import { subtractionGroup } from "../subtraction/groups";
import { BECAME, CHAIN_SIZES, FORMS, LAID, LAST_MOST, TASK_BLOCKS, MISSING, PART_COUNT, PIECES, PIECE_LEAST, PIECE_MOST, haveRange, houseALesson, houseBLesson, houseFinale, houseParts, houseSize, roofOf, wallChain, wallsWithFront } from "./index";
import type { Which } from "./index";

/**
 * the houses of addition and subtraction of the village's size (.local/lesson-houses.md, section 2.1): eight tasks, four pieces of the walls and four of the roof, every piece 11
 * to 18 blocks so every task goes through ten, the pieces of a chain closing it exactly. every block of every part is counted against the plan, every number of every task
 * against its bounds, the examples held level by the engine's own check, and a slip brings another example that never comes back.
 */

const SEEDS = 1000;
const HOUSES = { a: houseALesson, b: houseBLesson } as const;
const WHICH: readonly Which[] = ["a", "b"];
const TEXTS: Record<Which, Record<string, Record<string, string>>> = {
  a: { ru: ruA.lines, en: enA.lines, ko: koA.lines, fr: frA.lines },
  b: { ru: ruB.lines, en: enB.lines, ko: koB.lines, fr: frB.lines },
};
const lessons: Record<Which, Lesson[]> = {
  a: Array.from({ length: SEEDS }, (_, seed) => buildLesson(houseALesson, seed)),
  b: Array.from({ length: SEEDS }, (_, seed) => buildLesson(houseBLesson, seed)),
};

const blocks = (parts: readonly BuildPart[]) => parts.filter((p) => p.kind === "block");
const cell = (p: BuildPart): string => (p.kind === "block" ? p.at.join(",") : "");
const answerOf = (lesson: Lesson, step: number): number => solveEntry(lesson.steps[step].entry!)!;

describe("The plan of the big house", () => {
  it("has 257 blocks: a frame of 98 (61 logs, 19 of the course, 18 of the gables), walls of 57, a front slope with its ridge of 55, a back slope of 44 and a chimney of 3", () => {
    for (const which of WHICH) {
      const frame = blocks(frameParts(which));
      const roof = roofOf(which);
      expect(frame.length, which).toBe(98);
      expect(wallChain(which).parts.length).toBe(WALL_BLOCKS);
      expect(roof.parts.length).toBe(ROOF_BLOCKS);
      expect(roof.extras.length).toBe(44 + 3);
      expect(frame.length + WALL_BLOCKS + ROOF_BLOCKS + roof.extras.length, which).toBe(257);
    }
  });

  it("has the walls with 12 windows and a block in every other cell between the logs, no cell twice; the back wall five cells between its two posts", () => {
    for (const which of WHICH) {
      const walls = wallChain(which).parts;
      expect(new Set(walls.map(cell)).size).toBe(WALL_BLOCKS);
      expect(walls.filter((p) => p.kind === "block" && p.material === "window").length, which).toBe(12);
      const frame = new Set(blocks(frameParts(which)).map(cell));
      for (const i of BACK_POSTS) for (const y of [2, 3, 4]) expect(frame.has(`${i},${y},-3`), `${which} post ${i} ${y}`).toBe(true);
      for (const p of walls) expect(frame.has(cell(p)), `${which} ${cell(p)}`).toBe(false);
    }
  });

  it("lays every block of a chain next to the block before it, or across a log of the frame", () => {
    for (const which of WHICH) {
      for (const chain of [wallChain(which), roofOf(which)]) {
        const cells = chain.parts.map((p) => (p.kind === "block" ? p.at : [0, 0, 0]));
        for (let n = 1; n < cells.length; n++) {
          const [a, b] = [cells[n - 1], cells[n]];
          const far = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
          expect(far, `${which} block ${n}`).toBeLessThanOrEqual(3);
        }
      }
    }
  });

  it("grows the back slope and the chimney with the last block of their column, and the door, the porch and the boxes with the last block of the walls", () => {
    for (const which of WHICH) {
      const roof = roofOf(which);
      for (const extra of roof.extras) expect((extra.along + 1) % COLUMN, which).toBe(0);
      expect(columnBack(which, 2).length).toBe(4 + 3);
      const walls = wallsWithFront(which);
      const front = frontThings(which);
      expect(walls.extras.filter((e) => e.along === WALL_BLOCKS - 1).length).toBe(front.length);
    }
  });
});

describe("The tasks of the houses of addition and subtraction", () => {
  it("are eight on every seed: four pieces of the walls and four of the roof, each of 11 to 18 blocks, the last of a chain at most 14, the pieces of a chain closing what the rabbits left", () => {
    expect(TASK_BLOCKS).toEqual([CHAIN_SIZES[0] - LAID[0], CHAIN_SIZES[1] - LAID[1]]);
    for (const which of WHICH) {
      for (const lesson of lessons[which]) {
        const sizes = lesson.tasks.map((t) => t.numbers.n);
        expect(sizes).toHaveLength(PART_COUNT);
        for (const n of sizes) {
          expect(n).toBeGreaterThanOrEqual(PIECE_LEAST);
          expect(n).toBeLessThanOrEqual(PIECE_MOST);
        }
        expect(sizes[PIECES - 1]).toBeLessThanOrEqual(LAST_MOST);
        expect(sizes[PART_COUNT - 1]).toBeLessThanOrEqual(LAST_MOST);
        expect(sizes.slice(0, PIECES).reduce((a, b) => a + b, 0), `${which} ${lesson.seed}`).toBe(TASK_BLOCKS[0]);
        expect(sizes.slice(PIECES).reduce((a, b) => a + b, 0), `${which} ${lesson.seed}`).toBe(TASK_BLOCKS[1]);
      }
    }
  });

  it("have the numbers of their forms: h from max(2, n - 9) to min(9, n - 2), d = n - h, the form of the house's plan, the last of each chain missing", () => {
    for (const which of WHICH) {
      expect(FORMS[which][PIECES - 1]).toBe(MISSING);
      expect(FORMS[which][PART_COUNT - 1]).toBe(MISSING);
      for (const lesson of lessons[which]) {
        lesson.tasks.forEach((task, i) => {
          const { n, h, d, form } = task.numbers;
          const range = haveRange(n);
          expect(h).toBeGreaterThanOrEqual(range.min);
          expect(h).toBeLessThanOrEqual(range.max);
          expect(d).toBe(n - h);
          expect(form).toBe(FORMS[which][i]);
        });
      }
    }
  });

  it("have an entry that is a true equality whose mark is the number asked for, and the blocks that grow in are the answer, numbered from h + 1, after the h that stand", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 200)) {
        const start = [...LAID];
        lesson.steps.forEach((step, i) => {
          const { n, h, d, form } = lesson.tasks[i].numbers;
          expect(holds(fillEntry(step.entry!, form === MISSING ? d : n))).toBe(true);
          expect(answerOf(lesson, i)).toBe(form === MISSING ? d : n);
          const own = step.after[step.after.length - 1].params as unknown as BuildWord;
          expect(own.parts.length).toBe(n);
          expect(own.placed).toBe(h);
          expect(own.building).toBe(d);
          const before = step.before[step.before.length - 1].params as unknown as BuildWord;
          expect(before.placed).toBe(h);
          expect(before.building).toBe(0);
          const chain = i < PIECES ? 0 : 1;
          const first = (i < PIECES ? wallsWithFront(which) : roofOf(which)).parts[start[chain]];
          expect(cell(own.parts[0])).toBe(cell(first));
          start[chain] += n;
        });
      }
    }
  });

  it("take the examples of the lessons' groups, held level by the engine's own check: none twice, none with the same three numbers (E14, E15, E18)", () => {
    const problems: string[] = [];
    for (const which of WHICH) {
      const reach = new Set(lessons[which].flatMap((lesson) => lesson.tasks.map((task) => task.fact!.id)));
      const sumsOf = new Set(lessons[which].flatMap((l) => l.tasks.filter((t) => t.numbers.form === BECAME).map((t) => t.fact!.id)));
      const narrow = (group: typeof additionAcrossTenGroup) => ({ ...group, list: () => group.list().filter((numbers) => reach.has(factId(group.name, group.key(numbers)))) });
      const groups: BalanceGroup[] = [
        { group: narrow(additionAcrossTenGroup), expected: narrow(additionAcrossTenGroup).list().length },
        { group: narrow(subtractionGroup), expected: narrow(subtractionGroup).list().length },
      ];
      expect(sumsOf.size, which).toBeGreaterThan(10);
      problems.push(...auditBalance(HOUSES[which], groups).map((p) => `${which}: ${p}`));
    }
    expect(problems).toEqual([]);
  });
});

describe("A slip in a house of addition and subtraction", () => {
  it("builds nothing, and brings another example for the same piece that never comes back in the house; its answer is another at least most of the time", () => {
    for (const which of WHICH) {
      let otherAnswer = 0;
      let swaps = 0;
      const missed: string[] = [];
      for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]) {
        let lesson = buildLesson(HOUSES[which], seed);
        let run = start(lesson);
        const seen: string[] = [];
        for (let step = 0; step < PART_COUNT; step++) {
          const right = answerOf(lesson, step);
          seen.push(lesson.ids[step]);
          const after = answer(HOUSES[which], lesson, run, String(right + 1));
          expect(after.run.phase, `${which} ${seed} ${step}`).toBe("asking");
          expect(after.run.step).toBe(step);
          if (after.run.feedback !== "another") missed.push(`${seed}:${step}:${lesson.ids[step]}`);
          if (after.run.feedback === "another") {
            swaps++;
            const n = after.lesson.tasks[step].numbers.n;
            expect(after.lesson.ids.slice(0, step)).toEqual(lesson.ids.slice(0, step));
            expect(seen).not.toContain(after.lesson.ids[step]);
            if (answerOf(after.lesson, step) !== right) otherAnswer++;
            const sizes = after.lesson.tasks.map((t) => t.numbers.n);
            expect(sizes.slice(0, PIECES).reduce((a, b) => a + b, 0)).toBe(TASK_BLOCKS[0]);
            expect(sizes.slice(PIECES).reduce((a, b) => a + b, 0)).toBe(TASK_BLOCKS[1]);
            expect(n).toBeGreaterThanOrEqual(PIECE_LEAST);
          }
          lesson = after.lesson;
          run = after.run;
          const done = answer(HOUSES[which], lesson, run, String(answerOf(lesson, step)));
          expect(done.run.phase).toBe("solved");
          // on to the next step as `next` goes: the slips of a part are counted afresh (25.12.2026: the fourth slip on one part may chip the house, so they must not run on)
          run = { ...done.run, phase: "asking", step: step + 1, wrong: 0, hintShown: false, feedback: null };
          lesson = done.lesson;
          if (step === PART_COUNT - 1) break;
        }
      }
      expect(missed, which).toEqual([]);
      expect(swaps, which).toBe(160);
      expect(otherAnswer / swaps, which).toBeGreaterThan(0.6);
    }
  });

  it("is replaced at most three times on one piece, then told as in a lesson", () => {
    let lesson = buildLesson(houseALesson, 7);
    let run = start(lesson);
    const told: string[] = [];
    for (let n = 0; n < 5; n++) {
      const after = answer(houseALesson, lesson, run, "0");
      told.push(after.run.feedback ?? "");
      lesson = after.lesson;
      run = after.run;
    }
    expect(told.slice(0, 3)).toEqual(["another", "another", "another"]);
    expect(told.slice(3).every((f) => f === "almost" || f === "advice")).toBe(true);
  });
});

describe("The answers of a house of addition and subtraction", () => {
  it("are four to choose from on every step, the answer among them, all apart, none below 1", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 100)) {
        let run = start(lesson);
        for (let step = 0; step < PART_COUNT; step++) {
          const view = viewOf(lesson, run);
          if (view.phase === "finished") break;
          expect(view.choices).toHaveLength(CHOICES);
          expect(view.choices).toContain(answerOf(lesson, step));
          expect(new Set(view.choices).size).toBe(CHOICES);
          for (const c of view.choices!) expect(c).toBeGreaterThan(0);
          run = { ...run, step: step + 1 };
          expect(stepOf(lesson, run)?.index ?? PART_COUNT).toBe(step + 1 < PART_COUNT ? step + 1 : PART_COUNT);
        }
      }
    }
  });
});

describe("The finished house of addition and subtraction", () => {
  it("is the same for every seed and fits the site of the village, 16 by 13", () => {
    for (const which of WHICH) {
      const one: WorldPicture = houseParts(which, 1);
      expect(houseParts(which, 99)).toEqual(one);
      expect(houseFinale(which, 5).some((w) => w.word === "finale")).toBe(true);
      const [w, d] = houseSize(which);
      expect(w).toBeLessThanOrEqual(16);
      expect(d).toBeLessThanOrEqual(13);
    }
  });
});

describe("The links of homework of a house of addition and subtraction", () => {
  it("give back the same examples, and a changed sign is no list", () => {
    const lesson = lessons.b[11];
    const code = encodeTasks(lesson);
    expect(code).toHaveLength(8 * 2 + 2);
    expect(decodeTasks(HOUSES.b, code)).toEqual(lesson.ids);
    const broken = `${code.slice(0, 3)}${code[3] === "A" ? "B" : "A"}${code.slice(4)}`;
    expect(decodeTasks(HOUSES.b, broken)).toBeNull();
  });
});

describe("The texts of the houses of addition and subtraction", () => {
  it("are whole in the four languages, use every line, and have no line the house does not use, for both houses", () => {
    for (const which of WHICH) {
      const files = Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, { lines: TEXTS[which][code] }]));
      expect(approvedTextProblems(files, idsOf(HOUSES[which], 300)), which).toEqual([]);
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
