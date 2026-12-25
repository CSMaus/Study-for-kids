import { describe, expect, it } from "vitest";
import type { ChoiceExample } from "./choices";
import { isHardExample } from "./hard";
import type { Op } from "./types";

const ex = (a: number, op: Op, b: number, answer: number): ChoiceExample => ({ a, op, b, answer });

describe("isHardExample", () => {
  it("weighs the examples of the description (2 · 7 simple, 3 · 4 hard, 56 : 7 hard, 10 : 2 simple, 8 + 2 hard, 3 + 4 simple)", () => {
    expect(isHardExample(ex(2, "·", 7, 14))).toBe(false);
    expect(isHardExample(ex(3, "·", 4, 12))).toBe(true);
    expect(isHardExample(ex(56, ":", 7, 8))).toBe(true);
    expect(isHardExample(ex(10, ":", 2, 5))).toBe(false);
    expect(isHardExample(ex(8, "+", 2, 10))).toBe(true);
    expect(isHardExample(ex(3, "+", 4, 7))).toBe(false);
  });

  it("takes a difference across ten as hard (20 − 7, 52 − 27) and one without as simple (58 − 23)", () => {
    expect(isHardExample(ex(20, "−", 7, 13))).toBe(true);
    expect(isHardExample(ex(52, "−", 27, 25))).toBe(true);
    expect(isHardExample(ex(58, "−", 23, 35))).toBe(false);
  });

  it("keeps squares up to 5 · 5 simple and those above hard, in a product and a quotient", () => {
    expect(isHardExample(ex(3, "·", 3, 9))).toBe(false);
    expect(isHardExample(ex(4, "·", 4, 16))).toBe(false);
    expect(isHardExample(ex(6, "·", 6, 36))).toBe(true);
    expect(isHardExample(ex(16, ":", 4, 4))).toBe(false);
    expect(isHardExample(ex(49, ":", 7, 7))).toBe(true);
  });

  it("keeps every product with 0, 1, 2, 5 or 10 simple", () => {
    for (const k of [0, 1, 2, 5, 10]) for (let n = 0; n <= 10; n++) expect(isHardExample(ex(k, "·", n, k * n))).toBe(false);
  });
});
