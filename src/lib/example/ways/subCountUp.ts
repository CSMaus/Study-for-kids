import type { Thing } from "@/world/example/scene";
import { asAnswer, columnCell, columnsWidth, cube, numbered } from "../layout";
import type { Step, Way } from "../steps";

/** how many to add: from 7 up to 15 with ghost cubes in frames of ten, first 3 up to ten, then 5 more in a new ten; 8 in all. subtraction as adding back. up to twenty */
const MOST = 20;
const TEN = 10;

export const way: Way = {
  id: "subCountUp",
  op: "sub",
  rank: 3,
  fits: (ex) => ex.op === "sub" && ex.terms[0] <= MOST && ex.terms[1] < ex.terms[0],
  steps(ex) {
    const [a, b] = ex.terms;
    const c = a - b;
    const x0 = -columnsWidth(a) / 2 + 0.5;
    // ice and fire (the owner, 23.12.2026): what is taken is fire, what is counted up to the whole is ice, at first a shadow of ice, then solid
    const base = numbered(Array.from({ length: b }, (_, i) => cube(`b${i}`, "fire", columnCell(i, x0, 0))));
    const ghost = (from: number, to: number): Thing[] => Array.from({ length: to - from }, (_, i) => ({ ...cube(`g${from + i}`, "ice", columnCell(from + i, x0, 0), { num: from + i + 1 }), look: "ghost" as const }));
    const steps: Step[] = [{ things: base, say: { key: "subCountUp.start", params: { b } } }];
    let ghosts: Thing[];
    if (b < TEN && a > TEN) {
      const toTen = ghost(b, TEN);
      ghosts = [...toTen, ...ghost(TEN, a)];
      steps.push({ things: [...base, ...toTen], say: { key: "subCountUp.toTen", params: { x: TEN - b } } });
      steps.push({ things: [...base, ...ghosts], say: { key: "subCountUp.more", params: { y: a - TEN, a } } });
    } else {
      ghosts = ghost(b, a);
      steps.push({ things: [...base, ...ghosts], say: { key: "subCountUp.up", params: { a } } });
    }
    // the ghosts turn solid, the answer, counted from one
    const solid = ghosts.map((g, i): Thing => ({ ...g, look: "cube", num: i + 1 }));
    // the number counted up from keeps its count, so it does not go off the picture at the end
    steps.push({ things: [...base, ...asAnswer(solid)], say: { key: "subCountUp.end", params: { c } } });
    return steps;
  },
};
