import type { Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { asAnswer, standing, thing } from "../layout";
import type { Step, Way } from "../steps";

/**
 * 7 + 7 + 7 + 7: a fence round a square bed of 7 by 7, walked round by its edge; 3 + 5 + 3 + 5 round a bed of 3 by 5. a bridge from adding the same number to multiplying, and
 * to the way round a shape. for four terms, the first the same as the third and the second as the fourth
 */
const MOST = 10;
const BED_HIGH = 0.1;
const PANEL: Vec3 = [0.86, 0.7, 0.14];
const TONES = ["a", "b", "a", "b"] as const;

/** the places of the fence along the four sides of a bed w across and d deep, each side in the order it is walked: north to the east, east to the south, south back west, west back north */
function sides(w: number, d: number): { at: Vec3; turn: number }[][] {
  const y = standing("tile") + PANEL[1] / 2;
  const x0 = -w / 2;
  const z0 = -d / 2;
  const quarter = Math.PI / 2;
  return [
    Array.from({ length: w }, (_, i) => ({ at: [x0 + 0.5 + i, y, z0] as Vec3, turn: 0 })),
    Array.from({ length: d }, (_, i) => ({ at: [x0 + w, y, z0 + 0.5 + i] as Vec3, turn: quarter })),
    Array.from({ length: w }, (_, i) => ({ at: [x0 + w - 0.5 - i, y, z0 + d] as Vec3, turn: 0 })),
    Array.from({ length: d }, (_, i) => ({ at: [x0, y, z0 + d - 0.5 - i] as Vec3, turn: quarter })),
  ];
}

export const way: Way = {
  id: "addContour",
  op: "add",
  rank: 7,
  fits: (ex) => ex.op === "add" && ex.terms.length === 4 && ex.terms[0] === ex.terms[2] && ex.terms[1] === ex.terms[3] && ex.terms.every((t) => t <= MOST),
  steps(ex) {
    const [w, d] = ex.terms;
    const bed = thing("bed", "plank", "earth", [0, 0.5 + BED_HIGH / 2, 0], { size: [w, BED_HIGH, d] });
    const steps: Step[] = [{ things: [bed], say: { key: "addContour.bed", params: { w, d } } }];
    let fence: Thing[] = [];
    let total = 0;
    sides(w, d).forEach((side, s) => {
      fence = [
        ...fence,
        ...side.map(({ at, turn }, i) => {
          total += 1;
          return thing(`f${s}_${i}`, "plank", TONES[s], at, { size: PANEL, turn, value: 1, ...(i === side.length - 1 ? { num: total } : {}) });
        }),
      ];
      steps.push({ things: [bed, ...fence], say: { key: "addContour.side", params: { n: ex.terms[s], total } } });
    });
    steps.push({ things: [bed, ...asAnswer(fence)], say: { key: "addContour.end", params: { c: total, w, d } } });
    return steps;
  },
};
