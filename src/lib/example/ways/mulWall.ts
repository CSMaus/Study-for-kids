import { answerOf } from "../example";
import { wallCell } from "../layout";
import { rowSteps } from "../rows";
import type { Way } from "../steps";

/** a wall of a rows by b: the first row, then the others one by one, each row's end numbered with the count so far. up to ten rows of up to fifteen */
const ROWS = 10;
const ACROSS = 15;

export const way: Way = {
  id: "mulWall",
  op: "mul",
  rank: 1,
  fits: (ex) => ex.op === "mul" && ex.terms.length === 2 && ex.terms[0] <= ROWS && ex.terms[1] <= ACROSS,
  steps(ex) {
    const [a, b] = ex.terms;
    const c = answerOf(ex).value;
    return rowSteps("w", { rows: a, across: b, look: "cube", place: (i) => wallCell(i, b, 0, 0) }, { first: { key: "mulWall.row", params: { b } }, rows: { key: "mulWall.rows", params: { a, b } }, end: { key: "mulWall.end", params: { a, b, c } } });
  },
};
