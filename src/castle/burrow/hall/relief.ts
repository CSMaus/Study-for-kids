import { lookMode } from "@/look/mode";
import { makeRng } from "@/world/rng";
import type { Body } from "../../types";
import { BANK, EDGE, HALL, PLATFORM_TOP, RIVER, RIVER_ZONE, SLIT, groundAt } from "./data";
import { groundBodies } from "./ground";
import { HUMMOCKS } from "./moss";
import { pillarBodies, rootUpBody } from "./roots";
import { ARCH, BOARDS, LEDGE, SMALL, bridgeBodies, farBodies } from "./things";
import { ROOT_SKIN, rootBodies } from "./tubes";
import { VEINS } from "./veins";

/**
 * the walls and the vault of the hall as a relief (.local/scene-quality.md, the first ban: a wall is no flat sheet with a picture). a wall is beds of earth that lie over one another,
 * each standing a little out of the wall or back into it, so the edge of a bed is a step; the edge wanders along the wall. the bed under the vault hangs over. in the beds are
 * niches and swells, each a flat place with a ragged rim. the vault is the same earth in domes between its roots. at the foot of a wall the earth has come down on the floor: a low
 * scree all along, and in a few places a heap with the scar it left in the wall over it.
 *
 * every place of the relief is one of a few levels, and the change from one to the next takes one cell of its net: so a stone of the wall (stones.ts) lies on a flat place and its
 * rim lies on the earth, and the two never go into one another. the wall is flat, as it was, round everything that stands against it (a root, a vein, a druse, the arch, the ledge,
 * the stair, the boards) and at its corners. as high as the hero comes it stands no more than `LIMIT.near` out of its wall (walk: `THIN` of hall/bodies.test.ts), so it needs no
 * body; higher it stands out more. where the light of the river lies on a wall or on the vault as a sheet (life.ts, `glintQuads`) the relief goes back only, so the sheet is before it.
 *
 * all of it is counted once, from one seed. the net of a wall is `STEP.along` by `STEP.up`; a weak device draws every second corner of it both ways.
 */

export type V = readonly [number, number, number];
export type Box = { min: V; max: V };
export type SideName = "n" | "s" | "w" | "e" | "v";
/**
 * a face of the hall: a point of it, the way along it, the way up it, the way out of it; how long and how high it is, where its up begins (`low`: for the stones, `foot`: where its
 * relief is drawn from), and how far along the way round the hall its beginning is (the sheet of the earth goes round the hall as one band)
 */
export type Side = { name: SideName; from: V; along: V; up: V; out: V; long: number; low: number; high: number; foot: number; round: number };
export const SIDES: readonly Side[] = [
  { name: "n", from: [EDGE.west, 0, EDGE.north], along: [1, 0, 0], up: [0, 1, 0], out: [0, 0, 1], long: HALL.w, low: RIVER.bed, high: HALL.vault, foot: 0, round: 0 },
  { name: "s", from: [EDGE.east, 0, EDGE.south], along: [-1, 0, 0], up: [0, 1, 0], out: [0, 0, -1], long: HALL.w, low: RIVER.bed, high: HALL.vault, foot: BANK.top, round: HALL.w + HALL.h },
  { name: "w", from: [EDGE.west, 0, EDGE.south], along: [0, 0, -1], up: [0, 1, 0], out: [1, 0, 0], long: HALL.h, low: RIVER.bed, high: HALL.vault, foot: RIVER.bed, round: HALL.w * 2 + HALL.h },
  { name: "e", from: [EDGE.east, 0, EDGE.north], along: [0, 0, 1], up: [0, 1, 0], out: [-1, 0, 0], long: HALL.h, low: RIVER.bed, high: HALL.vault, foot: RIVER.bed, round: HALL.w },
  { name: "v", from: [EDGE.west, HALL.vault, EDGE.north], along: [1, 0, 0], up: [0, 0, 1], out: [0, -1, 0], long: HALL.w, low: 0, high: HALL.h, foot: 0, round: 0 },
];
const add = (a: V, b: V, k: number): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const inHall = (s: Side, a: number, u: number, w: number): V => add(add(add(s.from, s.along, a), s.up, u), s.out, w);

/* ---------- the room things are in, in cells: what stands against a wall keeps the stones and the relief off ---------- */
const CELL = 0.5;
const HAIR = 1e-6;
const CORNERS = 3;
/** how far round a thing with no box of its own (a vein, a druse, a little mushroom) the room is taken, and how far a root keeps a stone off */
const ROUND = { vein: 0.4, druse: 0.7, small: 0.55, arch: 0.8, slit: 0.8, moss: 0.15, out: 1, boards: 2.6, root: 0.03 } as const;
const FROM: V = [EDGE.west - 1, RIVER.bed - 1, EDGE.north - 1];
const COUNT: V = [(HALL.w + 2) / CELL, (HALL.vault - RIVER.bed + 2) / CELL, (HALL.h + 2) / CELL];
const cellsOf = (box: Box): [number, number][] =>
  ([0, 1, 2] as const).map((k) => [Math.max(0, Math.floor((box.min[k] + HAIR - FROM[k]) / CELL)), Math.min(COUNT[k] - 1, Math.ceil((box.max[k] - HAIR - FROM[k]) / CELL) - 1)]);
const key = (i: number, j: number, k: number): number => i + COUNT[0] * (j + COUNT[1] * k);
/** goes over the cells of a box till `visit` says yes */
export function each(box: Box, visit: (cell: number) => boolean): boolean {
  const [x, y, z] = cellsOf(box);
  for (let k = z[0]; k <= z[1]; k++) for (let j = y[0]; j <= y[1]; j++) for (let i = x[0]; i <= x[1]; i++) if (visit(key(i, j, k))) return true;
  return false;
}
const boxOf = (b: Body): Box => (b.shape === "box" ? b : { min: [b.at[0] - b.radius, b.at[1], b.at[2] - b.radius], max: [b.at[0] + b.radius, b.at[1] + b.height, b.at[2] + b.radius] });
export const grown = (b: Box, by: number): Box => ({ min: [b.min[0] - by, b.min[1] - by, b.min[2] - by], max: [b.max[0] + by, b.max[1] + by, b.max[2] + by] });
/** the box round some points of a face of the hall */
export const boxAt = (s: Side, a: readonly [number, number], u: readonly [number, number], w: readonly [number, number]): Box => {
  const [p, q] = [inHall(s, a[0], u[0], w[0]), inHall(s, a[1], u[1], w[1])];
  return { min: [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.min(p[2], q[2])], max: [Math.max(p[0], q[0]), Math.max(p[1], q[1]), Math.max(p[2], q[2])] };
};

function cells(ground: boolean): Set<number> {
  const out = new Set<number>();
  const mark = (box: Box): void => void each(box, (cell) => (out.add(cell), false));
  // everything that stands: the great roots, the roots of the walls, the ledge, the chest, the lantern, the post; and, when asked, the ground, the stair and the platform
  for (const b of [...(ground ? groundBodies() : []), ...pillarBodies(), rootUpBody(), ...rootBodies(), ...farBodies(), ...bridgeBodies()]) mark(boxOf(b));
  // the roots of the walls and the vault, by every piece of their skin
  const [p, index] = [ROOT_SKIN.position, ROOT_SKIN.index];
  for (let n = 0; n < index.length; n += CORNERS) {
    const at = [index[n], index[n + 1], index[n + 2]].map((k): V => [p[k * CORNERS], p[k * CORNERS + 1], p[k * CORNERS + 2]]);
    mark(grown({ min: [Math.min(...at.map((q) => q[0])), Math.min(...at.map((q) => q[1])), Math.min(...at.map((q) => q[2]))], max: [Math.max(...at.map((q) => q[0])), Math.max(...at.map((q) => q[1])), Math.max(...at.map((q) => q[2]))] }, ROUND.root));
  }
  // (the veins have no south wall: the way along a wall of a vein is x on the north one and z on the two others)
  const wallOf = (wall: "n" | "w" | "e", along: number, high: number, round: number, off: number): Box =>
    wall === "n"
      ? { min: [along - round, high - round, EDGE.north], max: [along + round, high + round, EDGE.north + off] }
      : wall === "w"
        ? { min: [EDGE.west, high - round, along - round], max: [EDGE.west + off, high + round, along + round] }
        : { min: [EDGE.east - off, high - round, along - round], max: [EDGE.east, high + round, along + round] };
  for (const v of VEINS) {
    for (const link of [...v.links, ...v.offshoots]) {
      const steps = Math.ceil(Math.hypot(link.to[0] - link.from[0], link.to[1] - link.from[1]) / CELL) + 1;
      for (let k = 0; k <= steps; k++) mark(wallOf(v.wall, link.from[0] + ((link.to[0] - link.from[0]) * k) / steps, link.from[1] + ((link.to[1] - link.from[1]) * k) / steps, ROUND.vein, ROUND.out));
    }
    for (const [along, high] of v.druses) mark(wallOf(v.wall, along, high, ROUND.druse, ROUND.out));
  }
  for (const [wall, along, high] of SMALL) mark(wallOf(wall, along, high, ROUND.small, ROUND.out));
  for (const h of HUMMOCKS) {
    const [a0, a1, off] = [h.along - h.half - ROUND.moss, h.along + h.half + ROUND.moss, h.out + ROUND.moss];
    mark(h.wall === "n" ? { min: [a0, 0, EDGE.north], max: [a1, h.high + ROUND.moss, EDGE.north + off] } : h.wall === "w" ? { min: [EDGE.west, 0, a0], max: [EDGE.west + off, h.high + ROUND.moss, a1] } : { min: [EDGE.east - off, 0, a0], max: [EDGE.east, h.high + ROUND.moss, a1] });
  }
  mark({ min: [ARCH.x0 - ROUND.arch, 0, EDGE.north], max: [ARCH.x1 + ROUND.arch, ARCH.high + ROUND.arch, EDGE.north + ARCH.out + ROUND.arch] });
  mark({ min: [SLIT.x0 - ROUND.slit, HALL.vault - ROUND.out, SLIT.z0 - ROUND.slit], max: [SLIT.x1 + ROUND.slit, HALL.vault, SLIT.z1 + ROUND.slit] });
  // where the boards lie and lean, by the south wall
  for (const b of BOARDS) mark({ min: [b.at[0] - ROUND.boards, b.at[1] - ROUND.boards, b.at[2] - ROUND.boards], max: [b.at[0] + ROUND.boards, b.at[1] + ROUND.boards, b.at[2] + ROUND.boards] });
  return out;
}
const KEPT: { all?: Set<number>; things?: Set<number>; scree?: Record<string, Station[]>; fields?: Field[] } = {};
/** the cells something is in (`ground`: the ground, the stair and the platform are something too) */
export const taken = (ground: boolean): Set<number> => (ground ? (KEPT.all ??= cells(true)) : (KEPT.things ??= cells(false)));

/** how high over the floor by a wall the hero comes (a jump from what it stands on), and how high the chest on the ledge is */
export const REACH = { high: 3.4, out: 0.26, chest: 1, least: 0.07 } as const;
const BY = { gap: 0.03, floor: 0.45 } as const;
/** the floor by a length of a wall: the highest ground the hero stands on there (the ledge with its chest is a floor too) */
export function floorBy(s: Side, a0: number, a1: number): number {
  let top = -Infinity;
  for (const a of [a0, (a0 + a1) / 2, a1])
    for (const w of [BY.gap, BY.floor, 1]) {
      const p = inHall(s, a, 0, w);
      const [x, z] = [Math.max(EDGE.west, Math.min(EDGE.east, p[0])), Math.max(EDGE.north, Math.min(EDGE.south, p[2]))];
      const ledge = x > LEDGE.x0 - 1 && x < LEDGE.x1 + 1 && z < LEDGE.z1 + 1 ? LEDGE.top + REACH.chest : -Infinity;
      top = Math.max(top, groundAt(x, z), ledge);
    }
  return top;
}

/* ---------- the numbers of the relief ---------- */
const SEED = 5173;
/** the net: a cell of a wall along it and up it, a cell of the vault; how far a corner of the net is moved aside in its own plane, so the net is no ruled grid */
const STEP = { along: 0.5, up: 0.25, vault: 0.5 } as const;
const JITTER = { along: 0.12, up: 0.07 } as const;
/**
 * the beds of a wall: how thick one is (least and most), how thick the lowest, the two waves its upper edge wanders by (how high, how many to a block), the levels a bed may have
 * (out of the wall is over 0), the level and the thickness of the bed under the vault, how much warmer or colder and how much lighter or darker a bed is than the next
 */
const BANDS = { thick: [1.9, 3.3], first: [1.5, 2.5], waves: [[0.4, 0.33], [0.22, 0.87]], levels: [-0.3, -0.16, 0.1, 0.22], top: 0.55, crown: [1.5, 2.3], tint: 0.13, tone: [0.86, 1.14] } as const;
/** a niche and a swell: one to so many square blocks, its half length and half height (least and most), how far it moves the level, how ragged its rim is */
const NICHE = { area: 30, half: [0.9, 2.1], high: [0.5, 1.3], shift: -0.2, rag: 0.25 } as const;
const BULGE = { area: 42, half: [0.8, 1.7], high: [0.45, 1], shift: 0.14, rag: 0.25 } as const;
/** the scar a heap of the scree left in its wall: how high over the floor, its half length and half height, how far back */
const SCAR = { up: 2.3, half: 1.7, high: 1.1, shift: -0.25 } as const;
/** the domes of the vault: a knot of its field to so many blocks, the levels by how high the field is there (each: under this share, this level) */
const DOMES = { knot: 2.3, levels: [[0.3, -0.45], [0.46, -0.24], [0.6, 0], [0.78, 0.3], [1, 0.55]] } as const;
/**
 * the limits: the least and the most level as high as the hero comes and higher (`reach` over the floor by the wall); where the relief goes back only, it is moved back by `inward`:
 * within `corner` of a corner of the hall, within `rim` of the walls on the vault, within `glint` of the water on a wall and within `over` of the river on the vault
 */
const LIMIT = { near: [-0.3, 0.25], far: [-0.45, 0.6], reach: REACH.high + 0.25, inward: 0.22, corner: 1.1, rim: 1.5, glint: 7, over: 3.2 } as const;
/** a corner of the net is on the flat wall when something is within this of it: along the wall, up it, and out of it; and as high over the floor as `foot` */
const NEAR = { along: 0.62, up: 0.33, out: 0.7, off: 0.02, foot: 0.3, aside: 0.75, ways: [0.05, 0.5, 1] } as const;
/** the tone of a corner: darker in a pit (all of `pit` when the corners round it are `span` higher), darker back in the wall and lighter out of it (`deep` a block), darker under a step that hangs over it */
// (the new look: soft shade, no black holes in the clay)
const TONE = lookMode() === "new" ? { pit: 0.22, span: 0.12, deep: 0.35, under: 0.2, step: 0.05, least: 0.68 } : { pit: 0.55, span: 0.12, deep: 0.9, under: 0.32, step: 0.05, least: 0.36 };
/**
 * the scree at the foot of a wall: a station of it every `STEP.along`; how high it lies on the wall and how far out on the floor its toe is (least and most), its knee (as high as
 * the hero comes it is no further out than a hold: `knee` out at `kneeHigh` of its height and never over `kneeMost`); it is none within `corner` of a corner and grows over `grow`
 * stations from an end; a run of it is `run` stations at the least. a heap: how many a wall has, its half length, how much higher and wider it is
 */
const SCREE = { high: [0.3, 0.7], wide: [0.45, 0.88], knee: 0.26, kneeHigh: 0.42, kneeMost: 0.27, corner: 1.5, grow: 1, run: 2, ways: [0.05, 0.7, 1.4], aside: 0.49, beside: 0.3, room: [0.7, 0.98], narrow: [0.4, 0.48], toe: 0.1, tones: [0.78, 1.04, 0.9] } as const;
const HEAP = { count: { n: 2, s: 1, w: 1, e: 1, v: 0 }, half: 1.9, high: 0.75, wide: 0.1, within: 3 } as const;

/** a soft field of numbers from 0 to 1 over a plane, from knots a unit apart */
function field(rng: () => number, nx: number, ny: number): (x: number, y: number) => number {
  const knots = Array.from({ length: (nx + 1) * (ny + 1) }, () => rng());
  const knot = (i: number, j: number): number => knots[Math.max(0, Math.min(ny, j)) * (nx + 1) + Math.max(0, Math.min(nx, i))];
  const ease = (t: number): number => t * t * (CORNERS - 2 * t);
  return (x, y) => {
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [a, b] = [ease(x - i), ease(y - j)];
    return (knot(i, j) * (1 - a) + knot(i + 1, j) * a) * (1 - b) + (knot(i, j + 1) * (1 - a) + knot(i + 1, j + 1) * a) * b;
  };
}

/* ---------- the scree ---------- */
type Station = { run: number; floor: number; high: number; wide: number; toe: number };
const FLOORS: readonly number[] = [0, BANK.top, PLATFORM_TOP];

function screed(): Record<string, Station[]> {
  const out: Record<string, Station[]> = {};
  const things = taken(false);
  SIDES.forEach((s, n) => {
    if (s.name === "v") return;
    const rng = makeRng(SEED + n * 31 + 7);
    const count = Math.round(s.long / STEP.along);
    const soft = field(rng, Math.ceil(s.long / 2) + 1, 1);
    const narrow: boolean[] = [];
    // where a station may be: one floor under all of it, a floor one walks on, nothing standing there
    const free =Array.from({ length: count + 1 }, (_, k) => {
      const a = k * STEP.along;
      if (a < SCREE.corner || a > s.long - SCREE.corner) return null;
      const floors = [a - SCREE.aside, a, a + SCREE.aside].flatMap((at) => SCREE.ways.map((w) => inHall(s, at, 0, w))).map((p) => groundAt(p[0], p[2]));
      if (!FLOORS.includes(floors[0]) || floors.some((f) => f !== floors[0])) return null;
      // (where something stands a little off the wall the scree is narrow, and lies between it and the wall)
      const held = (out: number): boolean => each(boxAt(s, [a - SCREE.beside, a + SCREE.beside], [floors[0] + NEAR.off, floors[0] + SCREE.room[0]], [NEAR.off, out]), (cell) => things.has(cell));
      if (held(SCREE.narrow[1])) return null;
      narrow[k] = held(SCREE.room[1]);
      return floors[0];
    });
    const stations: Station[] = free.map((f) => ({ run: -1, floor: f ?? 0, high: 0, wide: 0, toe: 0 }));
    // the runs of it: each with its own number, long enough, all of one floor
    const runs: [number, number][] = [];
    for (let k = 0; k <= count; k++) {
      if (free[k] === null) continue;
      let end = k;
      while (end + 1 <= count && free[end + 1] === free[k]) end++;
      if (end - k >= SCREE.run) runs.push([k, end]);
      k = end;
    }
    // the heaps: in the longest runs, well within them
    const heaps: number[] = [];
    for (const [from, to] of [...runs].sort((a, b) => b[1] - b[0] - (a[1] - a[0])).slice(0, HEAP.count[s.name])) {
      if (to - from < HEAP.within * 2) continue;
      heaps.push((from + HEAP.within + rng() * (to - from - HEAP.within * 2)) * STEP.along);
    }
    runs.forEach(([from, to], run) => {
      for (let k = from; k <= to; k++) {
        const a = k * STEP.along;
        const share = Math.min(1, Math.min(k - from, to - k) / SCREE.grow);
        const heap = heaps.reduce((most, c) => Math.max(most, 1 - ((a - c) / HEAP.half) ** 2), 0);
        const [h, w] = [soft(a / 2, 0), soft(a / 2 + 0.5, 1)];
        stations[k] = {
          run,
          floor: stations[k].floor,
          high: share * (SCREE.high[0] + (SCREE.high[1] - SCREE.high[0]) * h + HEAP.high * heap),
          wide: Math.min(narrow[k] || narrow[k - 1] || narrow[k + 1] ? SCREE.narrow[0] : Infinity, share * (SCREE.wide[0] + (SCREE.wide[1] - SCREE.wide[0]) * w + HEAP.wide * heap)),
          toe: (rng() * 2 - 1) * SCREE.toe * share,
        };
      }
    });
    out[s.name] = stations;
    out[`${s.name}.heaps`] = heaps.map((a) => ({ run: 0, floor: groundAt(inHall(s, a, 0, SCREE.ways[1])[0], inHall(s, a, 0, SCREE.ways[1])[2]), high: a, wide: 0, toe: 0 }));
  });
  return out;
}
const scree = (): Record<string, Station[]> => (KEPT.scree ??= screed());
/** how high the scree lies on a wall over the floor along a length of it */
export function screeHigh(side: SideName, a0: number, a1: number): number {
  const stations = scree()[side] ?? [];
  let most = 0;
  for (let k = Math.max(0, Math.floor(a0 / STEP.along)); k <= Math.min(stations.length - 1, Math.ceil(a1 / STEP.along)); k++) most = Math.max(most, stations[k].high);
  return most;
}

/* ---------- the levels ---------- */
type Band = { from: number; level: number; tint: V; waves: readonly (readonly [number, number, number])[] };
type Spot = { a: number; u: number; half: number; high: number; shift: number; rag: number; turn: number };
/** a face counted: its net (`na` by `nu` cells), the level of every corner, where the corner is on the face (moved aside a little), its tone */
type Field = { side: Side; na: number; nu: number; da: number; du: number; d: Float32Array; at: Float32Array; tone: Float32Array };

const edgeOf = (b: Band, a: number): number => b.waves.reduce((sum, [high, many, turn]) => sum + high * Math.sin(a * many + turn), b.from);

function bandsOf(s: Side, rng: () => number): Band[] {
  const between = ([low, high]: readonly [number, number]): number => low + rng() * (high - low);
  const bands: Band[] = [];
  const top = s.high - between(BANDS.crown);
  let [from, level] = [-Infinity, BANDS.levels[Math.floor(rng() * BANDS.levels.length) % BANDS.levels.length] as number];
  let next = s.foot + between(BANDS.first);
  for (;;) {
    const warm = (rng() * 2 - 1) * BANDS.tint;
    const light = between(BANDS.tone);
    bands.push({ from, level, tint: [(1 + warm) * light, light, (1 - warm) * light], waves: BANDS.waves.map(([high, many]) => [high, many, rng() * Math.PI * 2] as const) });
    if (from === top) break;
    from = next >= top - BANDS.thick[0] / 2 ? top : next;
    next = from + between(BANDS.thick);
    // (no two beds over one another are of one level; the one under the vault hangs over)
    const others = BANDS.levels.filter((l) => l !== level);
    level = from === top ? BANDS.top : others[Math.floor(rng() * others.length) % others.length];
  }
  return bands;
}

function spotsOf(s: Side, rng: () => number): Spot[] {
  const between = ([low, high]: readonly [number, number]): number => low + rng() * (high - low);
  const spots: Spot[] = [];
  const area = s.long * (s.high - s.foot);
  for (const kind of [NICHE, BULGE])
    for (let k = 0; k < Math.round(area / kind.area); k++) spots.push({ a: rng() * s.long, u: s.foot + rng() * (s.high - s.foot), half: between(kind.half), high: between(kind.high), shift: kind.shift, rag: kind.rag, turn: rng() * Math.PI * 2 });
  // the scar over each heap of the scree
  for (const heap of scree()[`${s.name}.heaps`] ?? []) spots.push({ a: heap.high, u: heap.floor + SCAR.up, half: SCAR.half, high: SCAR.high, shift: SCAR.shift, rag: NICHE.rag, turn: rng() * Math.PI * 2 });
  return spots;
}

function counted(s: Side, n: number): Field {
  const rng = makeRng(SEED + n * 101);
  const vault = s.name === "v";
  const [da, du] = [STEP.along, vault ? STEP.vault : STEP.up];
  const [na, nu] = [Math.round(s.long / da), Math.round((s.high - s.foot) / du)];
  const bands = vault ? [] : bandsOf(s, rng);
  const spots = spotsOf(s, rng);
  const domes = field(rng, Math.ceil(s.long / DOMES.knot) + 1, Math.ceil(s.high / DOMES.knot) + 1);
  const things = taken(false);
  const stations = scree()[s.name] ?? [];
  const [d, at, tone] = [new Float32Array((na + 1) * (nu + 1)), new Float32Array((na + 1) * (nu + 1) * 2), new Float32Array((na + 1) * (nu + 1) * CORNERS)];
  const bandAt = (a: number, u: number): Band | null => bands.reduce<Band | null>((found, b) => (edgeOf(b, a) <= u ? b : found), null);
  const level = (a: number, u: number): number => {
    const base = vault ? (DOMES.levels.find(([under]) => domes(a / DOMES.knot, u / DOMES.knot) < under) ?? DOMES.levels[0])[1] : (bandAt(a, u)?.level ?? 0);
    return spots.reduce((sum, p) => {
      const [x, y] = [(a - p.a) / p.half, (u - p.u) / p.high];
      return x * x + y * y < 1 + p.rag * Math.sin(Math.atan2(y, x) * CORNERS + p.turn) ? sum + p.shift : sum;
    }, base);
  };
  for (let j = 0; j <= nu; j++)
    for (let i = 0; i <= na; i++) {
      const k = i + (na + 1) * j;
      const [a, u] = [i * da, s.foot + j * du];
      const rim = i === 0 || i === na || j === nu || (vault && j === 0);
      at[k * 2] = a + (rim || i === 1 || i === na - 1 ? 0 : (rng() * 2 - 1) * JITTER.along);
      at[k * 2 + 1] = u + (rim || j === 0 || j === 1 || j === nu - 1 ? 0 : (rng() * 2 - 1) * (vault ? JITTER.along : JITTER.up));
      const tint = vault ? null : bandAt(a, u);
      tone.set(tint ? tint.tint : [1, 1, 1], k * CORNERS);
      if (rim) continue;
      // flat at the floor and under the scree, and round everything that stands against the face
      const p = inHall(s, a, u, 0);
      if (!vault) {
        const floor = Math.max(...[a - NEAR.aside, a, a + NEAR.aside].flatMap((x) => NEAR.ways.map((w) => inHall(s, Math.max(HAIR, Math.min(s.long - HAIR, x)), 0, w))).map((q) => groundAt(q[0], q[2])));
        const heap = Math.max(0, ...stations.slice(Math.max(0, i - 2), i + CORNERS).map((st) => st.high));
        if (u <= floor + NEAR.foot + heap) continue;
      }
      if (each(boxAt(s, [a - NEAR.along, a + NEAR.along], [u - (vault ? NEAR.along : NEAR.up), u + (vault ? NEAR.along : NEAR.up)], [NEAR.off, NEAR.out]), (cell) => things.has(cell))) continue;
      const aside = Math.max(RIVER_ZONE.z0 - p[2], p[2] - RIVER_ZONE.z1, 0);
      const back = vault
        ? aside < LIMIT.over || a < LIMIT.rim || a > s.long - LIMIT.rim || u < LIMIT.rim || u > s.high - LIMIT.rim
        : a < LIMIT.corner || a > s.long - LIMIT.corner || Math.hypot(aside, Math.max(p[1] - RIVER.top, 0)) < LIMIT.glint;
      const [least, most] = !vault && u < floorBy(s, a - 1, a + 1) + LIMIT.reach ? LIMIT.near : LIMIT.far;
      const raw = level(a, u);
      d[k] = Math.max(least, Math.min(back ? 0 : most, back ? raw - LIMIT.inward : raw));
    }
  // the edge of a step is sharp: the two rows of corners a step lies between are moved towards one another as far as a corner may be moved, so the step is steep and narrow
  for (let j = 2; j < nu - 1; j++)
    for (let i = 2; i < na - 1; i++) {
      const k = i + (na + 1) * j;
      const differs = (other: number): number => (d[other] !== d[k] ? 1 : 0);
      const [alongWay, upWay] = [differs(k + 1) - differs(k - 1), differs(k + na + 1) - differs(k - na - 1)];
      if (alongWay !== 0) at[k * 2] = i * da + alongWay * JITTER.along;
      if (upWay !== 0) at[k * 2 + 1] = s.foot + j * du + upWay * (vault ? JITTER.along : JITTER.up);
    }
  // the tone of each corner: a pit is dark, what is back in the wall is darker, what hangs over a corner shades it
  for (let j = 0; j <= nu; j++)
    for (let i = 0; i <= na; i++) {
      const k = i + (na + 1) * j;
      const near = (x: number, y: number): number => d[Math.max(0, Math.min(na, i + x)) + (na + 1) * Math.max(0, Math.min(nu, j + y))];
      const round = (near(1, 0) + near(-1, 0) + near(0, 1) + near(0, -1) + near(1, 1) + near(-1, -1) + near(1, -1) + near(-1, 1)) / 8;
      const pit = Math.max(0, Math.min(1, (round - d[k]) / TONE.span));
      const under = !vault && near(0, 1) - d[k] > TONE.step ? TONE.under : 0;
      const shade = Math.max(TONE.least, (1 - TONE.pit * pit) * (1 + TONE.deep * Math.max(LIMIT.far[0], Math.min(LIMIT.near[1], d[k]))) * (1 - under));
      for (let c = 0; c < CORNERS; c++) tone[k * CORNERS + c] *= shade;
    }
  return { side: s, na, nu, da, du, d, at, tone };
}
const fields = (): Field[] => (KEPT.fields ??= SIDES.map((s, n) => counted(s, n)));
/** the relief counted ahead, a face of the hall at a step (kit/builder.ts, `warm`): what is counted already takes no step */
export function* reliefWarm(): Generator<void, void, void> {
  if (KEPT.fields) return;
  const made: Field[] = [];
  for (const [n, s] of SIDES.entries()) {
    made.push(counted(s, n));
    yield;
  }
  KEPT.fields ??= made;
}

/** the beds of a wall, each as the height of its upper edge at a place along the wall (the stones lie along them: stones.ts) */
export function seams(side: SideName): ((a: number) => number)[] {
  const n = SIDES.findIndex((s) => s.name === side);
  if (side === "v") return [];
  return bandsOf(SIDES[n], makeRng(SEED + n * 101))
    .slice(1)
    .map((b) => (a: number) => edgeOf(b, a));
}

/** the level of the relief under a piece of a face, when all of that piece is flat (a stone may lie there); else null */
export function levelAt(side: SideName, a: readonly [number, number], u: readonly [number, number]): number | null {
  const f = fields()[SIDES.findIndex((s) => s.name === side)];
  const jitter = side === "v" ? JITTER.along : JITTER.up;
  const [i0, i1] = [Math.floor((a[0] - JITTER.along) / f.da), Math.ceil((a[1] + JITTER.along) / f.da)];
  const [j0, j1] = [Math.floor((u[0] - jitter - f.side.foot) / f.du), Math.ceil((u[1] + jitter - f.side.foot) / f.du)];
  if (i0 < 0 || j0 < 0 || i1 > f.na || j1 > f.nu) return null;
  const level = f.d[i0 + (f.na + 1) * j0];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (f.d[i + (f.na + 1) * j] !== level) return null;
  return level;
}

export type ReliefSkin = { name: SideName; position: number[]; normal: number[]; lay: number[]; colour: number[]; index: number[]; lite: number };

/**
 * a face of the hall as a shape: each corner with its way out (by the slope of the relief there), its place on the sheet of the earth in blocks (`lay`: along the way round the hall
 * and up, on the vault by its place over the floor) and its tone. `index` is the whole net and after it the coarse one (every second corner both ways): its last `lite` numbers
 */
export function reliefSkins(): ReliefSkin[] {
  return fields().map((f) => {
    const s = f.side;
    const [position, normal, lay, index, coarse]: number[][] = [[], [], [], [], []];
    const row = f.na + 1;
    const dAt = (i: number, j: number): number => f.d[Math.max(0, Math.min(f.na, i)) + row * Math.max(0, Math.min(f.nu, j))];
    for (let j = 0; j <= f.nu; j++)
      for (let i = 0; i <= f.na; i++) {
        const k = i + row * j;
        const p = inHall(s, f.at[k * 2], f.at[k * 2 + 1], f.d[k]);
        position.push(p[0], p[1], p[2]);
        const [slopeA, slopeU] = [(dAt(i + 1, j) - dAt(i - 1, j)) / (f.da * 2), (dAt(i, j + 1) - dAt(i, j - 1)) / (f.du * 2)];
        const way = add(add(s.out, s.along, -slopeA), s.up, -slopeU);
        const long = Math.hypot(way[0], way[1], way[2]);
        normal.push(way[0] / long, way[1] / long, way[2] / long);
        if (s.name === "v") lay.push(p[0], p[2]);
        else lay.push(s.round + f.at[k * 2], f.at[k * 2 + 1]);
      }
    const net = (to: number[], by: number): void => {
      for (let j = 0; j + by <= f.nu; j += by)
        for (let i = 0; i + by <= f.na; i += by) {
          const [a, b, c, e] = [i + row * j, i + by + row * j, i + by + row * (j + by), i + row * (j + by)];
          // (the cut of a cell goes the way that keeps a step's edge whole: across the pair of corners nearer in level)
          if (Math.abs(f.d[a] - f.d[c]) <= Math.abs(f.d[b] - f.d[e])) to.push(a, b, c, a, c, e);
          else to.push(a, b, e, b, c, e);
        }
    };
    net(index, 1);
    net(coarse, 2);
    return { name: s.name, position, normal, lay, colour: Array.from(f.tone), index: [...index, ...coarse], lite: coarse.length };
  });
}

/** the scree as one shape: at each station its top on the wall, its knee and its toe on the floor */
export function screeSkin(): { position: number[]; normal: number[]; lay: number[]; colour: number[]; index: number[] } {
  const [position, lay, colour, index]: number[][] = [[], [], [], []];
  for (const s of SIDES) {
    const stations = scree()[s.name];
    if (!stations) continue;
    stations.forEach((st, k) => {
      if (st.run < 0) return;
      const a = k * STEP.along;
      const knee = Math.min(SCREE.knee, st.wide);
      const kneeHigh = Math.min(SCREE.kneeMost, st.high * SCREE.kneeHigh);
      const first = position.length / CORNERS;
      const points: readonly (readonly [number, number, number])[] = [[a, st.floor + st.high, 0], [a + st.toe, st.floor + kneeHigh, knee], [a + st.toe * 2, st.floor, Math.max(knee, st.wide)]];
      points.forEach(([pa, pu, pw], n) => {
        const p = inHall(s, pa, pu, pw);
        position.push(p[0], p[1], p[2]);
        lay.push(s.round + pa, pu - pw);
        for (let c = 0; c < CORNERS; c++) colour.push(SCREE.tones[n]);
      });
      const before = stations[k - 1];
      if (k === 0 || before.run !== st.run) return;
      // (the corners of the station before are the three before these)
      for (const n of [0, 1]) index.push(first - CORNERS + n, first - CORNERS + n + 1, first + n, first + n, first - CORNERS + n + 1, first + n + 1);
    });
  }
  // each corner looks the way of the faces round it; a face looks up and out of its wall
  const normal = new Array<number>(position.length).fill(0);
  const at = (k: number): V => [position[k * CORNERS], position[k * CORNERS + 1], position[k * CORNERS + 2]];
  for (let n = 0; n < index.length; n += CORNERS) {
    const [a, b, c] = [at(index[n]), at(index[n + 1]), at(index[n + 2])];
    const [e, g] = [add(b, a, -1), add(c, a, -1)];
    let way: V = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]];
    if (way[1] < 0) {
      way = [-way[0], -way[1], -way[2]];
      [index[n + 1], index[n + 2]] = [index[n + 2], index[n + 1]];
    }
    for (const k of [index[n], index[n + 1], index[n + 2]]) for (let c = 0; c < CORNERS; c++) normal[k * CORNERS + c] += way[c];
  }
  for (let k = 0; k < normal.length; k += CORNERS) {
    const long = Math.hypot(normal[k], normal[k + 1], normal[k + 2]) || 1;
    for (let c = 0; c < CORNERS; c++) normal[k + c] /= long;
    // (a corner no face has looks up)
    if (normal[k] === 0 && normal[k + 1] === 0 && normal[k + 2] === 0) normal[k + 1] = 1;
  }
  return { position, normal, lay, colour, index };
}
