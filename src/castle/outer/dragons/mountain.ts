/**
 * the mountain the dragons live in (the sample: .local/prototypes/dragon-home/main.ts): peaks with spurs and gullies, as the far mountains of the world are shaped (world/farRock.ts), and
 * the dwelling cut into its east face: flat places and the ways between them. everything is told by `u`, how deep one is in from the gate (west), and `z`, along the front. this file has
 * numbers and heights alone: plan.ts tells what stands there and what is a body, view.ts draws.
 */

/** where the gate stands along x: past the wicket gate of the village and a long winding road through the wood, so from the village the gate is not seen */
export const MOUNTAIN_FRONT = -144;
/** the ground of the mountain: how deep it goes from the gate, and half its width */
export const LAND = { deep: 184, half: 104 } as const;

/** the peaks: where, how high, how far the foot reaches, how many spurs, and how they are turned */
const PEAKS = [
  { u: 106, z: 0, top: 80, reach: 74, spurs: 7, phase: 0.4 },
  { u: 84, z: -54, top: 56, reach: 46, spurs: 6, phase: 2.1 },
  { u: 80, z: 56, top: 52, reach: 44, spurs: 5, phase: 4 },
  { u: 44, z: -44, top: 38, reach: 42, spurs: 6, phase: 1.7 },
  { u: 42, z: 46, top: 35, reach: 40, spurs: 5, phase: 5.2 },
  { u: 20, z: -38, top: 18, reach: 24, spurs: 5, phase: 1 },
  { u: 18, z: 40, top: 16, reach: 22, spurs: 6, phase: 3 },
] as const;
const SPUR = { deep: 0.34, wander: 1.4, grain: 17, power: 1.25 } as const;
/** a soft unevenness of the rock, and the height under which there is no rock at all */
const ROUGH = { grain: 6, high: 4.2, full: 8 } as const;
const LEAST = 1.5;
/** the low ridge that closes the front on both sides of the gate */
const RIDGE = { deep: 3, half: 44, high: 4, more: 2.4 } as const;
/** beside a way and round a flat place the rock steps down to it: from how far, how steep, and how uneven */
const HOLLOW = { way: { from: 6, steep: 1.7, rough: 1.6 }, pad: { from: 14, steep: 1.6, rough: 1.4 } } as const;
/**
 * the rim: every block of the rock beside what is walked stands at least this much over it, so nobody jumps onto the rock or falls off a terrace, and what stops one is seen (a jump lifts
 * the feet 1.2: walk/tuning.ts). on the battlement of the wall every second block is a tooth, higher by `tooth`
 */
export const RIM = { high: 1.5, tooth: 0.5 } as const;
/** the mine: its yard, and the face of rock at the yard's north side its mouth is cut in */
export const MINE = { u: 53, z: -27, high: 7, face: { off: 5.5, deep: 8.5, half: 6, high: 9, rough: 2.5, lean: 0.5 } } as const;
/** the shaft one can walk into: where its mouth is and where its grating stands along z, half its width, how high it is */
export const SHAFT = { front: -33, back: -40, half: 2, high: 4 } as const;
/** the waterfall of the hot springs: the foot of its cliff, how high it is, how deep and how wide; the stream comes over the edge in a bed, half as wide and as long as told */
export const FALL = { u: 54, z: 38, high: 13, deep: 8, half: 4.5, rough: 2, lean: 0.6, bed: { half: 1.5, deep: 3 } } as const;

export type Pad = { name: string; high: number } & ({ u0: number; u1: number; z0: number; z1: number } | { u: number; z: number; round: number });
/** the flat places: the court, the terraces, the ledges, the tops of the wall */
export const PADS: readonly Pad[] = [
  { name: "gateway", u0: 0, u1: 3, z0: -6, z1: 6, high: 0 },
  { name: "court", u0: 3, u1: 20, z0: -14, z1: 14, high: 0 },
  // (the outer block of the wall is its battlement)
  { name: "wall.north", u0: 1, u1: 3, z0: -40, z1: -9, high: 5 },
  { name: "wall.south", u0: 1, u1: 3, z0: 9, z1: 40, high: 5 },
  { name: "terrace.1", u0: 26, u1: 38, z0: -24, z1: 24, high: 3 },
  { name: "terrace.2", u0: 46, u1: 60, z0: -18, z1: 20, high: 7 },
  { name: "terrace.3", u0: 70, u1: 82, z0: -14, z1: 14, high: 12 },
  { name: "summit", u: 91, z: 6, round: 5, high: 18 },
  { name: "springs", u: 46, z: 37, round: 8, high: 2 },
  // (the springs are wider where a nest, the cave and the perch stand, so none of them goes into the rock)
  { name: "springs.nest", u: 39.7, z: 41.6, round: 2.9, high: 2 },
  { name: "springs.fall", u: 51.6, z: 42.3, round: 2.7, high: 2 },
  { name: "springs.cave", u0: 42.5, u1: 49.5, z0: 40, z1: 45, high: 2 },
  { name: "springs.perch", u: 41.5, z: 31.5, round: 2.2, high: 2 },
  { name: "pool", u: 46, z: 37, round: 4, high: 1 },
  { name: "ledge", u: 62, z: -37, round: 7.5, high: 11 },
  { name: "crag", u: 80, z: -30, round: 3.5, high: 16 },
  { name: "nook", u: 16.5, z: -28, round: 5, high: 0 },
  { name: "hollow", u: 22, z: 41, round: 3.6, high: 0 },
  { name: "mine", u: MINE.u, z: MINE.z, round: 5.5, high: MINE.high },
  { name: "mine.shaft", u0: MINE.u - SHAFT.half, u1: MINE.u + SHAFT.half, z0: SHAFT.back, z1: SHAFT.front + 1, high: MINE.high },
  // (the ground before the mouth, as wide as its timbers and the veins beside it)
  { name: "mine.door", u0: MINE.u - 4, u1: MINE.u + 4, z0: SHAFT.front, z1: SHAFT.front + 2, high: MINE.high },
];
/** the rock over the shaft of the mine: from what height to what height it stands over a point; null where there is none */
export function roofAt(u: number, z: number): { from: number; to: number } | null {
  if (Math.abs(u - MINE.u) >= SHAFT.half || z <= SHAFT.back || z >= SHAFT.front) return null;
  return { from: MINE.high + SHAFT.high, to: MINE.high + MINE.face.high + Math.round(hash(Math.floor(u), Math.floor(z), 6) * MINE.face.rough) };
}

type Point = readonly [u: number, z: number, high: number];
export type Way = { from: Point; to: Point; wide: number };
const way = (from: Point, to: Point, wide: number): Way => ({ from, to, wide });
/** the ways between them: a stair or a path from one point to another, half a block a step */
export const WAYS: readonly Way[] = [
  way([20, 0, 0], [26, 0, 3], 6),
  way([38, -13.5, 3], [46, -13.5, 7], 4),
  way([38, 14.5, 3], [46, 14.5, 7], 4),
  way([60, 0, 7], [70, 0, 12], 5),
  way([80, 12, 12], [86, 16.5, 15], 3),
  way([86, 16.5, 15], [91, 11, 18], 3),
  way([13, -12, 0], [3, -12, 5], 3),
  way([13, 12, 0], [3, 12, 5], 3),
  way([10, 13, 0], [10, 30, 0], 3),
  way([10, 30, 0], [30, 38, 0], 3),
  way([30, 38, 0], [39, 38, 2], 3),
  way([53, 33, 2], [58, 21, 7], 3),
  way([14, -13, 0], [16, -24, 0], 3),
  way([32, -23, 3], [34, -33, 3], 3),
  // (it goes round behind the shaft of the mine)
  way([34, -33, 3], [50, -43, 9.5], 3),
  way([50, -43, 9.5], [58, -43, 11], 3),
  way([68, -33, 11], [74, -22, 12], 3),
  way([74, -22, 12], [75, -13, 12], 3),
  way([69, -38, 11], [78, -33, 16], 3),
  way([20, 36, 0], [22, 39, 0], 3),
  way([53, -17, 7], [53, -22, 7], 3),
];

export const hash = (a: number, b: number, c = 0): number => {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
};
export function noise(x: number, z: number): number {
  const [xi, zi] = [Math.floor(x), Math.floor(z)];
  const [fx, fz] = [x - xi, z - zi];
  const [a, b] = [fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)];
  return hash(xi, zi) * (1 - a) * (1 - b) + hash(xi + 1, zi) * a * (1 - b) + hash(xi, zi + 1) * (1 - a) * b + hash(xi + 1, zi + 1) * a * b;
}

/** how far a point lies outside a flat place (less than nothing: in it) */
export const outside = (p: Pad, u: number, z: number): number => ("round" in p ? Math.hypot(u - p.u, z - p.z) - p.round : Math.max(p.u0 - u, u - p.u1, p.z0 - z, z - p.z1));
/** how far a point is from the middle of a way, and how high the way is beside it */
export function besideWay(w: Way, u: number, z: number): { off: number; high: number } {
  const [du, dz] = [w.to[0] - w.from[0], w.to[1] - w.from[1]];
  const t = Math.min(1, Math.max(0, ((u - w.from[0]) * du + (z - w.from[1]) * dz) / (du * du + dz * dz)));
  return { off: Math.hypot(u - w.from[0] - du * t, z - w.from[1] - dz * t), high: Math.round((w.from[2] + (w.to[2] - w.from[2]) * t) * 2) / 2 };
}
/** how far a point is from what is walked: nothing or less on a flat place or a way */
export const fromWalked = (u: number, z: number): number => Math.min(...PADS.map((p) => outside(p, u, z)), ...WAYS.map((w) => besideWay(w, u, z).off - w.wide / 2));

/** the mountain itself at a point: the highest of its peaks there, each a star of spurs with gullies between (`cut`: 1 deep in a gully) */
export function rockAt(u: number, z: number): { tall: number; cut: number } {
  const wander = (noise(u / SPUR.grain, z / SPUR.grain) - 0.5) * SPUR.wander;
  let [tall, cut] = [0, 0];
  for (const p of PEAKS) {
    const [du, dz] = [u - p.u, z - p.z];
    const star = Math.cos(p.spurs * (Math.atan2(dz, du) + wander) + p.phase);
    const inn = 1 - Math.hypot(du, dz) / ((p.reach * (1 + SPUR.deep * star)) / (1 + SPUR.deep));
    const here = inn > 0 ? p.top * Math.pow(inn, SPUR.power) : 0;
    if (here > tall) [tall, cut] = [here, Math.pow((1 - star) / 2, 3)];
  }
  return { tall, cut };
}

const heights = new Map<number, number>();
/** the height of the ground at a point, one for every whole block: 0 is the ground of the world */
export function mountainHigh(u: number, z: number): number {
  if (u < 0 || u >= LAND.deep || Math.abs(z) >= LAND.half) return 0;
  const [cu, cz] = [Math.floor(u) + 0.5, Math.floor(z) + 0.5];
  const key = Math.floor(u) * LAND.half * 2 + Math.floor(z) + LAND.half;
  const known = heights.get(key);
  if (known !== undefined) return known;
  const made = walkedHigh(cu, cz) ?? Math.max(rockHigh(cu, cz), rimHigh(cu, cz));
  heights.set(key, made);
  return made;
}

/** how high the ground is where it is walked: the way nearest to the point, else the flat place (a later one lies in an earlier: the pool in the springs); null where it is rock */
export function walkedHigh(u: number, z: number): number | null {
  const [cu, cz] = [Math.floor(u) + 0.5, Math.floor(z) + 0.5];
  let near = Infinity;
  let high: number | null = null;
  for (const p of PADS) if (outside(p, cu, cz) < 0) high = p.high;
  for (const w of WAYS) {
    const at = besideWay(w, cu, cz);
    if (at.off < w.wide / 2 && at.off < near) [near, high] = [at.off, at.high];
  }
  return high;
}
const AROUND = [-1, 0, 1].flatMap((du) => [-1, 0, 1].map((dz) => [du, dz] as const));
/** how high a block of the rock is at the least for what is walked beside it */
function rimHigh(cu: number, cz: number): number {
  const beside = Math.max(...AROUND.map(([du, dz]) => walkedHigh(cu + du, cz + dz) ?? -Infinity));
  if (beside === -Infinity) return 0;
  const tooth = cu < 1 && Math.floor(cz) % 2 === 0 ? RIM.tooth : 0;
  return beside + RIM.high + tooth;
}

function rockHigh(cu: number, cz: number): number {
  const rock = rockAt(cu, cz);
  let high = rock.tall + (noise(cu / ROUGH.grain, cz / ROUGH.grain) - 0.5) * ROUGH.high * Math.min(1, rock.tall / ROUGH.full);
  if (cu < RIDGE.deep && Math.abs(cz) < RIDGE.half) high = Math.max(high, RIDGE.high + hash(Math.floor(cz / 2), 3) * RIDGE.more);
  for (const w of WAYS) {
    const at = besideWay(w, cu, cz);
    const off = at.off - w.wide / 2;
    if (off < HOLLOW.way.from) high = Math.min(high, at.high + off * HOLLOW.way.steep + hash(cu, cz, 2) * HOLLOW.way.rough);
  }
  for (const p of PADS) {
    const off = outside(p, cu, cz);
    if (off < HOLLOW.pad.from) high = Math.min(high, p.high + off * HOLLOW.pad.steep + hash(cu, cz, 7) * HOLLOW.pad.rough);
  }
  // the mouth of the mine needs a face of rock to be cut in, and the waterfall a cliff to fall from
  const { face } = MINE;
  if (Math.abs(cu - MINE.u) < face.half && cz < MINE.z - face.off && cz > MINE.z - face.off - face.deep) high = Math.max(high, MINE.high + face.high + hash(cu, cz, 6) * face.rough - Math.abs(cu - MINE.u) * face.lean);
  if (cu > FALL.u && cu < FALL.u + FALL.bed.deep && Math.abs(cz - FALL.z) < FALL.bed.half) return FALL.high;
  if (cu > FALL.u && cu < FALL.u + FALL.deep && Math.abs(cz - FALL.z) < FALL.half) high = Math.max(high, FALL.high + hash(cu, cz, 6) * FALL.rough + (cu - FALL.u) * FALL.lean);
  return high < LEAST ? 0 : Math.round(high);
}
