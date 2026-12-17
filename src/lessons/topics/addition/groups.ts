import type { Group, Numbers } from "@/lessons/engine";

/**
 * the groups of examples of the lesson of addition (docs/story-pack-k1-addendum-1/02-ADDENDUM-1.md, section 5). the
 * houses and the page of the grown-up take them from here: a group is the list of every example of one kind of fact,
 * and the account of the device counts by it.
 */

/** the sum is over ten, below twenty, and both addends are one digit */
const SUM_LEAST = 11;
const SUM_MOST = 18;

/**
 * "pairs to ten": n + ? = 10, n from 1 to 9, nine examples. a pair is a fact of its own; its two numbers are told apart
 * from the addends of the sums (by 100), because a pair and a sum of one lesson are not the same sort of example and a
 * number they share is no repeat. n + k = 10 and k + n are the same fact turned round, and have one triple.
 */
export const pairsToTenGroup: Group = {
  name: "pairs-to-ten",
  list: () => Array.from({ length: 9 }, (_, i): Numbers => ({ n: i + 1, k: 9 - i })),
  key: (numbers) => String(numbers.n),
  mirrors: (numbers) => [String(numbers.k)],
  triple: (numbers) => [numbers.n, numbers.k, 10].sort((x, y) => x - y).join(","),
  operands: (numbers) => [100 + numbers.n, 100 + numbers.k],
  split: (numbers) => ({ whole: 10, parts: [numbers.n, numbers.k] }),
};

/**
 * "addition across ten": pairs of one-digit numbers with a sum from 11 to 18, the order of the addends not mattering,
 * written with the larger first (a >= b): from 2 + 9 to 9 + 9, twenty examples. the frame holds a, k = 10 - a wood
 * blocks fill it, r = b - k are left over. the example carries the split of the smaller addend, b = k + r.
 */
export const additionAcrossTenGroup: Group = {
  name: "addition-across-ten",
  list: () => {
    const out: Numbers[] = [];
    for (let a = 1; a <= 9; a++) {
      for (let b = 1; b <= a; b++) {
        if (a + b >= SUM_LEAST && a + b <= SUM_MOST) out.push({ a, b, k: 10 - a, r: b - (10 - a), sum: a + b });
      }
    }
    return out;
  },
  key: (numbers) => `${numbers.a}+${numbers.b}`,
  // the same sum with the addends turned round is the same example, which the list holds once; the subtraction 11 - 2 shares its triple
  triple: (numbers) => [numbers.a, numbers.b, numbers.sum].sort((x, y) => x - y).join(","),
  operands: (numbers) => [numbers.a, numbers.b],
  split: (numbers) => ({ whole: numbers.b, parts: [numbers.k, numbers.r] }),
};
