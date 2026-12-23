/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { auditBalance, auditSpec, buildLesson, capacity, entryText, factOf, fillEntry, fillLine, holds, idsOf, placesIn, solveEntry } from "@/lessons/engine";
import type { Picture, Step } from "@/lessons/engine";
import { APPROVED_LANGUAGES, approvedTextProblems } from "@/test/approved";
import { countItems, describe as sceneOf } from "@/world/vocabulary";
import type { Item, Picture as WorldPicture, Word } from "@/world/vocabulary";
import en from "@/explain/subtraction/lesson.en.json";
import fr from "@/explain/subtraction/lesson.fr.json";
import ko from "@/explain/subtraction/lesson.ko.json";
import ru from "@/explain/subtraction/lesson.ru.json";
import { borrowDiffGroup, oneDiffGroup, roundDiffGroup, tensDiffGroup } from "../tens/groups";
import { subtractionGroup } from "./groups";
import { subtractionLesson } from "./lesson";
import { lessonEnd } from "./pictures";
import { TOPICS } from "../index";

/**
 * the lesson of subtraction, on 1000 seeds: the numbers of every task are inside the bounds of 22-subtraction.md, no
 * example comes twice, nothing before the answer of a covered picture holds the asked number, and a right answer takes
 * the blocks away in the picture. the texts are the task's, word for word, in four languages.
 */

const SEEDS = 1000;
const texts: Record<string, Record<string, string>> = { ru: ru.lines, en: en.lines, ko: ko.lines, fr: fr.lines };
const lessons = Array.from({ length: SEEDS }, (_, seed) => buildLesson(subtractionLesson, seed));

/** a topic may not import the shell, so the way a picture of a lesson becomes a picture of the world is written here as well (src/lib/picture.ts) */
const worldPicture = (picture: Picture): WorldPicture => picture.map(({ word, params }) => ({ word, ...params }) as unknown as Word);

type Block = Extract<Item, { kind: "block" }>;
const scene = (picture: Picture) => sceneOf(worldPicture(picture));
const blocksOf = (picture: Picture): Block[] => scene(picture).items.filter((i): i is Block => i.kind === "block");
/** a block of the first frame: the frames lie in rows 0 and 1 of the world, the first on the negative side of x */
const inFirstFrame = (block: Block) => block.at[2] <= 1 && block.at[0] < 1;
const inSecondFrame = (block: Block) => block.at[2] <= 1 && block.at[0] >= 1;
const count = (picture: Picture, material: "stone" | "earth") => countItems(scene(picture), "block", material);
const keys = (blocks: readonly Block[]) => new Set(blocks.map((b) => b.key));
/** the steps of the differences within 20 (the kind sub), which the tests below are of; the differences within 100 have their own file (../tens/tens.test.ts) */
const near = (step: Step) => step.kind === "sub";
/** the lines of the task that were changed on 23.12.2026, and the beginnings of the lines that were added then (the texts for the owner's approval) */
const CHANGED_23_12 = ["sub.1.condition", "sub.2.summary", "sub.numbers.summary", "sub.numbers.hint"];
const NEW_23_12 = ["sub.note", "sub.2.note", "sub.numbers.hint.", "sub.numbers.opened", "sub.slip.", "slip.", "round.", "tens.", "one.", "borrow."];

describe("The numbers of the lesson of subtraction", () => {
  it("have nine tasks and seventeen steps: the differences within 20 at each level first, then those within 100 (23.12.2026)", () => {
    for (const lesson of lessons) {
      expect(lesson.tasks.map((t) => t.kind)).toEqual(["sub", "round", "tens", "one", "borrow", "sub", "sub", "one", "borrow"]);
      expect(lesson.steps).toHaveLength(17);
      expect(lesson.steps.filter(near).map((s) => s.level)).toEqual(["visible", "visible", "covered", "covered", "numbers"]);
    }
  });

  it("keep the plan of four tasks for a run begun before the differences within 100 came", () => {
    expect(subtractionLesson.older?.[0].map((entry) => `${entry.kind}:${entry.level}`)).toEqual(["sub:visible", "sub:covered", "sub:numbers", "sub:numbers"]);
  });

  it("keep a to 11 to 18 and b to a - 9 to 9, with e = a - 10, k = b - e of at least 1, on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const { numbers } of lesson.tasks.filter((t) => t.kind === "sub")) {
        const { a, b, e, k, left, diff } = numbers;
        expect(a, `seed ${lesson.seed}`).toBeGreaterThanOrEqual(11);
        expect(a).toBeLessThanOrEqual(18);
        expect(b).toBeGreaterThanOrEqual(a - 9);
        expect(b).toBeLessThanOrEqual(9);
        expect(e).toBe(a - 10);
        expect(k).toBe(b - e);
        expect(k).toBeGreaterThanOrEqual(1);
        expect(left).toBe(10 - k);
        expect(diff).toBe(a - b);
        // the way crosses ten: the part taken from the first frame is more than nothing and less than the frame
        expect(b).toBeGreaterThan(e);
        expect(left).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("ask for k, then 10 - k at the first two levels, and for a - b at numbers", () => {
    for (const lesson of lessons) {
      for (let task = 0; task < lesson.tasks.length; task++) {
        const own = lesson.steps.filter((s) => s.taskIndex === task);
        const { numbers, kind } = lesson.tasks[task];
        if (kind !== "sub") continue;
        if (own[0].level === "numbers") expect(own.map((s) => s.answer)).toEqual([numbers.diff]);
        else expect(own.map((s) => s.answer)).toEqual([numbers.k, numbers.left]);
      }
    }
  });

  it("never ask for the number of blocks in the second frame, which is a count and not a sum", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter(near)) expect(["k", "left", "diff"], `seed ${lesson.seed}`).toContain(step.asks);
    }
  });

  it("never give an example twice in a lesson", () => {
    for (const lesson of lessons) {
      const records = lesson.tasks.map((t) => `${t.numbers.a}-${t.numbers.b}`);
      expect(new Set(records).size, `seed ${lesson.seed}`).toBe(records.length);
    }
  });

  it("have 36 examples in the group, counted by going through all a from 11 to 18 and b from a - 9 to 9 (E18)", () => {
    let counted = 0;
    for (let a = 11; a <= 18; a++) for (let b = 1; b <= 9; b++) if (b >= a - 9 && b <= 9 && a - b >= 1) counted++;
    expect(counted).toBe(36);
    expect(subtractionGroup.list()).toHaveLength(36);
    expect(capacity(subtractionLesson.kinds.sub.generator)).toBe(36);
  });

  it("carry the split of the subtrahend into e and k, and the same three numbers as the sum turned round", () => {
    for (const numbers of subtractionGroup.list()) {
      const fact = factOf(subtractionGroup, numbers);
      expect(fact.split).toEqual({ whole: numbers.b, parts: [numbers.e, numbers.k] });
      expect(numbers.e + numbers.k).toBe(numbers.b);
      // 11 - 2 and 9 + 2 hold 2, 9, 11
      expect(fact.triple).toBe([numbers.diff, numbers.b, numbers.a].sort((x, y) => x - y).join(","));
      // the mirror is a member of the group with the same triple
      for (const id of fact.mirrors) {
        const other = subtractionGroup.list().find((n) => `subtraction-ten:${subtractionGroup.key(n)}` === id);
        expect(other, id).toBeDefined();
        expect(factOf(subtractionGroup, other!).triple).toBe(fact.triple);
      }
    }
  });

  it("pass every rule of the engine on 1000 seeds, in all four languages, with an entry at every step", () => {
    expect(auditSpec(subtractionLesson, { seeds: SEEDS, texts, requireEntry: true })).toEqual([]);
  });

  it("keep the rule of different numbers and the balance of the examples over 30 lessons (E14, E15, E18)", () => {
    expect(
      auditBalance(subtractionLesson, [
        { group: subtractionGroup, expected: 36 },
        { group: roundDiffGroup, expected: 20 },
        { group: tensDiffGroup, expected: 20 },
        { group: oneDiffGroup, expected: 36 },
        { group: borrowDiffGroup, expected: 36 },
      ]),
    ).toEqual([]);
  });
});

describe("The entry of every step of the lesson of subtraction (E13)", () => {
  it("holds one question mark, which a right answer fills with a true equation, and which is the number the question asks for", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        const entry = step.entry!;
        const marks = [entry.left, entry.right, entry.result].filter((slot) => slot === "?");
        expect(marks, where).toHaveLength(1);
        // what is written in the middle, what the question asks and what is typed are one number
        expect(solveEntry(entry), where).toBe(step.answer);
        expect(holds(fillEntry(entry, step.answer)), where).toBe(true);
        expect(step.answer, where).toBe(lesson.tasks[step.taskIndex].numbers[step.asks]);
      }
    }
  });

  it("writes the entry of a step within 20 as e + ? = b (what is taken split into the second frame and what is left to take), 10 - k = ?, a - b = ?, with the example a - b small under the first two", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter(near)) {
        const { a, b, e, k } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        if (step.level === "numbers") {
          expect(entryText(step.entry!), where).toBe(`${a} − ${b} = ?`);
          expect(step.example, where).toBeUndefined();
        } else if (step.asks === "k") {
          expect(entryText(step.entry!), where).toBe(`${e} + ? = ${b}`);
          expect(step.example, where).toEqual({ a, op: "−", b });
        } else {
          expect(entryText(step.entry!), where).toBe(`10 − ${k} = ?`);
          expect(step.example, where).toEqual({ a, op: "−", b });
        }
      }
    }
  });

  it("reads the record line of every step in every language as the entry with its mark", () => {
    for (const lesson of lessons.slice(0, 200)) {
      for (const step of lesson.steps) {
        const values = step.record.values ?? {};
        for (const lang of Object.keys(texts)) {
          const line = texts[lang][step.record.id].replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(values[name]));
          expect(line, `${lang} seed ${lesson.seed} step ${step.index + 1}`).toBe(entryText(step.entry!));
        }
      }
    }
  });

  it("gives, after a right answer, the line b = e + k, and the chain through ten a - b = a - e - k = 10 - k = diff", () => {
    for (const lesson of lessons.slice(0, 200)) {
      for (const step of lesson.steps.filter(near)) {
        const { a, b, e, k, diff } = lesson.tasks[step.taskIndex].numbers;
        const line = texts.ru[step.summary.id].replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(step.summary.values?.[name]));
        expect(line, `seed ${lesson.seed} step ${step.index + 1}`).toBe(step.asks === "k" ? `${b} = ${e} + ${k}` : `${a} − ${b} = ${a} − ${e} − ${k} = 10 − ${k} = ${diff}`);
      }
    }
  });

  it("shows the number as ten and what stands over it before the first step, and as ten after the second frame goes (the audit, point 5)", () => {
    for (const lesson of lessons.slice(0, 200)) {
      for (const step of lesson.steps.filter((s) => near(s) && s.level !== "numbers")) {
        const { a, e } = lesson.tasks[step.taskIndex].numbers;
        const line = fillLine(texts.ru[step.note!.id], step.note!.values);
        expect(line, `seed ${lesson.seed} step ${step.index + 1}`).toBe(step.asks === "k" ? `${a} = 10 + ${e}` : `${a} − ${e} = 10`);
      }
    }
  });
});

describe("The condition of the first step of the lesson of subtraction", () => {
  it("stands in two lines in every language: what is done and what the picture shows, without numbers, and then the numbers of the two frames and of what is to be taken away", () => {
    for (const [lang, lines] of Object.entries(texts)) {
      const parts = lines["sub.1.condition"].split("\n");
      expect(parts, lang).toHaveLength(2);
      expect(placesIn(parts[0]), lang).toEqual([]);
      expect(parts[0], lang).not.toMatch(/\d/);
      expect(placesIn(parts[1]).sort(), lang).toEqual(["a", "b", "e"]);
    }
  });

  it("stands in two lines at every other step as well, the first without a number, in every language", () => {
    for (const [lang, lines] of Object.entries(texts)) {
      for (const id of ["sub.2.visible.condition", "sub.2.covered.condition", "sub.numbers.condition"]) {
        const parts = lines[id].split("\n");
        expect(parts, `${lang} ${id}`).toHaveLength(2);
        expect(placesIn(parts[0]), `${lang} ${id}`).toEqual([]);
        expect(parts[0], `${lang} ${id}`).not.toMatch(/\d/);
      }
    }
  });
});

describe("The pictures of the lesson of subtraction", () => {
  it("show, before the first step at both levels, a full first frame of stone and e stone blocks in the second, and no count of the answer", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.asks === "k" && near(s))) {
        const { a, e } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        const blocks = blocksOf(step.before);
        expect(blocks.filter(inFirstFrame), where).toHaveLength(10);
        expect(blocks.filter(inSecondFrame), where).toHaveLength(e);
        expect(count(step.before, "stone"), where).toBe(a);
        expect(count(step.before, "earth"), where).toBe(0);
        expect(step.hintPicture, where).toBeNull();
        expect(step.hintDots, where).toEqual([{ rows: 2, cols: 5, filled: lesson.tasks[step.taskIndex].numbers.b }]);
      }
    }
  });

  it("take the blocks of the second frame away in the picture after a right answer to the first step, and leave the first frame as it stood", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.asks === "k" && near(s))) {
        const where = `seed ${lesson.seed}`;
        const before = blocksOf(step.before);
        const after = blocksOf(step.after);
        expect(after.filter(inSecondFrame), where).toHaveLength(0);
        expect(keys(after.filter(inFirstFrame)), where).toEqual(keys(before.filter(inFirstFrame)));
        // what goes is the second frame, block by block: every key of it is in the picture before and not after
        const gone = [...keys(before)].filter((key) => !keys(after).has(key));
        expect(gone, where).toHaveLength(lesson.tasks[step.taskIndex].numbers.e);
      }
    }
  });

  it("hold, before the answer of the second step, 10 stone blocks and no earth at covered, and left stone and k earth at visible", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.asks === "left")) {
        const { k, left } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        if (step.level === "covered") {
          expect([count(step.before, "stone"), count(step.before, "earth")], where).toEqual([10, 0]);
          // the blocks that go are marked only after a hint
          expect([count(step.hintPicture!, "stone"), count(step.hintPicture!, "earth")], where).toEqual([left, k]);
          for (const item of step.before) expect(item.shown ?? [], where).toEqual([]);
        } else {
          expect([count(step.before, "stone"), count(step.before, "earth")], where).toEqual([left, k]);
          expect(step.hintPicture, where).toBeNull();
        }
      }
    }
  });

  it("make earth and stone two materials with their own look, not one with two colours", () => {
    for (const lesson of lessons.slice(0, 5)) {
      const step = lesson.steps.find((s) => s.asks === "left" && s.level === "visible")!;
      const materials = new Set(blocksOf(step.before).map((b) => b.material));
      expect([...materials].sort()).toEqual(["earth", "stone"]);
    }
  });

  it("take the earth away in the picture after a right answer to the second step, and keep the stone where it stood", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.asks === "left")) {
        const { k, left } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        const after = blocksOf(step.after);
        expect(after, where).toHaveLength(left);
        expect(count(step.after, "earth"), where).toBe(0);
        const open = blocksOf(step.level === "visible" ? step.before : step.hintPicture!);
        const stone = open.filter((b) => b.material === "stone");
        expect(keys(after), where).toEqual(keys(stone));
        expect(open.filter((b) => b.material === "earth"), where).toHaveLength(k);
      }
    }
  });

  it("hold nothing at numbers before the answer but a chest, and lay the first two frames out as the hint", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.level === "numbers" && near(s))) {
        const { a, e, diff } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        const before = scene(step.before);
        expect([countItems(before, "block", "stone"), countItems(before, "slab"), countItems(before, "chest")], where).toEqual([0, 0, 1]);
        expect(count(step.hintPicture!, "stone"), where).toBe(10 + e);
        expect(10 + e, where).toBe(a);
        // the hint: the first frame full and e blocks in the second, as the entry a - b is taken in two steps
        const hint = blocksOf(step.hintPicture!);
        expect([hint.filter(inFirstFrame).length, hint.filter(inSecondFrame).length], where).toEqual([10, e]);
        // after the answer: the second frame is empty and diff stone blocks stand in the first
        const after = blocksOf(step.after);
        expect([after.filter(inFirstFrame).length, after.filter(inSecondFrame).length], where).toEqual([diff, 0]);
        expect(count(step.after, "stone"), where).toBe(diff);
        // what stays is a part of what stood in the first frame, and everything of the second frame goes
        expect([...keys(after)].every((key) => keys(hint.filter(inFirstFrame)).has(key)), where).toBe(true);
      }
    }
  });

  it("end with the first frame holding the stone blocks that are left, and flowers around, in the words of the world", () => {
    for (let left = 2; left <= 9; left++) {
      const end = lessonEnd(left);
      expect(count(end, "stone"), `left ${left}`).toBe(left);
      expect(count(end, "earth")).toBe(0);
      expect(end.map((item) => item.word)).toEqual(["frame10", "decor"]);
      expect(end[1].params!.flowers).toHaveLength(5);
      // the world reads it: no unknown word, and the blocks stand in the first frame only
      const blocks = blocksOf(end);
      expect(blocks.filter(inSecondFrame)).toHaveLength(0);
      expect(blocks.filter(inFirstFrame)).toHaveLength(left);
    }
  });

  it("end, when the last example is within 100, with what its last step drew and the flowers, every word one the world can draw (a frame never holds more than ten), on 300 seeds", () => {
    for (let seed = 0; seed < 300; seed++) {
      const lesson = buildLesson(subtractionLesson, seed);
      const end = typeof TOPICS.subtraction.end === "function" ? TOPICS.subtraction.end(lesson) : TOPICS.subtraction.end!;
      const diff = lesson.tasks[lesson.tasks.length - 1].numbers.diff;
      for (const item of end.filter((item) => item.word === "frame10")) expect(item.params!.filled as number, `seed ${seed}`).toBeLessThanOrEqual(10);
      expect(end.at(-1)!.word, `seed ${seed}`).toBe("decor");
      if (diff > 10) expect(end.slice(0, -1), `seed ${seed}`).toEqual(lesson.steps[lesson.steps.length - 1].after);
      expect(() => sceneOf(worldPicture(end)), `seed ${seed}`).not.toThrow();
    }
  });

  /** the picture and the condition say the same (the third round): the frames of a picture are the frames the text names */
  const framesIn = (picture: Picture) => picture.filter((item) => item.word === "frame10").length;

  it("hold, before the answer, the frames the condition names: two at the first step, one at the second (the second frame is said to be taken away), none but a chest at numbers, on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter(near)) {
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        if (step.level === "numbers") {
          // the first level of the hint splits the number into ten and what stands over it: the two frames
          expect(framesIn(step.before), where).toBe(0);
          expect(texts.ru[step.hint.id], where).toContain("= 10 + {{e}}");
          expect(framesIn(step.hintPicture!), where).toBe(2);
        } else if (step.asks === "k") {
          expect(texts.ru[step.condition.id], where).toContain("в двух рамках");
          expect(framesIn(step.before), where).toBe(2);
        } else {
          expect(texts.ru[step.condition.id], where).toContain("Вторую рамку убрали");
          expect(framesIn(step.before), where).toBe(1);
          expect(framesIn(step.after), where).toBe(1);
          if (step.hintPicture) expect(framesIn(step.hintPicture), where).toBe(1);
        }
      }
    }
  });

  it("send the blocks of the second frame away first at numbers, and the others of the first frame after, in the picture that follows the right answer", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.level === "numbers" && near(s))) {
        const { e } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed}`;
        const second = blocksOf(step.hintPicture!).filter(inSecondFrame);
        const first = scene(step.after).leaveFirst;
        // the keys that leave first are the blocks of the second frame, all of them and no other
        expect(first.size, where).toBe(e);
        expect([...first].sort(), where).toEqual(second.map((b) => b.key).sort());
        // and the blocks of the first frame that go are not among them, so that they go after the pause
        const gone = blocksOf(step.hintPicture!).filter((b) => !keys(blocksOf(step.after)).has(b.key));
        expect(gone.filter((b) => !first.has(b.key)).length, where).toBe(lesson.tasks[step.taskIndex].numbers.k);
      }
    }
  });

  it("name only numbers the task has, and never the asked number before the answer at covered and numbers", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const names = new Set(Object.keys(lesson.tasks[step.taskIndex].numbers));
        for (const picture of [step.before, step.after, ...(step.hintPicture ? [step.hintPicture] : [])]) {
          for (const item of picture) for (const name of item.shown ?? []) expect(names.has(name), `seed ${lesson.seed} ${name}`).toBe(true);
        }
        if (step.level !== "visible") for (const item of step.before) expect(item.shown ?? [], `seed ${lesson.seed} step ${step.index + 1}`).not.toContain(step.asks);
      }
    }
  });
});

describe("The texts of the lesson of subtraction", () => {
  it("are whole in the four languages, use every line, and have no line the lesson does not use", () => {
    const files = Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, { lines: texts[code] }]));
    // the lines that name the two frames of a picture are used by the page, not by a step
    expect(approvedTextProblems(files, [...idsOf(subtractionLesson, 200), "frame.first", "frame.second"])).toEqual([]);
  });

  it("gives the hint of the level of numbers in three levels, each the next step of the way and none with what is left: ten and more, down to ten, then what is still to take", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const lesson = buildLesson(subtractionLesson, seed);
      for (const step of lesson.steps.filter((s) => s.level === "numbers" && near(s))) {
        const { a, b, e, k, diff } = lesson.tasks[step.taskIndex].numbers;
        const lines = [step.hint, ...(step.hints ?? []).map((level) => level.text)].map((ref) => fillLine(texts.ru[ref.id], ref.values));
        expect(lines, `seed ${seed}`).toEqual([
          `Разложи число: ${a} = 10 + ${e}. Сначала убери ${e}, чтобы осталось ровно десять.`,
          `${a} − ${e} = 10. Надо убрать ${b}. Сколько ещё убрать после ${e}? Точки показывают число ${b}.`,
          `${b} = ${e} + ${k}. Осталось из десяти убрать ${k}.`,
        ]);
        // no level writes what is left as a result (10 − 5 takes 5 away and leaves 5: the 5 of the hint is what is taken)
        for (const line of lines) expect(line, `seed ${seed}`).not.toMatch(new RegExp(`= ${diff}(?!\\d)`));
      }
    }
  });

  it("tells the first step as the task has it: the intro names the order, the numbers line says 'to take away', the question asks 'how many more from the first frame', the hint tells what the dots show", () => {
    for (let seed = 0; seed < 50; seed++) {
      const lesson = buildLesson(subtractionLesson, seed);
      const step = lesson.steps[0];
      const { a, b, e } = lesson.tasks[step.taskIndex].numbers;
      expect(fillLine(texts.ru[step.condition.id], step.condition.values)).toBe(
        `Убираем каменные блоки. Блоки стоят в двух рамках. Сначала уберём все блоки из второй рамки, потом остальные из первой.\nБлоков всего: ${a}. В первой рамке: 10. Во второй рамке: ${e}. Надо убрать блоков: ${b}.`,
      );
      expect(texts.ru[step.question.id]).toBe("Сколько блоков ещё надо убрать из первой рамки?");
      expect(fillLine(texts.ru[step.hint.id], step.hint.values)).toBe(`Надо убрать ${b}. Из второй рамки уберём ${e}. Число ${b} состоит из ${e} и ещё одной части. Найди её. Точки показывают число ${b}.`);
      expect(step.hintDots).toEqual([{ rows: 2, cols: 5, filled: b }]);
    }
  });

  it("have the same places of values in every language", () => {
    for (const [id, line] of Object.entries(texts.ru)) {
      for (const lang of ["en", "ko", "fr"]) expect(placesIn(texts[lang][id]).sort(), `${lang} ${id}`).toEqual(placesIn(line).sort());
    }
  });

  it("are the task's own words in Russian, word for word; the condition of the first step may stand in two lines, the words the same; the entries are the addendum's", () => {
    const task = readFileSync("docs/story-pack-k1/22-subtraction.md", "utf8").replaceAll("{10−k}", "{left}").replaceAll("{a−b}", "{diff}");
    for (const [id, line] of Object.entries(texts.ru)) {
      // the entry lines are written by the addendum (section 4), not by the task; the lines of 23.12.2026 (the owner's fixes of the audit, .local/audit-tasks.md, and the
      // differences within 100) are not in the task at all
      if (id.endsWith(".record") || CHANGED_23_12.includes(id) || NEW_23_12.some((start) => id.startsWith(start))) continue;
      for (const piece of line.split("\n")) expect(task, id).toContain(piece.replace(/\{\{(\w+)\}\}/g, "{$1}"));
    }
    // the first line of the condition of the first step is still the task's; the second names the whole number as well
    expect(task).toContain(texts.ru["sub.1.condition"].split("\n")[0]);
    expect(texts.ru["sub.1.record"]).toBe("{{e}} + ? = {{b}}");
    expect(texts.ru["sub.2.record"]).toBe("10 − {{k}} = ?");
    expect(texts.ru["sub.numbers.record"]).toBe("{{a}} − {{b}} = ?");
  });

  it("hold no long dash, no question about the second frame, and use the minus sign where the task has it", () => {
    for (const lang of Object.values(texts)) for (const line of Object.values(lang)) expect(line).not.toMatch(/[–—]/);
    expect(texts.ru["sub.2.record"]).toContain("−");
    expect(texts.ru["sub.2.summary"]).toContain("−");
    for (const line of Object.values(texts.ru)) expect(line).not.toMatch(/Сколько блоков во второй рамке/);
  });
});
