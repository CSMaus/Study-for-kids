import type { ChoiceExample } from "./choices";
import { exampleOfStep } from "./run";
import type { Step } from "./types";

// a hard example and a simple one (25.12.2026: one slip is forgiven on a simple example and up to three on a hard one, when the dragon only shakes the house). a sum or a difference
// is hard when it goes across ten, by the same rule as the slips of choices.ts (a sum whose ones make ten or more, a difference whose ones are fewer than the ones taken away,
// so 8 + 2 and 20 − 7 are hard); a product or a quotient is hard unless one of its three numbers is 0, 1, 2, 5 or 10, or it is a square up to 5 · 5. a step asking for a part
// (8 + ? = 10) is weighed by its whole example, as exampleOfStep finds it.

const TEN = 10;
/** the numbers that make a product or a quotient simple wherever they stand */
const EASY_FACTORS: ReadonlySet<number> = new Set([0, 1, 2, 5, 10]);
/** the largest square that is still simple */
const EASY_SQUARE = 5;

/** whether an example is hard */
export function isHardExample({ a, op, b, answer }: ChoiceExample): boolean {
  if (op === "+") return (a % TEN) + (b % TEN) >= TEN;
  if (op === "−") return a % TEN < b % TEN;
  if ([a, b, answer].some((n) => EASY_FACTORS.has(n))) return false;
  // the two factors: of a product its numbers, of a quotient the one divided by and the answer
  const [x, y] = op === "·" ? [a, b] : [b, answer];
  return !(x === y && x <= EASY_SQUARE);
}

/** whether the example of a step is hard */
export function isHard(step: Step): boolean {
  return isHardExample(exampleOfStep(step));
}
