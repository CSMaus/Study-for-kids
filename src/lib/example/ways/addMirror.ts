import { GROUND, type Thing } from "@/world/example/scene";
import { asAnswer, cube, numbered, thing } from "../layout";
import type { Way } from "../steps";

/** a double: 7 + 7 is two halves of a wall on the two sides of a line, as the wings of a butterfly. for two equal numbers to ten */
const MOST = 10;
const LINE_LONG = 7;
const LINE_THIN = 0.14;
const LINE_HIGH = 0.06;

/** the heights of the columns of a wing of n cubes, the tallest by the line: 7 is 4 and 3, 10 is 4, 3, 2 and 1 */
export function wing(n: number): number[] {
  let k = 1;
  while ((k * (k + 1)) / 2 < n) k++;
  const heights = Array.from({ length: k }, (_, i) => k - i);
  let over = (k * (k + 1)) / 2 - n;
  for (let i = heights.length - 1; over > 0; i--) {
    const take = Math.min(over, heights[i]);
    heights[i] -= take;
    over -= take;
  }
  return heights.filter((h) => h > 0);
}

/** the cubes of a wing on one side of the line (side -1 left, 1 right), column by column from the line, each from the ground up */
function wingCubes(prefix: string, n: number, side: -1 | 1, tone: Thing["tone"]): Thing[] {
  const out: Thing[] = [];
  wing(n).forEach((h, col) => {
    for (let y = 0; y < h; y++) out.push(cube(`${prefix}${out.length}`, tone, [side * (col + 1), 1 + y, 0]));
  });
  return out;
}

export const way: Way = {
  id: "addMirror",
  op: "add",
  rank: 4,
  fits: (ex) => ex.op === "add" && ex.terms.length === 2 && ex.terms[0] === ex.terms[1] && ex.terms[0] <= MOST,
  steps(ex) {
    const [a] = ex.terms;
    const line = thing("line", "plank", "line", [0, GROUND + LINE_HIGH / 2, 0], { size: [LINE_THIN, LINE_HIGH, LINE_LONG] });
    const left = numbered(wingCubes("l", a, -1, "a"));
    const right = numbered(wingCubes("r", a, 1, "b"));
    return [
      { things: [line, ...left], say: { key: "addMirror.half", params: { a } } },
      { things: [line, ...left, ...right], say: { key: "addMirror.other", params: { a } } },
      { things: [line, ...asAnswer(numbered([...left, ...right]))], say: { key: "addMirror.end", params: { a, c: a * 2 } } },
    ];
  },
};
