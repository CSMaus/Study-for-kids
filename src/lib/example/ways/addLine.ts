import type { Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { answerOf } from "../example";
import { landing, numberLine, onTile, thing } from "../layout";
import type { Step, Way } from "../steps";

/**
 * a path of tiles with their numbers, and a rabbit that hops along it: first the first number, then the second. to twenty it starts at 0 and hops one by one; with two figures it
 * starts at the first number and goes by tens first, then by ones
 */
const SMALL = 20;
const BIG = 100;
/** the longest path of two figures, in tiles */
const LONGEST = 30;
const SHORTEST = 10;

const range = (from: number, to: number): number[] => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);

export const way: Way = {
  id: "addLine",
  op: "add",
  rank: 2,
  fits: (ex) => ex.op === "add" && ex.terms.length === 2 && (answerOf(ex).value <= SMALL || (answerOf(ex).value <= BIG && ex.terms[1] <= LONGEST)),
  steps(ex) {
    const [a, b] = ex.terms;
    const c = a + b;
    const small = c <= SMALL;
    const from = small ? 0 : a;
    const to = small ? Math.max(SHORTEST, c) : c;
    const x0 = -(to - from) / 2;
    const tiles = numberLine("n", from, to, x0, 0);
    const hero = (k: number, via: readonly number[] = []): Thing => thing("hero", "bunny", "a", onTile(k, from, x0, 0), { turn: Math.PI / 2, value: 0, ...(via.length ? { via: via.map((v): Vec3 => onTile(v, from, x0, 0)) } : {}) });
    const lit = (list: readonly number[], tone: Thing["tone"]) => (t: Thing): Thing => (list.includes(t.num ?? -1) ? { ...t, tone } : t);
    const steps: Step[] = [];
    if (small) {
      const firstHops = range(1, a);
      const secondHops = range(a + 1, c);
      const afterA = tiles.map(lit(firstHops, "a"));
      const afterB = afterA.map(lit(secondHops, "b"));
      steps.push({ things: [...tiles, hero(0)], say: { key: "addLine.start" } });
      steps.push({ things: [...afterA, hero(a, range(1, a - 1))], say: { key: "addLine.first", params: { a } } });
      steps.push({ things: [...afterB, hero(c, range(a + 1, c - 1))], say: { key: "addLine.second", params: { b } } });
      steps.push({ things: [...landing(afterB, c), hero(c)], say: { key: "addLine.end", params: { c } } });
      return steps;
    }
    // two figures: from the first number by tens, then by ones
    const tens = Math.floor(b / 10);
    const ones = b % 10;
    const tenStops = range(1, tens).map((k) => a + k * 10);
    const afterTens = tiles.map(lit(tenStops, "ten"));
    const oneStops = range(a + tens * 10 + 1, c);
    const afterOnes = afterTens.map(lit(oneStops, "b"));
    steps.push({ things: [...tiles.map((t) => (t.num === a ? { ...t, tone: "a" as const } : t)), hero(a)], say: { key: "addLine.from", params: { a } } });
    let at = a;
    if (tens > 0) {
      at = a + tens * 10;
      steps.push({ things: [...afterTens, hero(at, tenStops.slice(0, -1))], say: { key: "addLine.tens", params: { tens } } });
    }
    if (ones > 0) steps.push({ things: [...afterOnes, hero(c, range(at + 1, c - 1))], say: { key: "addLine.ones", params: { ones } } });
    steps.push({ things: [...landing(afterOnes, c), hero(c)], say: { key: "addLine.end", params: { c } } });
    return steps;
  },
};
