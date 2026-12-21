import type { Entry, Expr, Op, Slot } from "./types";

// the entry of a step is the example written down in parts, so that the engine can work it out: it must hold one
// question mark, and the number that fills the mark must be the number the step asks for. the signs are the
// marks of arithmetic, which no language owns.

// a quotient that is not whole (or a division by nought) is no whole number, and an entry with it is refused by the
// check of whole numbers below and never holds against a whole answer
const apply = (op: Op, a: number, b: number): number => (op === "+" ? a + b : op === "−" ? a - b : op === ":" ? a / b : a * b);

/** the number that goes in the question mark of an entry, or null when it has not exactly one mark or no whole number fits */
export function solveEntry(entry: Entry): number | null {
  const slots = [entry.left, entry.right, entry.result];
  if (slots.filter((s) => s === "?").length !== 1) return null;
  const { left, op, right, result } = entry;
  let value: number;
  if (result === "?") {
    if (left === "?" || right === "?") return null;
    value = apply(op, left, right);
  } else if (left === "?" && right !== "?") {
    // ? op right = result
    if (op === "·") {
      if (right === 0 || result % right !== 0) return null;
      value = result / right;
    } else value = op === "+" ? result - right : op === ":" ? result * right : result + right;
  } else if (right === "?" && left !== "?") {
    // left op ? = result
    if (op === "·") {
      if (left === 0 || result % left !== 0) return null;
      value = result / left;
    } else if (op === ":") {
      // left : ? = result
      if (result === 0 || left % result !== 0) return null;
      value = left / result;
    } else value = op === "+" ? result - left : left - result;
  } else return null;
  return Number.isSafeInteger(value) ? value : null;
}

/** the entry with the number put in its mark */
export function fillEntry(entry: Entry, value: number): Entry {
  const put = (slot: Slot): Slot => (slot === "?" ? value : slot);
  return { left: put(entry.left), op: entry.op, right: put(entry.right), result: put(entry.result) };
}

/** whether the entry has no mark and the equality it writes is true */
export function holds(entry: Entry): boolean {
  const { left, op, right, result } = entry;
  return left !== "?" && right !== "?" && result !== "?" && apply(op, left, right) === result;
}

/** the entry as a line: `8 + ? = 10`, `11 − 7 = 4` */
export function entryText(entry: Entry): string {
  return `${entry.left} ${entry.op} ${entry.right} = ${entry.result}`;
}

/** the larger example as a line: `8 + 5` */
export function exprText(expr: Expr): string {
  return `${expr.a} ${expr.op} ${expr.b}`;
}

/** what is wrong with the entry of a step that asks for `answer`, or null when it is right */
export function entryProblem(entry: Entry, answer: number): string | null {
  const marks = [entry.left, entry.right, entry.result].filter((s) => s === "?").length;
  if (marks === 0) return `the entry "${entryText(entry)}" has no question mark`;
  if (marks > 1) return `the entry "${entryText(entry)}" has more than one question mark`;
  for (const slot of [entry.left, entry.right, entry.result]) {
    if (slot !== "?" && !Number.isSafeInteger(slot)) return `the entry "${entryText(entry)}" has a place that is not a whole number`;
  }
  const solved = solveEntry(entry);
  if (solved === null) return `the entry "${entryText(entry)}" has no whole number that fits its mark`;
  if (solved !== answer) return `the mark of the entry "${entryText(entry)}" takes ${solved}, and the step asks for ${answer}`;
  if (!holds(fillEntry(entry, answer))) return `the entry "${entryText(entry)}" is not a true equality with the answer ${answer} in it`;
  return null;
}
