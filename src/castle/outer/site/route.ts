import { PATH, type Vec2 } from "./data";

/**
 * the path from the village to the bridge: a gentle curve through the points of data.ts, and the whole blocks of the world that its tiles lie on. the curve is
 * Catmull-Rom's, so it goes through every point and bends without a corner; the tiles are the cells whose middle is within half the width of it. nothing here draws.
 */

export type Cell = readonly [number, number];
export type Box = { x0: number; x1: number; z0: number; z1: number };

const TENSION = 0.5;

/** the point of the curve at `u` from 0 to the number of its segments */
function curve(u: number): Vec2 {
  const p = PATH.points;
  const last = p.length - 1;
  const i = Math.min(last - 1, Math.max(0, Math.floor(u)));
  const t = u - i;
  const at = (k: number) => p[Math.min(last, Math.max(0, k))];
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const one = (k: 0 | 1): number => {
    const m1 = TENSION * (c[k] - a[k]);
    const m2 = TENSION * (d[k] - b[k]);
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m2;
  };
  return [one(0), one(1)];
}

let walked: Vec2[] | null = null;
let run: number[] | null = null;
let tiles: Cell[] | null = null;

/** the points the curve is walked in, from the village to the bridge (made once) */
export function pathPoints(): Vec2[] {
  if (walked) return walked;
  const segments = PATH.points.length - 1;
  walked = Array.from({ length: PATH.steps + 1 }, (_, k) => curve((k / PATH.steps) * segments));
  return walked;
}

/** the length of the curve up to each of its points */
function lengths(): number[] {
  if (run) return run;
  const points = pathPoints();
  const out = [0];
  for (let k = 1; k < points.length; k++) out.push(out[k - 1] + Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]));
  run = out;
  return out;
}

/** the whole length of the curve */
export function pathLength(): number {
  return lengths().at(-1) ?? 0;
}

/** the point of the curve a fraction of its length along, and the unit vector it goes in there (from the village to the bridge) */
export function pathAt(fraction: number): { at: Vec2; along: Vec2; normal: Vec2 } {
  const points = pathPoints();
  const total = lengths();
  const want = Math.min(1, Math.max(0, fraction)) * (total.at(-1) ?? 0);
  let k = 1;
  while (k < total.length - 1 && total[k] < want) k++;
  const span = total[k] - total[k - 1] || 1;
  const f = (want - total[k - 1]) / span;
  const [a, b] = [points[k - 1], points[k]];
  const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const along: Vec2 = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  return { at: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], along, normal: [-along[1], along[0]] };
}

/** the whole blocks the tiles lie on: every cell whose middle is within half the width of the curve, from the edge of the village to the foot of the bridge */
export function pathCells(): Cell[] {
  if (tiles) return tiles;
  const points = pathPoints();
  const half = PATH.width / 2;
  const first = Math.round(points[0][1]);
  const last = Math.round((points.at(-1) as Vec2)[1]);
  const found = new Map<string, Cell>();
  for (const [px, pz] of points) {
    for (let x = Math.floor(px - half); x <= Math.ceil(px + half); x++) {
      for (let z = Math.floor(pz - half); z <= Math.ceil(pz + half); z++) {
        if (z > first - 1 || z < last) continue;
        if (points.some((q) => Math.hypot(q[0] - x, q[1] - z) <= half)) found.set(`${x},${z}`, [x, z]);
      }
    }
  }
  tiles = [...found.values()].sort((p, q) => q[1] - p[1] || p[0] - q[0]);
  return tiles;
}

/** the gap between two boxes on the ground: 0 when they touch or cross */
export function gapBetween(a: Box, b: Box): number {
  const dx = Math.max(0, a.x0 - b.x1, b.x0 - a.x1);
  const dz = Math.max(0, a.z0 - b.z1, b.z0 - a.z1);
  return Math.hypot(dx, dz);
}

const HALF = 0.5;
/** the gap from a box to the nearest tile of the path */
export function gapToPath(box: Box, cells: readonly Cell[]): number {
  let least = Infinity;
  for (const [x, z] of cells) least = Math.min(least, gapBetween(box, { x0: x - HALF, x1: x + HALF, z0: z - HALF, z1: z + HALF }));
  return least;
}
