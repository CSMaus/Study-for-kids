import type { Group, Numbers } from "@/lessons/engine";
import { additionAcrossTenGroup } from "../addition/groups";
import { subtractionGroup, subtractionNumbers } from "../subtraction/groups";

/**
 * the examples a house of addition and subtraction draws from (docs/story-pack-k1-addendum-1/02-ADDENDUM-1.md, section
 * 5): the groups of the lessons, which the account of the device counts by. a house takes the examples of addition
 * across ten (20 of them: a sum of two single-digit numbers, from 11 to 18) and of subtraction across ten (36 of them:
 * a - b, a from 11 to 18, b from a - 9 to 9), so what a child does in a house is level with what is done in the lessons.
 *
 * the tasks of a house name their numbers n (the whole part), h (what stands), d (what is to be added), form. a sum has
 * the larger addend for h and the smaller for d, n = h + d; a difference has n for its minuend, h for its subtrahend and
 * d for what it comes to. `houseGroup` reads those names as the group of the lesson does, so that an example has in a
 * house the very id (the group's name and the example's key) it has in the lesson.
 */

/** the form of a task of a house, by the number the task carries as `form` */
export const MISSING = 0;
export const BECAME = 1;
export const FORM_NAMES = ["missing", "became"] as const;

/** the numbers of a sum of the lesson from the names of a house's task */
const sumNumbers = ({ n, h, d }: Numbers): Numbers => ({ a: h, b: d, k: 10 - h, r: d - (10 - h), sum: n });

/** the examples of a sum of `n` blocks as the tasks of a house have them: what stands (h) is the larger addend, what is added (d) the smaller */
export function sumsOf(n: number): Numbers[] {
  return additionAcrossTenGroup
    .list()
    .filter((numbers) => numbers.sum === n)
    .map((numbers): Numbers => ({ n, h: numbers.a, d: numbers.b, form: BECAME }));
}

/** the examples of a difference from `n` blocks: what stands (h) is the subtrahend, what is to be added (d) the difference */
export function differencesOf(n: number): Numbers[] {
  return subtractionGroup
    .list()
    .filter((numbers) => numbers.a === n)
    .map((numbers): Numbers => ({ n, h: numbers.b, d: numbers.diff, form: MISSING }));
}

/** the group of a house's tasks of one form: the group of the lesson, read through the house's names for the numbers, over the examples the house takes */
export function houseGroup(form: number, examples: readonly Numbers[]): Group {
  const sum = form === BECAME;
  const base = sum ? additionAcrossTenGroup : subtractionGroup;
  const read = (numbers: Numbers): Numbers => (sum ? sumNumbers(numbers) : subtractionNumbers(numbers.n, numbers.h));
  return {
    name: base.name,
    list: () => examples,
    key: (numbers) => base.key(read(numbers)),
    mirrors: (numbers) => base.mirrors?.(read(numbers)) ?? [],
    triple: (numbers) => base.triple(read(numbers)),
    operands: (numbers) => base.operands(read(numbers)),
    split: (numbers) => base.split?.(read(numbers)) ?? null,
  };
}
