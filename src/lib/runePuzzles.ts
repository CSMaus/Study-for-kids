import type { Op } from "@/lessons/engine";

/**
 * the riddles of the rune gate: the numbers, "=" and the result are given, and the child puts the signs between the numbers, and later the brackets. here is only the counting: how a riddle is
 * made, what a filled one comes to, and which rung of the ladder it stands on. every filling that comes to the result is right, whichever one the maker had in mind.
 *
 * a riddle that asks for the brackets cannot be done without them, so it is whole when each place has a sign and the brackets stand, and then it is judged by itself: there is no button
 * "check". nothing on the way goes under zero and nothing is shared with a rest: such a filling comes to nothing (`null`).
 */

/** where the brackets stand: the first and the last number inside them */
export type Brackets = readonly [number, number];
export type RunePuzzle = {
  level: RuneLevel;
  numbers: readonly number[];
  result: number;
  /** the stones there are to choose from */
  signs: readonly Op[];
  /** the signs that are cut in the gate already (a riddle of the brackets alone), or null where the child puts them */
  given: readonly Op[] | null;
  /** the places the brackets can stand at; empty when the riddle has none */
  brackets: readonly Brackets[];
};
export type RuneFill = { signs: readonly (Op | null)[]; brackets: Brackets | null };

export const RUNE_LEVELS = [1, 2, 3, 4, 5, 6] as const;
/** 1: one sign, + or −; 2: one sign of the four; 3: two signs, + and −; 4: two signs of the four; 5: the signs stand, the brackets are put; 6: the signs and the brackets */
export type RuneLevel = (typeof RUNE_LEVELS)[number];
/** the riddles of the gate, one for each of its lamps, from the simplest */
export const RUNE_LADDER: readonly RuneLevel[] = [1, 1, 1, 2, 2, 3, 3, 4, 5, 6];
/** the riddles after the gate is open: one of these in turn */
const AFTER: readonly RuneLevel[] = [4, 5, 2, 6, 3];

const TWO: readonly Op[] = ["+", "−"];
const FOUR: readonly Op[] = ["+", "−", "·", ":"];

export const levelAt = (solved: number): RuneLevel => RUNE_LADDER[solved] ?? AFTER[(solved - RUNE_LADDER.length) % AFTER.length];

const one = (a: number, op: Op, b: number): number | null => {
  if (op === "+") return a + b;
  if (op === "−") return a >= b ? a - b : null;
  if (op === "·") return a * b;
  return b !== 0 && a % b === 0 ? a / b : null;
};

/** a row of numbers with its signs, no brackets: "·" and ":" first, from the left, then "+" and "−" */
function row(numbers: readonly number[], signs: readonly Op[]): number | null {
  const [ns, ops] = [[...numbers], [...signs]];
  for (const strong of [true, false]) {
    for (let k = 0; k < ops.length; ) {
      if ((ops[k] === "·" || ops[k] === ":") !== strong) {
        k++;
        continue;
      }
      const made = one(ns[k], ops[k], ns[k + 1]);
      if (made === null) return null;
      ns.splice(k, 2, made);
      ops.splice(k, 1);
    }
  }
  return ns[0];
}

/** what the numbers come to with these signs and brackets, or null when a step goes under zero or does not share evenly */
export function valueOf(numbers: readonly number[], signs: readonly Op[], brackets: Brackets | null = null): number | null {
  if (!brackets) return row(numbers, signs);
  const [from, to] = brackets;
  const inside = row(numbers.slice(from, to + 1), signs.slice(from, to));
  if (inside === null) return null;
  return row([...numbers.slice(0, from), inside, ...numbers.slice(to + 1)], [...signs.slice(0, from), ...signs.slice(to)]);
}

export const emptyFill = (p: RunePuzzle): RuneFill => ({ signs: p.given ?? p.numbers.slice(1).map(() => null), brackets: null });
export const isWhole = (p: RunePuzzle, f: RuneFill): boolean => f.signs.every((s) => s !== null) && (p.brackets.length === 0 || f.brackets !== null);
/** what a whole filling comes to; null when it comes to nothing, or is not whole */
export const comesTo = (p: RunePuzzle, f: RuneFill): number | null => (isWhole(p, f) ? valueOf(p.numbers, f.signs as readonly Op[], f.brackets) : null);
export const isRight = (p: RunePuzzle, f: RuneFill): boolean => comesTo(p, f) === p.result;

/** every way of putting signs from a list into so many places */
const ways = (signs: readonly Op[], places: number): Op[][] => (places === 0 ? [[]] : ways(signs, places - 1).flatMap((w) => signs.map((s) => [...w, s])));

/** all the right fillings of a riddle */
export function answersOfRune(p: RunePuzzle): RuneFill[] {
  const signs = p.given ? [[...p.given]] : ways(p.signs, p.numbers.length - 1);
  const places: readonly (Brackets | null)[] = p.brackets.length > 0 ? p.brackets : [null];
  return signs.flatMap((s) => places.map((brackets): RuneFill => ({ signs: s, brackets }))).filter((f) => isRight(p, f));
}

/** a sequence of numbers from 0 to 1 that a seed gives, the same for the same seed */
function chance(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const PAIRS: readonly Brackets[] = [[0, 1], [1, 2]];
/** the largest result, and the largest number of a riddle, by its rung */
const MOST: Record<RuneLevel, { number: number; result: number }> = { 1: { number: 9, result: 10 }, 2: { number: 24, result: 30 }, 3: { number: 12, result: 20 }, 4: { number: 20, result: 40 }, 5: { number: 15, result: 40 }, 6: { number: 12, result: 50 } };
const TRIES = 4000;
/** the riddles that stand when chance finds none (it does not happen for any seed the tests try) */
const SURE: Record<RuneLevel, Pick<RunePuzzle, "numbers" | "result"> & { signs: readonly Op[] }> = {
  1: { numbers: [3, 2], signs: ["+"], result: 5 },
  2: { numbers: [4, 3], signs: ["·"], result: 12 },
  3: { numbers: [7, 2, 4], signs: ["−", "+"], result: 9 },
  4: { numbers: [2, 3, 4], signs: ["+", "·"], result: 14 },
  5: { numbers: [9, 4, 2], signs: ["−", "+"], result: 3 },
  6: { numbers: [2, 3, 4], signs: ["+", "·"], result: 20 },
};

/** a riddle of a rung, by a seed; `last` is the one before it, which does not come again at once */
export function makeRune(level: RuneLevel, seed: number, last: RunePuzzle | null = null): RunePuzzle {
  const next = chance(seed);
  const whole = (from: number, to: number): number => from + Math.floor(next() * (to - from + 1));
  const signs = level === 1 || level === 3 ? TWO : FOUR;
  const places = level <= 2 ? 1 : 2;
  const brackets = level >= 5 ? PAIRS : [];
  const puzzle = (numbers: readonly number[], used: readonly Op[], result: number): RunePuzzle => ({ level, numbers, result, signs, given: level === 5 ? used : null, brackets });
  for (let n = 0; n < TRIES; n++) {
    const used = Array.from({ length: places }, () => signs[whole(0, signs.length - 1)]);
    // (no 0 and no 1: with them a sign often changes nothing)
    const numbers = Array.from({ length: places + 1 }, () => whole(2, MOST[level].number));
    const at = brackets.length > 0 ? brackets[whole(0, brackets.length - 1)] : null;
    const result = valueOf(numbers, used, at);
    if (result === null || result > MOST[level].result) continue;
    // the harder rungs are about "·" and ":": a riddle of + and − alone belongs to the rung before
    if ((level === 2 || level === 4) && !used.some((s) => s === "·" || s === ":")) continue;
    // a table of multiplication and no more: nothing is multiplied or shared by a number over ten
    if (used.some((s, k) => (s === "·" && (numbers[k] > 10 || numbers[k + 1] > 10)) || (s === ":" && numbers[k + 1] > 10))) continue;
    // the brackets must be needed: with the signs that stand, or with any signs at all, nothing comes to the result without them
    if (level === 5 && valueOf(numbers, used) === result) continue;
    if (level === 6 && ways(signs, places).some((w) => valueOf(numbers, w) === result)) continue;
    const made = puzzle(numbers, used, result);
    // the brackets of a riddle with the signs given stand in one place only
    if (level === 5 && answersOfRune(made).length !== 1) continue;
    if (last && last.result === made.result && last.numbers.join() === numbers.join()) continue;
    return made;
  }
  const sure = SURE[level];
  return puzzle(sure.numbers, sure.signs, sure.result);
}

/** what the gate shows, left to right: a number, a place for a sign (its sign, or null while it is empty), a bracket, "=" */
export type RuneCell = { kind: "number"; text: string } | { kind: "sign"; at: number; sign: Op | null; fixed: boolean } | { kind: "bracket"; text: "(" | ")" } | { kind: "equals" };
export function cellsOfRune(p: RunePuzzle, f: RuneFill): RuneCell[] {
  const cells: RuneCell[] = [];
  p.numbers.forEach((n, k) => {
    if (f.brackets?.[0] === k) cells.push({ kind: "bracket", text: "(" });
    cells.push({ kind: "number", text: String(n) });
    if (f.brackets?.[1] === k) cells.push({ kind: "bracket", text: ")" });
    if (k < p.numbers.length - 1) cells.push({ kind: "sign", at: k, sign: f.signs[k], fixed: p.given !== null });
  });
  return [...cells, { kind: "equals" }, { kind: "number", text: String(p.result) }];
}
