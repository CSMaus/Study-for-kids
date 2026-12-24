import { TILE_SIZE, type Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { answerOf } from "../example";
import { floorCell, groupWidth, spacing, standing } from "../layout";
import type { Step, Way } from "../steps";

/** tiles on a floor: 12 tiles are laid as a strip 3 wide; how long is it? the length is the answer. exact, a strip up to ten wide and fifteen long */
const WIDE = 10;
const LONG = 15;
const PILE_ROW = 10;
/** the empty ground between the back of the strip and the front row of the stack (the things of a step stand at most 2 apart: spread.ts) */
const PILE_GAP = 1.6;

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
    const [dx, dz] = spacing("tile");
    // the tiles wait in a stack behind the strip, its front row PILE_GAP behind the strip's back edge and the next rows further back; the strip is laid from the end of the stack,
    // its back rows first, so what is left stays in front, near the strip (laid from the front row, the back row was left 3 blocks behind the strip, 12 : 3, 24.12.2026)
    const frontZ = -(b - 1) / 2 - TILE_SIZE[2] / 2 - PILE_GAP - TILE_SIZE[2] / 2;
    const pile: Thing[] = Array.from({ length: a }, (_, i) => ({ id: `f${i}`, look: "tile", tone: "tile", at: [pileX + (i % PILE_ROW) * dx, y, frontZ - Math.floor(i / PILE_ROW) * dz], value: 1 }));
    // laid column by column: each column across the strip is b tiles, the length grows by one; the strip first, in the order it is laid, then what is left of the stack
    const laid = (columns: number): Thing[] => {
      const strip = Array.from({ length: Math.min(columns, q) * b }, (_, j): Thing => {
        const col = Math.floor(j / b);
        const [x, , z] = floorCell((j % b) * q + col, q, b, 0, 0);
        const at: Vec3 = [x, y, z];
        return { ...pile[a - 1 - j], tone: col % 2 === 0 ? "a" : "c", at, order: j % b, group: col, ...(j % b === b - 1 ? { num: col + 1 } : {}) };
      });
      return [...strip, ...pile.slice(0, a - strip.length)];
    };
    const steps: Step[] = [{ things: pile, say: { key: "divFloor.pile", params: { a, b } } }];
    steps.push({ things: laid(1), say: { key: "divFloor.first", params: { b } } });
    steps.push({ things: laid(q), say: { key: "divFloor.all" } });
    steps.push({ things: laid(q).map((t) => ({ ...t, answer: true as const })), say: { key: "divFloor.end", params: { q, a, b } } });
    return steps;
  },
};
