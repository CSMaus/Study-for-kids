import type { Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { landing, numberLine, onTile, thing } from "../layout";
import type { Step, Way } from "../steps";

/** a number line: 15 − 7, the rabbit hops back 5 to ten, then 2 more, to 8. up to twenty */
const MOST = 20;
const TEN = 10;

const range = (from: number, to: number, by: number): number[] => {
  const out: number[] = [];
  for (let k = from; by > 0 ? k <= to : k >= to; k += by) out.push(k);
  return out;
};

export const way: Way = {
  id: "subJumpBack",
  op: "sub",
  rank: 4,
  fits: (ex) => ex.op === "sub" && ex.terms[0] <= MOST,
  steps(ex) {
    const [a, b] = ex.terms;
    const c = a - b;
    const to = Math.max(TEN, a);
    const x0 = -to / 2;
    const tiles = numberLine("n", 0, to, x0, 0);
    const hero = (k: number, via: readonly number[] = []): Thing => thing("hero", "bunny", "a", onTile(k, 0, x0, 0), { turn: -Math.PI / 2, value: 0, ...(via.length ? { via: via.map((v): Vec3 => onTile(v, 0, x0, 0)) } : {}) });
    // ice and fire (the owner, 23.12.2026): the number jumped from is ice, the tiles jumped back over are fire
    const lit = (list: readonly number[]) => (t: Thing): Thing => (list.includes(t.num ?? -1) ? { ...t, tone: "fire" } : t);
    const start = tiles.map((t) => (t.num === a ? { ...t, tone: "ice" as const } : t));
    const steps: Step[] = [{ things: [...start, hero(a)], say: { key: "subJumpBack.start", params: { a } } }];
    let shown = start;
    if (a > TEN && c < TEN) {
      const first = range(a - 1, TEN, -1);
      shown = shown.map(lit(first));
      steps.push({ things: [...shown, hero(TEN, first.slice(0, -1))], say: { key: "subJumpBack.toTen", params: { x: a - TEN } } });
      const second = range(TEN - 1, c, -1);
      shown = shown.map(lit(second));
      steps.push({ things: [...shown, hero(c, second.slice(0, -1))], say: { key: "subJumpBack.more", params: { y: TEN - c } } });
    } else {
      const hops = range(a - 1, c, -1);
      shown = shown.map(lit(hops));
      steps.push({ things: [...shown, hero(c, hops.slice(0, -1))], say: { key: "subJumpBack.back", params: { b } } });
    }
    steps.push({ things: [...landing(shown, c), hero(c)], say: { key: "subJumpBack.end", params: { c } } });
    return steps;
  },
};
