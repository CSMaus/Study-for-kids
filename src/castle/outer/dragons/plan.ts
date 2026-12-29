import { towerStrips } from "@/look/masonry";
import { lookMode } from "@/look/mode";
import type { Rect } from "@/world/guest";
import { STEMS_IN, greens, isBunch, type Green } from "./greens";
import { MINE_LANTERNS, mineBodies } from "./mine";
import { LAND, MINE, MOUNTAIN_FRONT, SHAFT, fromWalked, mountainHigh, roofAt, walkedHigh } from "./mountain";

/**
 * the dwelling of the dragons (the new look only): a mountain in the west (mountain.ts) with a gate, a court, three terraces, ledges and paths between them cut into its east face. one
 * leaves the village by the wicket gate in its wattle fence, goes along a winding road through the wood, and comes to the gate. everything here is told in two numbers: `u`, how deep one
 * is in from the gate (west), and `z`, along the front. this file tells where the things stand and what is a body; rock.ts and view.ts draw.
 */

/** the front of the mountain along x, and the ground it takes */
export const FRONT = MOUNTAIN_FRONT;
export const DRAGONS: Rect = { x0: FRONT - LAND.deep, x1: FRONT, z0: -LAND.half, z1: LAND.half };
/** where one leaves the village: the wicket gate in the west side of its wattle fence (site/data.ts, FENCE.wicket) */
const EXIT = -70;
/**
 * the way through the wood from the wicket gate to the gate of the dragons: straight at both its ends, and between `from` and `to` it goes round to the south by `aside` blocks, so the
 * wood stands between the two gates and the one is not seen from the other. `half` is half its width
 */
const BEND = { from: -74, to: -134, aside: 16, half: 2 } as const;
/** the middle of the way at a place along x, and how much it goes aside for a block forward */
export function wayAt(x: number): { z: number; slope: number } {
  const t = (BEND.from - x) / (BEND.from - BEND.to);
  if (t <= 0 || t >= 1) return { z: 0, slope: 0 };
  return { z: BEND.aside * Math.sin(Math.PI * t) ** 2, slope: ((-BEND.aside * Math.PI) / (BEND.from - BEND.to)) * Math.sin(2 * Math.PI * t) };
}
/** the way by strips a block wide along x, `round` blocks wider on either side of it */
const strips = (from: number, to: number, round: number): Rect[] =>
  Array.from({ length: from - to }, (_, n): Rect => {
    const x = from - n - 1;
    const { z, slope } = wayAt(x + 1 / 2);
    const half = (BEND.half + round) * Math.hypot(1, slope);
    return { x0: x, x1: x + 1, z0: Math.round(z - half), z1: Math.round(z + half) };
  });
/** the road of the village's side of the fence, up to the wicket gate and a step past it */
export const ROAD: Rect = { x0: BEND.from, x1: EXIT + 20, z0: -2, z1: 2 };
/** near the village it turns south, goes round the lawn beside the first site (lessons/topics/plots.ts), and comes between the two lawns to the end of the village's road of the west (lib/villageMap.ts, ROADS) */
const TURN: Rect = { x0: ROAD.x1 - 3, x1: ROAD.x1, z0: ROAD.z1, z1: 19 };
export const ROADS_TO: readonly Rect[] = [...strips(BEND.from, FRONT, 0), ROAD, TURN, { x0: TURN.x1, x1: -42, z0: TURN.z1 - 2, z1: TURN.z1 }];
/** the open ground along the road, where no tree stands */
const GLADE = { gate: 4, turn: 2, wood: 2 } as const;
export const ROADSIDES: readonly Rect[] = [
  ...strips(BEND.from, FRONT, GLADE.wood),
  { x0: ROAD.x0, x1: ROAD.x1, z0: ROAD.z0 - GLADE.gate, z1: ROAD.z1 + GLADE.gate },
  { x0: TURN.x0 - GLADE.turn, x1: -42, z0: TURN.z0, z1: TURN.z1 + GLADE.turn },
];
const within = (r: Rect, x: number, z: number, round: number): boolean => x > r.x0 - round && x < r.x1 + round && z > r.z0 - round && z < r.z1 + round;
export const onRoadside = (x: number, z: number, round = 0): boolean => dragonsHere() && ROADSIDES.some((r) => within(r, x, z, round));
export const onRoad = (x: number, z: number): boolean => ROADS_TO.some((r) => within(r, x, z, 0));

/** whether the dwelling is there: it is a part of the new look */
export const dragonsHere = (): boolean => lookMode() === "new";
/** whether a point lies on the ground of the mountain, or `round` blocks from it */
export const inDragons = (x: number, z: number, round = 0): boolean => dragonsHere() && within(DRAGONS, x, z, round);

/**
 * the line round the ground outside the village (the village itself is what its own fence goes round, whole): from the village's fence along both sides of the wood road, and round the walked
 * part of the mountain, through rock that no one can climb ([x, z, the radius of the corner], as FENCE.corners). it begins `into` blocks inside the village, where nothing of it stands. it
 * keeps `wood` blocks from the middle of the road, by points `every` blocks apart, and opens to `road` before the gate
 */
const EDGE = { road: 17, front: 0.2, side: 52, deep: 104, into: 3, wood: 10.5, every: 5 } as const;
const beside = (side: -1 | 1): (readonly [number, number, number])[] =>
  Array.from({ length: (BEND.from - BEND.to) / EDGE.every + 1 }, (_, n) => {
    const x = BEND.from - n * EDGE.every;
    const { z, slope } = wayAt(x);
    const across = Math.hypot(1, slope);
    return [x - (side * EDGE.wood * slope) / across, z + (side * EDGE.wood) / across, 1] as const;
  });
export const ROUND_DRAGONS: readonly (readonly [number, number, number])[] = [
  [EXIT + EDGE.into, -EDGE.wood, 1],
  ...beside(-1),
  [FRONT + EDGE.front, -EDGE.road, 1],
  [FRONT + EDGE.front, -EDGE.side, 1],
  [FRONT - EDGE.deep, -EDGE.side, 2],
  [FRONT - EDGE.deep, EDGE.side, 2],
  [FRONT + EDGE.front, EDGE.side, 1],
  [FRONT + EDGE.front, EDGE.road, 1],
  ...beside(1).reverse(),
  [EXIT + EDGE.into, EDGE.wood, 1],
];
/** where the fence of the road is left out: along the front of the mountain and inside it, where the rock is the edge. it goes on until it touches the rock */
const OUT = { touch: 0.15, along: 0.9, corner: 1.2 } as const;
export const fenceOut = (p: readonly [number, number]): boolean => dragonsHere() && Math.abs(p[1]) < LAND.half && p[0] < FRONT + (Math.abs(p[1]) > EDGE.road + OUT.corner ? OUT.along : OUT.touch);

/* ---------- the things ---------- */

export type EggKind = "ember" | "bronze" | "pearl" | "opal" | "frost";
export type Thing = { model: string; u: number; z: number; y: number; scale: number; turn: number };
const SIZE = { gate: 1.7, cave: 1.4, perch: 1.3, bowl: 1.2, flag: 1.3 } as const;
/** a model looks toward +z; turned a quarter it looks out of the gate, toward +x */
const QUARTER = Math.PI / 2;

export type Nest = { u: number; z: number; kind: EggKind; size: number };
const nest = (u: number, z: number, kind: EggKind, size: number): Nest => ({ u, z, kind, size });
/** the clutches: a nest with eggs of one kind, and how big it is */
export const NESTS: readonly Nest[] = [
  nest(30, -19, "ember", 1.3),
  nest(35, -7, "bronze", 1.1),
  nest(29.5, 8, "pearl", 1.25),
  nest(35, 21, "opal", 1.15),
  nest(30, 16, "bronze", 0.95),
  nest(34.5, -21.9, "pearl", 0.9),
  nest(51, -5, "opal", 1.3),
  nest(51.5, 7, "ember", 1.2),
  nest(56, -8, "frost", 1.05),
  nest(56, 9, "pearl", 1.1),
  nest(74.2, -8.2, "frost", 1.35),
  nest(73, 8, "opal", 1.2),
  nest(92, 5.2, "ember", 1.45),
  nest(39.7, 41.6, "ember", 1.2),
  nest(51.6, 42.3, "bronze", 1.15),
  nest(46, 30.9, "ember", 1),
  nest(59, -40.6, "frost", 1.25),
  nest(66, -40.5, "pearl", 1.1),
  nest(61, -32, "opal", 1),
  nest(14.8, -29.2, "bronze", 1.15),
  nest(18.7, -29.4, "opal", 0.95),
  nest(22, 41.5, "pearl", 1.1),
  nest(80.5, -30, "frost", 1.2),
];
type Turned = { u: number; z: number; turn: number };
/** the caves: where the middle of one stands, and which way its mouth looks */
export const CAVES: readonly Turned[] = [
  { u: 57.5, z: -15, turn: QUARTER },
  { u: 57.5, z: 16.5, turn: QUARTER },
  { u: 79.5, z: -8.5, turn: QUARTER },
  { u: 79.5, z: 0, turn: QUARTER },
  { u: 46, z: 42.4, turn: Math.PI },
  { u: 35.5, z: -17, turn: QUARTER },
  { u: 35.5, z: 7.5, turn: QUARTER },
];
type Spot = readonly [u: number, z: number];
/** three dragons sit in the whole dwelling, each in a place of its own: on the second terrace, on the third, by the hot springs; none by the gate */
const PERCHES: readonly Spot[] = [[47.6, 0], [71.5, 12], [41.5, 31.5]];
export const BOWLS: readonly Spot[] = [[5, -5.5], [5, 5.5], [18.5, -4.5], [18.5, 4.5], [27.5, -4.5], [27.5, 4.5], [58.5, -4], [58.5, 4], [71.5, -4], [71.5, 4], [88.5, 9], [57, -37]];
export const FLAGS: readonly Spot[] = [[1.5, -9.7], [1.5, 9.7], [1.5, -17], [1.5, 17], [1.5, -27], [1.5, 27], [1.5, -37], [1.5, 37]];
const GATE_U = 1;
/** the dragons sit on the tops of the perches (5.36 of its model) and look out over the wall */
const PERCH_TOP = 5.36;
export const SEAT_SIZE = SIZE.perch;
export const SEATS = PERCHES.map(([u, z]) => ({ u, z, y: mountainHigh(u, z) + PERCH_TOP * SIZE.perch, turn: 0 }));
/** the eggs lie on the straw, this high in the model of the nest */
const STRAW = 0.3;

export const xOf = (u: number): number => FRONT - u;

export function things(): Thing[] {
  const on = (model: string, u: number, z: number, scale: number, lift = 0, turn: number = QUARTER): Thing => ({ model, u, z, y: mountainHigh(u, z) + lift, scale, turn });
  return [
    on("dragon-gate", GATE_U, 0, SIZE.gate),
    ...NESTS.flatMap((n, i) => [on("dragon-nest", n.u, n.z, n.size, 0, i), on(`dragon-eggs-${n.kind}`, n.u, n.z, n.size, STRAW * n.size, i)]),
    ...CAVES.map((c) => on("dragon-cave", c.u, c.z, SIZE.cave, 0, c.turn)),
    ...PERCHES.map(([u, z]) => on("dragon-perch", u, z, SIZE.perch)),
    ...BOWLS.map(([u, z]) => on("dragon-bowl", u, z, SIZE.bowl)),
    ...FLAGS.map(([u, z]) => on("dragon-flag", u, z, SIZE.flag)),
    ...GREENS.map((g): Thing => ({ model: g.model, u: g.u, z: g.z, y: g.high - (isBunch(g.model) ? STEMS_IN : 0), scale: g.scale, turn: g.turn })),
  ];
}
/** the round of the ground each thing takes: nothing grows and no stone lies there */
const ROOM = { nest: 2.15, cave: 4.6, perch: 1.6, bowl: 1.1, lantern: 0.5, gate: 1.6, mine: 7.5 } as const;
export const GREENS: readonly Green[] = greens([
  ...NESTS.map((n) => ({ u: n.u, z: n.z, round: ROOM.nest * n.size })),
  ...CAVES.map((c) => ({ u: c.u, z: c.z, round: ROOM.cave })),
  ...PERCHES.map(([u, z]) => ({ u, z, round: ROOM.perch })),
  ...BOWLS.map(([u, z]) => ({ u, z, round: ROOM.bowl })),
  ...[-1, 1].map((side) => ({ u: GATE_U, z: side * 4.3, round: ROOM.gate })),
  { u: MINE.u, z: SHAFT.front + 2, round: ROOM.mine },
]);
export const BOWL_SIZE = SIZE.bowl;

/** a fire: where its foot is, how big it is, how it is turned, and how far its light reaches from `glow` over the foot */
export type Fire = { u: number; y: number; z: number; size: number; turn: number; reach: number; glow: number };
const FIRE = { bowl: { lift: 1.02, size: 1.5, reach: 8, glow: 0.95 }, cave: { lift: 0.25, size: 1.9, back: 0.5, reach: 6.5, glow: 1.05 } } as const;
export const FIRES: readonly Fire[] = [
  ...BOWLS.map(([u, z], n): Fire => ({ u, y: mountainHigh(u, z) + FIRE.bowl.lift * SIZE.bowl, z, size: FIRE.bowl.size, turn: n, reach: FIRE.bowl.reach, glow: FIRE.bowl.glow })),
  ...CAVES.map((c): Fire => ({ u: c.u + Math.sin(c.turn) * FIRE.cave.back, y: mountainHigh(c.u, c.z) + FIRE.cave.lift, z: c.z - Math.cos(c.turn) * FIRE.cave.back, size: FIRE.cave.size, turn: c.turn + QUARTER, reach: FIRE.cave.reach, glow: FIRE.cave.glow })),
];

/* ---------- the bodies ---------- */

export type DragonBody = { min: readonly [number, number, number]; max: readonly [number, number, number]; name: string; step: boolean };
/** the measures of the models that are bodies, before they are made larger */
const BODY = { nest: { radius: 1.75, high: 0.95 }, post: { off: 1.45, half: 0.4, from: -1.4, to: 0.5, high: 2 }, hood: { half: 2.2, from: -1.75, to: 0.95, y0: 1.95, y1: 3.65 }, pillar: { off: 2.5, half: 0.6, high: 4 }, beam: { half: 3.5, deep: 0.8, y0: 4, y1: 5.18 }, shaft: 0.7, cap: { half: 0.95, y0: 5, y1: 5.36 }, bowl: { half: 0.6, high: 1.25 }, lantern: { half: 0.2, high: 2 } } as const;

/** the rock is a body this far from what is walked (the hero and the camera behind come no farther) */
const ROCK_NEAR = 12;
const GROUND = { deep: LAND.deep, half: EDGE.side + ROCK_NEAR } as const;
/** the ground as bodies: blocks of one height that lie together are one body. what is walked is stood on, the rock is not */
function groundBodies(add: (name: string, u0: number, u1: number, high: number, z0: number, z1: number, step: boolean) => void): void {
  const wide = GROUND.half * 2;
  /** the height of a block that is a body (the rock less than nothing), and nothing where there is none */
  const kind = new Float32Array(GROUND.deep * wide);
  for (let i = 0; i < GROUND.deep; i++)
    for (let j = 0; j < wide; j++) {
      const [u, z] = [i + 1 / 2, j - GROUND.half + 1 / 2];
      const walked = walkedHigh(u, z);
      kind[i * wide + j] = walked ?? (fromWalked(u, z) < ROCK_NEAR ? -mountainHigh(u, z) : 0);
    }
  for (let i = 0; i < GROUND.deep; i++)
    for (let j = 0; j < wide; j++) {
      const k = kind[i * wide + j];
      if (k === 0) continue;
      let to = j + 1;
      while (to < wide && kind[i * wide + to] === k) to++;
      let end = i + 1;
      while (end < GROUND.deep && kind.subarray(end * wide + j, end * wide + to).every((other) => other === k)) end++;
      for (let n = i; n < end; n++) kind.fill(0, n * wide + j, n * wide + to);
      add(k > 0 ? "ground" : "rock", i, end, Math.abs(k), j - GROUND.half, to - GROUND.half, k > 0);
    }
}

/** the things that stop the hero */
export function thingBodies(): DragonBody[] {
  const out: DragonBody[] = [];
  const box = (name: string, u0: number, u1: number, y0: number, y1: number, z0: number, z1: number): void => void out.push({ name, step: false, min: [FRONT - u1, y0, z0], max: [FRONT - u0, y1, z1] });
  // (each thing has its number in the names of its bodies: `nest.3`, `cave.2.hood`)
  for (const [i, n] of NESTS.entries()) {
    const y = mountainHigh(n.u, n.z);
    for (const s of towerStrips({ x: n.u, z: n.z, radius: BODY.nest.radius * n.size })) box(`nest.${i}`, s.x - s.sx / 2, s.x + s.sx / 2, y, y + BODY.nest.high * n.size, s.z - s.sz / 2, s.z + s.sz / 2);
  }
  for (const [i, c] of CAVES.entries()) {
    const [k, y] = [SIZE.cave, mountainHigh(c.u, c.z)];
    // (the way its mouth looks, as steps of u and z; its side lies across that)
    const [fu, fz] = [-Math.round(Math.sin(c.turn)), Math.round(Math.cos(c.turn))];
    const part = (name: string, side0: number, side1: number, from: number, to: number, y0: number, y1: number): void => {
      const [u, z] = [[from * fu + side0 * fz, to * fu + side1 * fz], [from * fz + side0 * fu, to * fz + side1 * fu]].map((p) => p.map((v) => v * k));
      box(name, c.u + Math.min(...u), c.u + Math.max(...u), y + y0 * k, y + y1 * k, c.z + Math.min(...z), c.z + Math.max(...z));
    };
    for (const side of [-1, 1]) part(`cave.${i}`, side * BODY.post.off - BODY.post.half, side * BODY.post.off + BODY.post.half, BODY.post.from, BODY.post.to, 0, BODY.post.high);
    part(`cave.${i}.hood`,-BODY.hood.half, BODY.hood.half, BODY.hood.from, BODY.hood.to, BODY.hood.y0, BODY.hood.y1);
  }
  const g = SIZE.gate;
  for (const side of [-1, 1]) box("gate", GATE_U - BODY.pillar.half * g, GATE_U + BODY.pillar.half * g, 0, BODY.pillar.high * g, (side * BODY.pillar.off - BODY.pillar.half) * g, (side * BODY.pillar.off + BODY.pillar.half) * g);
  box("gate.beam", GATE_U - BODY.beam.deep * g, GATE_U + BODY.beam.deep * g, BODY.beam.y0 * g, BODY.beam.y1 * g, -BODY.beam.half * g, BODY.beam.half * g);
  for (const [i, [u, z]] of PERCHES.entries()) {
    const [k, y] = [SIZE.perch, mountainHigh(u, z)];
    box(`perch.${i}`,u - BODY.shaft * k, u + BODY.shaft * k, y, y + BODY.cap.y0 * k, z - BODY.shaft * k, z + BODY.shaft * k);
    box(`perch.${i}.cap`,u - BODY.cap.half * k, u + BODY.cap.half * k, y + BODY.cap.y0 * k, y + BODY.cap.y1 * k, z - BODY.cap.half * k, z + BODY.cap.half * k);
  }
  for (const [i, [u, z]] of BOWLS.entries()) {
    const [k, y] = [SIZE.bowl, mountainHigh(u, z)];
    box(`bowl.${i}`,u - BODY.bowl.half * k, u + BODY.bowl.half * k, y, y + BODY.bowl.high * k, z - BODY.bowl.half * k, z + BODY.bowl.half * k);
  }
  for (const [i, l] of MINE_LANTERNS.entries()) box(`lantern.${i}`, l.u - BODY.lantern.half, l.u + BODY.lantern.half, MINE.high, MINE.high + BODY.lantern.high, l.z - BODY.lantern.half, l.z + BODY.lantern.half);
  for (const [i, g] of GREENS.entries()) if (g.body) box(`green.${i}`, g.u - g.body.half, g.u + g.body.half, g.high, g.high + g.body.high, g.z - g.body.half, g.z + g.body.half);
  for (const b of mineBodies()) out.push({ ...b, step: false });
  return out;
}
/** the rock over the shaft of the mine */
function roofBodies(): DragonBody[] {
  const out: DragonBody[] = [];
  for (let u = MINE.u - SHAFT.half; u < MINE.u + SHAFT.half; u++)
    for (let z: number = SHAFT.back; z < SHAFT.front; z++) {
      const roof = roofAt(u + 1 / 2, z + 1 / 2);
      if (roof) out.push({ name: "roof", step: false, min: [FRONT - u - 1, roof.from, z], max: [FRONT - u, roof.to, z + 1] });
    }
  return out;
}

/** everything of the dwelling that stops the hero or is stood on: the ground, the rock beside it, and the things */
export function dragonBodies(): DragonBody[] {
  if (!dragonsHere()) return [];
  const out: DragonBody[] = [];
  groundBodies((name, u0, u1, high, z0, z1, step) => void out.push({ name, step, min: [FRONT - u1, 0, z0], max: [FRONT - u0, high, z1] }));
  return [...out, ...roofBodies(), ...thingBodies()];
}
