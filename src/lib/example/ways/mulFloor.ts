import type { Vec3 } from "@/world/vocabulary";
import { answerOf } from "../example";
import { floorCell, standing } from "../layout";
import { rowSteps } from "../rows";
import type { Way } from "../steps";

/** the same seen from above, a floor: a rows of b tiles, the area. up to ten rows of up to fifteen */
const ROWS = 10;
const ACROSS = 15;

export const way: Way = {
  id: "mulFloor",
  op: "mul",
  rank: 2,
  fits: (ex) => ex.op === "mul" && ex.terms.length === 2 && ex.terms[0] <= ROWS && ex.terms[1] <= ACROSS,
  steps(ex) {
    const [a, b] = ex.terms;
    const c = answerOf(ex).value;
    const place = (i: number): Vec3 => {
      const [x, , z] = floorCell(i, b, a, 0, 0);
      return [x, standing("tile"), z];
    };
    return rowSteps("f", { rows: a, across: b, look: "tile", place, value: 1, snake: true }, { first: { key: "mulFloor.row", params: { b } }, rows: { key: "mulFloor.rows", params: { a, b } }, end: { key: "mulFloor.end", params: { a, b, c } } });
  },
};
