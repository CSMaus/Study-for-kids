import type { Thing } from "@/world/example/scene";
import { asAnswer, countLook, groupSpot, spacing, thing, tower } from "../layout";
import type { Step, Way } from "../steps";

/** a taken b times: b towers of a apart (blocks), or b mats with a things on each (animals, apples). up to ten of up to ten */
const MOST = 10;
const TOWER_GAP = 1.6;
const PILE_ROW = 2;
const MAT_PAD = 0.5;
const MAT_HIGH = 0.12;

export const way: Way = {
  id: "mulPiles",
  op: "mul",
  rank: 3,
  things: true,
  fits: (ex) => ex.op === "mul" && ex.terms.length === 2 && ex.terms.every((t) => t <= MOST),
  steps(ex, things) {
    const [a, b] = ex.terms;
    const c = a * b;
    const look = countLook(things);
    const [dx, dz] = spacing(look);
    const blocks = things === "blocks";
    const step = blocks ? TOWER_GAP : dx * PILE_ROW + 1;
    const x0 = (-(b - 1) * step) / 2;
    const deep = Math.ceil(a / PILE_ROW) * dz;
    const pile = (j: number): Thing[] => {
      const x = x0 + j * step;
      const items = blocks ? tower(`p${j}_`, a, j % 2 === 0 ? "a" : "b", x, 0) : Array.from({ length: a }, (_, i) => thing(`p${j}_${i}`, look, j % 2 === 0 ? "a" : "b", groupSpot(i, look, x - dx / 2, -deep / 2 + dz / 2, PILE_ROW)));
      // the last thing of each pile has the count so far
      return items.map((t, i) => (i === a - 1 ? { ...t, num: (j + 1) * a } : t));
    };
    const mats: Thing[] = blocks ? [] : Array.from({ length: b }, (_, j) => thing(`m${j}`, "plank", "wood", [x0 + j * step, 0.5 + MAT_HIGH / 2, 0], { size: [dx * PILE_ROW + MAT_PAD, MAT_HIGH, deep + MAT_PAD] }));
    const first = pile(0).map((t, i) => ({ ...t, num: i + 1 }));
    const all = Array.from({ length: b }, (_, j) => pile(j)).flat();
    const steps: Step[] = [
      { things: [...mats, ...first], say: { key: "mulPiles.first", params: { a } } },
      { things: [...mats, ...all], say: { key: "mulPiles.all", params: { a, b } } },
      { things: [...mats, ...asAnswer(all)], say: { key: "mulPiles.end", params: { a, b, c } } },
    ];
    return steps;
  },
};
