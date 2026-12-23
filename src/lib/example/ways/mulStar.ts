import { FIRST, type Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { asAnswer, cube } from "../layout";
import type { Way } from "../steps";

/**
 * a star: 5 · 4 is five rays of four cubes from one middle, which is not counted. for three to eight rays of up to four: a star of longer rays stood higher than ten blocks, and its
 * top ray went under the line over the picture (the owner, 23.12.2026)
 */
const RAYS = [3, 8] as const;
const LONGEST = 4;
const GAP = 1.06;

export const way: Way = {
  id: "mulStar",
  op: "mul",
  rank: 4,
  fits: (ex) => ex.op === "mul" && ex.terms.length === 2 && ex.terms[0] >= RAYS[0] && ex.terms[0] <= RAYS[1] && ex.terms[1] <= LONGEST,
  steps(ex) {
    const [a, b] = ex.terms;
    const c = a * b;
    // the ray that points down ends on the ground
    const middle: Vec3 = [0, FIRST + b * GAP, 0];
    const centre = cube("mid", "centre", middle, { value: 0 });
    const ray = (k: number): Thing[] => {
      const angle = Math.PI / 2 + (2 * Math.PI * k) / a;
      return Array.from({ length: b }, (_, i) =>
        cube(`r${k}_${i}`, k % 2 === 0 ? "a" : "b", [middle[0] + Math.cos(angle) * (i + 1) * GAP, middle[1] + Math.sin(angle) * (i + 1) * GAP, 0], { spin: angle, ...(i === b - 1 ? { num: (k + 1) * b } : {}) }),
      );
    };
    const first = ray(0).map((t, i) => ({ ...t, num: i + 1 }));
    const all = Array.from({ length: a }, (_, k) => ray(k)).flat();
    return [
      { things: [centre, ...first], say: { key: "mulStar.ray", params: { b } } },
      { things: [centre, ...all], say: { key: "mulStar.rays", params: { a, b } } },
      { things: [centre, ...asAnswer(all)], say: { key: "mulStar.end", params: { a, b, c } } },
    ];
  },
};
