import type { Body } from "../../types";
import { EDGE, LEVELS, RIVER, RIVER_ZONE, SIDE_WET, type Level } from "./data";

/**
 * the ground of the hall as one skin (.local/tasks/hall-truth.md, rule 3: a thing does not go into a thing, and no two faces lie in one plane): the far bank, the bed of the river, the
 * near bank, the platform, the stair, the shoal and the steps out of the water are not boxes that stand in one another, each from under the river up. the hall is cut into cells along
 * every edge of every piece of its floor; a cell has one height (data.ts, `groundAt`), and what is drawn is the top of each cell and, between two cells of different heights, the one face
 * from the lower to the higher. so no face is drawn twice, none is hidden in the ground, and nothing is laid over a face to paint it: a face is of the stuff of the piece it belongs to.
 * nothing here draws (life.ts does); the bodies of the floor are here too, each piece a step the walk reads its floor from.
 */

type V = readonly [number, number, number];
type UV = readonly [number, number];
/** what a face of the ground is of: the trodden earth of a bank, the top of the platform, of a tread, of a step out of the water, the bed, the bark of the root, the side of a bank */
export type Stuff = "far" | "near" | "platform" | "tread" | "out" | "bed" | "bark" | "side.near" | "side.far";
export type GroundFace = { stuff: Stuff; at: readonly [V, V, V, V]; n: V; uv: readonly [UV, UV, UV, UV] };

/** the furrows of the bark run along a tile of this many blocks (sheets.ts, `BARK_BLOCKS`: the sheet is not asked for here, since this file only counts) */
const BARK_TILE = 4;
const FOOT = RIVER.bed - 1;
const FAR: Level = { name: "far", x0: EDGE.west, x1: EDGE.east, z0: EDGE.north, z1: RIVER_ZONE.z0, top: 0 };
const BED: Level = { name: "bed", x0: EDGE.west, x1: EDGE.east, z0: RIVER_ZONE.z0, z1: RIVER_ZONE.z1, top: RIVER.bed };

/** the piece of the floor a point is on: the highest over it, else the bed in the river, else the far bank */
function pieceAt(x: number, z: number): Level {
  let best: Level | null = null;
  for (const l of LEVELS) if (x > l.x0 && x < l.x1 && z > l.z0 && z < l.z1 && (!best || l.top > best.top)) best = l;
  return best ?? (z > RIVER_ZONE.z0 && z < RIVER_ZONE.z1 ? BED : FAR);
}

const topOf = (l: Level): Stuff => (l.name === "far" ? "far" : l.name === "bank" ? "near" : l.name === "platform" ? "platform" : l.name.startsWith("stair.") ? "tread" : l.name.startsWith("out.") ? "out" : "bed");
/** the root the platform and the stair are, and the steps out of the water, have bark on their sides: the axis its furrows run along, for a side that looks along `axis` */
function grainOf(l: Level, axis: 0 | 2): 0 | 1 | 2 | null {
  if (l.name === "platform") return 1;
  if (l.name.startsWith("stair.")) return axis === 2 ? 1 : 2;
  if (l.name.startsWith("out.")) return axis === 2 ? 0 : 1;
  return null;
}

/** four corners taken round the way that shows the face from the side its normal points to */
function face(stuff: Stuff, c: readonly [V, V, V, V], n: V, uvOf: (p: V) => UV): GroundFace {
  const [e, f] = [c[1].map((k, i) => k - c[0][i]), c[3].map((k, i) => k - c[0][i])];
  const facing = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
  const at: readonly [V, V, V, V] = facing >= 0 ? c : [c[0], c[3], c[2], c[1]];
  return { stuff, at, n, uv: [uvOf(at[0]), uvOf(at[1]), uvOf(at[2]), uvOf(at[3])] };
}

/** the sheet of bark on a side, by the place of the face in the hall (life.ts, `rootGeometry`: the same rule, so the bark of the stair is one with the bark of the roots) */
function barkOn(axis: 0 | 2, side: 1 | -1, grain: 0 | 1 | 2): (p: V) => UV {
  const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
  const [along, across] = v === grain ? [v, u] : [u, v];
  return (p) => [p[along] / BARK_TILE, (p[across] + axis * 1.3 + side * 0.4) / BARK_TILE];
}

function faces(): GroundFace[] {
  const cuts = (pick: (l: Level) => readonly [number, number], from: number, to: number, more: readonly number[] = []): number[] =>
    [...new Set([from, to, ...more, ...LEVELS.flatMap(pick)])].filter((k) => k >= from && k <= to).sort((a, b) => a - b);
  const xs = cuts((l) => [l.x0, l.x1], EDGE.west, EDGE.east);
  const zs = cuts((l) => [l.z0, l.z1], EDGE.north, EDGE.south, [RIVER_ZONE.z0, RIVER_ZONE.z1]);
  const piece = (i: number, j: number): Level => pieceAt((xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2);
  const wetLine = RIVER.top - SIDE_WET;
  const wide = EDGE.east - EDGE.west;
  const out: GroundFace[] = [];

  /** the face between a cell and the lower one beside it: along `axis` at `at`, from `a0` to `a1` across, looking the way of `side` */
  const between = (high: Level, low: Level, axis: 0 | 2, at: number, a0: number, a1: number, side: 1 | -1): void => {
    const n: V = axis === 0 ? [side, 0, 0] : [0, 0, side];
    const strip = (stuff: Stuff, y0: number, y1: number, uvOf: (p: V) => UV): void => {
      if (y1 - y0 < 1e-9) return;
      const p = (a: number, y: number): V => (axis === 0 ? [at, y, a] : [a, y, at]);
      out.push(face(stuff, [p(a0, y0), p(a1, y0), p(a1, y1), p(a0, y1)], n, uvOf));
    };
    const grain = grainOf(high, axis);
    if (grain !== null) {
      strip("bark", low.top, high.top, barkOn(axis, side, grain));
      return;
    }
    // a bank's side over the water has its own sheet, from a little under the water up; under that, and the sides of the shoal, are the bed
    const sheet: Stuff | null = axis === 2 && high.name === "bank" ? "side.near" : axis === 2 && high.name === "far" ? "side.far" : null;
    const dry = sheet ? Math.max(low.top, Math.min(high.top, wetLine)) : high.top;
    strip("bed", low.top, dry, () => [0, 0]);
    if (sheet) strip(sheet, dry, high.top, (p) => [sheet === "side.near" ? (EDGE.east - p[0]) / wide : (p[0] - EDGE.west) / wide, (p[1] - wetLine) / (high.top - wetLine)]);
  };

  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < zs.length - 1; j++) {
      const l = piece(i, j);
      const [x0, x1, z0, z1] = [xs[i], xs[i + 1], zs[j], zs[j + 1]];
      // (a sheet lies on the top of its piece as it lay on the top of a box: from west to east, its first row at the north edge)
      out.push(face(topOf(l), [[x0, l.top, z0], [x1, l.top, z0], [x1, l.top, z1], [x0, l.top, z1]], [0, 1, 0], (p) => [(p[0] - l.x0) / (l.x1 - l.x0), (l.z1 - p[2]) / (l.z1 - l.z0)]));
      if (i + 1 < xs.length - 1) {
        const r = piece(i + 1, j);
        if (r.top < l.top) between(l, r, 0, x1, z0, z1, 1);
        if (r.top > l.top) between(r, l, 0, x1, z0, z1, -1);
      }
      if (j + 1 < zs.length - 1) {
        const s = piece(i, j + 1);
        if (s.top < l.top) between(l, s, 2, z1, x0, x1, 1);
        if (s.top > l.top) between(s, l, 2, z1, x0, x1, -1);
      }
    }
  }
  return out;
}

export const GROUND_FACES: readonly GroundFace[] = faces();

/** the floor as what the walk reads: the far bank and every piece that is higher or lower, each a step whose top is the floor over it */
export function groundBodies(): Body[] {
  return [FAR, ...LEVELS].map((l): Body => ({ shape: "box", min: [l.x0, FOOT, l.z0], max: [l.x1, l.top, l.z1], step: true }));
}
