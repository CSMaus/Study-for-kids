import type { Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { answerOf } from "../example";
import { floorCell, groupSpot, groupWidth, standing } from "../layout";
import type { Step, Way } from "../steps";

/** tiles on a floor: 12 tiles are laid as a strip 3 wide; how long is it? the length is the answer. exact, a strip up to ten wide and fifteen long */
const WIDE = 10;
const LONG = 15;
const PILE_ROW = 10;
const PILE_Z = -3;

export const way: Way = {
  id: "divFloor",
  op: "div",
  rank: 5,
  fits: (ex) => ex.op === "div" && answerOf(ex).rest === 0 && ex.terms[1] <= WIDE && answerOf(ex).value <= LONG,
  steps(ex) {
    const [a, b] = ex.terms;
    const q = a / b;
    const y = standing("tile");
    const pileX = -groupWidth(a, "tile", PILE_ROW) / 2 + 0.5;
    const stackZ = PILE_Z - (b + 1) / 2;
    // the tiles wait in a stack behind the strip
    const pile: Thing[] = Array.from({ length: a }, (_, i) => {
      const [x, , z] = groupSpot(i, "tile", pileX, stackZ - Math.floor((a - 1) / PILE_ROW), PILE_ROW);
      return { id: `f${i}`, look: "tile", tone: "tile", at: [x, y, z], value: 1 };
    });
    // laid column by column: each column across the strip is b tiles, the length grows by one
    const laid = (columns: number): Thing[] =>
      pile.map((t, i) => {
        const col = Math.floor(i / b);
        if (col >= columns) return t;
        const [x, , z] = floorCell((i % b) * q + col, q, b, 0, 0);
        const at: Vec3 = [x, y, z];
        return { ...t, tone: col % 2 === 0 ? "a" : "c", at, order: i % b, group: col, ...(i % b === b - 1 ? { num: col + 1 } : {}) };
      });
    const steps: Step[] = [{ things: pile, say: { key: "divFloor.pile", params: { a, b } } }];
    steps.push({ things: laid(1), say: { key: "divFloor.first", params: { b } } });
    steps.push({ things: laid(q), say: { key: "divFloor.all" } });
    steps.push({ things: laid(q).map((t) => ({ ...t, answer: true as const })), say: { key: "divFloor.end", params: { q, a, b } } });
    return steps;
  },
};
