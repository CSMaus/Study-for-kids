import type { Group, Numbers } from "@/lessons/engine";

/**
 * the groups of the examples of the training of multiplication: the whole table, 2 to 9 by 2 to 9 (the owner, 23.12.2026), as thirty-six facts (3 · 4 and 4 · 3 are one), in
 * three groups the child meets in turn, the easiest first, so that a training goes from what is known to what is built on it:
 *   multiplication  a factor 2 or 5: rows added one to another                                     2 · 2 to 2 · 9, 5 · 3 to 5 · 9     15 facts
 *   mult-mid        a factor 3 or 4 and no 2 or 5: two rows known, the rest put to them             3 · 3, 3 · 4, 3 · 6 … 4 · 9           11 facts
 *   mult-hard       both factors 6 to 9: through a known neighbour, by doubling, the nines          6 · 6 … 9 · 9                         10 facts
 * an example is drawn as `r` rows of `c` blocks, the whole `p`. a fact of the middle and the hard groups is drawn as two parts of rows, the first `r1` rows (whole `p1`) and the
 * second `r2` rows (whole `p2`), by its way:
 *   more    r rows = r1 rows the child knows and r2 rows more: 3 · 7 = 2 · 7 + 7, 6 · 7 = 5 · 7 + 7, 7 · 7 = 5 · 7 + 2 · 7
 *   double  r rows = two halves: 4 · 6 = 2 · 6 + 2 · 6, 8 · 7 = 4 · 7 + 4 · 7
 *   nines   c rows of 9 = c rows of 10 with a block of each taken away: 9 · 7 = 7 · 10 − 7 (r = c of the fact, `c` 9; r1 = r rows of ten, p1 = 10 · r, p2 = r)
 * the way is in `way`: 0 rows only, 1 more, 2 double, 3 nines.
 *
 * the group of the first lessons, `multiplication`, keeps the name and the keys of the group the training had before (2x9 and 3x4), so that what the account of a device
 * knows of an example still weighs it.
 */

export const WAY = { rows: 0, more: 1, double: 2, nines: 3 } as const;

/** the numbers of the example r · c with no parts, each under its name */
export const multiplicationNumbers = (r: number, c: number): Numbers => ({ r, c, p: r * c });

/** the numbers of an example drawn in two parts of rows: r1 rows and r2 rows of c, or, for the nines, r rows of ten with a block of each taken away */
export function partsNumbers(r: number, c: number, way: number, r1: number): Numbers {
  if (way === WAY.nines) return { r, c, p: r * c, way, r1: r, p1: r * 10, r2: r, p2: r };
  const r2 = r - r1;
  return { r, c, p: r * c, way, r1, p1: r1 * c, r2, p2: r2 * c };
}

/** the pair of factors of an example, the smaller first: the order does not tell examples apart */
const pairOf = (numbers: Numbers): [number, number] => (numbers.r <= numbers.c ? [numbers.r, numbers.c] : [numbers.c, numbers.r]);

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** what a group of multiplication says of its examples: told by their pair of factors, a product given once in a lesson */
const groupOf = (name: string, list: () => readonly Numbers[]): Group => ({
  name,
  list,
  // 3 · 4 and 4 · 3 are one example
  key: (numbers) => pairOf(numbers).join("x"),
  // a lesson gives no product twice, whichever factors it is made of (2 · 6 and 3 · 4)
  triple: (numbers) => `product ${numbers.p}`,
  // only the whole tells two examples of a lesson apart: a factor 2 or 5 stands in many of them
  operands: (numbers) => [numbers.p, numbers.p],
  split: () => null,
});

/** the facts with a factor 2 or 5: 2 · 2 to 2 · 9 and 5 · 3 to 5 · 9, as so many rows of the other number (2 rows of 7, 5 rows of 8) */
export const multiplicationGroup: Group = groupOf("multiplication", () => [...range(2, 9).map((c) => multiplicationNumbers(2, c)), ...range(3, 9).map((c) => multiplicationNumbers(5, c))]);

/** the facts with a factor 3 or 4 and none of 2 or 5: 3 rows are 2 rows and one more, 4 rows are 2 rows twice */
export const middleGroup: Group = groupOf("mult-mid", () => [
  ...[3, 4, 6, 7, 8, 9].map((c) => partsNumbers(3, c, WAY.more, 2)),
  ...[4, 6, 7, 8, 9].map((c) => partsNumbers(4, c, WAY.double, 2)),
]);

/**
 * the facts of 6 to 9 by 6 to 9, each by its way: a 9 by the nines (c rows of 9), else an 8 by doubling (8 rows: 4 and 4), else 6 rows as 5 rows and one more, and 7 · 7 as 5
 * rows and 2 more
 */
export const hardGroup: Group = groupOf("mult-hard", () => {
  const out: Numbers[] = [];
  for (let x = 6; x <= 9; x++) {
    for (let y = x; y <= 9; y++) {
      if (y === 9) out.push(partsNumbers(x, 9, WAY.nines, x));
      else if (y === 8) out.push(partsNumbers(8, x, WAY.double, 4));
      else if (x === 6) out.push(partsNumbers(6, y, WAY.more, 5));
      else out.push(partsNumbers(7, 7, WAY.more, 5));
    }
  }
  return out;
});

/** the group the training had before 23.12.2026, its seventeen examples: a run begun then goes on with them (2 rows of 2 to 9, 3 rows of 2 to 5, 2 to 9 rows of 5) */
export const formerGroup: Group = groupOf("multiplication", () => [
  ...range(2, 9).map((c) => multiplicationNumbers(2, c)),
  ...range(3, 5).map((c) => multiplicationNumbers(3, c)),
  ...range(4, 9).map((r) => multiplicationNumbers(r, 5)),
]);
