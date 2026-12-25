import { describe, expect, it } from "vitest";
import { CHOICES, choicesOf, distractorsOf, plausible, sensible, slipOf, turnedNear } from "./choices";
import type { ChoiceExample } from "./choices";

/**
 * the answers a child chooses from in a house (the owner, 23.12.2026): the right one and three wrong ones built from the slips a child makes on that very example, all
 * different, none nought or less, each as big as the answer unless it is the very slip of the example, and the place of the right one from the seed
 */

const sums: ChoiceExample[] = [];
const differences: ChoiceExample[] = [];
for (let a = 2; a <= 9; a++) for (let b = 2; b <= a; b++) if (a + b > 10) sums.push({ a, op: "+", b, answer: a + b });
for (let n = 11; n <= 18; n++) for (let h = n - 9; h <= 9; h++) if (h >= 2) differences.push({ a: n, op: "−", b: h, answer: n - h });
const products: ChoiceExample[] = [];
for (let r = 2; r <= 9; r++) for (const c of [2, 3, 4, 5, 7]) products.push({ a: r, op: "·", b: c, answer: r * c });
const quotients: ChoiceExample[] = [];
for (let b = 2; b <= 9; b++) for (let q = 2; q <= 9; q++) quotients.push({ a: b * q, op: ":", b, answer: q });
const ALL = [...sums, ...differences, ...products, ...quotients];
/** sums and differences within 100, across a ten and not */
const hundred: ChoiceExample[] = [];
for (let a = 11; a <= 89; a += 7) for (let b = 3; b <= 99 - a; b += 6) hundred.push({ a, op: "+", b, answer: a + b }, ...(a > b ? [{ a, op: "−" as const, b, answer: a - b }] : []));
const text = (e: ChoiceExample) => `${e.a} ${e.op} ${e.b}`;

describe("The wrong answers of an example", () => {
  it("are three, all different, none the answer, none nought or less", () => {
    for (const example of ALL) {
      const wrong = distractorsOf(example);
      expect(wrong, text(example)).toHaveLength(CHOICES - 1);
      expect(new Set(wrong).size, text(example)).toBe(CHOICES - 1);
      expect(wrong, text(example)).not.toContain(example.answer);
      for (const option of wrong) expect(option, text(example)).toBeGreaterThan(0);
    }
  });

  it("are each as big as the answer (as many figures, near it) or one of the slips the child of that example makes", () => {
    for (const example of ALL) {
      const { a, b, answer } = example;
      const typical = new Set(
        example.op === "+"
          ? [answer - 10, answer + 10, 10 + Math.abs(a - b), Number(String(answer).split("").reverse().join(""))]
          : example.op === "−"
            ? [10 + Math.abs((a % 10) - b), Math.abs((a % 10) - b), answer + 10, answer - 10]
            : example.op === "·"
              ? [(a + 1) * b, (a - 1) * b, a * (b + 1), a * (b - 1), a + b]
              : [answer + 1, answer - 1, Math.round(a / (b + 1)), Math.round(a / (b - 1))],
      );
      for (const option of distractorsOf(example)) expect(plausible(answer, option) || typical.has(option), `${text(example)}: ${option}`).toBe(true);
    }
  });

  it("are the slips the child makes: 15 − 7 gives 12 (the units taken the other way round), 8 + 6 gives 12, 3 · 5 gives the sum 8", () => {
    expect(distractorsOf({ a: 15, op: "−", b: 7, answer: 8 })).toContain(12);
    expect(distractorsOf({ a: 8, op: "+", b: 6, answer: 14 })).toContain(12);
    expect(distractorsOf({ a: 3, op: "·", b: 5, answer: 15 })).toContain(8);
    expect(distractorsOf({ a: 12, op: ":", b: 3, answer: 4 })).toContain(6);
  });

  it("are never a number of the example itself, nor 1: 10 : 2 is not given 1, 2 or 10 to choose from (the owner, 23.12.2026)", () => {
    for (const example of ALL) {
      for (const option of distractorsOf(example)) expect([example.a, example.b, 1], `${text(example)}: ${option}`).not.toContain(option);
    }
  });

  it("give the figures turned only when the number turned is near the answer, never more than ten past it: no 31 for 8 + 5, no 51 for 15 nor for 95 (the owner, 23.12.2026)", () => {
    expect(turnedNear(13)).toBeNull();
    expect(turnedNear(15)).toBeNull();
    expect(turnedNear(95)).toBeNull();
    expect(turnedNear(54)).toBe(45);
    expect(turnedNear(45)).toBe(54);
    expect(distractorsOf({ a: 8, op: "+", b: 5, answer: 13 })).not.toContain(31);
    expect(distractorsOf({ a: 68, op: "+", b: 27, answer: 95 })).not.toContain(59);
    for (const example of [...ALL, ...hundred]) {
      const back = Number(String(example.answer).split("").reverse().join(""));
      if (back === example.answer || example.answer < 10) continue;
      if (distractorsOf(example).includes(back)) expect(Math.abs(back - example.answer), `${text(example)}: ${back}`).toBeLessThanOrEqual(10);
    }
  });

  it("are never absurd: none past twice the answer and ten, none a third of a big answer, but the answer of the other question of a comparison", () => {
    for (const example of [...ALL, ...hundred]) {
      for (const option of distractorsOf(example)) expect(sensible(example.answer, option), `${text(example)}: ${option}`).toBe(true);
    }
    expect(distractorsOf({ a: 32, op: ":", b: 8, answer: 4, confused: 24 })).toContain(24);
    expect(slipOf({ a: 32, op: ":", b: 8, answer: 4, confused: 24 }, 24)).toBe("op");
  });

  it("name the slips of a product: the factors added, a row too many or too few", () => {
    expect(slipOf({ a: 3, op: "·", b: 5, answer: 15 }, 8)).toBe("sum");
    expect(slipOf({ a: 3, op: "·", b: 5, answer: 15 }, 20)).toBe("row");
    expect(slipOf({ a: 3, op: "·", b: 5, answer: 15 }, 12)).toBe("row");
    expect(slipOf({ a: 7, op: "·", b: 8, answer: 56 }, 57)).toBe("count");
  });

  it("never tell the answer by standing round it: no two wrong answers the same way either side of it (13 and 15 round 14, 10 and 20 round 15)", () => {
    for (const example of ALL) {
      const wrong = distractorsOf(example);
      for (const option of wrong) expect(wrong.includes(2 * example.answer - option), `${text(example)}: ${wrong.join(", ")}`).toBe(false);
    }
  });
});

describe("The answers a child chooses from", () => {
  it("are four with the right one among them, the same for the same seed and example", () => {
    for (const example of ALL) {
      const choices = choicesOf(example, 7, text(example));
      expect(choices).toHaveLength(CHOICES);
      expect(choices).toContain(example.answer);
      expect(choicesOf(example, 7, text(example))).toEqual(choices);
    }
  });

  it("put the right one at every place, about as often each, over the seeds", () => {
    const at = [0, 0, 0, 0];
    for (let seed = 0; seed < 400; seed++) for (const example of sums) at[choicesOf(example, seed, text(example)).indexOf(example.answer)]++;
    const total = at.reduce((x, y) => x + y, 0);
    for (const n of at) expect(n / total).toBeGreaterThan(0.2);
  });
});
