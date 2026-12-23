import type { Thing } from "@/world/example/scene";
import { floorCell } from "../layout";
import type { Way } from "../steps";

/** a box: 2 · 3 · 4 is a floor of 2 by 3, and four such layers one on another, the volume. for three factors up to six */
const MOST = 6;

export const way: Way = {
  id: "mulBox",
  op: "mul",
  rank: 7,
  fits: (ex) => ex.op === "mul" && ex.terms.length === 3 && ex.terms.every((t) => t <= MOST),
  steps(ex) {
    const [a, b, layers] = ex.terms;
    const layer = a * b;
    const c = layer * layers;
    const cubes: Thing[] = Array.from({ length: c }, (_, i) => {
      const k = Math.floor(i / layer);
      const [x, , z] = floorCell(i % layer, b, a, 0, 0);
      return { id: `b${i}`, look: "cube", tone: k % 2 === 0 ? "a" : "b", at: [x, 1 + k, z], ...((i + 1) % layer === 0 ? { num: i + 1 } : {}) };
    });
    const first = cubes.slice(0, layer).map((t, i) => ({ ...t, num: i + 1 }));
    return [
      { things: first, say: { key: "mulBox.layer", params: { a, b, n: layer } } },
      { things: cubes, say: { key: "mulBox.layers", params: { layers } } },
      { things: cubes.map((t) => ({ ...t, answer: true as const })), say: { key: "mulBox.end", params: { a, b, layers, c } } },
    ];
  },
};
