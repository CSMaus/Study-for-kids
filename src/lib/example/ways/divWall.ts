import { FIRST, type Thing } from "@/world/example/scene";
import { answerOf } from "../example";
import { cube, groupWidth, wallCell } from "../layout";
import type { Step, Way } from "../steps";

/** back to a wall: 12 cubes build themselves into a wall of 3 rows, and the length of a row is the answer. exact, up to ten rows of up to fifteen */
const ROWS = 10;
const ACROSS = 15;
const PILE_ROW = 10;
const PILE_Z = -3;

export const way: Way = {
  id: "divWall",
  op: "div",
  rank: 3,
  fits: (ex) => ex.op === "div" && answerOf(ex).rest === 0 && ex.terms[1] <= ROWS && answerOf(ex).value <= ACROSS,
  steps(ex) {
    const [a, b] = ex.terms;
    const q = a / b;
    const pileX = -groupWidth(a, "cube", PILE_ROW) / 2 + 0.5;
    // the pile in rows behind the wall, its front row nearest it and the next ones further back; the wall is built from the end of the pile, its back row first, so what is left
    // stays in front, near the wall (built from the front row, the back row was left 3 blocks behind the wall, 12 : 3, 24.12.2026)
    const pile: Thing[] = Array.from({ length: a }, (_, i) => cube(`w${i}`, "b", [pileX + (i % PILE_ROW), FIRST, PILE_Z - Math.floor(i / PILE_ROW)]));
    /** the wall of `rows` rows built, in the order it is built (cell j from the end of the pile), then what is left of the pile */
    const built = (rows: number): Thing[] => {
      const wall = Array.from({ length: Math.min(rows, b) * q }, (_, j): Thing => {
        const row = Math.floor(j / q);
        return { ...pile[a - 1 - j], tone: row % 2 === 0 ? "a" : "c", at: wallCell(j, q, 0, 0), order: j % q, group: row, ...(row === 0 ? { num: (j % q) + 1 } : {}) };
      });
      return [...wall, ...pile.slice(0, a - wall.length)];
    };
    const steps: Step[] = [{ things: pile, say: { key: "divWall.pile", params: { a, b } } }];
    steps.push({ things: built(1), say: { key: "divWall.first", params: { b } } });
    steps.push({ things: built(b), say: { key: "divWall.rows", params: { b } } });
    steps.push({ things: built(b).map((t, i) => (Math.floor(i / q) === 0 ? { ...t, answer: true as const } : { ...t, answer: true as const, num: undefined })), say: { key: "divWall.end", params: { q, a, b } } });
    return steps;
  },
};
