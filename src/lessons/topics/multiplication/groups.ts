import type { Group, Numbers } from "@/lessons/engine";

/**
 * the group of the examples of multiplication (docs/story-pack-k1-addendum-1/02-ADDENDUM-1.md, section 5): the pairs of factors of
 * the bounds of lesson 3, in either order: "on 2" for the numbers 2 to 9, "on 3" for 3 to 5, "on 5" for 4 to 9.
 * 8 + 3 + 6 = 17 examples. 2 · 3 and 3 rows of 2 are one example, and so are 2 · 5 and 5 rows of 2, 3 · 5 and 5 rows of 3:
 * an example belongs to the group, not to a kind of task. the numbers of an example have the names the lesson uses:
 * r (rows), c (blocks in a row), p (the whole, r · c).
 *
 * the topic of the houses and the page of the grown-up import this group from here.
 */

/** the numbers of the example r · c, each under its name */
export const multiplicationNumbers = (r: number, c: number): Numbers => ({ r, c, p: r * c });

/** the pair of factors of an example, the smaller first: the order does not tell examples apart */
const pairOf = (numbers: Numbers): [number, number] => (numbers.r <= numbers.c ? [numbers.r, numbers.c] : [numbers.c, numbers.r]);

export const multiplicationGroup: Group = {
  name: "multiplication",
  list: () => {
    const out: Numbers[] = [];
    for (let c = 2; c <= 9; c++) out.push(multiplicationNumbers(2, c));
    for (let c = 3; c <= 5; c++) out.push(multiplicationNumbers(3, c));
    for (let r = 4; r <= 9; r++) out.push(multiplicationNumbers(r, 5));
    return out;
  },
  // 3 · 4 and 4 · 3 are one example
  key: (numbers) => pairOf(numbers).join("x"),
  // the same three numbers turned round is the same example, which the key already holds: there is no other example to be the fact turned round
  // a lesson gives no product twice, whichever factors it is made of (2 · 6 and 3 · 4), so the whole is what two examples are told apart by
  triple: (numbers) => `product ${numbers.p}`,
  // the factor that stays the same in a kind of task (2, 3 or 5) stands in three tasks of a lesson by the plan, and the other factor has eight
  // values for nine tasks: only the whole can be different in all nine, and it is what a lesson holds apart
  operands: (numbers) => [numbers.p, numbers.p],
  split: () => null,
};
