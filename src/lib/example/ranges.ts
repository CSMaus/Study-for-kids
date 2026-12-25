import { OPS, answerOf, sameExample, type Example, type Op } from "./example";

/**
 * the blocks of the random example (the owner's decisions of 22.12.2026): each action has blocks with a lower and an upper bound, and the child ticks one, several or all of them,
 * so the random example does not leaf through everything. addition is chosen by its sum and subtraction by what is taken from; multiplication and division by the table, and two
 * figures by one. subtraction never goes below zero, and division is exact unless the toggle of the remainder is on. the random source is given, so a test can repeat it.
 */

export type RangeBlock = {
  readonly id: string;
  readonly op: Op;
  /** the bounds: of the sum, of what is taken from, or the table (both the same) */
  readonly lo: number;
  readonly hi: number;
  /** two figures by one: 23 × 4, 72 : 3 */
  readonly long?: true;
};

const TABLES = [2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const SPANS = [
  [1, 10],
  [11, 20],
  [21, 50],
  [51, 100],
] as const;

export const RANGE_BLOCKS: readonly RangeBlock[] = [
  ...SPANS.map(([lo, hi]): RangeBlock => ({ id: `add:${lo}-${hi}`, op: "add", lo, hi })),
  ...SPANS.map(([lo, hi]): RangeBlock => ({ id: `sub:${lo}-${hi}`, op: "sub", lo, hi })),
  ...TABLES.map((n): RangeBlock => ({ id: `mul:${n}`, op: "mul", lo: n, hi: n })),
  { id: "mul:long", op: "mul", lo: 11, hi: 49, long: true },
  ...TABLES.map((n): RangeBlock => ({ id: `div:${n}`, op: "div", lo: n, hi: n })),
  { id: "div:long", op: "div", lo: 11, hi: 33, long: true },
];

/** the blocks a page opens with: addition and subtraction to twenty */
export const FIRST_BLOCKS: readonly string[] = ["add:1-10", "add:11-20", "sub:1-10", "sub:11-20"];

/** the blocks of an action */
export const blocksOf = (op: Op): RangeBlock[] => RANGE_BLOCKS.filter((b) => b.op === op);

/** the times table goes to ten; two figures by one keep the product to two hundred */
const TABLE_TOP = 10;
const LONG_PRODUCT = 200;
const LONG_FACTOR = [2, 9] as const;
const LONG_DIVIDEND = 100;
/** how many times a draw is tried again to give another example than the last */
const TRIES = 8;

type Rng = () => number;
/** a whole number from lo to hi, both in */
const whole = (rng: Rng, lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));

/** one example of a block; `rest` asks a division to leave a remainder */
export function exampleOf(block: RangeBlock, rng: Rng, rest = false): Example {
  switch (block.op) {
    case "add": {
      const sum = whole(rng, Math.max(2, block.lo), block.hi);
      const a = whole(rng, 1, sum - 1);
      return { op: "add", terms: [a, sum - a] };
    }
    case "sub": {
      const from = whole(rng, Math.max(2, block.lo), block.hi);
      return { op: "sub", terms: [from, whole(rng, 1, from - 1)] };
    }
    case "mul": {
      if (block.long) {
        const small = whole(rng, LONG_FACTOR[0], LONG_FACTOR[1]);
        const big = whole(rng, block.lo, Math.min(block.hi, Math.floor(LONG_PRODUCT / small)));
        return { op: "mul", terms: [big, small] };
      }
      const k = whole(rng, 1, TABLE_TOP);
      return { op: "mul", terms: rng() < 0.5 ? [block.lo, k] : [k, block.lo] };
    }
    case "div": {
      const by = block.long ? whole(rng, LONG_FACTOR[0], LONG_FACTOR[1]) : block.lo;
      const left = rest && by > 1 ? whole(rng, 1, by - 1) : 0;
      const most = Math.min(block.long ? block.hi : TABLE_TOP, Math.floor((LONG_DIVIDEND - left) / by));
      const quotient = whole(rng, block.long ? Math.min(block.lo, most) : 1, most);
      return { op: "div", terms: [by * quotient + left, by] };
    }
  }
}

/** a random example of the ticked blocks, each block as likely as another, and another than `last` when it can be; null when nothing is ticked */
export function randomExample(ticked: readonly string[], rng: Rng, rest = false, last: Example | null = null): Example | null {
  const blocks = RANGE_BLOCKS.filter((b) => ticked.includes(b.id));
  if (blocks.length === 0) return null;
  let example = exampleOf(blocks[whole(rng, 0, blocks.length - 1)], rng, rest);
  for (let n = 0; n < TRIES && sameExample(example, last); n++) example = exampleOf(blocks[whole(rng, 0, blocks.length - 1)], rng, rest);
  return example;
}

/** a run of bounds that follow one another: 1 to 20 (the blocks 1 to 10 and 11 to 20), or the tables 2 to 5 */
export type Run = { readonly lo: number; readonly hi: number };
/** what is ticked of an action, in short: its runs, and whether two figures by one are */
export type Summary = { readonly op: Op; readonly runs: readonly Run[]; readonly long: boolean };

/** what the random example is drawn from, in short, action by action: "+ to 20, × by 2 to 5" (the actions with nothing ticked are left out) */
export function summaryOf(ticked: readonly string[]): Summary[] {
  return OPS.flatMap((op): Summary[] => {
    const blocks = blocksOf(op).filter((b) => ticked.includes(b.id));
    if (blocks.length === 0) return [];
    const runs: Run[] = [];
    for (const b of blocks.filter((x) => !x.long).sort((p, q) => p.lo - q.lo)) {
      const last = runs[runs.length - 1];
      if (last && b.lo === last.hi + 1) runs[runs.length - 1] = { lo: last.lo, hi: b.hi };
      else runs.push({ lo: b.lo, hi: b.hi });
    }
    return [{ op, runs, long: blocks.some((b) => b.long) }];
  });
}

/** whether an example keeps to its block: the bounds, no number below zero, a division exact unless a remainder is asked */
export function keepsTo(block: RangeBlock, example: Example, rest = false): boolean {
  const [a, b] = example.terms;
  const { value, rest: left } = answerOf(example);
  if (example.op !== block.op || example.terms.some((t) => t < 1 || !Number.isInteger(t))) return false;
  switch (block.op) {
    case "add":
      return value >= block.lo && value <= block.hi;
    case "sub":
      return a >= block.lo && a <= block.hi && value >= 1;
    case "mul":
      return block.long ? a >= block.lo && a <= block.hi && b >= LONG_FACTOR[0] && b <= LONG_FACTOR[1] && value <= LONG_PRODUCT : (a === block.lo || b === block.lo) && Math.max(a, b) <= TABLE_TOP;
    case "div":
      return (rest ? left > 0 && left < b : left === 0) && a <= LONG_DIVIDEND && (block.long ? b >= LONG_FACTOR[0] && b <= LONG_FACTOR[1] : b === block.lo && value >= 1 && value <= TABLE_TOP);
  }
}
