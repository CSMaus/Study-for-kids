import { ANOTHER_PER_TASK, choicesOf, type Op as EngineOp } from "@/lessons/engine";
import { SIGN, answerOf, sameExample, writeExample, type Example } from "./example";
import { randomExample } from "./ranges";
import { drawnFrom, type Session } from "./session";

/**
 * the child solves in the sandbox (the owner, 26.12.2026: "я думала, что там тоже будут примеры, т е ребенок вбивает ответ"): examples of the ranges chosen in the tab "Пример", answered
 * by the same buttons as in a house (`choicesOf`, never typed: the owner, 23.12.2026), with the same rule of a slip: after a wrong number the example is replaced whole, its buttons with
 * it, and its right answer does not stand where the wrong number was pressed (`answer` / `swapExample` of a house); a right answer is praised and the next one comes. pure but for the
 * draws, which come from the rng given.
 */

/** what the child is told, as the keys of `task.feedback` the houses use */
export type PracticeWord = "" | "right" | "another" | "advice";

export type Practice = {
  readonly example: Example;
  readonly choices: readonly number[];
  readonly solved: boolean;
  readonly feedback: PracticeWord;
  /** slips on the examples since the last right answer: the first are told "another", then the hint is pointed to, as in a house */
  readonly slips: number;
  /** examples solved right in this sitting */
  readonly solvedCount: number;
  /** a number that goes with the example, so its buttons are in their own order */
  readonly seed: number;
};

const SEED_RANGE = 2 ** 31;

/** the buttons of an example: the right answer among the slips a child makes on it, `away` a place the right one is not put at */
export function choicesOfExample(example: Example, seed: number, away?: number): number[] {
  const [a, b] = example.terms;
  return choicesOf({ a, op: SIGN[example.op] as EngineOp, b, answer: answerOf(example).value }, seed, writeExample(example), away);
}

/** an example of the ranges chosen, never the one in hand nor the one just shown; with no remainder, as a button holds one number */
function drawExample(s: Session, rng: () => number, avoid: Example | null): Example | null {
  let example = randomExample(drawnFrom(s), rng, false, avoid);
  // the example the showing has open is not asked: its answer stands over the picture
  for (let n = 0; n < 8 && example && sameExample(example, s.example); n++) example = randomExample(drawnFrom(s), rng, false, avoid);
  return example;
}

function withExample(example: Example, rng: () => number, away?: number): Pick<Practice, "example" | "choices" | "seed"> {
  const seed = Math.floor(rng() * SEED_RANGE);
  return { example, seed, choices: choicesOfExample(example, seed, away) };
}

/** the first example of a sitting, or null when the ranges give none */
export function startPractice(s: Session, rng: () => number): Practice | null {
  const example = drawExample(s, rng, null);
  return example ? { ...withExample(example, rng), solved: false, feedback: "", slips: 0, solvedCount: 0 } : null;
}

/** a number pressed: right, praised and held till "next"; wrong, the example replaced whole, the right answer of the new one never at the place just pressed */
export function choose(p: Practice, value: number, s: Session, rng: () => number): Practice {
  if (p.solved) return p;
  if (value === answerOf(p.example).value) return { ...p, solved: true, feedback: "right", slips: 0, solvedCount: p.solvedCount + 1 };
  const feedback: PracticeWord = p.slips < ANOTHER_PER_TASK ? "another" : "advice";
  const example = drawExample(s, rng, p.example);
  if (!example) return { ...p, feedback, slips: p.slips + 1 };
  const missedAt = p.choices.indexOf(value);
  return { ...p, ...withExample(example, rng, missedAt >= 0 ? missedAt : undefined), feedback, slips: p.slips + 1 };
}

/** the next example after a right answer */
export function nextPractice(p: Practice, s: Session, rng: () => number): Practice {
  const example = drawExample(s, rng, p.example);
  return example ? { ...p, ...withExample(example, rng), solved: false, feedback: "" } : p;
}
