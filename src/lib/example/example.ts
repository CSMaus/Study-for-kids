/**
 * an example of the tab "Пример" of the sandbox (.local/sandbox-ideas.md, the owner's decisions of 22.12.2026): an action and its numbers, as a child types it or the random choice
 * gives it. the four actions; addition may have up to four terms (1 + 2 + 3 + 4 is a staircase, 7 + 7 + 7 + 7 a fence round a square bed) and multiplication three (2 × 3 × 4 is a box);
 * subtraction and division have two. what is typed is read here, and a record that cannot be read is not scolded: the place where it goes wrong is told, so the field can light it.
 */

export const OPS = ["add", "sub", "mul", "div"] as const;
export type Op = (typeof OPS)[number];

export type Example = { readonly op: Op; readonly terms: readonly number[] };

/** the signs an example is written with */
// multiplication is written with a dot, as in the book of the child (Moro, 3rd year); "*", "x" and "×" are still read
export const SIGN: Readonly<Record<Op, string>> = { add: "+", sub: "\u2212", mul: "\u00b7", div: ":" };

/** how far an example may reach, so its picture fits the sandbox and stays readable */
export const LIMITS = {
  /** a term of a sum, the sum, how many terms */
  addTerm: 100,
  addSum: 200,
  addTerms: 4,
  /** what is taken from, at most */
  subFrom: 100,
  /** a factor of two (one of them up to ten), the product; three factors, each up to six */
  mulBig: 99,
  mulSmall: 10,
  mulProduct: 300,
  mulTerms: 3,
  mulThree: 6,
  /** the divisor and what is divided */
  divBy: 10,
  divFrom: 100,
} as const;

/** the answer of an example: its value, and for a division what is left over */
export function answerOf(example: Example): { value: number; rest: number } {
  const [a, b] = example.terms;
  switch (example.op) {
    case "add":
      return { value: example.terms.reduce((s, t) => s + t, 0), rest: 0 };
    case "sub":
      return { value: a - b, rest: 0 };
    case "mul":
      return { value: example.terms.reduce((s, t) => s * t, 1), rest: 0 };
    case "div":
      return { value: Math.floor(a / b), rest: a % b };
  }
}

/** an example written with its signs, "7 + 7", "56 : 8" */
export function writeExample(example: Example): string {
  return example.terms.join(` ${SIGN[example.op]} `);
}

export const sameExample = (a: Example | null, b: Example | null): boolean => a !== null && b !== null && a.op === b.op && a.terms.join() === b.terms.join();

/** why a record cannot be read, and where: `at` and `length` are characters of what was typed (a length of 0 is a place after the last one) */
export type Fault = "empty" | "symbol" | "sign" | "unfinished" | "mixed" | "many" | "zero" | "big" | "negative";
export type Parsed = { ok: true; example: Example } | { ok: false; fault: Fault; at: number; length: number };

/** what each typed sign means: the hyphen, the minus and the dash are a minus; a star, an x (Latin or Cyrillic), a cross and a dot are a times; a colon, a slash and the sign of division divide */
const SIGNS: Readonly<Record<string, Op>> = {
  "+": "add",
  "-": "sub",
  "\u2212": "sub",
  "\u2013": "sub",
  "*": "mul",
  x: "mul",
  X: "mul",
  "\u0445": "mul",
  "\u0425": "mul",
  "\u00d7": "mul",
  "\u00b7": "mul",
  ":": "div",
  "/": "div",
  "\u00f7": "div",
};

/** a number has at most this many figures, so a long run of figures is told at once */
const FIGURES = 3;

type Token = { kind: "number"; value: number; at: number; length: number } | { kind: "sign"; op: Op; at: number };

/** reads a typed example: "7+7", "7 * 7", "7x7", "7×7", "56:8", "56/8", "48-19", "48−19" */
export function parseExample(text: string): Parsed {
  const tokens: Token[] = [];
  for (let i = 0; i < text.length; ) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i;
      while (j < text.length && /[0-9]/.test(text[j])) j++;
      const digits = text.slice(i, j);
      if (digits.length > FIGURES) return { ok: false, fault: "big", at: i, length: j - i };
      tokens.push({ kind: "number", value: Number(digits), at: i, length: j - i });
      i = j;
      continue;
    }
    const op = SIGNS[ch];
    if (!op) return { ok: false, fault: "symbol", at: i, length: 1 };
    tokens.push({ kind: "sign", op, at: i });
    i++;
  }
  if (tokens.length === 0) return { ok: false, fault: "empty", at: 0, length: 0 };
  // numbers and signs must take turns, a number first and last
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k];
    if ((k % 2 === 0) !== (t.kind === "number")) return { ok: false, fault: "sign", at: t.at, length: t.kind === "number" ? t.length : 1 };
  }
  const last = tokens[tokens.length - 1];
  if (last.kind === "sign" || tokens.length < 3) return { ok: false, fault: "unfinished", at: text.trimEnd().length, length: 0 };
  const signs = tokens.filter((t): t is Extract<Token, { kind: "sign" }> => t.kind === "sign");
  const op = signs[0].op;
  const mixed = signs.find((s) => s.op !== op);
  if (mixed) return { ok: false, fault: "mixed", at: mixed.at, length: 1 };
  const numbers = tokens.filter((t): t is Extract<Token, { kind: "number" }> => t.kind === "number");
  const most = op === "add" ? LIMITS.addTerms : op === "mul" ? LIMITS.mulTerms : 2;
  if (numbers.length > most) return { ok: false, fault: "many", at: signs[most - 1].at, length: 1 };
  const zero = numbers.find((n) => n.value === 0);
  if (zero) return { ok: false, fault: "zero", at: zero.at, length: zero.length };
  const fault = limitFault(op, numbers);
  if (fault) return fault;
  return { ok: true, example: { op, terms: numbers.map((n) => n.value) } };
}

/** the first number that takes the example past what the sandbox shows, and why */
function limitFault(op: Op, numbers: readonly { value: number; at: number; length: number }[]): Parsed | null {
  const big = (n: { at: number; length: number }): Parsed => ({ ok: false, fault: "big", at: n.at, length: n.length });
  const values = numbers.map((n) => n.value);
  const [a, b] = numbers;
  switch (op) {
    case "add": {
      const over = numbers.find((n) => n.value > LIMITS.addTerm);
      if (over) return big(over);
      return values.reduce((s, v) => s + v, 0) > LIMITS.addSum ? big(numbers[numbers.length - 1]) : null;
    }
    case "sub":
      if (a.value > LIMITS.subFrom) return big(a);
      return b.value > a.value ? { ok: false, fault: "negative", at: b.at, length: b.length } : null;
    case "mul": {
      if (numbers.length === 3) {
        const over = numbers.find((n) => n.value > LIMITS.mulThree);
        return over ? big(over) : null;
      }
      const over = numbers.find((n) => n.value > LIMITS.mulBig);
      if (over) return big(over);
      if (Math.min(a.value, b.value) > LIMITS.mulSmall) return big(b.value >= a.value ? a : b);
      return a.value * b.value > LIMITS.mulProduct ? big(b) : null;
    }
    case "div":
      if (a.value > LIMITS.divFrom) return big(a);
      return b.value > LIMITS.divBy ? big(b) : null;
  }
}
