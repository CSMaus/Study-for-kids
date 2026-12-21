import type { Group, Numbers } from "@/lessons/engine";

/**
 * the group of the examples of division (docs/KIDS-TRAINING.md, item 1.5): p blocks shared equally into r rows, c in each
 * row, with no remainder. the dividend is at most 30 and the divisor 2 to 6, and the number in a row is 2 to 9:
 *   by2     p : 2 for c from 3 to 9 (7 examples)
 *   by3     p : 3 for c from 2 to 9 but 3 (7)
 *   by4to6  p : 4, p : 5, p : 6 for c from 2 to 5 but c = r (16 : 4 and 25 : 5) (10)
 * 7 + 7 + 10 = 24 examples. an example where the row holds as many blocks as there are rows (4 : 2, 9 : 3, 16 : 4,
 * 25 : 5) is left out: the hint names the rows, and the number of the answer would stand in it.
 * the numbers have the names of multiplication, so that the pictures of its rows serve: r (rows, the divisor), c (blocks
 * in a row, the answer), p (the whole, the dividend, r · c).
 */

/** the numbers of the example p : r = c, each under its name */
export const divisionNumbers = (r: number, c: number): Numbers => ({ r, c, p: r * c });

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** the examples of the kind on 2, on 3 and on 4 to 6, in the order of the list of the group */
export const BY2: readonly Numbers[] = range(3, 9).map((c) => divisionNumbers(2, c));
export const BY3: readonly Numbers[] = range(2, 9)
  .filter((c) => c !== 3)
  .map((c) => divisionNumbers(3, c));
export const BY4TO6: readonly Numbers[] = range(4, 6).flatMap((r) =>
  range(2, 5)
    .filter((c) => c !== r)
    .map((c) => divisionNumbers(r, c)),
);

export const divisionGroup: Group = {
  name: "division",
  list: () => [...BY2, ...BY3, ...BY4TO6],
  // 12 : 2 and 12 : 3 are two examples: the whole and the rows tell an example
  key: (numbers) => `${numbers.p}:${numbers.r}`,
  // 6 : 2 = 3 and 6 : 3 = 2 hold the same three numbers, and both may stand in one lesson: each is shared into its own
  // rows, and a pair of them shows the two ways of one family. so the three numbers here are the example itself
  triple: (numbers) => `${numbers.p} : ${numbers.r} = ${numbers.c}`,
  // the rows stay the same in a kind of task, so only the whole tells the tasks apart: two tasks with one whole (12 : 2 and
  // 12 : 4) stand in a lesson only when nothing else is near in weight
  operands: (numbers) => [numbers.p, numbers.p],
  split: () => null,
};
