/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { auditBalance, auditSpec, buildLesson, capacity, emptyAccount, entryText, exprText, fillEntry, fillLine, idsOf, learn, placesIn, solveEntry, splitId, start } from "@/lessons/engine";
import type { Account, Picture, Step } from "@/lessons/engine";
import { APPROVED_LANGUAGES, approvedTextProblems } from "@/test/approved";
import { cameraFor, screenOf } from "@/world/cameras";
import { countItems, describe as sceneOf } from "@/world/vocabulary";
import type { Item, Picture as WorldPicture, Word } from "@/world/vocabulary";
import en from "@/explain/addition/lesson.en.json";
import fr from "@/explain/addition/lesson.fr.json";
import ko from "@/explain/addition/lesson.ko.json";
import ru from "@/explain/addition/lesson.ru.json";
import { carrySumGroup, oneSumGroup, roundSumGroup, tensSumGroup } from "../tens/groups";
import { additionAcrossTenGroup, pairsToTenGroup } from "./groups";
import { additionLesson, turnedRound } from "./lesson";
import { additionEnd } from "./pictures";

/**
 * the lesson of addition, on 1000 seeds: the numbers of every task are inside the bounds of 21-addition.md and of the
 * addendum 1, the entry of every step is the example whose result the child types (E13), no example comes twice and
 * the examples stay level over thirty lessons (E14, E15, E18), a covered picture holds nothing to count the asked
 * number by, and a right answer puts the wood on the free places of the frame one block after another. the texts are
 * the task's, word for word, in four languages.
 */

const SEEDS = 1000;
/** the lines of the text file that name the two frames over a picture (src/lib/picture.ts, `FRAME_LINES`; a topic's test does not import the shell) */
const FRAME_LINES = ["frame.first", "frame.second"];
const texts: Record<string, Record<string, string>> = { ru: ru.lines, en: en.lines, ko: ko.lines, fr: fr.lines };
const lessons = Array.from({ length: SEEDS }, (_, seed) => buildLesson(additionLesson, seed));

/** a topic may not import the shell, so the way a picture of a lesson becomes a picture of the world is written here as well (src/lib/picture.ts) */
const worldPicture = (picture: Picture): WorldPicture => picture.map(({ word, params }) => ({ word, ...params }) as unknown as Word);

type Block = Extract<Item, { kind: "block" }>;
const scene = (picture: Picture) => sceneOf(worldPicture(picture));
const blocksOf = (items: readonly Item[]): Block[] => items.filter((i): i is Block => i.kind === "block");
const chestsOf = (items: readonly Item[]): Extract<Item, { kind: "chest" }>[] => items.filter((i): i is Extract<Item, { kind: "chest" }> => i.kind === "chest");
/** a block of the first frame: the frames lie in rows 0 and 1 of the world, the first on the negative side of x */
const inFirstFrame = (block: Block) => block.at[2] <= 1 && block.at[0] < 1;
const inSecondFrame = (block: Block) => block.at[2] <= 1 && block.at[0] >= 1;
const count = (picture: Picture, material: "stone" | "planks") => countItems(scene(picture), "block", material);
const place = (block: Block) => block.at.join(",");
/** the kinds within 20, which the tests below are of; the sums within 100 have their own file (../tens/tens.test.ts) */
const WITHIN_20 = new Set(["pair", "add"]);
const near = (step: Step) => WITHIN_20.has(step.kind);
/** the lines of the task that were changed on 23.12.2026, and the beginnings of the lines that were added then (the texts for the owner's approval) */
const CHANGED_23_12 = ["add.2.record", "add.2.visible.condition", "add.2.covered.condition", "add.3.summary", "add.numbers.summary", "add.numbers.summary.round", "add.numbers.hint"];
const NEW_23_12 = ["add.numbers.hint.", "add.numbers.opened", "add.slip.", "slip.", "round.", "tens.", "one.", "carry."];

describe("The numbers of the lesson of addition", () => {
  it("have eleven tasks and twenty-two steps: two pairs, three sums within 20, and the sums within 100 after them at each level (23.12.2026)", () => {
    for (const lesson of lessons) {
      expect(lesson.tasks).toHaveLength(11);
      expect(lesson.steps).toHaveLength(22);
      expect(lesson.tasks.map((t) => t.kind)).toEqual(["pair", "add", "round", "tens", "one", "carry", "pair", "add", "add", "one", "carry"]);
      const shape = lesson.steps.map((s) => `${s.kind}:${s.level}`);
      expect(shape.filter((s) => s === "pair:visible")).toHaveLength(1);
      expect(shape.filter((s) => s === "pair:covered")).toHaveLength(1);
      expect(shape.filter((s) => s === "add:visible")).toHaveLength(3);
      expect(shape.filter((s) => s === "add:covered")).toHaveLength(3);
      expect(shape.filter((s) => s === "add:numbers")).toHaveLength(1);
      expect(shape.filter((s) => s === "round:visible")).toHaveLength(2);
      expect(shape.filter((s) => s === "tens:visible")).toHaveLength(3);
      expect(shape.filter((s) => s === "one:visible")).toHaveLength(3);
      expect(shape.filter((s) => s === "carry:visible")).toHaveLength(3);
      expect(shape.filter((s) => s === "one:numbers")).toHaveLength(1);
      expect(shape.filter((s) => s === "carry:numbers")).toHaveLength(1);
    }
  });

  it("keep the plan of seven tasks for a run begun before the sums within 100 came", () => {
    expect(additionLesson.older?.[0].map((entry) => `${entry.kind}:${entry.level}`)).toEqual(["pair:visible", "add:visible", "pair:covered", "pair:covered", "add:covered", "add:numbers", "add:numbers"]);
  });

  it("keep a pair to n from 1 to 9 and ask for 10 - n, on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const task of lesson.tasks.filter((t) => t.kind === "pair")) {
        const { n, k } = task.numbers;
        expect(n, `seed ${lesson.seed}`).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(9);
        expect(k).toBe(10 - n);
      }
      for (const step of lesson.steps.filter((s) => s.kind === "pair")) expect(step.answer).toBe(10 - lesson.tasks[step.taskIndex].numbers.n);
    }
  });

  it("keep a sum to the larger addend a of 6 to 9 and the smaller b of 11 - a up to a, with k = 10 - a and r = b - k of at least 1, on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const task of lesson.tasks.filter((t) => t.kind === "add")) {
        const { a, b, k, r, sum } = task.numbers;
        expect(a, `seed ${lesson.seed}`).toBeGreaterThanOrEqual(6);
        expect(a).toBeLessThanOrEqual(9);
        expect(b).toBeGreaterThanOrEqual(11 - a);
        expect(b).toBeLessThanOrEqual(a);
        expect(k).toBe(10 - a);
        expect(r).toBe(b - k);
        expect(r).toBeGreaterThanOrEqual(1);
        expect(sum).toBe(a + b);
        expect(sum).toBeGreaterThanOrEqual(11);
        expect(sum).toBeLessThanOrEqual(18);
      }
    }
  });

  it("carry, for every sum, the split of its smaller addend into the places that fill the frame and what is left", () => {
    for (const task of additionLesson.kinds.add.generator.list!()) {
      const { b, k, r } = task.numbers;
      expect(task.fact!.split, task.key).toEqual({ whole: b, parts: [k, r] });
    }
    // and the account keeps them: one count for each split, 5 into 2 and 3 whichever way round it was met
    let account: Account = emptyAccount();
    for (let seed = 0; seed < 5; seed++) {
      const lesson = buildLesson(additionLesson, seed);
      account = learn(account, lesson, { ...start(lesson), step: lesson.steps.length, phase: "finished" });
      for (const task of lesson.tasks.filter((t) => t.fact?.split)) expect(account.splits[splitId(task.fact!.split!)], `seed ${seed} ${task.key}`.toString()).toBeDefined();
    }
  });

  it("ask for k, then r, then the whole at the three steps of a sum, and for the whole at the level of numbers", () => {
    for (const lesson of lessons) {
      for (let task = 0; task < lesson.tasks.length; task++) {
        const own = lesson.steps.filter((s) => s.taskIndex === task);
        const { numbers, kind } = lesson.tasks[task];
        if (!WITHIN_20.has(kind)) continue;
        if (kind === "pair") expect(own.map((s) => s.answer)).toEqual([numbers.k]);
        else if (own[0].level === "numbers") expect(own.map((s) => s.answer)).toEqual([numbers.sum]);
        else expect(own.map((s) => s.answer)).toEqual([numbers.k, numbers.r, numbers.sum]);
      }
    }
  });

  it("never give an example twice in a lesson, never swap the addends of one, and never give two pairs that are one pair turned round", () => {
    for (const lesson of lessons) {
      const pairs = lesson.tasks.filter((t) => t.kind === "pair").map((t) => [t.numbers.n, t.numbers.k].sort((x, y) => x - y).join("+"));
      expect(new Set(pairs).size, `seed ${lesson.seed}`).toBe(pairs.length);
      const sums = lesson.tasks.filter((t) => t.kind === "add").map((t) => [t.numbers.a, t.numbers.b].sort((x, y) => x - y).join("+"));
      expect(new Set(sums).size, `seed ${lesson.seed}`).toBe(sums.length);
    }
  });

  it("have every example of both groups, counted by going through them: 9 pairs and 20 sums (E18)", () => {
    expect(capacity(additionLesson.kinds.pair.generator)).toBe(9);
    expect(capacity(additionLesson.kinds.add.generator)).toBe(20);
    // the old narrow bounds are gone: the pairs with 1, 2, 3 and 5, the sums with the larger addend under 6 are not in the list, and every one of 9 + 2 up to 9 + 9 is
    expect(pairsToTenGroup.list().map((n) => n.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(additionAcrossTenGroup.list().map((n) => `${n.a}+${n.b}`)).toContain("9+2");
    expect(additionAcrossTenGroup.list().map((n) => `${n.a}+${n.b}`)).toContain("6+5");
  });

  it("pass every rule of the engine on 1000 seeds, in all four languages, with an entry at every step", () => {
    expect(auditSpec(additionLesson, { seeds: SEEDS, texts, requireEntry: true })).toEqual([]);
  });
});

describe("The balance of the examples of the lesson of addition", () => {
  it("never gives two examples that are the same fact in one lesson, and shares a first or second number in few lessons (E14)", () => {
    // the whole check of the engine for the hard rule and for the count of the soft one; the group of the sums is read at E15 below
    const problems = auditBalance(
      additionLesson,
      [
        { group: pairsToTenGroup, expected: 9 },
        { group: additionAcrossTenGroup, expected: 20 },
        { group: roundSumGroup, expected: 20 },
        { group: tensSumGroup, expected: 20 },
        { group: oneSumGroup, expected: 36 },
        { group: carrySumGroup, expected: 20 },
      ],
      { seeds: SEEDS },
    );
    expect(problems.filter((line) => !line.includes("most frequent example came"))).toEqual([]);
  });

  it("meets every pair in thirty lessons with a clean account, the most frequent no more than three times the rarest (E15)", () => {
    expect(auditBalance(additionLesson, [{ group: pairsToTenGroup, expected: 9 }], { seeds: 5 }).filter((line) => line.startsWith("pairs-to-ten"))).toEqual([]);
  });

  /**
   * four sums with different larger addends must take 9, 8, 7 and 6 (the larger addend is from 6 to 9 and no two share
   * it), and of the sums with 6 there are two, 6 + 5 and 6 + 6: they come in every lesson, so they come more often
   * than the others, and the rule of different numbers and the level count cannot both hold for them. the check
   * therefore takes them out of the ratio, and says how often they come (the owner's leftover, F-COMMON.md 1a)
   */
  it("meets every sum in thirty lessons, the most frequent no more than three times the rarest, the two sums with 6 left out of the ratio and counted (E15)", () => {
    const sixes = new Set(["addition-across-ten:6+5", "addition-across-ten:6+6"]);
    for (const run of [0, 1, 2]) {
      let account: Account = emptyAccount();
      const met = new Map<string, number>();
      for (let n = 0; n < 30; n++) {
        const lesson = buildLesson(additionLesson, run * 100003 + n, account);
        for (const task of lesson.tasks) if (task.fact?.group === "addition-across-ten") met.set(task.fact.id, (met.get(task.fact.id) ?? 0) + 1);
        account = learn(account, lesson, { ...start(lesson), step: lesson.steps.length, phase: "finished" });
      }
      const ids = additionAcrossTenGroup.list().map((numbers) => `addition-across-ten:${additionAcrossTenGroup.key(numbers)}`);
      expect(ids, `run ${run}`).toHaveLength(20);
      const counts = ids.filter((id) => !sixes.has(id)).map((id) => met.get(id) ?? 0);
      const most = Math.max(...counts);
      const least = Math.min(...counts);
      expect(least, `run ${run}: ${[...met].join(" ")}`).toBeGreaterThan(0);
      expect(most, `run ${run}: the sums met ${[...met].join(" ")}`).toBeLessThanOrEqual(3 * least);
      // every lesson takes one sum with 6, so the two share 30 meetings between them, and each is met at least once
      for (const id of sixes) expect(met.get(id) ?? 0, `${id} in run ${run}`).toBeGreaterThan(0);
    }
  });
});

/** what each question of the lesson asks for, by the name of the number: the entry, the question and the field must be about it (E13) */
const ASKS: Record<string, string> = {
  "pair.visible.question": "k",
  "pair.covered.question": "k",
  "add.1.question": "k",
  "add.2.visible.question": "r",
  "add.2.covered.question": "r",
  "add.3.question": "sum",
  "add.numbers.question": "sum",
  "round.1.question": "ts",
  "round.2.question": "sum",
  "tens.1.question": "tsum",
  "tens.2.question": "usum",
  "tens.3.question": "sum",
  "one.1.question": "k",
  "one.2.question": "r",
  "one.3.question": "sum",
  "one.numbers.question": "sum",
};

describe("The entry of every step of the lesson of addition says what the question asks (E13)", () => {
  it("has one question mark, which is where the answer of the step goes, and a true equality once it is filled, on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        expect(step.entry, where).toBeDefined();
        const entry = step.entry!;
        expect(entryText(entry).split("?").length - 1, where).toBe(1);
        expect(solveEntry(entry), where).toBe(step.answer);
        expect(entryText(fillEntry(entry, step.answer)), where).not.toContain("?");
        // the question asks for the number the entry asks for, the field takes it, and the line of the record reads as the entry
        expect(ASKS[step.question.id], where).toBe(step.asks);
        expect(step.answer, where).toBe(lesson.tasks[step.taskIndex].numbers[step.asks]);
        expect(texts.ru[step.record.id].replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(step.record.values![name])), where).toBe(entryText(entry));
      }
    }
  });

  it("writes each entry of a step within 20 as n + ? = 10, a + ? = 10, k + ? = b (the wood split into what went into the frame and what is left), 10 + r = ?, and a + b = ? with the addends in either order", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter(near)) {
        const { n, a, b, k, r } = lesson.tasks[step.taskIndex].numbers;
        const text = entryText(step.entry!);
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        if (step.kind === "pair") expect(text, where).toBe(`${n} + ? = 10`);
        else if (step.level === "numbers") expect([`${a} + ${b} = ?`, `${b} + ${a} = ?`], where).toContain(text);
        else if (step.asks === "k") expect(text, where).toBe(`${a} + ? = 10`);
        else if (step.asks === "r") expect(text, where).toBe(`${k} + ? = ${b}`);
        else expect(text, where).toBe(`10 + ${r} = ?`);
      }
    }
  });

  it("puts the larger addend first in the line under the entry of a part of a sum, and writes no such line for a pair or the level of numbers", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter(near)) {
        const { a, b } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        if (step.kind === "add" && step.level !== "numbers") {
          expect(exprText(step.example!), where).toBe(`${a} + ${b}`);
          expect(a, where).toBeGreaterThanOrEqual(b);
        } else expect(step.example, where).toBeUndefined();
      }
    }
  });

  it("writes the sum of the level of numbers in either order, the same example always the same way, and the way of working from the larger", () => {
    const first = new Set<number>();
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.level === "numbers" && s.kind === "add")) {
        const task = lesson.tasks[step.taskIndex];
        first.add(step.entry!.left as number);
        expect(step.entry!.left, `seed ${lesson.seed}`).toBe(turnedRound(task) ? task.numbers.b : task.numbers.a);
        const { a, b, k, r, sum } = task.numbers;
        // a sum written turned round is first turned back (b + a = a + b), and then worked from the larger addend, through ten (the owner, 23.12.2026)
        const chain = `${a} + ${b} = ${a} + ${k} + ${r} = 10 + ${r} = ${sum}`;
        expect(texts.ru[step.summary.id].replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(step.summary.values![name]))).toBe(turnedRound(task) ? `${b} + ${a} = ${chain}` : chain);
      }
    }
    // both orders do occur: a first number below 6 is a smaller addend written first
    expect([...first].some((n) => n < 6)).toBe(true);
    expect([...first].some((n) => n >= 6)).toBe(true);
  });

  it("names the numbers in the condition of the level of numbers in the order of the entry, in all four languages, on 1000 seeds (F4-TEXTS.md, item 3)", () => {
    const numbersIn = (line: string) => [...line.matchAll(/\d+/g)].map((m) => Number(m[0]));
    let round = 0;
    let straight = 0;
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.level === "numbers" && s.kind === "add")) {
        const where = `seed ${lesson.seed}`;
        for (const lang of Object.keys(texts)) {
          const second = fillLine(texts[lang][step.condition.id], step.condition.values).split("\n")[1];
          expect(numbersIn(second), `${lang} ${where}: ${second}`).toEqual([step.entry!.left, step.entry!.right]);
        }
        if (turnedRound(lesson.tasks[step.taskIndex])) round++;
        else straight++;
      }
    }
    expect(round).toBeGreaterThan(0);
    expect(straight).toBeGreaterThan(0);
  });

  it("gives the hint of the level of numbers in three levels, each the next step of the way and none with the sum: to ten, the split of the wood, then 10 and what is left", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.level === "numbers" && s.kind === "add")) {
        const { a, b, k, r, sum } = lesson.tasks[step.taskIndex].numbers;
        const lines = [step.hint, ...(step.hints ?? []).map((level) => level.text)].map((ref) => fillLine(texts.ru[ref.id], ref.values));
        expect(lines, `seed ${lesson.seed}`).toEqual([
          `Сначала дополни ${a} до десяти. Сколько не хватает до десяти?`,
          `${a} + ${k} = 10. Теперь разложи ${b} на две части: ${k} и ещё сколько-то.`,
          `${b} = ${k} + ${r}. Осталось сложить 10 и ${r}.`,
        ]);
        for (const line of lines) expect(line.match(/\d+/g)?.map(Number) ?? [], `seed ${lesson.seed}`).not.toContain(sum);
      }
    }
  });

  it("takes the second sentence out of the hint of the pair 5 and 5 only, which would name its answer, and keeps it for every other pair", () => {
    let five = 0;
    let other = 0;
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.kind === "pair")) {
        const { n } = lesson.tasks[step.taskIndex].numbers;
        const hint = texts.ru[step.hint.id];
        if (n === 5) {
          five++;
          expect(step.hint.id).toMatch(/\.hint\.plain$/);
          expect(hint).not.toMatch(/\d/);
        } else {
          other++;
          expect(step.hint.id).toMatch(/\.hint$/);
          expect(hint).toContain("В каждом ряду рамки 5 мест.");
        }
      }
    }
    expect(five).toBeGreaterThan(0);
    expect(other).toBeGreaterThan(0);
  });
});

describe("The pictures of the lesson of addition", () => {
  // the whole of step 3 at covered is counted on the two frames, by the design of the task
  const hides = (step: Step) => near(step) && step.level !== "visible" && !(step.asks === "sum" && step.level === "covered");

  it("hold, at covered and numbers before the answer, nothing the asked number can be counted from, on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter(hides)) {
        const { numbers } = lesson.tasks[step.taskIndex];
        const before = scene(step.before);
        const stone = countItems(before, "block", "stone");
        const wood = countItems(before, "block", "planks");
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        if (step.kind === "pair") {
          // under the lid there is no block and no free place of the frame to count
          expect([stone, wood, countItems(before, "slab"), countItems(before, "lid")], where).toEqual([0, 0, 0, 1]);
        } else if (step.level === "numbers") {
          // two chests and nothing else
          expect([stone, wood, countItems(before, "slab"), countItems(before, "chest")], where).toEqual([0, 0, 0, 2]);
        } else if (step.asks === "k") {
          // the only frame is under the lid (no block and no free place of it to count), and the chest keeps the wood closed
          expect([stone, wood, countItems(before, "lid"), countItems(before, "chest"), countItems(before, "slab")], where).toEqual([0, 0, 1, 1, 0]);
        } else {
          // the first frame is full, a stone and k wood; the wood left over is in a closed chest
          expect([stone, wood, countItems(before, "chest")], where).toEqual([numbers.a, numbers.k, 1]);
        }
      }
    }
  });

  /** the picture and the condition say the same (the third round): the frames of a picture are the frames the text names, the second only where the text says "second" */
  const framesIn = (picture: Picture) => picture.filter((item) => item.word === "frame10").length;
  const framesSaid = (id: string) => (/втор/i.test(texts.ru[id]) ? 2 : 1);

  it("hold, before the answer, as many frames as the condition names: one for a pair and the first two steps of a sum, two for the third, on 1000 seeds", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter(near)) {
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        if (step.level === "numbers") {
          // nothing but chests before the answer; the picture of the hint is the one the hint speaks of
          expect(framesIn(step.before), where).toBe(0);
          expect(framesIn(step.hintPicture!), where).toBe(framesSaid(step.hint.id));
          expect(framesIn(step.hintPicture!), where).toBe(1);
        } else {
          expect(framesIn(step.before), where).toBe(framesSaid(step.condition.id));
          expect(framesIn(step.before), where).toBe(step.asks === "sum" ? 2 : 1);
          if (step.hintPicture) expect(framesIn(step.hintPicture), where).toBe(framesIn(step.before));
        }
        // the second frame comes into the picture when the wood that is left is put in it, and not before
        if (step.asks === "k") expect(framesIn(step.after), where).toBe(1);
        if (step.asks === "r" || step.level === "numbers") expect(framesIn(step.after), where).toBe(2);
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
        if (hides(step)) for (const item of step.before) expect(item.shown ?? [], `seed ${lesson.seed} step ${step.index + 1}`).not.toContain(step.asks);
      }
    }
  });

  it("draw what the numbers say: the stone and the wood of the frames, and the pile that is left", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter(near)) {
        const { a, b, k, n, r } = lesson.tasks[step.taskIndex].numbers;
        const where = `seed ${lesson.seed} step ${step.index + 1}`;
        if (step.kind === "pair") {
          expect(count(step.after, "stone"), where).toBe(n);
          expect(count(step.after, "planks"), where).toBe(k);
          expect(count(step.level === "visible" ? step.before : step.hintPicture!, "stone"), where).toBe(n);
        } else if (step.asks === "k") {
          expect(count(step.after, "stone"), where).toBe(a);
          expect(count(step.after, "planks"), where).toBe(step.level === "visible" ? k + r : k);
          expect(count(step.level === "visible" ? step.before : step.hintPicture!, "planks"), where).toBe(b);
        } else if (step.asks === "r") {
          expect(count(step.after, "stone"), where).toBe(a);
          expect(count(step.after, "planks"), where).toBe(k + r);
          expect(count(step.level === "visible" ? step.before : step.hintPicture!, "planks"), where).toBe(k + r);
        } else if (step.level === "numbers") {
          expect(count(step.after, "stone"), where).toBe(a);
          expect(count(step.after, "planks"), where).toBe(b);
          expect(count(step.hintPicture!, "planks"), where).toBe(b);
        } else {
          expect(count(step.before, "stone"), where).toBe(a);
          expect(count(step.before, "planks"), where).toBe(b);
        }
      }
    }
  });

  it("put the wood, after a right answer to the first step, on the free places of the frame, one block after another", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.asks === "k" && near(s))) {
        const numbers = lesson.tasks[step.taskIndex].numbers;
        // a pair has its stone in n, a sum in a
        const a = numbers.a ?? numbers.n;
        const { k } = numbers;
        const open = blocksOf(scene(step.level === "visible" ? step.before : step.hintPicture!).items).filter(inFirstFrame);
        const full = blocksOf(scene(step.after).items).filter(inFirstFrame);
        const wood = full.filter((b) => b.material === "planks");
        const stone = full.filter((b) => b.material === "stone");
        const where = `seed ${lesson.seed}`;
        // as many wood blocks as free places, each on a place that was free before
        expect(wood, where).toHaveLength(k);
        expect(open, where).toHaveLength(a);
        const taken = new Set(open.map(place));
        for (const block of wood) expect(taken.has(place(block)), where).toBe(false);
        expect(full, where).toHaveLength(10);
        // one after another: the numbers of their order are 0, 1, up to k - 1
        expect(wood.map((b) => b.order).sort(), where).toEqual(Array.from({ length: k }, (_, i) => i));
        // the stone stands where it stood and does not grow in again
        expect(stone, where).toHaveLength(a);
        for (const block of stone) expect(block.order, where).toBeUndefined();
        expect(new Set(stone.map(place))).toEqual(taken);
      }
    }
  });

  it("put the wood that is left, after a right answer to the second step, in the second frame, one block after another", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.asks === "r" && near(s))) {
        const { r } = lesson.tasks[step.taskIndex].numbers;
        const second = blocksOf(scene(step.after).items).filter(inSecondFrame);
        expect(second.map((b) => b.order), `seed ${lesson.seed}`).toEqual(Array.from({ length: r }, (_, i) => i));
      }
    }
  });

  it("stand every chest beside the frames, in front of them in the picture and on neither of them, on the pages the world is shown on", () => {
    // the sizes of the picture of the world on a wide page, on a phone with its panel under it, and in between
    const sizes = [
      [760, 835],
      [390, 350],
      [390, 420],
      [1200, 650],
    ];
    // a frame as the box of its blocks: five places across, two rows deep, one block high; the first frame is the one at x -5 to -1
    const frames = [
      { x: [-5.5, -0.5], y: [0.5, 1.5], z: [-0.5, 1.5] },
      { x: [0.5, 5.5], y: [0.5, 1.5], z: [-0.5, 1.5] },
    ];
    // a chest as it is built (view.ts): 1.38 wide, 1.08 deep, up to 0.72 above the ground
    const chestBox = (at: readonly number[]) => ({ x: [at[0] - 0.69, at[0] + 0.69], y: [at[1], at[1] + 0.72], z: [at[2] - 0.54, at[2] + 0.54] });
    const pictures: Picture[] = [];
    for (const step of buildLesson(additionLesson, 7).steps) pictures.push(step.before, step.after, ...(step.hintPicture ? [step.hintPicture] : []));
    const chests = pictures.flatMap((picture) => chestsOf(scene(picture).items));
    expect(chests.length).toBeGreaterThan(0);
    for (const [width, height] of sizes) {
      const screen = screenOf(cameraFor("lesson", width / height), width, height);
      const rect = (box: { x: number[]; y: number[]; z: number[] }) => {
        const spots = box.x.flatMap((x) => box.y.flatMap((y) => box.z.map((z) => screen([x, y, z])!)));
        return { left: Math.min(...spots.map((s) => s.x)), right: Math.max(...spots.map((s) => s.x)), top: Math.min(...spots.map((s) => s.y)), bottom: Math.max(...spots.map((s) => s.y)) };
      };
      for (const chest of chests) {
        const c = rect(chestBox(chest.at));
        // it is in the picture
        expect(c.left, `${width}x${height}`).toBeGreaterThan(0);
        expect(c.right, `${width}x${height}`).toBeLessThan(width);
        expect(c.bottom, `${width}x${height}`).toBeLessThan(height);
        for (const frame of frames) {
          const f = rect(frame);
          const apartAcross = c.right < f.left - 2 || c.left > f.right + 2;
          // lower in the picture than the front edge of the frame at the places the chest stands in front of, with a few pixels of ground between
          const chestBox0 = chestBox(chest.at);
          const front = Math.max(...chestBox0.x.map((x) => screen([Math.min(Math.max(x, frame.x[0]), frame.x[1]), frame.y[0], frame.z[1]])!.y));
          const inFront = c.top > front + 5;
          expect(apartAcross || inFront, `${width}x${height} chest ${chest.at.join(",")} against a frame: chest ${JSON.stringify(c)}, front edge ${front}, frame ${JSON.stringify(f)}`).toBe(true);
        }
      }
    }
  });

  it("end the lesson with both frames full and the flowers standing round them, whatever the lessons of the other topics show", () => {
    const end = scene(additionEnd);
    expect(countItems(end, "block", "stone")).toBe(10);
    expect(countItems(end, "block", "planks")).toBe(10);
    expect(countItems(end, "flower")).toBe(5);
  });

  it("take the lid and the chest off in the picture of a hint: nothing the hint shows is hidden", () => {
    for (const lesson of lessons) {
      for (const step of lesson.steps.filter((s) => s.level === "covered" && s.hintPicture)) {
        const shown = scene(step.hintPicture!);
        expect(countItems(shown, "lid")).toBe(0);
        expect(countItems(shown, "chest")).toBe(0);
      }
    }
  });
});

describe("The texts of the lesson of addition", () => {
  it("are whole in the four languages, use every line, and have no line the lesson does not use", () => {
    const files = Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, { lines: texts[code] }]));
    // the lines that name the two frames of a picture are used by the page, not by a step
    expect(approvedTextProblems(files, [...idsOf(additionLesson, 200), ...FRAME_LINES])).toEqual([]);
  });

  it("name the two frames 'Первая рамка' and 'Вторая рамка', and the condition that speaks of a first and a second frame goes with a picture that has two", () => {
    expect(texts.ru["frame.first"]).toBe("Первая рамка");
    expect(texts.ru["frame.second"]).toBe("Вторая рамка");
    const framesOf = (picture: Picture) => new Set(picture.filter((item) => item.word === "frame10").map((item) => item.params?.frame)).size;
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        const names = ["первой рамке", "второй рамке", "вторую рамку", "Первая рамка", "Вторая рамка"];
        const says = fillLine(texts.ru[step.condition.id], step.condition.values);
        const speaksOfTwo = names.some((name) => says.includes(name));
        // a picture that names two frames in its text draws two (the first frame, the second frame), and one that draws one names one
        if (speaksOfTwo) expect(framesOf(step.before), `seed ${lesson.seed} step ${step.index + 1}: ${says}`).toBe(2);
        else expect(framesOf(step.before), `seed ${lesson.seed} step ${step.index + 1}: ${says}`).toBeLessThan(2);
      }
    }
  });

  it("have the same places of values in every language", () => {
    for (const [id, line] of Object.entries(texts.ru)) {
      for (const lang of ["en", "ko", "fr"]) expect(placesIn(texts[lang][id]).sort(), `${lang} ${id}`).toEqual(placesIn(line).sort());
    }
  });

  it("are the task's own words in Russian, word for word", () => {
    // the file of the task, and the addendum above it, which has the entries and the lines after an answer
    const task = [readFileSync("docs/story-pack-k1/21-addition.md", "utf8"), readFileSync("docs/story-pack-k1-addendum-1/02-ADDENDUM-1.md", "utf8")]
      .join("\n")
      .replaceAll("{10−n}", "{k}")
      .replaceAll("{a+b}", "{sum}");
    // the two ways of writing the sum of the level of numbers turned round, and the hints of the pair 5 and 5 which are the task's with a sentence taken out, are not in the files as lines.
    // nor are the lines of 23.12.2026 (the owner's fixes of the audit, .local/audit-tasks.md): the split of the wood as k + ? = b, the way through ten in the lines after an answer,
    // the hint of the level of numbers in three levels, the words after a wrong answer, and every line of the sums within 100
    const apart = new Set(["add.numbers.record.round", ...CHANGED_23_12]);
    for (const [id, line] of Object.entries(texts.ru)) {
      if (NEW_23_12.some((start) => id.startsWith(start))) continue;
      // a condition stands in two lines; the task writes them with a slash between, and each line is the task's word for word
      if (!apart.has(id) && !id.endsWith(".hint.plain")) for (const piece of line.split("\n")) expect(task, id).toContain(piece.replace(/\{\{(\w+)\}\}/g, "{$1}"));
    }
    // the hint of the pair 5 and 5 is the task's hint without its second sentence
    expect(task).toContain(texts.ru["pair.visible.hint.plain"] + " В каждом ряду рамки 5 мест.");
    expect(task).toContain(texts.ru["pair.covered.hint.plain"] + " В каждом ряду рамки 5 мест.");
  });

  it("hold no long dash, and no minus at all: every entry of the lesson is a sum", () => {
    for (const lang of Object.values(texts)) for (const line of Object.values(lang)) expect(line).not.toMatch(/[–—−]/);
  });
});
