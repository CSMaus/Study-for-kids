import type { Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { asAnswer, cube } from "../layout";
import type { Way } from "../steps";

/**
 * turn it: 3 · 4 is a wall of three rows of 4; it turns on its side and is four rows of 3, which is 4 · 3, the same number. the law that the order of the factors does not matter,
 * each wall said as what it is: how many rows, and how many in each. up to ten by ten
 */
const MOST = 10;
/** the wall rises this much as it turns, so its corner does not go into the ground */
const RISE = 1.5;

const turnAbout = (dx: number, dy: number, angle: number): readonly [number, number] => [dx * Math.cos(angle) - dy * Math.sin(angle), dx * Math.sin(angle) + dy * Math.cos(angle)];

export const way: Way = {
  id: "mulRotate",
  op: "mul",
  rank: 5,
  fits: (ex) => ex.op === "mul" && ex.terms.length === 2 && ex.terms[0] !== ex.terms[1] && ex.terms.every((t) => t <= MOST),
  steps(ex) {
    const [a, b] = ex.terms;
    const c = a * b;
    // before the turn: a rows of b; after it: b rows of a
    const cy = 1 + (a - 1) / 2;
    const cyAfter = 1 + (b - 1) / 2;
    const quarter = Math.PI / 2;
    // the wall, its middle at (0, cy); each cube turns a quarter about the middle, through the eighth on the way
    const wall: Thing[] = Array.from({ length: c }, (_, i) => {
      const col = i % b;
      const row = Math.floor(i / b);
      return cube(`w${i}`, row % 2 === 0 ? "a" : "b", [col - (b - 1) / 2, 1 + row, 0], (i + 1) % b === 0 ? { num: i + 1 } : {});
    });
    const turned: Thing[] = wall.map((t) => {
      const dx = t.at[0];
      const dy = t.at[1] - cy;
      const [hx, hy] = turnAbout(dx, dy, quarter / 2);
      const [qx, qy] = turnAbout(dx, dy, quarter);
      const via: Vec3[] = [[hx, (cy + cyAfter) / 2 + RISE + hy, 0]];
      return { ...t, num: undefined, at: [Math.round(qx * 2) / 2, cyAfter + qy, 0] as Vec3, spin: quarter, via };
    });
    // after the turn: rows of a, the count of each row at its end
    const rows = [...turned].sort((p, q) => p.at[1] - q.at[1] || p.at[0] - q.at[0]).map((t, i) => ({ ...t, via: undefined, num: (i + 1) % a === 0 ? i + 1 : undefined }));
    return [
      { things: wall, say: { key: "mulRotate.wall", params: { a, b } } },
      // the record turns with the picture: a · b becomes b · a
      { things: turned, say: { key: "mulRotate.turn", params: { a, b } } },
      { things: rows, say: { key: "mulRotate.now", params: { a, b } } },
      { things: asAnswer(rows), say: { key: "mulRotate.end", params: { a, b, c } } },
    ];
  },
};
