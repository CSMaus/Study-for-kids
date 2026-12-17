// what the engine can say about a line of text without knowing any language: where its places are, which numbers it
// holds, and whether a number stands with its name. the files of texts are read by the shell; these are for the
// tests that hold a topic's texts to the rules of the engine.

const PLACE = /\{\{\s*(\w+)\s*\}\}/g;
const NUMBER = /\d+/g;
// a number is named when the word of its name stands before it with a colon: "Places in the frame: 10", "Places dans le cadre : 10"
const NAMED_BEFORE = /\p{L}\s*[:：]\s*$/u;

/** the names of the places of values in a line, in order */
export function placesIn(line: string): string[] {
  return [...line.matchAll(PLACE)].map((m) => m[1]);
}

/** a line with its places filled; a place with no value stays as written, so a missing value is seen */
export function fillLine(line: string, values: Readonly<Record<string, number>> = {}): string {
  return line.replace(PLACE, (whole, name: string) => (name in values ? String(values[name]) : whole));
}

/** the whole numbers a text holds, as written, in order */
export function numbersIn(text: string): number[] {
  return [...text.matchAll(NUMBER)].map((m) => Number(m[0]));
}

/** the numbers of a text that stand with no name: not after "words: ". the shape "name: number" is how a condition is built */
export function unnamedNumbers(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(NUMBER)) {
    if (!NAMED_BEFORE.test(text.slice(0, m.index))) out.push(m[0]);
  }
  return out;
}

/** whether a text holds a number equal to the answer; a hint must never */
export function leaksAnswer(text: string, answer: number): boolean {
  return numbersIn(text).includes(answer);
}
