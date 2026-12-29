import { makeRng } from "@/world/rng";
import { EDGE, PILLAR, RIVER_ZONE } from "./data";
import { SOFT_UNIT } from "./softHall";
import { ARCH, LEDGE } from "./things";
import { ROOT_FEET } from "./tubes";

/**
 * the moss at the foot of the walls of the far bank: low cushions, each a quarter of a flat ball that lies on the floor against its wall (it has no under side and no back, and
 * goes into neither). a cushion is 0.15 to 0.3 of a block high: lower than what has a body (the rule of the hall: a thing under 0.3 has none), so one walks over it. none stands
 * where a root has its foot, where the ledge or the arch is, and no two go into one another
 */

export type MossWall = "n" | "w" | "e";
/** a cushion: its wall, the middle of it along the wall, half its length, how far out of the wall it comes, how high it is, and the turn of its lobes */
export type Hummock = { wall: MossWall; along: number; half: number; out: number; high: number; turn: number };

/** the sizes of a cushion (least and most), the gap to the next, how often a longer gap comes and how long it is, how far a cushion keeps from what stands at the wall */
const SIZE = { half: [0.55, 1.3], out: [0.4, 0.75], high: [0.17, 0.3], gap: [0.02, 0.12], bare: 0.14, bareLong: [0.6, 1.6], clear: 0.12, near: 0.9 } as const;
/** how round a cushion is drawn: steps along it and up it; its three lobes swell it by this share */
const ROUND = { along: 10, up: 4, lobes: 3, swell: 0.14 } as const;
const SEED = 5309;

type Span = readonly [number, number];
/** what stands at a wall, as lengths of the wall */
function taken(wall: MossWall): Span[] {
  const feet = ROOT_FEET.flatMap((f): Span[] => {
    if (wall === "n") return f.z0 < EDGE.north + SIZE.near ? [[f.x0, f.x1]] : [];
    if (wall === "w") return f.x0 < EDGE.west + SIZE.near ? [[f.z0, f.z1]] : [];
    return f.x1 > EDGE.east - SIZE.near ? [[f.z0, f.z1]] : [];
  });
  const things: Span[] = wall === "n" ? [[LEDGE.x0 - SIZE.near, LEDGE.x1 + SIZE.near], [ARCH.x0 - SIZE.near, ARCH.x1 + SIZE.near]] : [];
  return [...feet, ...things];
}

function grown(): Hummock[] {
  const rng = makeRng(SEED);
  const between = ([low, high]: Span): number => low + rng() * (high - low);
  const out: Hummock[] = [];
  const walls: readonly (readonly [MossWall, number, number])[] = [
    ["n", EDGE.west + PILLAR.foot, EDGE.east - PILLAR.foot],
    ["w", EDGE.north + PILLAR.foot, RIVER_ZONE.z0 - SIZE.clear],
    ["e", EDGE.north + PILLAR.foot, RIVER_ZONE.z0 - SIZE.clear],
  ];
  for (const [wall, from, to] of walls) {
    const spans = taken(wall);
    let at = from + SIZE.clear;
    while (at < to) {
      const half = between(SIZE.half);
      const end = at + half * 2;
      const hit = spans.find(([a, b]) => at < b + SIZE.clear && end > a - SIZE.clear);
      if (hit) {
        at = hit[1] + SIZE.clear;
        continue;
      }
      if (end > to) break;
      out.push({ wall, along: at + half, half, out: between(SIZE.out), high: between(SIZE.high), turn: rng() * Math.PI * 2 });
      at = end + (rng() < SIZE.bare ? between(SIZE.bareLong) : between(SIZE.gap));
    }
  }
  return out;
}

export const HUMMOCKS: readonly Hummock[] = grown();

/** a point of a cushion in the hall: so far along its wall, so high, so far out of the wall */
const place = (wall: MossWall, along: number, up: number, out: number): [number, number, number] =>
  wall === "n" ? [along, up, EDGE.north + out] : wall === "w" ? [EDGE.west + out, up, along] : [EDGE.east - out, up, along];
/** the same for a way (no place): along the wall, up, out of it */
const way = (wall: MossWall, along: number, up: number, out: number): [number, number, number] => (wall === "n" ? [along, up, out] : wall === "w" ? [out, up, along] : [-out, up, along]);

/** the cushions as one shape: the sheet of moss lies on each by its place along the wall and by the way over its back */
export function mossSkin(): { position: number[]; normal: number[]; uv: number[]; index: number[] } {
  const [position, normal, uv, index]: number[][] = [[], [], [], []];
  for (const h of HUMMOCKS) {
    const first = position.length / 3;
    for (let i = 0; i <= ROUND.along; i++) {
      const round = (i / ROUND.along) * Math.PI;
      const swell = 1 + ROUND.swell * Math.sin(round * ROUND.lobes + h.turn);
      for (let j = 0; j <= ROUND.up; j++) {
        const down = ((j / ROUND.up) * Math.PI) / 2;
        // (a point of a ball: along the wall, up, out of the wall; the top of the cushion is at the wall)
        const [sa, su, so] = [Math.cos(round) * Math.sin(down), Math.cos(down), Math.sin(round) * Math.sin(down)];
        position.push(...place(h.wall, h.along + sa * h.half, su * h.high, so * h.out * swell));
        const n = way(h.wall, sa / h.half, su / h.high, so / h.out);
        const long = Math.hypot(...n);
        normal.push(n[0] / long, n[1] / long, n[2] / long);
        uv.push((h.along + sa * h.half) / SOFT_UNIT, (down * Math.max(h.high, h.out) + h.turn) / SOFT_UNIT);
      }
    }
    const corner = (i: number, j: number): number => first + i * (ROUND.up + 1) + j;
    for (let i = 0; i < ROUND.along; i++) {
      for (let j = 0; j < ROUND.up; j++) {
        for (const [a, b, c] of [[corner(i, j), corner(i + 1, j), corner(i + 1, j + 1)], [corner(i, j), corner(i + 1, j + 1), corner(i, j + 1)]]) {
          // (a piece looks out of the cushion: it is turned over when it does not)
          const p = (k: number, d: number): number => position[k * 3 + d];
          const [ux, uy, uz, vx, vy, vz] = [p(b, 0) - p(a, 0), p(b, 1) - p(a, 1), p(b, 2) - p(a, 2), p(c, 0) - p(a, 0), p(c, 1) - p(a, 1), p(c, 2) - p(a, 2)];
          const faces = (uy * vz - uz * vy) * normal[c * 3] + (uz * vx - ux * vz) * normal[c * 3 + 1] + (ux * vy - uy * vx) * normal[c * 3 + 2];
          index.push(a, faces < 0 ? c : b, faces < 0 ? b : c);
        }
      }
    }
  }
  return { position, normal, uv, index };
}
