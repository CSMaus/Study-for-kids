import type { Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { asAnswer, cube } from "../layout";
import type { Way } from "../steps";

/**
 * a sum of numbers that come one after another, 1 + 2 + 3 + 4 or 7 + 8: a staircase of columns. a second staircase, a ghost, turned over and put on it, makes a rectangle, so the
 * staircase is half of it: 1 + 2 + 3 + 4 is half of 4 × 5. a rectangle higher than ten lies on its side, its columns as rows going up, so nothing stands higher than ten
 */
const TALLEST = 10;
const TONES = ["a", "b", "c", "a"] as const;

export const way: Way = {
  id: "addStairs",
  op: "add",
  rank: 5,
  fits: (ex) => ex.op === "add" && ex.terms.every((t, i) => i === 0 || t === ex.terms[i - 1] + 1) && ex.terms[ex.terms.length - 1] <= TALLEST,
  steps(ex) {
    const n = ex.terms.length;
    const height = ex.terms[0] + ex.terms[n - 1];
    const lying = height > TALLEST;
    // column i, cube k: standing, from the ground up; lying, row i from the left
    const cell = (i: number, k: number): Vec3 => (lying ? [-(height - 1) / 2 + k, 1 + i, 0] : [-(n - 1) / 2 + i, 1 + k, 0]);
    let total = 0;
    const stairs: Thing[] = ex.terms.flatMap((h, i) => {
      const before = total;
      total += h;
      // every cube has its number, counted on column after column: the top of each column says how many so far
      return Array.from({ length: h }, (_, k) => cube(`s${i}_${k}`, TONES[i], cell(i, k), { num: before + k + 1 }));
    });
    const twin: Thing[] = ex.terms.flatMap((h, i) => {
      const over = ex.terms[n - 1 - i];
      return Array.from({ length: over }, (_, k) => ({ ...cube(`g${i}_${k}`, "ghost", cell(i, h + k), { order: i * TALLEST + k }), look: "ghost" as const, value: 0 }));
    });
    return [
      { things: stairs, say: { key: "addStairs.build", params: { c: total } } },
      { things: [...stairs, ...twin], say: { key: "addStairs.twin", params: { n, h: height } } },
      { things: [...asAnswer(stairs), ...twin], say: { key: "addStairs.end", params: { c: total, n, h: height } } },
    ];
  },
};
