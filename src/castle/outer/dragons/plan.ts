import { towerStrips } from "@/look/masonry";
import { lookMode } from "@/look/mode";
import type { Rect } from "@/world/guest";

/**
 * the settlement of the dragons (the new look only): it lies west of the world behind the wattle fence, and one goes in by a passage in the fence, under a great gate. behind the gate is a
 * court, then three terraces with stairs from one to the next, nests with eggs of five kinds, caves with warm light, and a snowy ridge at the back. everything here is told in two numbers:
 * `u`, how deep one is in from the front (west), and `z`, along the front. this file tells where things are and what of them is a body; view.ts draws them.
 */

/** the front of the settlement along x, how deep it goes, and half its width */
export const FRONT = -70;
const DEEP = 38;
const HALF = 22;
export const DRAGONS: Rect = { x0: FRONT - DEEP, x1: FRONT, z0: -HALF, z1: HALF };
/** the road from the gate through the wood toward the village, and the glade along it where no tree stands, so the gate is seen from afar */
export const ROAD: Rect = { x0: FRONT, x1: FRONT + 30, z0: -2, z1: 2 };
/** near the village it turns south and comes to the end of the village's road of the west (lib/villageMap.ts, ROADS) */
export const ROADS_TO: readonly Rect[] = [ROAD, { x0: -46, x1: -43, z0: 2, z1: 20 }, { x0: -43, x1: -42, z0: 18, z1: 20 }];
const GLADE = { gate: 4, turn: 2 } as const;
export const ROADSIDES: readonly Rect[] = [
  { x0: ROAD.x0, x1: ROAD.x1 + GLADE.gate, z0: ROAD.z0 - GLADE.gate, z1: ROAD.z1 + GLADE.gate },
  { x0: -46 - GLADE.turn, x1: -42, z0: 2, z1: 20 + GLADE.turn },
];
const within = (r: Rect, x: number, z: number, round: number): boolean => x > r.x0 - round && x < r.x1 + round && z > r.z0 - round && z < r.z1 + round;
export const onRoadside = (x: number, z: number, round = 0): boolean => dragonsHere() && ROADSIDES.some((r) => within(r, x, z, round));
export const onRoad = (x: number, z: number): boolean => ROADS_TO.some((r) => within(r, x, z, 0));

/** whether the settlement is there: it is a part of the new look */
export const dragonsHere = (): boolean => lookMode() === "new";
/** whether a point lies in the settlement, or `round` blocks from it */
export const inDragons = (x: number, z: number, round = 0): boolean => dragonsHere() && x > DRAGONS.x0 - round && x < DRAGONS.x1 + round && z > DRAGONS.z0 - round && z < DRAGONS.z1 + round;

/** the corners the line of the world's edge gets, after its last one: it goes round the settlement inside its outer rocks ([x, z, the radius of the corner], as FENCE.corners) */
export const ROUND_DRAGONS: readonly (readonly [number, number, number])[] = [
  [FRONT, -HALF + 2, 1],
  [FRONT - DEEP + 3, -HALF + 2, 1],
  [FRONT - DEEP + 3, HALF - 2, 1],
  [FRONT, HALF - 2, 1],
];
/** where the wattle fence is left out: along the front of the settlement and inside it, where its rocks are the edge */
const OUT = { front: 1.5, side: 0.4 } as const;
export const fenceOut = (p: readonly [number, number]): boolean => dragonsHere() && p[0] < FRONT + OUT.front && p[1] > DRAGONS.z0 - OUT.side && p[1] < DRAGONS.z1 + OUT.side;

/* ---------- the ground: a height for every whole block ---------- */

/** the terraces: how deep each begins (its edge steps a block to and fro) and how high it is; the last ones are the ridge */
const TERRACES = [
  { from: 11, high: 2, sway: 1 },
  { from: 19, high: 4, sway: 1 },
  { from: 26, high: 6, sway: 1 },
  { from: 33, high: 11, sway: 0 },
  { from: 35, high: 13, sway: 1 },
  { from: 37, high: 15, sway: 0 },
] as const;
/** the stairs: to which terrace each goes up, and from where to where along z; a step is half a block high and one deep */
const STAIRS = [
  { to: 0, z0: -2, z1: 2 },
  { to: 1, z0: 9, z1: 12 },
  { to: 2, z0: -12, z1: -9 },
] as const;
const STEP = 0.5;
/** the wall of rock at the front, the way through it, and the rocks at the sides */
const WALL = { deep: 2, high: 4, gate: 6 } as const;
const SIDE = { wide: 2, high: 5, rise: 0.22 } as const;
export const SNOW_FROM = 12;
/** half the width of the way through the wall */
export const WAY_WIDE = WALL.gate;

const hash = (a: number, b: number): number => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
/** where a terrace begins at a place along the front; under a stair the edge is straight */
function edge(n: number, z: number): number {
  const t = TERRACES[n];
  const stair = STAIRS.find((s) => s.to === n && z > s.z0 && z < s.z1);
  const at = stair ? (stair.z0 + stair.z1) / 2 : z;
  return t.from + (t.sway && Math.sin(at * 0.33 + n * 1.3) > 0 ? 1 : 0);
}

/** the height of the ground at a point `u` deep and `z` along: 0 is the ground of the world */
export function groundHigh(u: number, z: number): number {
  if (u < 0 || u >= DEEP || Math.abs(z) >= HALF) return 0;
  const [cu, cz] = [Math.floor(u) + 0.5, Math.floor(z) + 0.5];
  if (Math.abs(cz) > HALF - SIDE.wide) return SIDE.high + Math.floor(cu * SIDE.rise + hash(Math.floor(cu / 2), Math.floor(cz / 2)) * 2);
  if (cu < WALL.deep) return Math.abs(cz) < WALL.gate ? 0 : WALL.high + Math.floor(hash(Math.floor(cz / 2), 3) * 2.4);
  let high = 0;
  TERRACES.forEach((t, n) => {
    if (cu > edge(n, cz)) high = t.high;
  });
  for (const s of STAIRS) {
    if (cz < s.z0 || cz > s.z1) continue;
    const top = TERRACES[s.to].high;
    const down = Math.ceil(edge(s.to, cz) - cu);
    if (down >= 1 && top - down * STEP > high) high = top - down * STEP;
  }
  return high;
}

/* ---------- the things ---------- */

export type EggKind = "ember" | "bronze" | "pearl" | "opal" | "frost";
export type Thing = { model: string; u: number; z: number; y: number; scale: number };
const SIZE = { gate: 1.7, nest: 1.25, cave: 1.4, perch: 1.3, bowl: 1.2, flag: 1.3 } as const;
/** the nests with the eggs of each kind; the caves (`back`: how far before the wall the middle of one stands, so nothing of it goes into the rock) */
export const NESTS: readonly { kind: EggKind; u: number; z: number }[] = [
  { kind: "ember", u: 15.5, z: -12 },
  { kind: "bronze", u: 15.5, z: 15.5 },
  { kind: "pearl", u: 23, z: 2 },
  { kind: "opal", u: 23, z: -16.4 },
  { kind: "frost", u: 30, z: 6.5 },
];
const CAVE = { wall: 33, back: 1.78, at: [-13.5, 0, 13.5] } as const;
const GATE_U = 1;
const PERCHES = [[6, -14], [6, 14], [23, 12]] as const;
/** the dragons that sit on the two perches by the gate: the top of a perch (5.36 of its model), and which way each looks (they look out over the wall; a turn is a whole quarter, for the tail lies round the square shaft) */
const PERCH_TOP = 5.36;
export const SEAT_SIZE = SIZE.perch;
export const SEATS = PERCHES.slice(0, 2).map(([u, z]) => ({ u, z, y: groundHigh(u, z) + PERCH_TOP * SIZE.perch, turn: 0 }));
export const BOWLS = [[4.5, -8], [4.5, 8], [9.4, -3.8], [9.4, 3.8], [29.5, -6.6]] as const;
const FLAGS = [[1, -8.5], [1, 8.5], [1, -16.5], [1, 16.5]] as const;
/** the eggs lie on the straw, this high in the model of the nest */
const STRAW = 0.3;

export const xOf = (u: number): number => FRONT - u;

export function things(): Thing[] {
  const on = (model: string, u: number, z: number, scale: number, lift = 0): Thing => ({ model, u, z, y: groundHigh(u, z) + lift, scale });
  return [
    on("dragon-gate", GATE_U, 0, SIZE.gate),
    ...NESTS.flatMap((n) => [on("dragon-nest", n.u, n.z, SIZE.nest), on(`dragon-eggs-${n.kind}`, n.u, n.z, SIZE.nest, STRAW * SIZE.nest)]),
    ...CAVE.at.map((z) => on("dragon-cave", CAVE.wall - CAVE.back * SIZE.cave, z, SIZE.cave)),
    ...PERCHES.map(([u, z]) => on("dragon-perch", u, z, SIZE.perch)),
    ...BOWLS.map(([u, z]) => on("dragon-bowl", u, z, SIZE.bowl)),
    ...FLAGS.map(([u, z]) => on("dragon-flag", u, z, SIZE.flag)),
  ];
}
export const BOWL_SIZE = SIZE.bowl;
/** the fires that light the settlement: over every bowl, and before the mouth of every cave (`u`, height over the ground, `z`, how far the light reaches) */
export const FIRES: readonly (readonly [u: number, y: number, z: number, reach: number])[] = [
  ...BOWLS.map(([u, z]) => [u, groundHigh(u, z) + 1.8 * SIZE.bowl, z, 8] as const),
  ...CAVE.at.map((z) => {
    const u = CAVE.wall - CAVE.back * SIZE.cave - 1;
    return [u, groundHigh(u, z) + 1.3, z, 6.5] as const;
  }),
];

/* ---------- the bodies ---------- */

export type DragonBody = { min: readonly [number, number, number]; max: readonly [number, number, number]; name: string; step: boolean };
/** the measures of the models that are bodies, before they are made larger */
const BODY = { nest: { radius: 1.75, high: 0.95 }, post: { off: 1.45, half: 0.4, from: -1.4, to: 0.5, high: 2 }, hood: { half: 2.2, from: -1.75, to: 0.95, y0: 1.95, y1: 3.65 }, pillar: { off: 2.5, half: 0.6, high: 4 }, beam: { half: 3.5, deep: 0.8, y0: 4, y1: 5.18 }, shaft: 0.7, cap: { half: 0.95, y0: 5, y1: 5.36 }, bowl: { half: 0.6, high: 1.25 } } as const;

/** everything of the settlement that stops the hero or is stood on: the ground in runs of blocks of one height, and the things */
export function dragonBodies(): DragonBody[] {
  if (!dragonsHere()) return [];
  const out: DragonBody[] = [];
  const box = (name: string, u0: number, u1: number, y0: number, y1: number, z0: number, z1: number, step = false): void => void out.push({ name, step, min: [FRONT - u1, y0, z0], max: [FRONT - u0, y1, z1] });
  for (let i = 0; i < DEEP; i++) {
    for (let z = -HALF; z < HALF; ) {
      const high = groundHigh(i + 0.5, z + 0.5);
      let to = z + 1;
      while (to < HALF && groundHigh(i + 0.5, to + 0.5) === high) to++;
      if (high > 0) box("ground", i, i + 1, 0, high, z, to, true);
      z = to;
    }
  }
  for (const n of NESTS) {
    const y = groundHigh(n.u, n.z);
    for (const s of towerStrips({ x: n.u, z: n.z, radius: BODY.nest.radius * SIZE.nest })) box("nest", s.x - s.sx / 2, s.x + s.sx / 2, y, y + BODY.nest.high * SIZE.nest, s.z - s.sz / 2, s.z + s.sz / 2);
  }
  for (const z of CAVE.at) {
    const [k, u] = [SIZE.cave, CAVE.wall - CAVE.back * SIZE.cave];
    const y = groundHigh(u, z);
    for (const side of [-1, 1]) box("cave", u - BODY.post.to * k, u - BODY.post.from * k, y, y + BODY.post.high * k, z + (side * BODY.post.off - BODY.post.half) * k, z + (side * BODY.post.off + BODY.post.half) * k);
    box("cave.hood", u - BODY.hood.to * k, u - BODY.hood.from * k, y + BODY.hood.y0 * k, y + BODY.hood.y1 * k, z - BODY.hood.half * k, z + BODY.hood.half * k);
  }
  const g = SIZE.gate;
  for (const side of [-1, 1]) box("gate", GATE_U - BODY.pillar.half * g, GATE_U + BODY.pillar.half * g, 0, BODY.pillar.high * g, (side * BODY.pillar.off - BODY.pillar.half) * g, (side * BODY.pillar.off + BODY.pillar.half) * g);
  box("gate.beam", GATE_U - BODY.beam.deep * g, GATE_U + BODY.beam.deep * g, BODY.beam.y0 * g, BODY.beam.y1 * g, -BODY.beam.half * g, BODY.beam.half * g);
  for (const [u, z] of PERCHES) {
    const [k, y] = [SIZE.perch, groundHigh(u, z)];
    box("perch", u - BODY.shaft * k, u + BODY.shaft * k, y, y + BODY.cap.y0 * k, z - BODY.shaft * k, z + BODY.shaft * k);
    box("perch.cap", u - BODY.cap.half * k, u + BODY.cap.half * k, y + BODY.cap.y0 * k, y + BODY.cap.y1 * k, z - BODY.cap.half * k, z + BODY.cap.half * k);
  }
  for (const [u, z] of BOWLS) {
    const [k, y] = [SIZE.bowl, groundHigh(u, z)];
    box("bowl", u - BODY.bowl.half * k, u + BODY.bowl.half * k, y, y + BODY.bowl.high * k, z - BODY.bowl.half * k, z + BODY.bowl.half * k);
  }
  return out;
}
export const SIZE_U = DEEP;
export const HALF_Z = HALF;
