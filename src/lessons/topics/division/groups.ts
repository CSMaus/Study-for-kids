import type { Group, Numbers } from "@/lessons/engine";

/**
 * the groups of the examples of the training of division: the whole table, p : d = q for the divisors 2 to 9 and the quotients 2 to 9 (the owner, 23.12.2026), and two kinds
 * that go with it, a division with a remainder and a comparison ("how many times as many" beside "how many more"). the numbers of an example have these names:
 *   p  the whole, the blocks there are (the dividend)
 *   d  the divisor: the rows the blocks are shared into ("поровну на 3"), or the blocks put in each row ("по 3")
 *   q  the quotient: the blocks in each row, or the rows
 * an example whose quotient is its divisor (9 : 3) is left out: the answer would be a number the condition says already.
 *   division     d 2 to 5     28 examples
 *   div-hard     d 6 to 9     28 examples
 *   div-rest     p : d with a remainder: m = d · q goes into whole rows, `rem` is left (17 : 5 = 3, the remainder 2)     23 examples
 *   compare      a blocks beside b, a = k · b: a is k times b (k), and a − b more (dd)                                       20 examples
 * the group `division` keeps the name and the keys of the group the training had before (12:2), so that what the account of a device knows of an example still weighs it.
 */

/** the numbers of the example p : d = q, each under its name */
export const divisionNumbers = (d: number, q: number): Numbers => ({ p: d * q, d, q });

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** every p : d = q for the divisors given and the quotients 2 to 9, but a quotient that is its divisor */
const table = (divisors: readonly number[]): Numbers[] => divisors.flatMap((d) => range(2, 9).filter((q) => q !== d).map((q) => divisionNumbers(d, q)));

const groupOf = (name: string, list: () => readonly Numbers[]): Group => ({
  name,
  list,
  // 12 : 2 and 12 : 3 are two examples: the whole and the divisor tell an example
  key: (numbers) => `${numbers.p}:${numbers.d}`,
  // 6 : 2 = 3 and 6 : 3 = 2 hold the same three numbers, and both may stand in one lesson: a pair of them shows the two ways of one family. so the three numbers are the example itself
  triple: (numbers) => `${numbers.p} : ${numbers.d} = ${numbers.q}`,
  // only the whole tells the tasks of a lesson apart
  operands: (numbers) => [numbers.p, numbers.p],
  split: () => null,
});

export const divisionGroup: Group = groupOf("division", () => table([2, 3, 4, 5]));
export const hardDivisionGroup: Group = groupOf("div-hard", () => table([6, 7, 8, 9]));

/** p : d with a remainder: m the blocks of the whole rows, rem what is left, less than d */
export const restNumbers = (d: number, q: number, rem: number): Numbers => ({ p: d * q + rem, d, q, m: d * q, rem });

/** the divisions with a remainder: by 3 into 4 to 6 rows, by 4 into 2, 3 or 5 rows, by 5 into 2 or 3 rows (never as many rows as blocks in a row), with every remainder there can be */
export const restGroup: Group = {
  name: "div-rest",
  list: () =>
    [
      [3, [4, 5, 6]],
      [4, [2, 3, 5]],
      [5, [2, 3]],
    ].flatMap(([d, qs]) => (qs as number[]).flatMap((q) => range(1, (d as number) - 1).map((rem) => restNumbers(d as number, q, rem)))),
  key: (numbers) => `${numbers.p}:${numbers.d}`,
  triple: (numbers) => `${numbers.p} : ${numbers.d} with a remainder`,
  operands: (numbers) => [numbers.p, numbers.p],
  split: () => null,
};

/** a comparison: a blocks and b blocks, a = k · b; dd = a − b */
export const compareNumbers = (b: number, k: number): Numbers => ({ a: b * k, b, k, dd: b * k - b });

/**
 * the comparisons: b from 2 to 9 and k from 3 to 5, a no more than 40, k never b (the answer would be said already). k is never 2: then the difference is b itself, a number
 * the condition says, and the two questions could not be told apart by their answers
 */
export const compareGroup: Group = {
  name: "compare",
  list: () => range(2, 9).flatMap((b) => [3, 4, 5].filter((k) => k !== b && b * k <= 40).map((k) => compareNumbers(b, k))),
  key: (numbers) => `${numbers.a}:${numbers.b}`,
  triple: (numbers) => `${numbers.a} beside ${numbers.b}`,
  operands: (numbers) => [numbers.a, numbers.a],
  split: () => null,
};

/** the group the training had before 23.12.2026, its twenty-four examples: a run begun then goes on with them (into 2 rows, into 3 rows, into 4 to 6 rows of 2 to 5) */
export const formerGroup: Group = groupOf("division", () => [
  ...range(3, 9).map((q) => divisionNumbers(2, q)),
  ...range(2, 9).filter((q) => q !== 3).map((q) => divisionNumbers(3, q)),
  ...range(4, 6).flatMap((d) => range(2, 5).filter((q) => q !== d).map((q) => divisionNumbers(d, q))),
]);

/** the examples of the kinds of the plan before, in the order of the list of then */
export const FORMER_BY2: readonly Numbers[] = range(3, 9).map((q) => divisionNumbers(2, q));
export const FORMER_BY3: readonly Numbers[] = range(2, 9).filter((q) => q !== 3).map((q) => divisionNumbers(3, q));
export const FORMER_BY4TO6: readonly Numbers[] = range(4, 6).flatMap((d) => range(2, 5).filter((q) => q !== d).map((q) => divisionNumbers(d, q)));
