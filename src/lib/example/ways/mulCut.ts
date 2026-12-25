import { TEN, type Thing } from "@/world/example/scene";
import { cube, thing } from "../layout";
import { splitSay } from "../place";
import type { Step, Way } from "../steps";

/**
 * a rectangle cut in two: 4 · 23 is four rows of 23, each two bars and three cubes. it is cut between the bars and the cubes: 20 · 4 = 80 and 3 · 4 = 12, together 92. for a number of
 * two figures times a number up to ten
 */
const BIG = [TEN, 99] as const;
const SMALL = 10;
const CUT = 1.6;

export const way: Way = {
  id: "mulCut",
  op: "mul",
  rank: 8,
  tens: true,
  fits: (ex) => ex.op === "mul" && ex.terms.length === 2 && Math.max(...ex.terms) >= BIG[0] && Math.max(...ex.terms) <= BIG[1] && Math.min(...ex.terms) <= SMALL,
  steps(ex) {
    const big = Math.max(...ex.terms);
    const rows = Math.min(...ex.terms);
    const tens = Math.floor(big / TEN);
    const ones = big % TEN;
    const c = big * rows;
    const x0 = -big / 2;
    const lie = Math.PI / 2;
    const row = (r: number, apart: number): Thing[] => {
      const y = 1 + r;
      const bars = Array.from({ length: tens }, (_, k) => thing(`t${r}_${k}`, "ten", "ten", [x0 + TEN * k + TEN / 2, y, 0], { spin: lie }));
      const cubes = Array.from({ length: ones }, (_, j) => cube(`o${r}_${j}`, "a", [x0 + TEN * tens + j + 0.5 + apart, y, 0]));
      return [...bars, ...cubes];
    };
    const wall = (apart: number) => Array.from({ length: rows }, (_, r) => row(r, apart)).flat();
    const withRowTotals = (things: Thing[]) => {
      const perRow = tens + ones;
      return things.map((t, i) => ((i + 1) % perRow === 0 ? { ...t, num: ((i + 1) / perRow) * big } : t));
    };
    const first = row(0, 0).map((t, i) => ({ ...t, num: i < tens ? TEN * (i + 1) : TEN * tens + (i - tens) + 1 }));
    // the number comes first split into its places, its bars apart from its ones, and then they close up into a row
    const split: Step = { things: row(0, CUT).map((t, i) => ({ ...t, num: i < tens ? TEN * (i + 1) : TEN * tens + (i - tens) + 1 })), say: splitSay(big) };
    const cut = wall(CUT);
    // once cut, each part has its own count: the bars 10, 20 … 80, the cubes 1 … 12; the last of each says the part
    let barCount = 0;
    let cubeCount = 0;
    const parts = cut.map((t) => (t.look === "ten" ? { ...t, num: (barCount += TEN) } : { ...t, num: (cubeCount += 1) }));
    // a · b is a rows of b, as in every wall of the sandbox; 23 · 4 would be 23 short rows, so the factors change places first, 4 · 23, and the picture says so
    const [a, b] = ex.terms;
    const swap: Step[] = a > b ? [{ things: split.things, say: { key: "mulCut.swap", params: { a, b } } }] : [];
    // a round number of tens has nothing to cut off: its rows are its answer
    if (ones === 0)
      return [
        ...swap,
        split,
        { things: first, say: { key: "mulCut.row", params: { big } } },
        { things: withRowTotals(wall(0)), say: { key: "mulCut.rows", params: { rows, big } } },
        { things: withRowTotals(wall(0)).map((t) => ({ ...t, answer: true as const })), say: { key: "mulCut.endRound", params: { rows, big, c } } },
      ];
    return [
      ...swap,
      split,
      { things: first, say: { key: "mulCut.row", params: { big } } },
      { things: withRowTotals(wall(0)), say: { key: "mulCut.rows", params: { rows, big } } },
      { things: cut, say: { key: "mulCut.cut", params: { tens: TEN * tens, ones } } },
      { things: parts, say: { key: "mulCut.parts", params: { tens: TEN * tens, ones, rows, left: TEN * tens * rows, right: ones * rows } } },
      { things: parts.map((t) => ({ ...t, answer: true as const })), say: { key: "mulCut.end", params: { left: TEN * tens * rows, right: ones * rows, c } } },
    ];
  },
};
