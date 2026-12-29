import { describe, expect, it } from "vitest";
import { RUNE_LADDER, RUNE_LEVELS, answersOfRune, cellsOfRune, comesTo, emptyFill, isRight, isWhole, levelAt, makeRune, valueOf, type RunePuzzle } from "./runePuzzles";

const SEEDS = Array.from({ length: 150 }, (_, n) => n * 7919 + 1);

describe("The counting of a rune riddle", () => {
  it("takes the signs in their order: · and : first, the brackets before all", () => {
    expect(valueOf([3, 2], ["+"])).toBe(5);
    expect(valueOf([2, 3, 4], ["+", "·"])).toBe(14);
    expect(valueOf([2, 3, 4], ["+", "·"], [0, 1])).toBe(20);
    expect(valueOf([9, 4, 2], ["−", "+"])).toBe(7);
    expect(valueOf([9, 4, 2], ["−", "+"], [1, 2])).toBe(3);
    expect(valueOf([12, 6, 2], [":", "·"])).toBe(4);
    expect(valueOf([12, 6, 2], [":", "·"], [1, 2])).toBe(1);
  });

  it("comes to nothing where a step goes under zero or does not share evenly", () => {
    expect(valueOf([3, 5], ["−"])).toBeNull();
    expect(valueOf([7, 2], [":"])).toBeNull();
    expect(valueOf([9, 2, 5], ["−", "−"], [1, 2])).toBeNull();
  });
});

describe("The riddles", () => {
  it("begin with one sign of two and small numbers, and end with the signs and the brackets", () => {
    expect(RUNE_LADDER.slice(0, 3)).toEqual([1, 1, 1]);
    expect([...RUNE_LADDER].sort()).toEqual([...RUNE_LADDER]);
    expect(RUNE_LADDER.at(-1)).toBe(6);
    for (let n = 0; n < 40; n++) expect(RUNE_LEVELS).toContain(levelAt(n));
    for (const seed of SEEDS) {
      const p = makeRune(1, seed);
      expect([p.numbers.length, p.signs, p.given, p.brackets]).toEqual([2, ["+", "−"], null, []]);
      expect(Math.max(...p.numbers, p.result)).toBeLessThanOrEqual(10);
    }
  });

  it("have each a right answer, the same riddle for the same seed", () => {
    for (const level of RUNE_LEVELS)
      for (const seed of SEEDS) {
        const p = makeRune(level, seed);
        const answers = answersOfRune(p);
        expect(answers.length, JSON.stringify(p)).toBeGreaterThan(0);
        for (const a of answers) expect([isWhole(p, a), isRight(p, a)]).toEqual([true, true]);
        expect(Math.min(...p.numbers)).toBeGreaterThan(1);
        expect(makeRune(level, seed)).toEqual(p);
      }
  });

  it("ask for the brackets only where nothing comes to the result without them", () => {
    for (const seed of SEEDS) {
      const five = makeRune(5, seed);
      expect(five.given).not.toBeNull();
      expect(valueOf(five.numbers, five.given ?? [])).not.toBe(five.result);
      expect(answersOfRune(five)).toHaveLength(1);
      const six = makeRune(6, seed);
      const bare: RunePuzzle = { ...six, brackets: [] };
      expect(answersOfRune(bare), JSON.stringify(six)).toEqual([]);
    }
  });

  it("do not come twice in a row", () => {
    for (const level of RUNE_LEVELS)
      for (const seed of SEEDS.slice(0, 40)) {
        const p = makeRune(level, seed);
        const q = makeRune(level, seed, p);
        expect([q.numbers, q.result]).not.toEqual([p.numbers, p.result]);
      }
  });

  it("are whole only when every place is filled and the brackets stand", () => {
    const p = makeRune(6, 5);
    const [answer] = answersOfRune(p);
    expect(isWhole(p, emptyFill(p))).toBe(false);
    expect(comesTo(p, emptyFill(p))).toBeNull();
    expect(isWhole(p, { ...answer, brackets: null })).toBe(false);
    expect(isWhole(p, answer)).toBe(true);
  });

  it("are shown left to right, with the brackets round their numbers", () => {
    const p: RunePuzzle = { level: 5, numbers: [9, 4, 2], result: 3, signs: ["+", "−"], given: ["−", "+"], brackets: [[0, 1], [1, 2]] };
    const text = cellsOfRune(p, { signs: ["−", "+"], brackets: [1, 2] }).map((c) => (c.kind === "equals" ? "=" : c.kind === "sign" ? c.sign : c.text));
    expect(text.join(" ")).toBe("9 − ( 4 + 2 ) = 3");
  });
});
