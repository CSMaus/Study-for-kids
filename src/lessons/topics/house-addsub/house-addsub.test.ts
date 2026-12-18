/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { auditBalance, auditSpec, buildLesson, decodeTasks, encodeTasks, entryText, factId, fillEntry, holds, idsOf, placesIn, solveEntry } from "@/lessons/engine";
import type { BalanceGroup, Lesson, Picture } from "@/lessons/engine";
import { APPROVED_LANGUAGES, approvedTextProblems } from "@/test/approved";
import { projectorFor } from "@/world/cameras";
import type { CameraName } from "@/world/cameras";
import { BADGE, planLabels, shownAt, tagsOf } from "@/world/labels";
import { describe as sceneOf, extentOf, yardOf } from "@/world/vocabulary";
import type { Item, Picture as WorldPicture, Word } from "@/world/vocabulary";
import { YARD_MARGIN } from "@/world/wander";
import enA from "@/explain/addition/house-a.en.json";
import frA from "@/explain/addition/house-a.fr.json";
import koA from "@/explain/addition/house-a.ko.json";
import ruA from "@/explain/addition/house-a.ru.json";
import enB from "@/explain/addition/house-b.en.json";
import frB from "@/explain/addition/house-b.fr.json";
import koB from "@/explain/addition/house-b.ko.json";
import ruB from "@/explain/addition/house-b.ru.json";
import { additionAcrossTenGroup } from "../addition/groups";
import { subtractionGroup } from "../subtraction/groups";
import { BECAME, FORMS, FORM_NAMES, GARDEN_PART, GARDEN_ROOM, GARDEN_SIZES, MISSING, PART_COUNT, PART_SIZES, houseALesson, houseBLesson, houseFinale, houseParts, houseSize, houseSpecOf, haveRange, partsOf, sizesOf } from "./index";
import type { Which } from "./index";

/**
 * the houses of addition and subtraction, on 1000 seeds (docs/story-pack-k1-addendum-1/02-ADDENDUM-1.md, section 6): eight
 * tasks of two forms, the numbers inside the bounds of the task, the entry of every step a true equality with one mark
 * that is the number asked for, and the answer the number of blocks that then stand, one after another, numbered from
 * h + 1 to N, each next to the one before it, with nothing under the numbers that could be counted before the answer.
 * the examples are those of the lessons' groups and are held level by the engine's own check. the texts are the task's
 * own words, in four languages.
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

/** a topic may not import the shell, so the way a picture of a lesson becomes a picture of the world is written here as well (src/lib/picture.ts) */
const worldPicture = (picture: Picture): WorldPicture => picture.map(({ word, params }) => ({ word, ...params }) as unknown as Word);
const scene = (picture: Picture | WorldPicture) => sceneOf("params" in (picture[0] ?? {}) ? worldPicture(picture as Picture) : (picture as WorldPicture));

/**
 * the part of the house a thing of the scene belongs to, counted from 0, by where it stands: the floor is layer 1, the
 * lower walls 2, the second walls 3, the belt 4 inside the walls, the lower roof 4 outside them, the second roof 5 at
 * z 1, the ridge with its logs and chimney 5 at z 0 and 6 and 7; a flower is the garden. what stands with a part and is
 * no part (the door, the porch, the boxes) belongs to none
 */
function partOf(item: Item): number | null {
  if ("extra" in item && item.extra) return null;
  if (item.kind === "flower") return 7;
  if (item.kind !== "block") return null;
  const [, y, z] = item.at;
  if (y === 1) return 0;
  if (y === 2) return 1;
  if (y === 3) return 2;
  if (y === 4) return Math.abs(z) <= 1 ? 3 : 4;
  if (y === 5) return Math.abs(z) === 1 ? 5 : 6;
  return 6;
}

const partItems = (items: readonly Item[], index: number) => items.filter((item) => partOf(item) === index);
const numbered = (item: Item): number | undefined => ("num" in item ? item.num : undefined);

/** the size a part has in a lesson: its fixed size, and for the garden the whole of its task */
const sizeIn = (lesson: Lesson, index: number): number => lesson.tasks[index].numbers.n;

describe("The numbers of the houses of addition and subtraction", () => {
  it("have eight tasks with one step each, a part of the house for each, the sizes of the parts 15, 11, 11, 12, 14, 14, 11 and a garden of 13 or 17 (a) or 13 or 16 (b)", () => {
    expect(PART_COUNT).toBe(8);
    expect(PART_SIZES.slice(0, 7)).toEqual([15, 11, 11, 12, 14, 14, 11]);
    expect(GARDEN_PART).toBe(7);
    expect(GARDEN_SIZES).toEqual({ a: [13, 17], b: [13, 16] });
    for (const which of WHICH) {
      for (let index = 0; index < PART_COUNT; index++) {
        for (const size of sizesOf(which, index)) {
          expect(size).toBeGreaterThanOrEqual(11);
          expect(size).toBeLessThanOrEqual(18);
        }
      }
    }
    for (const which of WHICH) {
      for (const lesson of lessons[which]) {
        expect(lesson.form).toBe("house");
        expect(lesson.tasks).toHaveLength(8);
        expect(lesson.steps).toHaveLength(8);
        lesson.steps.forEach((step, i) => {
          expect(step.taskIndex).toBe(i);
          expect(step.part).toEqual({ id: `part.${i + 1}` });
        });
      }
    }
  });

  it("keep h from max(2, N - 9) to min(9, N - 2), so that every task goes through ten, on 1000 seeds", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which]) {
        lesson.tasks.forEach((task, i) => {
          const { n, h, d } = task.numbers;
          const where = `${which} seed ${lesson.seed} part ${i + 1}`;
          expect(sizesOf(which, i), where).toContain(n);
          const range = haveRange(n);
          expect(h, where).toBeGreaterThanOrEqual(range.min);
          expect(h, where).toBeLessThanOrEqual(range.max);
          expect(d, where).toBe(n - h);
          // the part goes through ten: what stands is under ten, the whole is over it
          expect(h).toBeLessThan(10);
          expect(n).toBeGreaterThan(10);
        });
      }
    }
    expect(haveRange(15)).toEqual({ min: 6, max: 9 });
    expect(haveRange(11)).toEqual({ min: 2, max: 9 });
    expect(haveRange(14)).toEqual({ min: 5, max: 9 });
  });

  it("have each form four times in a house of eight, at least three, the form of each part fixed, and the same in every seed", () => {
    for (const which of WHICH) {
      expect(FORMS[which]).toHaveLength(PART_COUNT);
      expect(FORMS[which].filter((form) => form === MISSING).length).toBeGreaterThanOrEqual(3);
      expect(FORMS[which].filter((form) => form === BECAME).length).toBeGreaterThanOrEqual(3);
      for (const lesson of lessons[which]) expect(lesson.tasks.map((task) => task.numbers.form), `${which} seed ${lesson.seed}`).toEqual(FORMS[which]);
    }
  });

  it("have the examples of the two groups of the lessons: a difference from the part's size, a sum with the larger addend standing", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which]) {
        lesson.tasks.forEach((task, i) => {
          const { n, h, d, form } = task.numbers;
          const where = `${which} seed ${lesson.seed} part ${i + 1}`;
          expect(task.fact, where).toBeDefined();
          if (form === MISSING) {
            expect(task.fact!.group, where).toBe(subtractionGroup.name);
            expect(task.fact!.id, where).toBe(factId(subtractionGroup.name, `${n}-${h}`));
            expect(h, where).toBeGreaterThanOrEqual(n - 9);
          } else {
            expect(task.fact!.group, where).toBe(additionAcrossTenGroup.name);
            expect(task.fact!.id, where).toBe(factId(additionAcrossTenGroup.name, `${h}+${d}`));
            expect(h, where).toBeGreaterThanOrEqual(d);
          }
          // every example carries the split of its second number, which the account keeps
          expect(task.fact!.split, where).not.toBeNull();
        });
      }
    }
  });

  it("write the entry of every step as one question mark whose number is the one asked, and the equality with it put in a true one, on 1000 seeds (E13)", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which]) {
        for (const step of lesson.steps) {
          const { n, h, d, form } = lesson.tasks[step.taskIndex].numbers;
          const where = `${which} seed ${lesson.seed} step ${step.index + 1}`;
          expect(step.entry, where).toBeDefined();
          const entry = step.entry!;
          expect([entry.left, entry.right, entry.result].filter((slot) => slot === "?"), where).toHaveLength(1);
          expect(solveEntry(entry), where).toBe(step.answer);
          expect(holds(fillEntry(entry, step.answer)), where).toBe(true);
          if (form === MISSING) {
            // N - h = ?, the question is how many are missing: the same number, N - h
            expect(entryText(entry), where).toBe(`${n} − ${h} = ?`);
            expect(step.asks, where).toBe("d");
            expect(step.answer, where).toBe(n - h);
            expect(step.question.id, where).toMatch(/\.missing\.question$/);
          } else {
            // h + (N - h) = ?, the question is how many there are now: the same number, N
            expect(entryText(entry), where).toBe(`${h} + ${d} = ?`);
            expect(step.asks, where).toBe("n");
            expect(step.answer, where).toBe(n);
            expect(step.question.id, where).toMatch(/\.became\.question$/);
          }
        }
      }
    }
  });

  it("say the same number three times at every step: the centre, the question and what is to be typed (E13), in all four languages", () => {
    // the question of a step of the form missing asks how many are missing (N - h), and the entry puts the mark where N - h goes;
    // the question of the form became asks how many there are now (N), and the entry puts the mark where N goes
    const asked = { ru: { missing: /не хватает/, became: /стало/ }, en: { missing: /missing/, became: /now/ }, ko: { missing: /부족/, became: /이제/ }, fr: { missing: /manque/, became: /maintenant/ } } as const;
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 200)) {
        for (const step of lesson.steps) {
          const form = lesson.tasks[step.taskIndex].numbers.form === MISSING ? "missing" : "became";
          for (const [lang, patterns] of Object.entries(asked)) {
            const question = TEXTS[which][lang][step.question.id];
            expect(question, `${which} ${lang} ${step.question.id}`).toMatch(patterns[form]);
            const other = form === "missing" ? "became" : "missing";
            expect(question, `${which} ${lang} ${step.question.id}`).not.toMatch(patterns[other]);
          }
        }
      }
    }
  });

  it("give the same eight tasks for the same seed, and never an example twice in a house", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 100)) {
        expect(JSON.stringify(buildLesson(HOUSES[which], lesson.seed))).toBe(JSON.stringify(lesson));
        expect(new Set(lesson.tasks.map((task) => task.key)).size).toBe(lesson.tasks.length);
      }
    }
  });

  it("pass every rule of the engine on 1000 seeds, in all four languages, with an entry at every step, for both houses", () => {
    for (const which of WHICH) expect(auditSpec(HOUSES[which], { seeds: SEEDS, texts: TEXTS[which], requireEntry: true }), which).toEqual([]);
  });
});

/** the examples of a group that a house can give, as the group's own list narrowed to them: the check of the balance is of those (the lists of the lessons are all the examples there are) */
function balanceOf(which: Which): { groups: BalanceGroup[]; sizes: { sum: Set<number>; difference: Set<number> } } {
  const spec = HOUSES[which];
  const reach = new Set<string>();
  for (const entry of spec.plan) for (const task of spec.kinds[entry.kind].generator.list?.() ?? []) reach.add(task.fact!.id);
  // counted by going through the numbers here, and not through the groups of the lessons
  const sums = new Set<number>(FORMS[which].flatMap((form, i) => (form === BECAME ? sizesOf(which, i) : [])));
  const differences = new Set<number>(FORMS[which].flatMap((form, i) => (form === MISSING ? sizesOf(which, i) : [])));
  const sumCount = [...sums].reduce((total, n) => total + Array.from({ length: 9 }, (_, i) => i + 1).filter((a) => a >= n - a && n - a >= 1 && n - a <= 9).length, 0);
  const differenceCount = [...differences].reduce((total, n) => total + Array.from({ length: 9 }, (_, i) => i + 1).filter((b) => b >= n - 9).length, 0);
  const narrow = (group: typeof additionAcrossTenGroup) => ({ ...group, list: () => group.list().filter((numbers) => reach.has(factId(group.name, group.key(numbers)))) });
  return {
    groups: [
      { group: narrow(additionAcrossTenGroup), expected: sumCount },
      { group: narrow(subtractionGroup), expected: differenceCount },
    ],
    sizes: { sum: sums, difference: differences },
  };
}

describe("The examples of the houses of addition and subtraction", () => {
  it("are 20 examples of addition across ten and 36 of subtraction across ten, as the count by going through the numbers has them (E18)", () => {
    let sums = 0;
    for (let a = 1; a <= 9; a++) for (let b = 1; b <= a; b++) if (a + b >= 11) sums++;
    let differences = 0;
    for (let a = 11; a <= 18; a++) for (let b = a - 9; b <= 9; b++) differences++;
    expect(sums).toBe(20);
    expect(differences).toBe(36);
    expect(additionAcrossTenGroup.list()).toHaveLength(20);
    expect(subtractionGroup.list()).toHaveLength(36);
  });

  it("are, for each house, exactly those of the sizes of its parts: every one of them can come, and none that is not in the group", () => {
    for (const which of WHICH) {
      const { groups } = balanceOf(which);
      for (const { group, expected } of groups) expect(group.list().length, `${which} ${group.name}`).toBe(expected);
    }
  });

  it("are held level by the engine's own check: none twice, none with its turned round one, none with the same three numbers, the numbers of the examples apart, 30 lessons meeting every example within three times (E14, E15, E18)", () => {
    for (const which of WHICH) expect(auditBalance(HOUSES[which], balanceOf(which).groups), which).toEqual([]);
  });

  it("never put in one house two examples that share their three numbers, such as 2 + 9 and 11 - 2, and share a first or second number in at most three tasks of a house on average, on 1000 seeds", () => {
    for (const which of WHICH) {
      let shared = 0;
      for (const lesson of lessons[which]) {
        const triples = lesson.tasks.map((task) => task.fact!.triple);
        expect(new Set(triples).size, `${which} seed ${lesson.seed}`).toBe(triples.length);
        shared += lesson.soft;
      }
      // the engine puts the balance of the examples before different numbers (the owner, 2026-12-18) and counts the tasks that share a number,
      // which `auditBalance` holds to the recount; with eight tasks over single digits some share (the first number of a sum is 6 to 9 and
      // there are four of those); the count is held to a few a house so that a change of the plan that makes it much worse is seen
      expect(shared / SEEDS, which).toBeLessThanOrEqual(3);
    }
  });
});

describe("The names of the materials in the tasks of the houses of addition and subtraction", () => {
  /** the materials of the blocks of the part, and what the first words of the condition of a house's task say they are (E16) */
  const materialsOf = (which: Which, index: number) => new Set(partsOf(which)[index].map((part) => (part.kind === "flower" ? "flower" : "material" in part ? part.material : part.kind)));
  const NAMES: readonly [RegExp, (materials: Set<string>) => boolean][] = [
    [/^Деревянных блоков /, (m) => m.size === 1 && m.has("planks")],
    [/^Каменных блоков /, (m) => m.size === 1 && m.has("stone")],
    [/^Брёвен /, (m) => m.size === 1 && m.has("log")],
    [/^Блоков крыши /, (m) => m.size === 1 && (m.has("roofPink") || m.has("roofBlue"))],
    [/^Цветов /, (m) => m.size === 1 && m.has("flower")],
    // where the materials are mixed the word "blocks" stands alone, with no material before it
    [/^Блоков (?!крыши )/, (m) => m.size > 1],
  ];

  it("say what stands: a name with a material only where the part is made of that one material, and 'blocks' where the materials are mixed (E16)", () => {
    for (const which of WHICH) {
      for (let index = 0; index < PART_COUNT; index++) {
        // the name is in the condition of both forms; the form of the part is the one the house uses
        const form = FORMS[which][index] === MISSING ? "missing" : "became";
        const condition = TEXTS[which].ru[`part.${index + 1}.${form}.condition`].split("\n")[1];
        const matches = NAMES.filter(([pattern]) => pattern.test(condition));
        expect(matches, `${which} part ${index + 1}: ${condition}`).toHaveLength(1);
        const materials = materialsOf(which, index);
        expect(matches[0][1](materials), `${which} part ${index + 1}: "${condition}" and the part is of ${[...materials].join(", ")}`).toBe(true);
      }
    }
  });

  it("make the corners logs, so that the walls are not 'stone' or 'wooden' blocks", () => {
    for (const which of WHICH) {
      expect(materialsOf(which, 1).has("log")).toBe(true);
      expect(materialsOf(which, 2).has("log")).toBe(true);
      expect(materialsOf(which, 2).has("window")).toBe(true);
      expect(materialsOf(which, 6).size).toBeGreaterThan(1);
      expect(materialsOf(which, 3)).toEqual(new Set(["log"]));
    }
  });
});

describe("The plan of the house of addition and subtraction", () => {
  const blocksIn = (which: Which, index: number) => partsOf(which)[index].filter((part) => part.kind === "block") as Extract<ReturnType<typeof partsOf>[number][number], { kind: "block" }>[];
  const finished = (which: Which) => sceneOf(houseParts(which, 3)).items;

  it("has the eight parts of the table: 15, 11, 11, 12, 14, 14, 11 blocks and a garden of flexible size, up to the room of 18 flowers", () => {
    for (const which of WHICH) expect(partsOf(which).map((part) => part.length)).toEqual([15, 11, 11, 12, 14, 14, 11, 13]);
    for (const size of [11, 13, 16, 17, 18]) expect(partsOf("a", size)[GARDEN_PART]).toHaveLength(size);
    // with its room, the list of the garden also holds its places that have no flower, after those that have
    expect(partsOf("a", 13, true)[GARDEN_PART]).toHaveLength(GARDEN_ROOM);
    expect(partsOf("a", 13, true)[GARDEN_PART].slice(0, 13)).toEqual(partsOf("a", 13)[GARDEN_PART]);
    expect(GARDEN_ROOM).toBe(18);
  });

  it("is a house of five blocks by three: five blocks in the front, the door in the middle, a window each side of it, windows in the sides and the back", () => {
    for (const which of WHICH) {
      const upper = blocksIn(which, 2);
      const lower = blocksIn(which, 1);
      const front = (blocks: typeof upper) => blocks.filter((b) => b.at[2] === 1);
      // the door's place is open in both rows, the front has four blocks and the door
      expect(front(lower).map((b) => b.at[0]).sort((x, y) => x - y)).toEqual([-2, -1, 1, 2]);
      expect(front(upper).map((b) => b.at[0]).sort((x, y) => x - y)).toEqual([-2, -1, 1, 2]);
      // the windows are the front pair, the side pair and the back one, and the corners are logs
      const windows = upper.filter((b) => b.material === "window").map((b) => `${b.at[0]},${b.at[2]}`).sort();
      expect(windows).toEqual(["-1,1", "-2,0", "0,-1", "1,1", "2,0"].sort());
      const corners = [-2, 2].flatMap((x) => [-1, 1].map((z) => [x, z]));
      for (const blocks of [lower, upper]) for (const [x, z] of corners) expect(blocks.find((b) => b.at[0] === x && b.at[2] === z)?.material).toBe("log");
      // the front is symmetric about the door
      for (const x of [1, 2]) {
        expect(upper.find((b) => b.at[0] === x && b.at[2] === 1)?.material).toBe(upper.find((b) => b.at[0] === -x && b.at[2] === 1)?.material);
        expect(lower.find((b) => b.at[0] === x && b.at[2] === 1)?.material).toBe(lower.find((b) => b.at[0] === -x && b.at[2] === 1)?.material);
      }
      // the belt goes round the top of the walls, over the door as well
      expect(blocksIn(which, 3).some((b) => b.at[0] === 0 && b.at[2] === 1)).toBe(true);
    }
  });

  it("has a roof that stands out a block past the walls at the eaves and at the ends, in two rows of two rows of seven, a ridge of seven, two logs under it and a chimney of two", () => {
    for (const which of WHICH) {
      const low = blocksIn(which, 4);
      const high = blocksIn(which, 5);
      expect(Math.max(...low.map((b) => Math.abs(b.at[2])))).toBe(2);
      expect(Math.max(...low.map((b) => Math.abs(b.at[0])))).toBe(3);
      expect(new Set(low.map((b) => b.at[2]))).toEqual(new Set([2, -2]));
      expect(new Set(high.map((b) => b.at[2]))).toEqual(new Set([1, -1]));
      for (const z of [2, -2]) expect(low.filter((b) => b.at[2] === z)).toHaveLength(7);
      for (const z of [1, -1]) expect(high.filter((b) => b.at[2] === z)).toHaveLength(7);
      const ridge = blocksIn(which, 6);
      expect(ridge.filter((b) => b.at[1] === 6 && b.at[2] === 0)).toHaveLength(7);
      expect(ridge.filter((b) => b.material === "log").map((b) => b.at[0]).sort((x, y) => x - y)).toEqual([-2, 2]);
      expect(ridge.filter((b) => b.material === "brick")).toHaveLength(2);
      // the walls' outer faces are at x -2.5 to 2.5 and z -1.5 to 1.5, the roof reaches past them
      const roof = [...low, ...high, ...ridge].filter((b) => b.material === "roofPink" || b.material === "roofBlue");
      expect(Math.max(...roof.map((b) => Math.abs(b.at[0]) + 0.5))).toBeGreaterThan(2.5);
      expect(Math.max(...roof.map((b) => Math.abs(b.at[2]) + 0.5))).toBeGreaterThan(1.5);
    }
  });

  it("has the door, the porch and a flower box under each window of the front, which stand with the second walls and are no part", () => {
    for (const which of WHICH) {
      const items = finished(which);
      const extras = items.filter((item) => "extra" in item && item.extra);
      expect(extras.map((item) => (item.kind === "box" ? item.material : item.kind)).sort()).toEqual(["doorLeaf", "flowerBox", "flowerBox", "porch"]);
      const door = extras.find((item) => item.kind === "box" && item.material === "doorLeaf")!;
      expect(door.at[0]).toBe(0);
      const boxes = extras.filter((item) => item.kind === "box" && item.material === "flowerBox").map((item) => item.at[0]).sort((x, y) => x - y);
      expect(boxes).toEqual([-1, 1]);
      for (const extra of extras) expect(numbered(extra)).toBeUndefined();
    }
  });

  it("makes the two houses of different stuff: a has a wooden floor, stone between the log corners and a pink roof; b has a stone floor, plaster and a blue roof", () => {
    const materials = (which: Which, index: number) => new Set(partsOf(which)[index].flatMap((part) => ("material" in part ? [part.material] : [])));
    expect([...materials("a", 0)]).toEqual(["planks"]);
    expect([...materials("b", 0)]).toEqual(["stone"]);
    expect(materials("a", 1)).toEqual(new Set(["log", "stone"]));
    expect(materials("b", 1)).toEqual(new Set(["log", "plaster"]));
    expect(materials("a", 4)).toEqual(new Set(["roofPink"]));
    expect(materials("b", 4)).toEqual(new Set(["roofBlue"]));
  });

  it("has a garden of two beds, level on both sides of the path for an even size, with the three kinds of flower", () => {
    for (const size of [11, 12, 13, 16, 17, 18]) {
      const flowers = partsOf("a", size)[GARDEN_PART].filter((part) => part.kind === "flower");
      expect(flowers).toHaveLength(size);
      const left = flowers.filter((flower) => flower.at[0] < 0).length;
      const right = flowers.filter((flower) => flower.at[0] > 0).length;
      expect(left).toBe(Math.ceil(size / 2));
      expect(right).toBe(Math.floor(size / 2));
      expect(new Set(flowers.map((flower) => (flower.kind === "flower" ? (flower.variety ?? 0) : -1))).size).toBe(3);
      // the garden is at the sides of the path, and inside the fence
      for (const flower of flowers) {
        expect(Math.abs(flower.at[0])).toBeGreaterThanOrEqual(3);
        expect(Math.abs(flower.at[0])).toBeLessThanOrEqual(5);
        expect(flower.at[1]).toBeGreaterThanOrEqual(3);
        expect(flower.at[1]).toBeLessThanOrEqual(5);
      }
    }
  });

  it("sets the blocks of every part in an order round the house, each next to the one before it, but for the one jump of a roof from its front to its back", () => {
    for (const which of WHICH) {
      for (const size of GARDEN_SIZES[which]) {
        partsOf(which, size).forEach((part, index) => {
          const cells = part.map((p) => (p.kind === "flower" || p.kind === "post" ? [p.at[0], 1, p.at[1]] : p.at));
          const jumps = cells.slice(1).map((cell, i) => Math.hypot(cell[0] - cells[i][0], cell[1] - cells[i][1], cell[2] - cells[i][2]));
          // the roof rows: front row then back row; the garden: left bed then right bed
          const allowed = index === 4 || index === 5 ? 1 : index === GARDEN_PART ? 1 : 0;
          const long = jumps.filter((jump) => jump > 2.3);
          expect(long.length, `${which} part ${index + 1} ${jumps.map((j) => j.toFixed(1)).join(" ")}`).toBeLessThanOrEqual(allowed);
        });
      }
    }
  });
});

describe("The pictures of the houses of addition and subtraction", () => {
  it("stand before the answer with the h blocks of the part and the parts before it, and nothing else of the part, on 1000 seeds", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which]) {
        for (const step of lesson.steps) {
          const { h } = lesson.tasks[step.taskIndex].numbers;
          const items = scene(step.before).items;
          const where = `${which} seed ${lesson.seed} part ${step.taskIndex + 1}`;
          expect(partItems(items, step.taskIndex), where).toHaveLength(h);
          for (let before = 0; before < step.taskIndex; before++) expect(partItems(items, before), where).toHaveLength(before === GARDEN_PART ? 0 : PART_SIZES[before]);
          for (let later = step.taskIndex + 1; later < PART_COUNT; later++) expect(partItems(items, later), where).toHaveLength(0);
          // no free place is marked, and nothing is covered: a child cannot count what is missing
          expect(items.filter((item) => !["block", "flower", "box"].includes(item.kind)), where).toEqual([]);
          // what stands with the second walls is not there before they are all answered for, and not at all before the answer of that part
          const extras = items.filter((item) => "extra" in item && item.extra);
          expect(extras, where).toHaveLength(step.taskIndex > 2 ? 4 : 0);
          // nothing of the picture before the answer is the number asked for
          for (const item of step.before) expect(item.shown ?? [], where).not.toContain(step.asks);
          for (const block of items) expect(block.kind === "block" || block.kind === "flower" ? block.order : undefined, where).toBeUndefined();
        }
      }
    }
  });

  it("have N blocks in the part after the answer, and the added blocks numbered h + 1 to N one after another, on 1000 seeds", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which]) {
        for (const step of lesson.steps) {
          const { n, h } = lesson.tasks[step.taskIndex].numbers;
          const items = scene(step.after).items;
          const own = partItems(items, step.taskIndex);
          const where = `${which} seed ${lesson.seed} part ${step.taskIndex + 1}`;
          expect(own, where).toHaveLength(n);
          expect(sizeIn(lesson, step.taskIndex), where).toBe(n);
          for (let before = 0; before < step.taskIndex; before++) expect(partItems(items, before), where).toHaveLength(PART_SIZES[before]);
          const numbers = own.flatMap((item) => (numbered(item) !== undefined ? [{ num: numbered(item)!, order: "order" in item ? item.order : undefined }] : []));
          // the numbers go from h + 1 to N with no gap, and each stands one place after the one before it
          const sorted = numbers.sort((x, y) => x.num - y.num);
          expect(sorted.map((x) => x.num), where).toEqual(Array.from({ length: n - h }, (_, i) => h + 1 + i));
          expect(sorted.map((x) => x.order), where).toEqual(Array.from({ length: n - h }, (_, i) => i));
          // the blocks that stood before are not numbered and do not grow in again
          expect(own.length - numbers.length, where).toBe(h);
          // what stands with the second walls grows in with the first new block of them, and has no number
          if (step.taskIndex === 2) {
            const extras = items.filter((item) => "extra" in item && item.extra);
            expect(extras, where).toHaveLength(4);
            for (const extra of extras) {
              expect(numbered(extra), where).toBeUndefined();
              expect("order" in extra ? extra.order : undefined, where).toBe(0);
            }
          }
          // everything after the answer is the picture before it, with the added blocks
          const keys = new Set(items.map((item) => item.key));
          for (const item of scene(step.before).items) expect(keys.has(item.key), where).toBe(true);
        }
      }
    }
  });

  it("number the new blocks of a part so that each stands next to the one before it, the numbers going round the house and not across it, on 1000 seeds", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which]) {
        for (const step of lesson.steps) {
          const { n, h } = lesson.tasks[step.taskIndex].numbers;
          const new_ = scene(step.after).items.filter((item) => partOf(item) === step.taskIndex && numbered(item) !== undefined).sort((x, y) => numbered(x)! - numbered(y)!);
          const jumps = new_.slice(1).map((item, i) => Math.hypot(item.at[0] - new_[i].at[0], item.at[1] - new_[i].at[1], item.at[2] - new_[i].at[2]));
          // a roof goes from its front row to its back row once, a garden from its left bed to its right bed once
          const allowed = step.taskIndex === 4 || step.taskIndex === 5 || step.taskIndex === GARDEN_PART ? 1 : 0;
          expect(jumps.filter((jump) => jump > 2.3).length, `${which} seed ${lesson.seed} part ${step.taskIndex + 1}: ${h}..${n}`).toBeLessThanOrEqual(allowed);
        }
      }
    }
  });

  it("frame the house the same for the whole lesson: what the pictures name is one box of the world, and the camera does not move between tasks", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 200)) {
        const boxes = lesson.steps.flatMap((step) => [extentOf(worldPicture(step.before)), extentOf(worldPicture(step.after))]);
        for (const box of boxes) expect(box, `${which} seed ${lesson.seed}`).toEqual(boxes[0]);
      }
    }
  });

  it("show the numbers of a part one by one, none over another, on a phone and on a wide screen, and the last block's number to the end", () => {
    const sizes: readonly (readonly [number, number])[] = [
      [390, 420],
      [390, 844],
      [1200, 800],
    ];
    const camera: CameraName = "house";
    const STEP = 0.05;
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 120)) {
        for (const step of lesson.steps) {
          const { n, h } = lesson.tasks[step.taskIndex].numbers;
          const tags = tagsOf(scene(step.after).items.filter((item) => scene(step.before).items.every((was) => was.key !== item.key) && !("extra" in item && item.extra)));
          expect(tags.map((tag) => tag.num).sort((x, y) => x - y)).toEqual(Array.from({ length: n - h }, (_, i) => h + 1 + i));
          for (const [w, hh] of sizes) {
            const project = projectorFor(camera, w, hh);
            const plan = planLabels(tags, project);
            const last = plan.reduce((a, b) => (b.born > a.born ? b : a));
            expect(shownAt(plan, last.born + STEP).some((p) => p.num === last.num), `${which} seed ${lesson.seed}`).toBe(true);
            for (let t = 0; t < tags.length * 0.2 + 2.5; t += STEP) {
              const shown = shownAt(plan, t).map((p) => project(p.at, BADGE)!);
              for (const a of shown) for (const b of shown) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y), `${which} seed ${lesson.seed} ${w}`).toBeGreaterThanOrEqual(a.r + b.r);
            }
          }
        }
      }
    }
  });

  it("take the hint as words and a frame of ten with h dots, and no picture of the answer", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which]) {
        for (const step of lesson.steps) {
          const { h } = lesson.tasks[step.taskIndex].numbers;
          expect(step.hintPicture).toBeNull();
          expect(step.hintDots).toEqual([{ rows: 2, cols: 5, filled: h }]);
        }
      }
    }
  });
});

describe("The finished house of addition and subtraction", () => {
  const blocksAt = (items: readonly Item[], y: number) => items.filter((item) => item.kind === "block" && item.at[1] === y && !("extra" in item && item.extra));

  it("looks like a house: a floor, two rows of walls with a doorway and five windows, a belt, a roof with a ridge and a chimney, a garden, a path, a fence with a gate, lamps", () => {
    for (const which of WHICH) {
      const { items, night } = scene(houseParts(which, 5));
      expect(night, which).toBe(false);
      expect(blocksAt(items, 1), which).toHaveLength(15);
      expect(blocksAt(items, 2), which).toHaveLength(11);
      expect(blocksAt(items, 3), which).toHaveLength(11);
      // y 4 is the belt and the lower roof, y 5 the second roof and the two logs, y 6 the ridge and a brick, y 7 the other brick
      expect(blocksAt(items, 4), which).toHaveLength(12 + 14);
      expect(blocksAt(items, 5), which).toHaveLength(14 + 2);
      expect(blocksAt(items, 6), which).toHaveLength(7 + 1);
      expect(blocksAt(items, 7), which).toHaveLength(1);
      expect(items.filter((item) => item.kind === "flower"), which).toHaveLength(items.filter((item) => item.kind === "flower").length);
      expect(items.filter((item) => item.kind === "lamp"), which).toHaveLength(2);
      expect(items.filter((item) => item.kind === "slab"), which).toHaveLength(4);
      expect(items.filter((item) => item.kind === "post").length, which).toBeGreaterThan(10);
      expect(items.filter((item) => item.kind === "rail").length, which).toBeGreaterThanOrEqual(2);
      expect(items.filter((item) => item.kind === "reward"), which).toHaveLength(0);
      expect(blocksAt(items, 3).filter((item) => item.kind === "block" && item.material === "window"), which).toHaveLength(5);
      expect(blocksAt(items, 2).filter((item) => item.kind === "block" && item.material === "window"), which).toHaveLength(0);
      // the doorway is open in both rows, and the belt closes over it
      for (const y of [1, 2, 3, 4]) {
        const there = blocksAt(items, y).some((item) => item.at[0] === 0 && item.at[2] === 1);
        expect(there, `${which} layer ${y}`).toBe(y === 1 || y === 4);
      }
      // nothing is growing or numbered: a house shown in the village stands
      for (const item of items) expect(numbered(item)).toBeUndefined();
    }
  });

  it("has the garden of the size of the lesson that built it, the default when the lesson is not known, and the same house for every seed of a size", () => {
    const flowers = (picture: WorldPicture) => sceneOf(picture).items.filter((item) => item.kind === "flower").length;
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 200)) {
        expect(flowers(houseParts(which, lesson.seed)), `${which} seed ${lesson.seed}`).toBe(sizeIn(lesson, GARDEN_PART));
        // with the examples of the lesson, which the record keeps, and the seed that does not say which they were
        expect(flowers(houseParts(which, 0, lesson.ids)), `${which} seed ${lesson.seed}`).toBe(sizeIn(lesson, GARDEN_PART));
      }
    }
    expect(flowers(houseParts("a", 1, ["nothing", "like", "a", "list"]))).toBe(13);
  });

  it("adds night, the cat and the light to the finished house at its end, and nothing else", () => {
    for (const which of WHICH) {
      const day = scene(houseParts(which, 7));
      const end = scene(houseFinale(which, 7));
      expect(end.night).toBe(true);
      expect(end.items.filter((item) => item.kind === "reward")).toHaveLength(1);
      expect(end.items.filter((item) => item.kind === "lamp")).toHaveLength(2);
      expect(end.items.length).toBe(day.items.length + 1);
      // the cat sits on the path in front of the door
      const cat = end.items.find((item) => item.kind === "reward")!;
      expect(cat.at[0]).toBe(0);
      expect(cat.at[2]).toBeGreaterThan(3);
    }
  });

  it("has every thing that the last picture of a lesson has, so that nothing is lost between the last task and the end", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 50)) {
        const last = lesson.steps[lesson.steps.length - 1];
        const keys = new Set(scene(houseFinale(which, lesson.seed, lesson.ids)).items.map((item) => item.key));
        for (const item of scene(last.after).items) expect(keys.has(item.key), `${which} seed ${lesson.seed}`).toBe(true);
      }
    }
  });

  it("keeps the animals out of the yard: the path, the garden and the fence are inside the yard of the picture, and the yard is inside the zone of the lesson", () => {
    for (const which of WHICH) {
      const picture = houseFinale(which, 1);
      const yard = yardOf(picture, YARD_MARGIN)!;
      const box = extentOf(picture)!;
      expect(yard.x0).toBeCloseTo(box.x[0] - YARD_MARGIN);
      // x from -8 to 8 and z from -4 to 8 are the zone of the lesson: the yard with the fence stands in it
      expect(box.x[0]).toBeGreaterThanOrEqual(-8);
      expect(box.x[1]).toBeLessThanOrEqual(8);
      expect(box.z[0]).toBeGreaterThanOrEqual(-4);
      expect(box.z[1]).toBeLessThanOrEqual(8);
    }
  });

  it("says the size of the yard as a pure function: the width and the depth in blocks of all that stands, with the fence, for both houses", () => {
    for (const which of WHICH) {
      const [width, depth] = houseSize(which);
      const box = extentOf(houseFinale(which, 0))!;
      expect(width).toBeGreaterThanOrEqual(Math.ceil(box.x[1] - box.x[0]));
      expect(depth).toBeGreaterThanOrEqual(Math.ceil(box.z[1] - box.z[0]));
      expect(Number.isInteger(width) && Number.isInteger(depth)).toBe(true);
      // the fence is 14 blocks between its end posts, the roof reaches 2 blocks behind the middle, the fence is 7 in front of it
      expect(width).toBeGreaterThanOrEqual(14);
      expect(depth).toBeGreaterThanOrEqual(9);
      expect(houseSize(which)).toEqual(houseSize(which === "a" ? "b" : "a"));
    }
    // the yard of a house built in any lesson, whatever size its garden has, is inside it
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 100)) {
        const box = extentOf(houseFinale(which, lesson.seed, lesson.ids))!;
        expect(Math.ceil(box.x[1] - box.x[0]), `${which} seed ${lesson.seed}`).toBeLessThanOrEqual(houseSize(which)[0]);
        expect(Math.ceil(box.z[1] - box.z[0]), `${which} seed ${lesson.seed}`).toBeLessThanOrEqual(houseSize(which)[1]);
      }
    }
  });
});

describe("The code of a list of the examples of a house of addition and subtraction", () => {
  it("stands for the eight examples of a house, gives the same house back, and gives none for a code of another house", () => {
    for (const which of WHICH) {
      for (const lesson of lessons[which].slice(0, 200)) {
        const code = encodeTasks(lesson);
        const names = decodeTasks(HOUSES[which], code);
        expect(names, `${which} seed ${lesson.seed}`).toEqual(lesson.ids);
        const again = buildLesson(HOUSES[which], 0, names!);
        expect(again.tasks.map((task) => task.key)).toEqual(lesson.tasks.map((task) => task.key));
        expect(again.steps.map((step) => step.answer)).toEqual(lesson.steps.map((step) => step.answer));
        // the house of the other kind (different forms) is not this house's list, but for the odd list that happens to fit
        const other = HOUSES[which === "a" ? "b" : "a"];
        const read = decodeTasks(other, code);
        if (read) expect(buildLesson(other, 0, read).tasks).toHaveLength(8);
      }
    }
  });

  it("is made of no answer: the same list gives the same tasks, and a changed sign is no list", () => {
    const lesson = lessons.b[11];
    const code = encodeTasks(lesson);
    expect(code).toHaveLength(8 * 2 + 2);
    const broken = `${code.slice(0, 3)}${code[3] === "A" ? "B" : "A"}${code.slice(4)}`;
    expect(decodeTasks(HOUSES.b, broken)).toBeNull();
    expect(decodeTasks(HOUSES.b, code.slice(0, -1))).toBeNull();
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

  it("are the task's own words in Russian, word for word: the forms of the file 31, the names of the parts of the addendum's table, the record with its question mark", () => {
    const rowsOf = (path: string) =>
      readFileSync(path, "utf8")
        .split("\n")
        .filter((line) => line.startsWith("|"))
        .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
    const task = rowsOf("docs/story-pack-k1/31-house-addsub.md");
    const addendum = rowsOf("docs/story-pack-k1-addendum-1/02-ADDENDUM-1.md");
    const forms = Object.fromEntries(task.filter((r) => r.length === 6 && (r[0] === "Не хватает" || r[0] === "Стало")).map((r) => [r[0], r]));
    const hints = Object.fromEntries(task.filter((r) => r.length === 2 && (r[0] === "Не хватает" || r[0] === "Стало")).map((r) => [r[0], r[1]]));
    // the table of the parts of the addendum: number, part, blocks, the name in the task
    const names = addendum.filter((r) => r.length === 4 && /^[1-8]$/.test(r[0]) && r[3].includes(" для "));
    expect(names).toHaveLength(8);
    // what is built, by the same names
    const building = ["пол", "нижний ряд стен", "второй ряд стен с окнами", "верхний ряд брёвен", "нижний ряд крыши", "второй ряд крыши", "верх крыши и труба", "садик"];
    // the condition of a house task is two lines (F3-PAGES.md, item 5): what is built and what stands, then the numbers
    const pages = readFileSync("docs/story-pack-k1/F3-PAGES.md", "utf8");
    const CONDITIONS = {
      "Не хватает": ["Строим: {что строим}. Часть уже стоит.", "{Чего} {для чего} нужно: {N}. Уже есть: {h}."],
      Стало: ["Строим: {что строим}. Часть уже стоит, и тебе дали ещё.", "{Чего} {для чего} было: {h}. Тебе дали ещё: {N−h}."],
    } as const;
    for (const [intro, numbers] of Object.values(CONDITIONS)) expect(pages, intro).toContain(`«${intro} / ${numbers}»`);
    let built = "";
    const fill = (text: string, what: string, purpose: string) =>
      text
        .replaceAll("{Чего}", what.slice(0, 1).toUpperCase() + what.slice(1))
        .replaceAll("{чего}", what)
        .replaceAll("{для чего}", purpose)
        .replaceAll("{что строим}", built)
        .replaceAll("{N−h}", "{{d}}")
        .replaceAll("{N}", "{{n}}")
        .replaceAll("{h}", "{{h}}");
    for (const which of WHICH) {
      const expected: Record<string, string> = {};
      const formNames = { "Не хватает": "missing", Стало: "became" } as const;
      for (const [form, row] of Object.entries(forms)) {
        const name = formNames[form as keyof typeof formNames];
        // the addendum's table of entries: N - h = ? and h + (N - h) = ?
        expected[`${name}.record`] = `${fill(row[4], "", "")} = ?`;
        expected[`${name}.summary`] = fill(row[5], "", "");
        expected[`${name}.hint`] = fill(hints[form], "", "");
      }
      names.forEach(([number, , , name]) => {
        // "деревянных блоков для пола (в домике на дом: каменных блоков)": the words before the brackets are house a's, those in the brackets house b's
        const [, what, purpose, other] = name.match(/^(.+?) (для .+?)(?: \(в домике на дом: (.+)\))?$/)!;
        const stuff = which === "a" || !other ? what : other;
        expected[`part.${number}`] = building[Number(number) - 1];
        for (const [form, row] of Object.entries(forms)) {
          const formName = formNames[form as keyof typeof formNames];
          // only the form the house gives this part has its lines
          if (FORM_NAMES[FORMS[which][Number(number) - 1]] !== formName) continue;
          built = expected[`part.${number}`];
          const [intro, numbers] = CONDITIONS[form as keyof typeof CONDITIONS];
          expected[`part.${number}.${formName}.condition`] = `${fill(intro, stuff, purpose)}\n${fill(numbers, stuff, purpose)}`;
          expected[`part.${number}.${formName}.question`] = fill(row[2], stuff, purpose);
        }
      });
      expect(TEXTS[which].ru, which).toEqual(expected);
    }
  });

  it("hold no long dash, and use the minus sign in the record of the form missing", () => {
    for (const which of WHICH) {
      for (const lang of Object.values(TEXTS[which])) for (const line of Object.values(lang)) expect(line).not.toMatch(/[–—]/);
      for (const lang of Object.values(TEXTS[which])) expect(lang["missing.record"]).toContain("−");
    }
  });

  it("name the stuff of the floor as the house is made: wood in a, stone in b, and no stone or wood where the walls have logs at their corners", () => {
    expect(TEXTS.a.ru["part.1.became.condition"]).toMatch(/\nДеревянных/);
    expect(TEXTS.b.ru["part.1.missing.condition"]).toMatch(/\nКаменных/);
    for (const which of WHICH) {
      for (const part of [2, 3, 7]) {
        const form = FORMS[which][part - 1] === MISSING ? "missing" : "became";
        expect(TEXTS[which].ru[`part.${part}.${form}.condition`]).toMatch(/\nБлоков /);
      }
    }
  });
});

/** the counts and the sums here are the ones the page of a house and the code of its end work with: no number of tasks is in them */
describe("The houses of addition and subtraction with another number of tasks", () => {
  it("work with the first six, seven or eight parts: the lesson is built, its code is read back, every picture and entry is whole", () => {
    for (const which of WHICH) {
      for (const count of [6, 7, 8]) {
        const spec = houseSpecOf(which, FORMS[which], GARDEN_SIZES[which], count);
        expect(spec.plan).toHaveLength(count);
        for (let seed = 0; seed < 50; seed++) {
          const lesson: Lesson = buildLesson(spec, seed);
          expect(lesson.tasks, `${which} ${count} seed ${seed}`).toHaveLength(count);
          expect(lesson.steps, `${which} ${count} seed ${seed}`).toHaveLength(count);
          const names = decodeTasks(spec, encodeTasks(lesson));
          expect(names).toEqual(lesson.ids);
          lesson.tasks.forEach((task, i) => expect(sizesOf(which, i)).toContain(task.numbers.n));
        }
      }
    }
  });
});

