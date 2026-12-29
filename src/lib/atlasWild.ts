import type { AtlasMountain, AtlasRect, AtlasWild } from "@kit/components/castle-atlas";
import { FALL, LAND, MINE, PADS, SHAFT, WAYS, mountainHigh, walkedHigh } from "@/castle/outer/dragons/mountain";
import { CAVES, DRAGONS, FRONT, NESTS, ROAD, ROADS_TO, SEATS, dragonsHere, wayAt, xOf } from "@/castle/outer/dragons/plan";
import { FENCE, RIVER_BEYOND, STUMP } from "@/castle/outer/site/data";
import { SEA } from "@/world/far";

/**
 * the world past the village as the atlas draws it: the mountain of the dragons with the road to it, the fence of the village with its wicket gate, the sea of the east with its beach, the old
 * stump. all of it is told from the world's own data, so the map is the world and not a picture of its own. it is there in the new look only, as the mountain itself is
 */

type Pt = [number, number];

/** the mountain is drawn as an old map draws one, seen a little from the south: a point `high` blocks up stands this share of its height farther north on the page */
const TILT = 0.3;
/** the side of a cell the heights of the rock are told by, in blocks */
const CELL = 2;
/** a height as one letter: this many blocks a step, "0" is the ground */
const STEP = 2.4;
const LETTERS = 36;

/** what the spread of the mountain shows: the dwelling with the peaks round it, and the end of the road */
const MOUNTAIN_SEEN: AtlasRect = { x0: FRONT - 118, x1: FRONT + 34, z0: -66, z1: 60 };
/** how far the whole map goes: past the peaks in the west, out to the sea in the east, past the fence in the south */
export const WORLD_SEEN = { x0: FRONT - 112, x1: 104, z1: 78 } as const;
/** the parts of the world out of the fog: the village inside its fence with the shore and the sea, the road, the mountain */
const OPEN: AtlasRect[] = [
  { x0: -76, x1: 200, z0: -200, z1: 200 },
  { x0: FRONT, x1: -76, z0: -26, z1: 36 },
  { x0: FRONT - 104, x1: FRONT, z0: -60, z1: 54 },
];

const lifted = (x: number, z: number, high: number): Pt => [x, z - high * TILT];
/** a point of the world as it stands on the page: up on the mountain it is moved by its height */
export function onPage(x: number, z: number): Pt {
  const u = FRONT - x;
  return dragonsHere() && u >= 0 && u < LAND.deep && Math.abs(z) < LAND.half ? lifted(x, z, mountainHigh(u, z)) : [x, z];
}

/** the heights of the rock, a letter for a cell, from the north-west: told once, for they never change */
let rows: string[] | null = null;
function heights(): string[] {
  if (rows) return rows;
  const made: string[] = [];
  for (let z = -LAND.half; z < LAND.half; z += CELL) {
    let row = "";
    for (let x = FRONT - LAND.deep; x < FRONT; x += CELL) row += Math.min(LETTERS - 1, Math.round(mountainHigh(FRONT - x - CELL / 2, z + CELL / 2) / STEP)).toString(LETTERS);
    made.push(row);
  }
  rows = made;
  return made;
}

const ON_WALLS = /^wall/;

function mountain(): AtlasMountain {
  const at = (u: number, z: number): Pt => lifted(xOf(u), z, walkedHigh(u, z) ?? mountainHigh(u, z));
  return {
    frame: MOUNTAIN_SEEN,
    relief: { x0: DRAGONS.x0, z0: DRAGONS.z0, cell: CELL, step: STEP, tilt: TILT, rows: heights() },
    // the flat places, the lower first, so a higher one lies over it as it does in the world; the pool is water, the shaft of the mine is dark and drawn by the mine
    flats: PADS.filter((p) => p.name !== "pool" && p.name !== "mine.shaft" && !ON_WALLS.test(p.name))
      .map((p) => ({ high: p.high, ...("round" in p ? { x0: xOf(p.u + p.round), x1: xOf(p.u - p.round), z0: p.z - p.round, z1: p.z + p.round, round: true } : { x0: xOf(p.u1), x1: xOf(p.u0), z0: p.z0, z1: p.z1, round: false }) }))
      .sort((a, b) => a.high - b.high),
    ways: WAYS.map((w) => ({ from: lifted(xOf(w.from[0]), w.from[1], w.from[2]), to: lifted(xOf(w.to[0]), w.to[1], w.to[2]), wide: w.wide, steps: w.from[2] !== w.to[2] })),
    pools: PADS.flatMap((p) => (p.name === "pool" && "round" in p ? [{ at: lifted(xOf(p.u), p.z, p.high), r: p.round }] : [])),
    fall: { top: lifted(xOf(FALL.u + 1), FALL.z, FALL.high), foot: lifted(xOf(FALL.u), FALL.z, 2) },
    gate: at(1, 0),
    mine: at(MINE.u, SHAFT.front + 1),
    caves: CAVES.map((c) => at(c.u, c.z)),
    nests: NESTS.map((n) => ({ at: at(n.u, n.z), size: n.size, kind: n.kind })),
    dragons: SEATS.map((s) => lifted(xOf(s.u), s.z, walkedHigh(s.u, s.z) ?? 0)),
  };
}

/** the middle of the road from the end of the village's own road to the court of the dragons */
function road(): Pt[] {
  const [out, turn] = [ROADS_TO[ROADS_TO.length - 1], ROADS_TO[ROADS_TO.length - 2]];
  const x = (turn.x0 + turn.x1) / 2;
  const z = (out.z0 + out.z1) / 2;
  const bends: Pt[] = [];
  for (let at: number = ROAD.x0; at > FRONT; at -= 4) bends.push([at, wayAt(at).z]);
  return [[out.x1, z], [x, z], [x, 0], ...bends, [FRONT - 3, 0]];
}

/** the fence of the village: open to the sea, as it is in the world (site/fence.ts, `onShore`), so it goes from the south end of the shore round the village to its north end */
function fence(): Pt[] {
  const [first, second, ...rest] = FENCE.corners.map(([x, z]) => [x, z] as Pt);
  return [[SEA.west, SEA.south], second, first, ...rest.reverse(), [SEA.west, SEA.north - SEA.sand]];
}

/** all that lies past the village, or nothing where the old look has no such place */
export function atlasWild(): AtlasWild | undefined {
  if (!dragonsHere()) return undefined;
  const sea: AtlasRect[] = [
    { x0: SEA.west, x1: SEA.far, z0: SEA.north, z1: SEA.south },
    { x0: SEA.head, x1: SEA.far, z0: SEA.south, z1: SEA.far },
  ];
  return {
    mountain: mountain(),
    road: { points: road(), wide: ROAD.z1 - ROAD.z0 },
    river: RIVER_BEYOND.map((r) => ({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1 })),
    sea,
    beach: [
      { x0: SEA.west - SEA.beach, x1: SEA.west, z0: SEA.north - SEA.sand, z1: SEA.south },
      { x0: SEA.west, x1: SEA.far, z0: SEA.north - SEA.sand, z1: SEA.north },
    ],
    fence: fence(),
    wicket: [FENCE.wicket.x, FENCE.wicket.z],
    stump: [STUMP.at[0], STUMP.at[1]],
    open: OPEN,
  };
}
