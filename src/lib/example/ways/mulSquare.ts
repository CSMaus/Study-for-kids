import type { Thing } from "@/world/example/scene";
import { floorCell } from "../layout";
import { rowSteps } from "../rows";
import type { Way } from "../steps";

/** a square: 7 × 7 is a square floor; beside it 6 × 6 and 8 × 8 as ghosts, to see how a square grows. for a number times itself up to nine */
const MOST = 9;
const GAP = 2;

/** a ghost floor of n by n at x, the count written on its last corner */
function ghostFloor(prefix: string, n: number, x: number): Thing[] {
  return Array.from({ length: n * n }, (_, i) => ({ id: `${prefix}${i}`, look: "ghost" as const, tone: "ghost" as const, at: floorCell(i, n, n, x, 0), value: 0, ...(i === n * n - 1 ? { num: n * n } : {}) }));
}

export const way: Way = {
  id: "mulSquare",
  op: "mul",
  rank: 6,
  fits: (ex) => ex.op === "mul" && ex.terms.length === 2 && ex.terms[0] === ex.terms[1] && ex.terms[0] <= MOST,
  steps(ex) {
    const [a] = ex.terms;
    const c = a * a;
    const smaller = a > 1 ? ghostFloor("s", a - 1, -(a + (a - 1)) / 2 - GAP) : [];
    const larger = ghostFloor("g", a + 1, (a + (a + 1)) / 2 + GAP);
    const [first, rows, end] = rowSteps("q", { rows: a, across: a, look: "cube", place: (i) => floorCell(i, a, a, 0, 0), snake: true }, { first: { key: "mulSquare.row", params: { a } }, rows: { key: "mulSquare.rows", params: { a } }, end: { key: "mulSquare.end", params: { a, c } } });
    return [first, rows, { things: [...rows.things, ...smaller, ...larger], say: { key: "mulSquare.compare", params: { small: (a - 1) * (a - 1), big: (a + 1) * (a + 1) } } }, { ...end, things: [...end.things, ...smaller, ...larger] }];
  },
};
