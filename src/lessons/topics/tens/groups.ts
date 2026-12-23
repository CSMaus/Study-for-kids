import type { Group, Numbers } from "@/lessons/engine";

/**
 * the groups of the examples within 100 of the trainings of addition and subtraction (the owner, 23.12.2026: after the crossing within 20 the child meets numbers of two
 * digits, every step shown with tens and ones). a group is a short list chosen from all the examples of its kind, so that thirty lessons meet every one of them (E15):
 * every pair of ones of the kind is in the list once, and the tens of the example go round a list of their own. the numbers of an example have the names the lessons use:
 *   at, bt   the tens of the first and the second number, as a number (30 of 38)
 *   ua, ub   their ones (8 of 38)
 * and each kind adds its own (what the tens make together, what the ones make, what is left to take, the answer).
 */

const TEN = 10;
const tensOf = (n: number): number => Math.floor(n / TEN) * TEN;
const onesOf = (n: number): number => n % TEN;

/** the ones and the tens of a number written as a sum, sorted when the order does not matter: the three numbers of an example */
const tripleOf = (x: number, y: number, z: number): string => [x, y, z].sort((p, q) => p - q).join(",");

/** the pairs of a list, the second going round its own list: the first pair of ones with the first pair of tens, and so on, from the start again when the tens run out */
function paired(ones: readonly (readonly [number, number])[], tens: readonly (readonly [number, number])[]): [number, number][] {
  return ones.map(([u1, u2], i) => {
    const [t1, t2] = tens[i % tens.length];
    return [t1 * TEN + u1, t2 * TEN + u2];
  });
}

/** every pair of whole numbers from `lo` to `hi` that a rule lets through, the first going up and the second going up under it */
function pairs(lo: number, hi: number, keep: (x: number, y: number) => boolean): [number, number][] {
  const out: [number, number][] = [];
  for (let x = lo; x <= hi; x++) for (let y = lo; y <= hi; y++) if (keep(x, y)) out.push([x, y]);
  return out;
}

// ---------- addition

/** 40 + 30: two round numbers, the tens of each (ta, tb), the tens together (ts) and the sum */
export const roundSumNumbers = (a: number, b: number): Numbers => ({ a, b, ta: a / TEN, tb: b / TEN, ts: (a + b) / TEN, sum: a + b });

/** two round numbers whose sum is under 100, the larger first: from 10 + 10 to 80 + 10, twenty examples */
export const roundSumGroup: Group = {
  name: "add-round",
  list: () => pairs(1, 8, (x, y) => y <= x && x + y <= 9).map(([x, y]) => roundSumNumbers(x * TEN, y * TEN)),
  key: (n) => `${n.a}+${n.b}`,
  triple: (n) => tripleOf(n.a, n.b, n.sum),
  operands: (n) => [n.a, n.b],
};

/** 34 + 25: the tens and the ones of each, the tens together (tsum), the ones together (usum, under ten) and the sum */
export const tensSumNumbers = (a: number, b: number): Numbers => ({
  a,
  b,
  at: tensOf(a),
  ua: onesOf(a),
  bt: tensOf(b),
  ub: onesOf(b),
  tsum: tensOf(a) + tensOf(b),
  usum: onesOf(a) + onesOf(b),
  sum: a + b,
});

/** the tens of the sums of two numbers of two digits with no ten crossed: the first more than the second, and together under ten */
const TENS_APART = pairs(1, 8, (x, y) => x > y && x + y <= 9);

/** two numbers of two digits whose ones make less than ten: the ones of the first at least those of the second, twenty examples */
export const tensSumGroup: Group = {
  name: "add-tens",
  list: () => paired(pairs(1, 8, (x, y) => y <= x && x + y <= 9), TENS_APART).map(([a, b]) => tensSumNumbers(a, b)),
  key: (n) => `${n.a}+${n.b}`,
  triple: (n) => tripleOf(n.a, n.b, n.sum),
  operands: (n) => [n.a, n.b],
};

/** 47 + 5: the tens and the ones of the first, what fills its ones to ten (k), what is left of the second (r), the round number reached (up) and the sum */
export const oneSumNumbers = (a: number, b: number): Numbers => {
  const k = TEN - onesOf(a);
  return { a, b, at: tensOf(a), ua: onesOf(a), k, r: b - k, up: tensOf(a) + TEN, sum: a + b };
};

/** a number of two digits and one of one digit whose ones go across ten with something left: each pair of ones once, the tens 2 to 8 in turn, thirty-six examples */
export const oneSumGroup: Group = {
  name: "add-one",
  list: () =>
    pairs(2, 9, (u, b) => u + b >= TEN + 1).map(([u, b], i) => oneSumNumbers((2 + (i % 7)) * TEN + u, b)),
  key: (n) => `${n.a}+${n.b}`,
  triple: (n) => tripleOf(n.a, n.b, n.sum),
  operands: (n) => [n.a, n.b],
  split: (n) => ({ whole: n.b, parts: [n.k, n.r] }),
};

/** 38 + 27: as 34 + 25, and what fills the ones of the first to ten (k) and what is left of the ones of the second (r) */
export const carrySumNumbers = (a: number, b: number): Numbers => {
  const k = TEN - onesOf(a);
  return { ...tensSumNumbers(a, b), k, r: onesOf(b) - k };
};

/** the tens of the sums across ten: the first more than the second, and together under nine, as a ten more comes from the ones */
const TENS_CARRY = pairs(1, 7, (x, y) => x > y && x + y <= 8);

/** two numbers of two digits whose ones go across ten with something left, the ones of the first at least those of the second: twenty examples */
export const carrySumGroup: Group = {
  name: "add-carry",
  list: () => paired(pairs(2, 9, (x, y) => y <= x && x + y >= TEN + 1), TENS_CARRY).map(([a, b]) => carrySumNumbers(a, b)),
  key: (n) => `${n.a}+${n.b}`,
  triple: (n) => tripleOf(n.a, n.b, n.sum),
  operands: (n) => [n.a, n.b],
  split: (n) => ({ whole: n.ub, parts: [n.k, n.r] }),
};

// ---------- subtraction

/** 70 − 40: two round numbers, the tens of each (ta, tb), the tens that are left (td) and the difference */
export const roundDiffNumbers = (a: number, b: number): Numbers => ({ a, b, ta: a / TEN, tb: b / TEN, td: (a - b) / TEN, diff: a - b });

/** a round number taken from a round number, what is taken at least what is left (so that 70 − 30 and 70 − 40, one fact, are one example): twenty examples */
export const roundDiffGroup: Group = {
  name: "sub-round",
  list: () => pairs(1, 9, (x, y) => y < x && 2 * y >= x).map(([x, y]) => roundDiffNumbers(x * TEN, y * TEN)),
  key: (n) => `${n.a}-${n.b}`,
  triple: (n) => tripleOf(n.a, n.b, n.diff),
  operands: (n) => [n.a, n.b],
};

/** 58 − 23: the tens and the ones of each, the tens that are left (tdiff), the ones that are left (udiff) and the difference */
export const tensDiffNumbers = (a: number, b: number): Numbers => ({
  a,
  b,
  at: tensOf(a),
  ua: onesOf(a),
  bt: tensOf(b),
  ub: onesOf(b),
  tdiff: tensOf(a) - tensOf(b),
  udiff: onesOf(a) - onesOf(b),
  diff: a - b,
});

/** the tens of a difference of numbers of two digits: the first more than the second */
const TENS_DOWN = pairs(1, 9, (x, y) => y < x);

/** a number of two digits taken from another with no ten crossed, the ones taken at most half of the ones there are: twenty examples */
export const tensDiffGroup: Group = {
  name: "sub-tens",
  list: () => paired(pairs(1, 9, (x, y) => 2 * y <= x), TENS_DOWN.filter((_, i) => i % 2 === 0)).map(([a, b]) => tensDiffNumbers(a, b)),
  key: (n) => `${n.a}-${n.b}`,
  triple: (n) => tripleOf(n.a, n.b, n.diff),
  operands: (n) => [n.a, n.b],
};

/** 41 − 3: the tens and the ones of the first, what is still to take after its ones (k) and the difference */
export const oneDiffNumbers = (a: number, b: number): Numbers => ({ a, b, at: tensOf(a), ua: onesOf(a), k: b - onesOf(a), diff: a - b });

/** one digit taken from a number of two digits across ten: each pair of ones once (fewer ones than are taken, at least one), the tens 2 to 9 in turn, thirty-six examples */
export const oneDiffGroup: Group = {
  name: "sub-one",
  list: () => pairs(1, 9, (u, b) => u < b).map(([u, b], i) => oneDiffNumbers((2 + (i % 8)) * TEN + u, b)),
  key: (n) => `${n.a}-${n.b}`,
  triple: (n) => tripleOf(n.a, n.b, n.diff),
  operands: (n) => [n.a, n.b],
  split: (n) => ({ whole: n.b, parts: [n.ua, n.k] }),
};

/** 52 − 27: as 58 − 23, and what is left after the tens are taken (mid), the round number after the ones of the first (tmid), what is still to take (k) */
export const borrowDiffNumbers = (a: number, b: number): Numbers => {
  const mid = a - tensOf(b);
  return { a, b, at: tensOf(a), ua: onesOf(a), bt: tensOf(b), ub: onesOf(b), mid, tmid: tensOf(mid), k: onesOf(b) - onesOf(a), diff: a - b };
};

/** the tens of a difference across ten: the first at least two more than the second, so that what is left has two digits */
const TENS_BORROW = pairs(1, 9, (x, y) => x - y >= 2);

/** a number of two digits taken from another across ten: each pair of ones once (the first fewer, at least one), the tens in turn, thirty-six examples */
export const borrowDiffGroup: Group = {
  name: "sub-borrow",
  list: () => paired(pairs(1, 9, (x, y) => x < y), TENS_BORROW).map(([a, b]) => borrowDiffNumbers(a, b)),
  key: (n) => `${n.a}-${n.b}`,
  triple: (n) => tripleOf(n.a, n.b, n.diff),
  operands: (n) => [n.a, n.b],
  split: (n) => ({ whole: n.ub, parts: [n.ua, n.k] }),
};
