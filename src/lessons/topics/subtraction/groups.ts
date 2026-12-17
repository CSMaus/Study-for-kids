import type { Group, Numbers } from "@/lessons/engine";

/**
 * the group of the examples of subtraction across ten (docs/story-pack-k1-addendum-1/02-ADDENDUM-1.md, section 5): a - b
 * with a from 11 to 18 and b from a - 9 to 9. the minuend is two digits and over ten, the subtrahend one digit and more
 * than what stands over ten, so that the way across ten is there for every example and what is left to take from the
 * first frame is at least 1. 8 + 7 + ... + 1 = 36 examples. the numbers of an example have the names the lesson
 * uses: e = a - 10 (over ten, the second frame), k = b - e (still to take from the first frame), left = 10 - k, diff = a - b.
 *
 * the topics of the houses and the page of the grown-up import this group from here.
 */

/** the numbers of the example a - b, each under its name */
export const subtractionNumbers = (a: number, b: number): Numbers => {
  const e = a - 10;
  const k = b - e;
  return { a, b, e, k, left: 10 - k, diff: a - b };
};

/** the lowest and highest minuend, and the highest subtrahend, of the group */
export const MINUEND_MIN = 11;
export const MINUEND_MAX = 18;
export const SUBTRAHEND_MAX = 9;

export const subtractionGroup: Group = {
  name: "subtraction-ten",
  list: () => {
    const out: Numbers[] = [];
    for (let a = MINUEND_MIN; a <= MINUEND_MAX; a++) for (let b = a - 9; b <= SUBTRAHEND_MAX; b++) out.push(subtractionNumbers(a, b));
    return out;
  },
  // 15 - 8 and 15 - 7 are different examples
  key: (numbers) => `${numbers.a}-${numbers.b}`,
  // 11 - 2 and 11 - 9 are one fact turned round: the same three numbers, the difference and the subtrahend swapped. an example whose subtrahend is its own difference (16 - 8) has no other
  mirrors: (numbers) => (numbers.b === numbers.diff ? [] : [`${numbers.a}-${numbers.diff}`]),
  // 9 + 2, 2 + 9 and 11 - 2 are the numbers 2, 9, 11
  triple: (numbers) => [numbers.a, numbers.b, numbers.diff].sort((x, y) => x - y).join(","),
  operands: (numbers) => [numbers.a, numbers.b],
  // the subtrahend is taken apart into what stands over ten and what is still to take from the first frame
  split: (numbers) => ({ whole: numbers.b, parts: [numbers.e, numbers.k] }),
};
