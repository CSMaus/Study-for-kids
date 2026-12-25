import { sizeOf, type Thing } from "@/world/example/scene";

/**
 * how far apart the things of one step stand (the owner, 24.12.2026: "связанные кучки стоят рядом, зазор не больше 2 блоков", 33 − 29, 100 − 1, 15 − 7, 99 : 9 stood scattered over
 * the sand): each thing as its footprint on the ground, and the widest gap a child's eye has to jump to go from any thing to any other, the longest link of the shortest tree that
 * joins them all. a wall, a column, a crate full of food is one heap (its gaps are 0); two heaps 2 blocks apart are joined by a link of 2
 */
export const MOST_GAP = 2;

type Foot = { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number };

/** the footprint of a thing as it stands, turned about the vertical and about the axis toward the viewer */
function footOf(thing: Thing): Foot {
  const [w, h, d] = sizeOf(thing);
  const spin = thing.spin ?? 0;
  const wide = w * Math.abs(Math.cos(spin)) + h * Math.abs(Math.sin(spin));
  const turn = thing.turn ?? 0;
  const c = Math.abs(Math.cos(turn));
  const s = Math.abs(Math.sin(turn));
  const hx = (wide * c + d * s) / 2;
  const hz = (wide * s + d * c) / 2;
  return { x0: thing.at[0] - hx, x1: thing.at[0] + hx, z0: thing.at[2] - hz, z1: thing.at[2] + hz };
}

/** the empty ground between two footprints, straight across (0 when they touch or overlap) */
const between = (a: Foot, b: Foot): number => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.z0 - b.z1, b.z0 - a.z1));

/** the widest gap between the things of a step: the longest link of the shortest tree joining their footprints (Prim), in blocks; 0 for one thing or none */
export function widestGap(things: readonly Thing[]): number {
  const feet = things.map(footOf);
  const n = feet.length;
  if (n < 2) return 0;
  const near = feet.map((f) => between(feet[0], f));
  const joined = new Array<boolean>(n).fill(false);
  joined[0] = true;
  let most = 0;
  for (let k = 1; k < n; k++) {
    let pick = -1;
    for (let i = 0; i < n; i++) if (!joined[i] && (pick < 0 || near[i] < near[pick])) pick = i;
    most = Math.max(most, near[pick]);
    joined[pick] = true;
    for (let i = 0; i < n; i++) if (!joined[i]) near[i] = Math.min(near[i], between(feet[pick], feet[i]));
  }
  return most;
}
