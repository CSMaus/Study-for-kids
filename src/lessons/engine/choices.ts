import { makeRng, mixSeed } from "./rng";
import type { Op, SlipKind } from "./types";

// the answers a child chooses from in a house (the owner, 23.12.2026: "the answer is chosen, not typed, and the wrong ones must really test the child"). the wrong answers are
// the slips a child of this age makes on that very example (a ten forgotten or added, a count of one too many, the smaller units taken from the larger, a row too
// many or too few, the sum of the factors taken for their product), so none of them can be struck out at a glance: each is about as big as the answer and has as many digits,
// unless it is the very slip of the example. pure: the same example and seed always give the same answers in the same order.

/** how many answers a child chooses from */
export const CHOICES = 4;

/**
 * an example written `a op b = ?`, and its answer; `confused` the answer of the other question a child may take this one for on the same numbers (the difference for "how many
 * times as many"): the first of the wrong answers, and the slip `op`
 */
export type ChoiceExample = { readonly a: number; readonly op: Op; readonly b: number; readonly answer: number; readonly confused?: number };

/** how far a wrong answer that is no slip of the example may be from the right one: the answer itself, and never less than ten */
const NEAR_LEAST = 10;
/** the ten of a sum or a difference across ten */
const TEN = 10;

const digits = (n: number): number => String(Math.abs(n)).length;

/** whether a wrong answer is as big as the right one: as many digits, and no farther from it than the answer itself (ten for a small one) */
export function plausible(answer: number, option: number): boolean {
  return option > 0 && option !== answer && digits(option) === digits(answer) && Math.abs(option - answer) <= Math.max(NEAR_LEAST, answer);
}

/** the figures of a number the other way round (14 read as 41), the slip of a child who writes the units first; the number itself when it has one figure */
const turned = (n: number): number => Number(String(n).split("").reverse().join(""));

/**
 * the figures of the answer turned, when that number may stand among the answers: as many figures, near the answer and never more than ten over it (the owner, 23.12.2026:
 * 31 for 8 + 5 = 13 and 51 for 8 + 7 = 15 are struck out at a glance); null when it may not
 */
export function turnedNear(answer: number): number | null {
  const back = turned(answer);
  return back !== answer && digits(back) === digits(answer) && Math.abs(back - answer) <= NEAR_LEAST ? back : null;
}

/**
 * whether the sum of the factors is a slip a child makes for their product (2 · 3 as 5, 4 · 6 as 10): while it is at least a third of the product; past that it is far too
 * small to be taken for the product (7 · 8 as 15), the rule of `sensible`
 */
export const sumIsSlip = (a: number, b: number): boolean => 3 * (a + b) >= a * b;

/**
 * the slips of an example, the commonest first: what a child who made that very mistake would answer. of the two neighbours of the answer only one comes early (its side
 * from the example), so the answer is never told by standing in the middle of three numbers in a row; the same for the products of a row more and a row less
 */
function slips({ a, op, b, answer, confused }: ChoiceExample): { typical: number[]; near: number[] } {
  const side = (a + b) % 2 === 0 ? 1 : -1;
  // one counted too many or too few, the other way first, then two
  const counted = [answer - side, answer - side * 2, answer + side * 2];
  const back = turnedNear(answer);
  const other = confused === undefined ? [] : [confused];
  const twisted = back === null ? [] : [back];
  switch (op) {
    case "+":
      // the units of the second number added the other way round (8 + 6: 8 + 2 is 10, then 10 + 2 = 12 in place of 10 + 4), only for two numbers of one figure; one counted
      // too many; the ten counted twice (24) or forgotten (4); the figures turned when that is near the answer
      return { typical: [...other, ...(a < TEN && b < TEN ? [TEN + Math.abs(a - b)] : []), answer + side, answer + TEN, answer - TEN, ...twisted], near: counted };
    case "−": {
      // the smaller units taken from the larger (15 - 7: 7 - 5 = 2, so 12); one too many; the ten not taken (18); the units alone (2); the figures turned
      const ua = a % TEN;
      const ub = b % TEN;
      const reversed = Math.floor(a / TEN) * TEN - Math.floor(b / TEN) * TEN + Math.abs(ua - ub);
      return { typical: [...other, reversed, answer + side, answer + TEN, reversed - TEN, ...twisted], near: counted };
    }
    case "·":
      // 5 · 3 as 3 rows of 5: a row too many or too few (20 or 10), the sum of the factors taken for their product (8) while the product is small, one in a row too many or too few (18, 12)
      return { typical: [...other, (a + side) * b, ...(sumIsSlip(a, b) ? [a + b] : []), a * (b - side), a * (b + side), (a - side) * b], near: [answer + 1, answer - 1] };
    case ":":
      // the next quotient, the quotient in the table of the next divisor (12 : 3 read in the table of 4 gives 3, in the table of 2 gives 6)
      return { typical: [...other, answer + side, Math.round(a / (b + 1)), Math.round(a / (b - 1))], near: counted };
  }
}

/**
 * the kind of slip a wrong answer to `a op b = ?` is, or null when it is none of them: the figures turned (13 as 31), the answer of a child who did not go across ten (8 + 5
 * as 3, 38 + 27 as 55: the ten made of the ones is lost; 15 − 7 as 12, 52 − 27 as 35: the smaller ones taken from the larger), a ten too many or too few, one too many or
 * too few. the same slips the wrong answers of a house are made of (`slips` above); the first kind that fits is the one, in this order
 */
export function slipOf({ a, op, b, answer, confused }: ChoiceExample, value: number): SlipKind | null {
  if (!Number.isSafeInteger(value) || value === answer || value < 0) return null;
  if (confused !== undefined && value === confused) return "op";
  const back = turned(answer);
  if (back !== answer && digits(back) === digits(answer) && value === back) return "turned";
  if (op === "·") {
    if (value === a + b) return "sum";
    if (value === (a + 1) * b || value === (a - 1) * b || value === a * (b + 1) || value === a * (b - 1)) return "row";
  }
  if (op === "+" || op === "−") {
    const ua = a % TEN;
    const ub = b % TEN;
    const crosses = op === "+" ? ua + ub >= TEN : ua < ub;
    const without = op === "+" ? answer - TEN : Math.floor(a / TEN) * TEN - Math.floor(b / TEN) * TEN + (ub - ua);
    if (crosses && value === without) return "cross";
  }
  const distance = slipByDistance(answer, value);
  // a quotient read in the table of the next divisor (12 : 3 as 12 : 2 = 6): a line of the table taken for its neighbour, told as a row, when it is no slip of one
  if (distance === null && op === ":" && b > 1 && (value === Math.round(a / (b + 1)) || value === Math.round(a / (b - 1)))) return "row";
  return distance;
}

/** the kind of slip of a wrong answer told only by how far it is from the right one: a ten, or one */
export function slipByDistance(answer: number, value: number): SlipKind | null {
  if (!Number.isSafeInteger(value) || value === answer || value < 0) return null;
  const off = Math.abs(value - answer);
  return off === TEN ? "ten" : off === 1 ? "count" : null;
}

/**
 * whether a number may not stand among the answers at all: one of the numbers of the example itself, or 1. the owner (23.12.2026): "10 : 2, then 1, 5 or 10, that is
 * obvious": a number read off the example is struck out at a glance and tests nothing
 */
const obvious = ({ a, b }: ChoiceExample, option: number): boolean => option === a || option === b || option === 1;

/**
 * whether a wrong answer is not absurd beside the right one, whatever slip it is: no more than twice the answer and ten, and, for an answer of 20 or more, no less than a third
 * of it (the owner, 23.12.2026: "the wrong answers are never obvious or absurd")
 */
export function sensible(answer: number, option: number): boolean {
  return option > 0 && option <= 2 * answer + NEAR_LEAST && (answer < 2 * NEAR_LEAST || option * 3 >= answer);
}

/** whether a slip may stand among the answers: a whole number over nought, not the answer, not absurd, and as big as the answer unless it is one of the first slips of the example (a forgotten ten) */
const usable = (answer: number, option: number, typical: boolean): boolean =>
  Number.isSafeInteger(option) && option > 0 && option !== answer && sensible(answer, option) && (typical || plausible(answer, option));

/**
 * the wrong answers of an example, as many as there are places beside the right one, the commonest slips first, all different, none the answer and none nought or less;
 * when the slips run short, the numbers nearest the answer fill in
 */
export function distractorsOf(example: ChoiceExample): number[] {
  const out: number[] = [];
  // two wrong answers the same way either side of the right one would tell it (13, 14, 15: the middle one), so the second of such a pair is left out
  const mirrored = (option: number): boolean => out.includes(2 * example.answer - option);
  // a difference or a quotient is less than the number it is taken from: 18 for 12 − 4 is absurd
  const within = (option: number): boolean => (example.op !== "−" && example.op !== ":") || option < example.a;
  const take = (option: number, typical: boolean, strict = true): void => {
    if (out.length < CHOICES - 1 && !out.includes(option) && !mirrored(option) && !obvious(example, option) && (!strict || within(option)) && usable(example.answer, option, typical)) out.push(option);
  };
  // the answer of the other question on the same numbers comes first, whatever its size: it is the very slip the step is about (the difference for "how many times")
  const { confused } = example;
  if (confused !== undefined && Number.isSafeInteger(confused) && confused > 0 && confused !== example.answer && !obvious(example, confused)) out.push(confused);
  // the slips in their order: the typical ones whatever their size (a ten forgotten has a figure less), the others only when they are as big as the answer
  const { typical, near } = slips(example);
  typical.forEach((option) => take(option, true));
  near.forEach((option) => take(option, false));
  // the numbers nearest the answer of its size fill in, and only then any nearest; past the number taken from only when nothing else is left (4 : 2)
  for (const [any, strict] of [
    [false, true],
    [true, true],
    [true, false],
  ]) {
    for (let step = 1; out.length < CHOICES - 1 && step <= Math.max(NEAR_LEAST, example.answer); step++) {
      take(example.answer + step, any, strict);
      take(example.answer - step, any, strict);
    }
  }
  return out;
}

/** one 32-bit number from a text, so that two examples of one step put the answer at places of their own */
function textHash(text: string): number {
  let h = 0;
  for (const char of text) h = mixSeed(h, char.codePointAt(0) ?? 0);
  return h;
}

/**
 * the answers a child chooses from: the right one and its wrong ones, in an order of the seed and of the example, so the place of the right one tells nothing. `away`, a place the
 * right one is not to stand at (in a house, the place of the number pressed at the slip that brought this example: the owner, 26.12.2026): when the order puts it there, it changes
 * places with another of the choices, which the same draws pick
 */
export function choicesOf(example: ChoiceExample, seed: number, key: string, away?: number): number[] {
  const rng = makeRng(mixSeed(seed, textHash(key)));
  const all = [example.answer, ...distractorsOf(example)];
  for (let i = all.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [all[i], all[j]] = [all[j], all[i]];
  }
  if (away !== undefined && all.length > 1 && all[away] === example.answer) {
    const other = rng.int(0, all.length - 2);
    const to = other >= away ? other + 1 : other;
    [all[away], all[to]] = [all[to], all[away]];
  }
  return all;
}
