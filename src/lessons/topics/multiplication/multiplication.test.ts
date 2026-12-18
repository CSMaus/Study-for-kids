/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { auditBalance, auditSpec, buildLesson, capacity, decodeTasks, encodeTasks, entryText, fillEntry, fillLine, holds, idsOf, numbersIn, placesIn, solveEntry } from "@/lessons/engine";
import type { Lesson, Picture, Step } from "@/lessons/engine";
import { APPROVED_LANGUAGES, approvedTextProblems } from "@/test/approved";
import { cameraFor, screenOf } from "@/world/cameras";
import { countItems, describe as sceneOf, rowPlace } from "@/world/vocabulary";
import type { Item, Picture as WorldPicture, Word } from "@/world/vocabulary";
import en from "@/explain/multiplication/lesson.en.json";
import fr from "@/explain/multiplication/lesson.fr.json";
import ko from "@/explain/multiplication/lesson.ko.json";
import ru from "@/explain/multiplication/lesson.ru.json";
import { multiplicationGroup } from "./groups";
import { multiplicationEnd, multiplicationLesson } from "./lesson";
import { rowGapFor } from "./pictures";

/**
 * the lesson of multiplication, on 1000 seeds: the numbers of every task are inside the bounds of 23-multiplication.md, no
 * product comes twice, the entry of every step is the example whose result the child types, the examples of the group are
 * balanced, a covered picture holds one row and a solid lid and nothing to count the whole by, the rows are
 * in the picture of the lesson's camera on a phone and on a wide screen, and a hint never holds the product. the texts are
 * the task's, word for word, in four languages.
 */

const SEEDS = 1000;
const texts: Record<string, Record<string, string>> = { ru: ru.lines, en: en.lines, ko: ko.lines, fr: fr.lines };
const lessons: Lesson[] = Array.from({ length: SEEDS }, (_, seed) => buildLesson(multiplicationLesson, seed));

/** a topic may not import the shell, so the way a picture of a lesson becomes a picture of the world is written here as well (src/lib/picture.ts) */
const worldPicture = (picture: Picture): WorldPicture => picture.map(({ word, params }) => ({ word, ...params }) as unknown as Word);
type Block = Extract<Item, { kind: "block" }>;
const scene = (picture: Picture) => sceneOf(worldPicture(picture));
const blocksOf = (picture: Picture): Block[] => scene(picture).items.filter((i): i is Block => i.kind === "block");
/** the row of a block, counted from the farthest: rows lie one behind another along z */
const rowOf = (block: Block) => block.at[2];
const sorted = (numbers: number[]) => [...numbers].sort((a, b) => a - b);

describe("The numbers of the lesson of multiplication", () => {
  it("have nine tasks and nine steps: the three kinds at visible, at covered and at numbers, in that order", () => {
    for (const lesson of lessons) {
      expect(lesson.tasks).toHaveLength(9);
      expect(lesson.steps).toHaveLength(9);
      expect(lesson.steps.map((s) => `${s.kind}:${s.level}`)).toEqual([
        "on2:visible",
        "on3:visible",
        "on5:visible",
        "on2:covered",
        "on3:covered",
        "on5:covered",
        "on2:numbers",
        "on3:numbers",
        "on5:numbers",
      ]);
    }
  });

  it("keep the rows and the blocks of a row inside the bounds of the task, and ask for r · c, on 1000 seeds", () => {
    const bounds = { on2: { r: [2, 2], c: [2, 9] }, on3: { r: [3, 3], c: [2, 5] }, on5: { r: [2, 9], c: [5, 5] } } as const;
    for (const lesson of lessons) {
      for (const task of lesson.tasks) {
        const { r, c, p } = task.numbers;
        const [rows, row] = [bounds[task.kind as keyof typeof bounds].r, bounds[task.kind as keyof typeof bounds].c];
        const where = `seed ${lesson.seed} ${task.kind}`;
        expect(r, where).toBeGreaterThanOrEqual(rows[0]);
        expect(r, where).toBeLessThanOrEqual(rows[1]);
        expect(c, where).toBeGreaterThanOrEqual(row[0]);
        expect(c, where).toBeLessThanOrEqual(row[1]);
        expect(p, where).toBe(r * c);
      }
      for (const step of lesson.steps) expect(step.answer).toBe(lesson.tasks[step.taskIndex].numbers.p);
    }
  });

  it("never give a product twice in a lesson, nor the same factors swapped, nor the same example of another kind", () => {
    for (const lesson of lessons) {
      const products = lesson.tasks.map((t) => t.numbers.p);
      expect(new Set(products).size, `seed ${lesson.seed}`).toBe(products.length);
      const factors = lesson.tasks.map((t) => sorted([t.numbers.r, t.numbers.c]).join("x"));
      expect(new Set(factors).size, `seed ${lesson.seed}`).toBe(factors.length);
    }
  });

  it("have examples enough that a lesson never runs out: 7 of 2 rows, 4 of 3 rows, 7 of 5 blocks (2 · 3 and 3 · 5 are the kind on 3's)", () => {
    expect(capacity(multiplicationLesson.kinds.on2.generator)).toBe(7);
    expect(capacity(multiplicationLesson.kinds.on3.generator)).toBe(4);
    expect(capacity(multiplicationLesson.kinds.on5.generator)).toBe(7);
  });

  it("give every kind of the table on 1000 seeds, and every number of rows of the kind on 5 and every length of a row of the kind on 2 that the table allows", () => {
    const rowsOfFive = new Set<number>();
    const rowLengths = new Set<number>();
    for (const lesson of lessons) {
      for (const task of lesson.tasks) {
        if (task.kind === "on5") rowsOfFive.add(task.numbers.r);
        if (task.kind === "on2") rowLengths.add(task.numbers.c);
      }
    }
    expect(sorted([...rowsOfFive])).toEqual([2, 4, 5, 6, 7, 8, 9]);
    expect(sorted([...rowLengths])).toEqual([2, 4, 5, 6, 7, 8, 9]);
  });

  it("pass every rule of the engine on 1000 seeds, in all four languages, with an entry at every step", () => {
    expect(auditSpec(multiplicationLesson, { seeds: SEEDS, texts, requireEntry: true })).toEqual([]);
  });

  it("have 17 examples in the group, by going through it, and hold the balance of 30 lessons and the rule of different numbers on 1000 seeds (E14, E15, E18)", () => {
    // 2 · 2 to 2 · 9 (8), 3 · 3 to 3 · 5 (3), 5 · 4 to 5 · 9 (6)
    expect(multiplicationGroup.list()).toHaveLength(17);
    expect(auditBalance(multiplicationLesson, [{ group: multiplicationGroup, expected: 17 }])).toEqual([]);
    // the balance is not the luck of one series of seeds
    expect(auditBalance(multiplicationLesson, [{ group: multiplicationGroup, expected: 17 }], { runs: 10, seeds: 50 })).toEqual([]);
  });

  it("make no lesson that shares a product, an example or a pair of factors with itself, and count the tasks that could not be kept apart: none", () => {
    for (const lesson of lessons) {
      const pairs = lesson.tasks.map((t) => t.fact!.id);
      expect(new Set(pairs).size, `seed ${lesson.seed}`).toBe(pairs.length);
      expect(lesson.soft, `seed ${lesson.seed}`).toBe(0);
    }
  });

  it("name every example of the lesson in a list and give it back from the list, so that the homework by a link holds", () => {
    for (const lesson of lessons.slice(0, 100)) {
      const code = encodeTasks(lesson);
      const names = decodeTasks(multiplicationLesson, code);
      expect(names, `seed ${lesson.seed}`).toEqual(lesson.ids);
      expect(buildLesson(multiplicationLesson, 0, names!).tasks.map((t) => t.numbers)).toEqual(lesson.tasks.map((t) => t.numbers));
    }
  });
});

describe("The entry of every step of the lesson of multiplication (E13)", () => {
  it("has one question mark, in the place of the product, and the true equality with the product put there, on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const { r, c, p } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        expect(step.asks, where).toBe("p");
        expect(step.entry, where).toEqual({ left: r, op: "·", right: c, result: "?" });
        expect(entryText(step.entry!).match(/\?/g), where).toHaveLength(1);
        expect(solveEntry(step.entry!), where).toBe(p);
        expect(holds(fillEntry(step.entry!, p)), where).toBe(true);
        expect(holds(fillEntry(step.entry!, p + 1)), where).toBe(false);
      }
    }
  });

  it("is the same line in every language as the record, and the same at every level", () => {
    for (const lesson of lessons.slice(0, 100)) {
      for (const step of lesson.steps) {
        const { r, c } = lesson.tasks[step.taskIndex].numbers;
        for (const lang of Object.keys(texts)) expect(fillLine(texts[lang][step.record.id], step.record.values), `${lang} seed ${lesson.seed}`).toBe(`${r} · ${c} = ?`);
      }
    }
  });

  it("is, for every step, about one number: the centre reads r · c = ?, the question asks for the blocks in all the rows together, and the product is what is typed", () => {
    for (const lesson of lessons.slice(0, 100)) {
      for (const step of lesson.steps) {
        const { r, c, p } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        // the centre
        expect(entryText(step.entry!), where).toBe(`${r} · ${c} = ?`);
        // the question
        expect(filled("ru", step.question), where).toBe("Сколько блоков во всех рядах вместе?");
        // what is typed
        expect(step.answer, where).toBe(r * c);
        expect(step.answer, where).toBe(p);
      }
    }
  });

  const filled = (lang: string, ref: { id: string; values?: Readonly<Record<string, number>> }) => fillLine(texts[lang][ref.id], ref.values);
});

describe("The end of the lesson of multiplication", () => {
  it("shows the rows of the last example, standing, and flowers, and nothing of the frames of addition", () => {
    for (const lesson of lessons.slice(0, 100)) {
      const { r, c } = lesson.tasks[lesson.tasks.length - 1].numbers;
      const end = multiplicationEnd(lesson);
      expect(end.map((item) => item.word), `seed ${lesson.seed}`).toEqual(["rows", "decor"]);
      expect(end[0].params, `seed ${lesson.seed}`).toMatchObject({ rows: r, perRow: c });
      expect(end[0].params, `seed ${lesson.seed}`).not.toHaveProperty("grow");
      const shown = scene(end);
      expect(shown.items.filter((i) => i.kind === "block"), `seed ${lesson.seed}`).toHaveLength(r * c);
      expect(shown.items.filter((i) => i.kind === "flower").length, `seed ${lesson.seed}`).toBeGreaterThan(0);
    }
  });
});

describe("The pictures of the lesson of multiplication", () => {
  const visible = (step: Step) => step.level === "visible";

  it("draw, at visible, every row as a row of c blocks, r of them, and two rows next to each other of two materials", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter(visible)) {
        const { r, c } = lesson.tasks[step.taskIndex].numbers;
        const blocks = blocksOf(step.before);
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        expect(blocks, where).toHaveLength(r * c);
        const byRow = new Map<number, Block[]>();
        for (const block of blocks) byRow.set(rowOf(block), [...(byRow.get(rowOf(block)) ?? []), block]);
        expect(byRow.size, where).toBe(r);
        const rows = [...byRow.entries()].sort((a, b) => a[0] - b[0]).map(([, row]) => row);
        for (const row of rows) {
          expect(row, where).toHaveLength(c);
          expect(new Set(row.map((b) => b.material)).size, where).toBe(1);
        }
        for (let i = 1; i < rows.length; i++) expect(rows[i][0].material, `${where} rows ${i} and ${i + 1}`).not.toBe(rows[i - 1][0].material);
      }
    }
  });

  it("show, at covered before the answer, one row of c blocks and one solid lid, and no other block, on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.level === "covered")) {
        const { r, c } = lesson.tasks[step.taskIndex].numbers;
        const shown = scene(step.before);
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        const blocks = shown.items.filter((i): i is Block => i.kind === "block");
        expect(blocks, where).toHaveLength(c);
        // the row left is the nearest, the one at the largest z of the rows
        const [, nearest] = rowPlace(r, c, r - 1, 0);
        for (const block of blocks) expect(block.at[2], where).toBe(nearest);
        expect(countItems(shown, "lid"), where).toBe(1);
        expect(countItems(shown, "chest"), where).toBe(0);
      }
    }
  });

  it("put the lid over every row but the nearest, whole, however many the rows are", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.level === "covered")) {
        const { r, c } = lesson.tasks[step.taskIndex].numbers;
        const lid = step.before.find((item) => item.word === "lid")!;
        expect(lid.params, `seed ${lesson.seed}`).toEqual({ over: { rows: r, perRow: c, upTo: r - 1 } });
        expect(lid.shown ?? [], `seed ${lesson.seed}`).toEqual([]);
      }
    }
  });

  it("show, at numbers before the answer, one chest and not one block, on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.level === "numbers")) {
        const shown = scene(step.before);
        expect([shown.items.length, countItems(shown, "chest")], `seed ${lesson.seed}`).toEqual([1, 1]);
      }
    }
  });

  it("name, at covered and numbers before the answer, nothing from which the whole can be counted, on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => !visible(s))) {
        const names = new Set(Object.keys(lesson.tasks[step.taskIndex].numbers));
        for (const item of step.before) {
          expect(item.shown ?? [], `seed ${lesson.seed} step ${step.index + 1}`).not.toContain(step.asks);
          for (const name of item.shown ?? []) expect(names.has(name)).toBe(true);
        }
        // nor can the number of rows be had from the blocks: only the row that is open is counted
        const open = blocksOf(step.before);
        expect(open.length, `seed ${lesson.seed}`).toBeLessThan(lesson.tasks[step.taskIndex].numbers.p);
      }
    }
  });

  it("take the lid and the chest off in the picture of a hint: every row is open and nothing is hidden", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.level !== "visible")) {
        const { p } = lesson.tasks[step.taskIndex].numbers;
        const shown = scene(step.hintPicture!);
        expect(blocksOf(step.hintPicture!), `seed ${lesson.seed}`).toHaveLength(p);
        expect(countItems(shown, "lid") + countItems(shown, "chest")).toBe(0);
      }
    }
  });

  it("put all the rows down, after a right answer at covered and numbers, one block after another, and leave the open row where it stood", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.level !== "visible")) {
        const { p } = lesson.tasks[step.taskIndex].numbers;
        const after = blocksOf(step.after);
        expect(after, `seed ${lesson.seed}`).toHaveLength(p);
        expect(sorted(after.map((b) => b.order ?? -1)), `seed ${lesson.seed}`).toEqual(Array.from({ length: p }, (_, i) => i));
        // what stood before keeps its place, so the world does not grow it a second time
        const stood = new Set(blocksOf(step.before).map((b) => b.key));
        for (const key of stood) expect(after.some((b) => b.key === key), `seed ${lesson.seed}`).toBe(true);
      }
    }
  });

  it("name every number of the whole at visible, where every row is open to be counted", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter(visible)) expect(step.before.flatMap((item) => item.shown ?? []).sort(), `seed ${lesson.seed}`).toEqual(["c", "p", "r"]);
    }
  });
});

describe("The rows of the lesson of multiplication in the picture of the lesson's camera", () => {
  // the pictures the page really has (cameras.test.ts): the world beside its panel at 1200, over its panel at 390, and a wide one
  const ASPECTS = [760 / 835, 390 / 350, 1.8];

  /** every corner of the box the rows fill, to the top of the blocks, lands inside the picture */
  const inPicture = (r: number, c: number, aspect: number, gap = 0): string[] => {
    const screen = screenOf(cameraFor("lesson", aspect), aspect, 1);
    const [x0, z0] = rowPlace(r, c, 0, 0, gap);
    const [, zLast] = rowPlace(r, c, r - 1, 0, gap);
    const out: string[] = [];
    for (const x of [x0 - 0.5, x0 + c - 0.5]) {
      for (const z of [z0 - 0.5, zLast + 0.5]) {
        for (const y of [0.5, 1.5]) {
          const spot = screen([x, y, z]);
          if (!spot || spot.x < 0 || spot.x > aspect || spot.y < 0 || spot.y > 1) out.push(`${r} rows of ${c} at ${aspect.toFixed(2)}: corner ${x},${y},${z} is ${spot ? `at ${(spot.x / aspect).toFixed(2)},${spot.y.toFixed(2)}` : "behind the camera"}`);
        }
      }
    }
    return out;
  };

  it("fit whole, for every example the lesson can give, on a wide screen and on a phone", () => {
    const problems: string[] = [];
    const seen = new Set<string>();
    for (const lesson of lessons.slice(0, 200)) {
      for (const { numbers } of lesson.tasks) {
        const key = `${numbers.r}x${numbers.c}`;
        if (seen.has(key)) continue;
        seen.add(key);
        for (const aspect of ASPECTS) problems.push(...inPicture(numbers.r, numbers.c, aspect));
      }
    }
    expect(problems).toEqual([]);
  });

  it("fit whole with the gap between rows that the level of visible gives them, for every number of rows the lesson can give", () => {
    const problems: string[] = [];
    // the examples there are: 2 rows of 2 to 9, 3 rows of 2 to 5, 2 to 9 rows of 5
    const examples = [...Array.from({ length: 8 }, (_, i) => [2, i + 2]), ...Array.from({ length: 4 }, (_, i) => [3, i + 2]), ...Array.from({ length: 8 }, (_, i) => [i + 2, 5])];
    for (const [r, c] of examples) for (const aspect of ASPECTS) problems.push(...inPicture(r, c, aspect, rowGapFor(r)));
    expect(problems).toEqual([]);
  });

  it("set, at visible, the rows apart by the gap of their number of rows, before and after the answer alike, and touching at covered and numbers", () => {
    for (const lesson of lessons.slice(0, 200)) {
      for (const step of lesson.steps) {
        const { r } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        const wordsOf = (picture: Picture) => picture.filter((item) => item.word === "rows");
        if (step.level === "visible") {
          // every number of rows but nine has a gap; nine have no room in the picture for one
          if (r < 9) expect(rowGapFor(r), where).toBeGreaterThan(0);
          for (const picture of [step.before, step.after]) for (const item of wordsOf(picture)) expect(item.params!.gap ?? 0, where).toBe(rowGapFor(r));
          // the rows are a block and the gap apart
          const z = [...new Set(blocksOf(step.before).map(rowOf))].sort((a, b) => a - b);
          for (let i = 1; i < z.length; i++) expect(z[i] - z[i - 1], where).toBeCloseTo(1 + rowGapFor(r), 9);
        } else for (const picture of [step.before, step.after, ...(step.hintPicture ? [step.hintPicture] : [])]) for (const item of wordsOf(picture)) expect(item.params, where).not.toHaveProperty("gap");
      }
    }
  });
});

describe("The hints and the summaries of the lesson of multiplication", () => {
  const filled = (lang: string, ref: { id: string; values?: Readonly<Record<string, number>> }) => fillLine(texts[lang][ref.id], ref.values);

  it("never hold the product, in any language, on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        for (const lang of Object.keys(texts)) {
          const line = filled(lang, step.hint);
          expect(numbersIn(line), `${lang} ${line}`).not.toContain(step.answer);
          // the sum is written out and has no result
          expect(line, `${lang} ${line}`).not.toContain("=");
        }
      }
    }
  });

  it("write the sum of the hint with as many terms as there are rows, each the number of a row, and no result", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const { r, c } = lesson.tasks[step.taskIndex].numbers;
        for (const lang of Object.keys(texts)) {
          const line = filled(lang, step.hint);
          const sum = line.slice(line.lastIndexOf(":") + 1).trim();
          expect(sum.split("+").map((term) => term.trim()), `${lang} ${line}`).toEqual(Array.from({ length: r }, () => String(c)));
        }
      }
    }
  });

  it("write, after a right answer, r · c = the sum of the rows = the product, in every language", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const { r, c, p } = lesson.tasks[step.taskIndex].numbers;
        for (const lang of Object.keys(texts)) {
          const line = filled(lang, step.summary);
          expect(line, lang).toBe(`${r} · ${c} = ${Array.from({ length: r }, () => c).join(" + ")} = ${p}`);
        }
      }
    }
  });

  it("name, in the condition, the rows and the blocks of a row, so that r · c is read as r rows of c: a line of what the blocks do, then the numbers", () => {
    for (const lesson of lessons.slice(0, 50)) {
      for (const step of lesson.steps) {
        const { r, c } = lesson.tasks[step.taskIndex].numbers;
        const [intro, numbers, ...rest] = filled("ru", step.condition).split("\n");
        expect(rest, `seed ${lesson.seed}`).toEqual([]);
        expect(intro.startsWith("Блоки стоят одинаковыми рядами."), `seed ${lesson.seed}`).toBe(true);
        expect(intro, `seed ${lesson.seed}`).not.toMatch(/\d/);
        expect(numbers, `seed ${lesson.seed}`).toBe(`Рядов: ${r}. Блоков в каждом ряду: ${c}.`);
        expect(filled("ru", step.record)).toBe(`${r} · ${c} = ?`);
      }
    }
  });

  it("read the entry under it at all nine steps, at visible, covered and numbers: r · c reads r rows of c, with the form of the word for the number of rows (F4-TEXTS.md, item 9)", () => {
    const form = (rows: number) => (rows <= 4 ? "ряда" : "рядов");
    for (const lesson of lessons) {
      expect(lesson.steps, `seed ${lesson.seed}`).toHaveLength(9);
      for (const step of lesson.steps) {
        const { r, c } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        expect(step.note, where).toBeDefined();
        expect(filled("ru", step.note!), where).toBe(`${r} · ${c} читается так: ${r} ${form(r)} по ${c}`);
        // the note names the rows and the row, never the whole
        expect(step.note!.values, where).toEqual({ r, c });
      }
    }
  });

  it("give the hint as the rows, the blocks of a row, and the sum written out in full, with 'Ряды открыты.' before it at covered and numbers only (F4-TEXTS.md, item 10), on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const { r, c } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        expect(step.hint.values, where).toEqual({ r, c });
        const sum = Array.from({ length: r }, () => c).join(" + ");
        const body = `Рядов: ${r}. В каждом ряду блоков: ${c}. Прибавь ${c} столько раз, сколько рядов: ${sum}`;
        expect(filled("ru", step.hint), where).toBe(step.level === "visible" ? body : `Ряды открыты. ${body}`);
      }
    }
  });

  it("have a note in every language that holds the same two numbers as the Russian one", () => {
    for (const lang of Object.keys(texts)) for (const id of ["mult.note.few", "mult.note.many"]) expect(fillLine(texts[lang][id], { r: 3, c: 4 }), `${lang} ${id}`).toMatch(/3[\s\S]*4/);
  });
});

describe("The texts of the lesson of multiplication", () => {
  it("are whole in the four languages, use every line, and have no line the lesson does not use", () => {
    const files = Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, { lines: texts[code] }]));
    expect(approvedTextProblems(files, idsOf(multiplicationLesson, 300))).toEqual([]);
  });

  it("have the same places of values in every language", () => {
    for (const [id, line] of Object.entries(texts.ru)) {
      for (const lang of ["en", "ko", "fr"]) expect(placesIn(texts[lang][id]).sort(), `${lang} ${id}`).toEqual(placesIn(line).sort());
    }
  });

  it("are the task's own words in Russian, word for word, the sum written out in full where the task writes it with dots", () => {
    // the table of the task, and the entry of the addendum (section 4: "{r} · {c} = ?")
    const task = ["docs/story-pack-k1/23-multiplication.md", "docs/story-pack-k1-addendum-1/02-ADDENDUM-1.md"].map((file) => readFileSync(file, "utf8")).join("\n");
    // the table writes the sum as "{c} + {c} + …"; the lesson writes as many terms as there are rows
    const asTask = (line: string) =>
      line
        .replace(/\{\{(\w+)\}\}/g, "{$1}")
        .replace(/\{c\}( \+ \{c\})+/g, "{c} + {c} + …")
        .replaceAll("{p}", "{r·c}");
    // a condition stands in two lines; the task writes them with a slash between, and each line is the task's word for word
    for (const [id, line] of Object.entries(texts.ru)) for (const piece of line.split("\n")) expect(task, id).toContain(asTask(piece));
  });

  it("hold no long dash, and no Cyrillic outside Russian", () => {
    for (const lang of Object.values(texts)) for (const line of Object.values(lang)) expect(line).not.toMatch(/[–—]/);
    for (const lang of ["en", "ko", "fr"]) for (const line of Object.values(texts[lang])) expect(line, lang).not.toMatch(/\p{Script=Cyrillic}/u);
  });

  it("name every number with its name before it in the condition, in every language", () => {
    for (const lang of Object.keys(texts)) {
      for (const id of ["mult.visible.condition", "mult.covered.condition", "mult.numbers.condition"]) {
        const line = fillLine(texts[lang][id], { r: 3, c: 4 });
        expect(line, `${lang} ${id}`).toMatch(/3/);
        expect(line.replace(/\p{L}\s*[:：]\s*\d+/gu, ""), `${lang} ${id}`).not.toMatch(/\d/);
      }
    }
  });
});
