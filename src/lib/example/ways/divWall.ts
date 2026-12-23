import type { Thing } from "@/world/example/scene";
import { answerOf } from "../example";
import { cube, groupSpot, groupWidth, wallCell } from "../layout";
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
    const pile: Thing[] = Array.from({ length: a }, (_, i) => cube(`w${i}`, "b", groupSpot(i, "cube", pileX, PILE_Z - Math.floor((a - 1) / PILE_ROW), PILE_ROW)));
    const built = (rows: number): Thing[] =>
      pile.map((t, i) => {
        const row = Math.floor(i / q);
        if (row >= rows) return t;
        return { ...t, tone: row % 2 === 0 ? "a" : "c", at: wallCell(i, q, 0, 0), order: i % q, group: row, ...(row === 0 ? { num: (i % q) + 1 } : {}) };
      });
    const steps: Step[] = [{ things: pile, say: { key: "divWall.pile", params: { a, b } } }];
    steps.push({ things: built(1), say: { key: "divWall.first", params: { b } } });
    steps.push({ things: built(b), say: { key: "divWall.rows", params: { b } } });
    steps.push({ things: built(b).map((t, i) => (Math.floor(i / q) === 0 ? { ...t, answer: true as const } : { ...t, answer: true as const, num: undefined })), say: { key: "divWall.end", params: { q, a, b } } });
    return steps;
  },
};
