import type { Progress } from "@/lessons/engine";
import { HOUSE_WHICH, PLOTS, VILLAGE_SQUARE, builtSpots, layoutOf, siteSizeOf } from "@/lessons/topics/plots";
import { treeBlocks } from "@/world/layout";
import { between, makeRng } from "@/world/rng";
import type { Gate } from "@/castle/walk/gates";
import type { Seat } from "@/castle/types";
import { BENCH } from "@/castle/outer/site/data";
import type { MaterialId } from "@/world/materials";
import { GROUND_TOP, type BuildPart, type FlowerVariety, type Picture, type Vec2, type Vec3, type Word, SIGN_OUT } from "@/world/vocabulary";
import { boardOf, doorGate, doorOf, gateOf, groundOfHouse, houseWords, insideOf, petOf, turned, yardPath, yardRect, HOUSE, YARD, type Facing, type Rect, type VillageHouse } from "./villageHouse";

export { boardOf, doorOf, gateOf, groundOfHouse, houseWords, insideOf, petOf, turned, yardPath, yardRect, HOUSE, YARD, type Facing, type Rect, type VillageHouse };

/**
 * the village of the rabbits (the owner's decisions of 22.12.2026, docs/KIDS-TRAINING.md 2.1): one village on this bank of the river. a big square paved with slabs of sandstone in the
 * middle, with a fountain in its middle, benches, lamps and bushes, and the houses round it, each with a yard in front of it and the yard's gate on the square: the four houses of the
 * trainings (addition, subtraction, multiplication, division; the key of action at the board inside opens the page of the training) and the houses of the villagers, each open to walk
 * into, with a door that opens and shuts. roads of tiles go out of the square: north to the path and its bridge, south to the six plots of sand where the child builds (the sandbox), west
 * and east to the sites of the houses that the child builds in the trainings (src/lessons/topics/plots.ts, `SITE_PLACES`), and from the north road east to the bridge of the camp. a wood
 * all round. this file says where each thing stands and draws the roads, the square, the houses and the wood as words of the world; the houses themselves are src/lib/villageHouse.ts,
 * the plots of sand src/lib/sandboxYard.ts.
 */

const HALF = 0.5;
/** the cells a rectangle of whole cells covers, by its first and last cell each way */
const cellsRect = (x: Vec2, z: Vec2): Rect => ({ x0: x[0] - HALF, x1: x[1] + HALF, z0: z[0] - HALF, z1: z[1] + HALF });

/* ---------------------------------------------------------------- the roads */

/** the roads of the village, each as its first and last cell along x and z */
export const ROADS: readonly { id: string; x: Vec2; z: Vec2 }[] = [
  // north from the square, between the houses of addition and subtraction, to the path of tiles that goes on to the bridge and the castle (src/castle/outer/site/data.ts, PATH)
  { id: "north", x: [-1, 1], z: [-11, 2] },
  // south from the square, between the houses of multiplication and division, across the lane, between the plots of sand
  { id: "south", x: [-1, 1], z: [20, 50] },
  // from the south corners of the square, west and east past the houses of the villagers, to the sites of the houses that are built; the sites of the north have their signs on them
  { id: "west", x: [-41, -12], z: [18, 19] },
  { id: "east", x: [12, 41], z: [18, 19] },
  // from the north-east corner of the square east to the gate of the third house of the villagers
  { id: "north-east", x: [12, 23], z: [3, 4] },
  // the lane in front of the sites of the south and of the plots of sand
  { id: "lane", x: [-41, 41], z: [34, 35] },
  // north-east to the bridge over the river to the training camp: from the end of the road of the north, behind the house of subtraction, then north to the bridge
  { id: "back", x: [2, 23], z: [-11, -10] },
  { id: "camp", x: [21, 23], z: [-22, -12] },
];

/** a cell of the ground as a text, so a cell is laid once */
const cellKey = (x: number, z: number): string => `${x},${z}`;

/** whether a cell is on the square */
export const onSquare = (x: number, z: number): boolean => Math.abs(x - VILLAGE_SQUARE.x) <= VILLAGE_SQUARE.half[0] && Math.abs(z - VILLAGE_SQUARE.z) <= VILLAGE_SQUARE.half[1];

/** the tiles of the roads, each cell once; on the square its own paving is laid (`squareTiles`) */
export function roadTiles(): Vec2[] {
  const seen = new Set<string>();
  const out: Vec2[] = [];
  for (const road of ROADS) {
    for (let x = road.x[0]; x <= road.x[1]; x++) {
      for (let z = road.z[0]; z <= road.z[1]; z++) {
        const key = cellKey(x, z);
        if (onSquare(x, z) || seen.has(key)) continue;
        seen.add(key);
        out.push([x, z]);
      }
    }
  }
  return out;
}

/* ---------------------------------------------------------------- the square */

/**
 * the fountain in the middle of the square (the owner's word of 22.12.2026: "why is a plain tree in the middle? put a fountain, with water as in Minecraft"): a basin of stone, seven blocks
 * each way with a low rim, its pool of blocks of water on a floor of stone, and a pillar in its middle with a bowl of water on it, water running over the bowl's four sides into the pool.
 * the water is the world's own (src/world/water.ts), the river's: blue, seen through, its picture of points moving. the rim is a block of 0.7 high, jumped onto; the water is waded through
 */
export const FOUNTAIN = { half: 3, rim: 0.7, floor: 0.06, water: 0.55, pillar: 2, bowl: 2.2, bowlFoot: 0.12, bowlWall: 0.2, bowlHigh: 0.3, bowlWater: 0.24, spout: [0.4, 0.5] as Vec2, jet: [0.26, 0.25] as Vec2, fall: 0.22, fallOut: 1.2 } as const;
/** the beds of grass in the corners of the square, each with a bush in its middle and flowers in its corners: their middles, and how many cells they reach from them */
export const SQUARE_BEDS: readonly { at: Vec2; pink: boolean; tall: boolean; flowers: readonly FlowerVariety[] }[] = [
  { at: [-9, 7], pink: true, tall: false, flowers: [0, 1, 1, 0] },
  { at: [9, 7], pink: false, tall: true, flowers: [2, 0, 0, 2] },
  { at: [-9, 15], pink: false, tall: true, flowers: [1, 2, 2, 1] },
  { at: [9, 15], pink: true, tall: false, flowers: [0, 2, 2, 0] },
];
const BED_REACH = 1;
/** the two benches of the square, west and east of the fountain, each looking at it, by the middle of the seat */
export const SQUARE_BENCHES: readonly { at: Vec2; facing: Vec2 }[] = [
  { at: [-6.5, 11], facing: [1, 0] },
  { at: [6.5, 11], facing: [-1, 0] },
];
/** the lamps of the square: at the corners of a box round the fountain, this far from its middle across and along */
const SQUARE_LAMP: Vec2 = [4.5, 4.5];

const inFountain = (x: number, z: number): boolean => Math.abs(x - VILLAGE_SQUARE.x) <= FOUNTAIN.half && Math.abs(z - VILLAGE_SQUARE.z) <= FOUNTAIN.half;
const inBed = (x: number, z: number): boolean => SQUARE_BEDS.some((b) => Math.abs(x - b.at[0]) <= BED_REACH && Math.abs(z - b.at[1]) <= BED_REACH);

/** the paving of the square: every cell of its rectangle but the fountain's and the beds of grass */
export function squareTiles(): Vec2[] {
  const { x: cx, z: cz, half } = VILLAGE_SQUARE;
  const out: Vec2[] = [];
  for (let x = cx - half[0]; x <= cx + half[0]; x++) for (let z = cz - half[1]; z <= cz + half[1]; z++) if (!inFountain(x, z) && !inBed(x, z)) out.push([x, z]);
  return out;
}

/** where the lamps of the square stand: round the fountain, on the four corners of a box about it */
export function squareLamps(): Vec2[] {
  const { x, z } = VILLAGE_SQUARE;
  return [-1, 1].flatMap((sx) => [-1, 1].map((sz): Vec2 => [x + sx * SQUARE_LAMP[0], z + sz * SQUARE_LAMP[1]]));
}

const piece = (material: MaterialId, at: Vec3, size: Vec3): BuildPart => ({ kind: "box", material, at, size });

/** the fountain as parts of a building of the world, in the cells of the world */
function fountainParts(): BuildPart[] {
  const { x: cx, z: cz } = VILLAGE_SQUARE;
  const f = FOUNTAIN;
  const parts: BuildPart[] = [];
  const pool = f.half - 1;
  for (let a = -f.half; a <= f.half; a++) {
    for (let b = -f.half; b <= f.half; b++) {
      const [x, z] = [cx + a, cz + b];
      if (Math.max(Math.abs(a), Math.abs(b)) === f.half) {
        parts.push(piece("stone", [x, GROUND_TOP + f.rim / 2, z], [1, f.rim, 1]));
        continue;
      }
      parts.push(piece("stone", [x, GROUND_TOP + f.floor / 2, z], [1, f.floor, 1]));
      if (a !== 0 || b !== 0) parts.push(piece("water", [x, GROUND_TOP + f.floor + f.water / 2, z], [1, f.water, 1]));
    }
  }
  if (pool < 1) throw new RangeError("the fountain has no pool");
  // the pillar, the bowl on it with its four walls and its water, the spout in its middle with a jet of water, and the water running over the bowl's sides into the pool
  for (let y = 1; y <= f.pillar; y++) parts.push({ kind: "block", material: "stone", at: [cx, y, cz] });
  const foot = GROUND_TOP + f.pillar;
  parts.push(piece("stone", [cx, foot + f.bowlFoot / 2, cz], [f.bowl, f.bowlFoot, f.bowl]));
  const wallY = foot + f.bowlFoot + f.bowlHigh / 2;
  const edge = f.bowl / 2 - f.bowlWall / 2;
  for (const s of [-1, 1]) {
    parts.push(piece("stone", [cx + s * edge, wallY, cz], [f.bowlWall, f.bowlHigh, f.bowl]));
    parts.push(piece("stone", [cx, wallY, cz + s * edge], [f.bowl - f.bowlWall * 2, f.bowlHigh, f.bowlWall]));
  }
  const inner = f.bowl - f.bowlWall * 2;
  parts.push(piece("water", [cx, foot + f.bowlFoot + f.bowlWater / 2, cz], [inner, f.bowlWater, inner]));
  parts.push(piece("stone", [cx, foot + f.bowlFoot + f.spout[1] / 2, cz], [f.spout[0], f.spout[1], f.spout[0]]));
  parts.push(piece("water", [cx, foot + f.bowlFoot + f.spout[1] + f.jet[1] / 2, cz], [f.jet[0], f.jet[1], f.jet[0]]));
  const poolTop = GROUND_TOP + f.floor + f.water;
  const fallTop = foot + f.bowlFoot + f.bowlHigh;
  const fallY = (poolTop + fallTop) / 2;
  const fallHigh = fallTop - poolTop;
  for (const [dx, dz] of [
    [f.fallOut, 0],
    [-f.fallOut, 0],
    [0, f.fallOut],
    [0, -f.fallOut],
  ])
    parts.push(piece("water", [cx + dx, fallY, cz + dz], [f.fall, fallHigh, f.fall]));
  return parts;
}

/** a bench of the square, as parts of a building: the seat, two legs and the back, the same bench as those of the path (src/castle/outer/site/scatter.ts) */
function benchParts(bench: (typeof SQUARE_BENCHES)[number]): BuildPart[] {
  const [cx, cz] = bench.at;
  const swap = Math.abs(bench.facing[0]) === 1;
  // u runs along the bench, v the way the seat looks
  const put = (material: "planks" | "log", u: number, v: number, du: number, dv: number, foot: number, high: number): BuildPart => {
    const x = cx + (swap ? v * bench.facing[0] : u);
    const z = cz + (swap ? u : v * bench.facing[1]);
    return piece(material, [x, GROUND_TOP + foot + high / 2, z], swap ? [dv, high, du] : [du, high, dv]);
  };
  const base = BENCH.seat - BENCH.thick;
  const legIn = BENCH.length / 2 - BENCH.leg / 2 - BENCH.thick;
  const backOff = BENCH.depth / 2 - BENCH.thick / 2;
  return [
    put("planks", 0, 0, BENCH.length, BENCH.depth, base, BENCH.thick),
    put("log", -legIn, 0, BENCH.leg, BENCH.depth - BENCH.thick, 0, base),
    put("log", legIn, 0, BENCH.leg, BENCH.depth - BENCH.thick, 0, base),
    put("planks", 0, -backOff, BENCH.length, BENCH.thick, BENCH.seat, BENCH.back),
  ];
}

/** the benches of the square as seats of the walk: the place under the seat, its height, and the point it looks at (the fountain) */
export const VILLAGE_SEATS: readonly Seat[] = SQUARE_BENCHES.map((b, n) => ({
  id: `square.bench.${n}`,
  at: [b.at[0], 0, b.at[1]],
  height: BENCH.seat,
  look: [VILLAGE_SQUARE.x, BENCH.seat + 1, VILLAGE_SQUARE.z],
  layer: "always",
}));

/** the square as words of the world: its paving, the fountain, the benches, the lamps, and the beds of grass with their bushes and flowers */
function squareWords(): Word[] {
  const parts = [...fountainParts(), ...SQUARE_BENCHES.flatMap(benchParts)];
  const flowers: [number, number, FlowerVariety][] = SQUARE_BEDS.flatMap((b) =>
    [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ].map(([a, c], n): [number, number, FlowerVariety] => [b.at[0] + a * BED_REACH, b.at[1] + c * BED_REACH, b.flowers[n]]),
  );
  return [
    { word: "decor", tiles: squareTiles(), paving: "squareTile", standing: true },
    { word: "build", parts, placed: parts.length, building: 0 },
    { word: "decor", flowers, lamps: squareLamps(), standing: true },
    ...SQUARE_BEDS.map((b): Word => ({ word: "bush", at: b.at, ...(b.tall ? { tall: true } : {}), ...(b.pink ? { pink: true } : {}) })),
  ];
}

/* ---------------------------------------------------------------- the houses round the square */

/**
 * the houses that stand round the square, their yards on it (the owner's words of 22.12.2026: "where is the central square with the houses round it?", "more room between the houses, a
 * yard in front of each with a bush or a few flowers, all different"), made in the manner of the houses the child builds (src/lib/villageHouse.ts): the four houses of the trainings,
 * addition and subtraction on the north side and multiplication and division on the south, the houses of two villagers at the west and the east sides, and the third north-east of the
 * square, at the end of a road of its own. each yard reaches from the porch to the edge of the square or of the road, with its gate on it
 */
export const VILLAGE_HOUSES: readonly VillageHouse[] = [
  {
    id: "training-addition",
    kind: "training",
    topic: "addition",
    sign: "plus",
    at: [-9, -5],
    door: 0,
    look: { walls: "plaster", base: "stone", roof: "roofPink" },
    yard: {
      bushes: [{ at: [-2.5, 5.5], pink: true }],
      beds: [{ at: [2.5, 5.5], size: [2, 2] }],
      flowers: [
        [2, 5, 0],
        [3, 5, 0],
        [2, 6, 0],
        [3, 6, 0],
      ],
    },
  },
  {
    id: "training-subtraction",
    kind: "training",
    topic: "subtraction",
    sign: "minus",
    at: [9, -5],
    door: 0,
    look: { walls: "planks", base: "stone", roof: "roofBlue" },
    yard: {
      bushes: [{ at: [2.5, 5.5], tall: true }],
      beds: [{ at: [-2.5, 5.5], size: [2, 2] }],
      flowers: [
        [-3, 5, 1],
        [-2, 5, 1],
        [-3, 6, 1],
        [-2, 6, 1],
      ],
    },
  },
  {
    id: "training-multiplication",
    kind: "training",
    topic: "multiplication",
    sign: "times",
    at: [-9, 27],
    door: 2,
    look: { walls: "planks", base: "stone", roof: "roofPink" },
    yard: {
      bushes: [{ at: [2.5, 5.5] }],
      beds: [{ at: [-2, 5.5], size: [3, 2] }],
      // two rows of three
      flowers: [
        [-3, 5, 2],
        [-2, 5, 2],
        [-1, 5, 2],
        [-3, 6, 2],
        [-2, 6, 2],
        [-1, 6, 2],
      ],
    },
  },
  {
    id: "training-division",
    kind: "training",
    topic: "division",
    sign: "share",
    at: [9, 27],
    door: 2,
    look: { walls: "plaster", base: "stone", roof: "roofBlue" },
    yard: {
      bushes: [{ at: [-2.5, 5.5] }],
      beds: [{ at: [2.5, 5.5], size: [2, 2] }],
      // four flowers in two equal rows of two kinds
      flowers: [
        [2, 5, 0],
        [2, 6, 0],
        [3, 5, 1],
        [3, 6, 1],
      ],
    },
  },
  {
    id: "home-1",
    kind: "home",
    at: [-19, 11],
    door: 1,
    look: { walls: "planks", base: "stone", roof: "roofPink" },
    blanket: "roofBlue",
    rug: "roofBlue",
    pet: { animal: "cat", fur: "ginger", trim: "none", pose: "lie", onBed: false },
    pictures: ["home.butterfly", "home.sierpinski", "home.sea"],
    yard: {
      bushes: [{ at: [-2.5, 5.5], tall: true, pink: true }],
      beds: [{ at: [2.5, 5.5], size: [2, 2] }],
      flowers: [
        [2, 5, 0],
        [3, 5, 1],
        [2, 6, 2],
        [3, 6, 0],
      ],
    },
  },
  {
    id: "home-2",
    kind: "home",
    at: [19, 11],
    door: 3,
    look: { walls: "plaster", base: "stone", roof: "roofBlue" },
    blanket: "roofPink",
    rug: "roofPink",
    pet: { animal: "bunny", fur: "grey", trim: "bow", pose: "sit", onBed: false },
    pictures: ["home.tangram", "home.honeycomb", "home.flowerpot"],
    yard: {
      bushes: [{ at: [2.5, 5.5], pink: true }],
      beds: [],
      flowers: [
        [-3, 5, 0],
        [-2, 6, 0],
        [-3, 6, 2],
        [-2, 5, 2],
      ],
    },
  },
  {
    id: "home-3",
    kind: "home",
    at: [23, -5],
    door: 0,
    look: { walls: "stone", base: "brick", roof: "roofPink" },
    blanket: "flowerBox",
    rug: "roofBlue",
    pet: { animal: "cat", fur: "black", trim: "scarf", pose: "sit", onBed: true },
    pictures: ["home.pythagoras", "home.rainbow", "home.bunny"],
    yard: {
      bushes: [{ at: [-2.5, 5.5] }, { at: [2.5, 5.5], pink: true }],
      beds: [],
      // white flowers along both sides of the path
      flowers: [
        [-1, 5, 1],
        [-1, 6, 1],
        [1, 5, 1],
        [1, 6, 1],
      ],
    },
  },
];

/** the houses of the villagers, and the houses of the trainings */
export const VILLAGER_HOMES = VILLAGE_HOUSES.filter((house): house is Extract<VillageHouse, { kind: "home" }> => house.kind === "home");
export const TRAINING_HOUSES = VILLAGE_HOUSES.filter((house): house is Extract<VillageHouse, { kind: "training" }> => house.kind === "training");

/** the doors of the houses, as the walk takes them (src/castle/walk/gates.ts) */
export const VILLAGE_GATES: readonly Gate[] = VILLAGE_HOUSES.map(gateOf);

/** the door of a house the child built looks south, to its gate and its sign (src/lessons/topics/big-house/plan.ts) */
const BUILT_DOOR: Facing = 0;

/** the doors of the walk with the progress of a child: those of the houses round the square, and the door of every house the child built on its site, which opens with F as well */
export function villageGates(progress: Progress): Gate[] {
  return [...VILLAGE_GATES, ...builtSpots(progress).map((spot) => doorGate(`door.built.${spot.id}`, spot.at, BUILT_DOOR))];
}

/* ---------------------------------------------------------------- the plots of sand */

/** the six plots where the child builds houses and gardens: each six cells by six, by its first and last cell each way, south of the lane */
export const BUILD_PLOTS: readonly { id: string; x: Vec2; z: Vec2 }[] = [
  { id: "build-1", x: [-8, -3], z: [37, 42] },
  { id: "build-2", x: [3, 8], z: [37, 42] },
  { id: "build-3", x: [-16, -11], z: [37, 42] },
  { id: "build-4", x: [11, 16], z: [37, 42] },
  { id: "build-5", x: [-8, -3], z: [45, 50] },
  { id: "build-6", x: [3, 8], z: [45, 50] },
];

/* ---------------------------------------------------------------- what may stand where */

/**
 * what may be put on a point of the village (the owner's decision of 22.12.2026): on a plot of sand anything (houses and gardens); on a site of a house of a lesson only flowers; nowhere else
 * anything. for the building in the village to come: the rule is here, and a site keeps its place whatever is built
 */
export function placeOn(progress: Progress, x: number, z: number): "build" | "flowers" | null {
  if (BUILD_PLOTS.some((p) => inRect(cellsRect(p.x, p.z), x, z))) return "build";
  const layout = layoutOf(siteSizeOf(progress));
  for (const [row] of PLOTS.entries()) {
    for (const which of HOUSE_WHICH) {
      const [sx, sz] = layout.site(row, which);
      if (Math.abs(x - sx) <= layout.size[0] / 2 && Math.abs(z - sz) <= layout.size[1] / 2) return "flowers";
    }
  }
  return null;
}

/** the ground of the square: its cells with their edges */
export function squareRect(): Rect {
  const { x, z, half } = VILLAGE_SQUARE;
  return { x0: x - half[0] - HALF, x1: x + half[0] + HALF, z0: z - half[1] - HALF, z1: z + half[1] + HALF };
}

export const inRect = (r: Rect, x: number, z: number): boolean => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
const overlap = (a: Rect, b: Rect): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1;
const grown = (r: Rect, by: number): Rect => ({ x0: r.x0 - by, x1: r.x1 + by, z0: r.z0 - by, z1: r.z1 + by });

/**
 * the ground every thing of the village takes, by name: the sites of the lessons with their signs, the lawns, the houses round the square with their roofs and porches, their yards, the
 * plots of sand, the roads and the square. nothing else is put on it, and no two of these lie on one another
 */
export function villageGround(progress: Progress): { id: string; rect: Rect }[] {
  const layout = layoutOf(siteSizeOf(progress));
  const [w, d] = layout.size;
  const out: { id: string; rect: Rect }[] = [];
  PLOTS.forEach((plot, row) => {
    for (const which of HOUSE_WHICH) {
      const [x, z] = layout.site(row, which);
      out.push({ id: `site.${plot.id}.${which}`, rect: { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 + SIGN_OUT } });
    }
    const [lx, lz] = layout.lawn(row);
    out.push({ id: `lawn.${row}`, rect: { x0: lx - layout.lawnSize[0] / 2, x1: lx + layout.lawnSize[0] / 2, z0: lz - layout.lawnSize[1] / 2, z1: lz + layout.lawnSize[1] / 2 } });
  });
  for (const house of VILLAGE_HOUSES) out.push({ id: house.id, rect: groundOfHouse(house) }, { id: `yard.${house.id}`, rect: yardRect(house) });
  for (const plot of BUILD_PLOTS) out.push({ id: plot.id, rect: cellsRect(plot.x, plot.z) });
  out.push({ id: "square", rect: squareRect() });
  for (const road of ROADS) out.push({ id: `road.${road.id}`, rect: cellsRect(road.x, road.z) });
  return out;
}

/* ---------------------------------------------------------------- the wood */

/** the wood round the village: where its trees may stand, how many it has, how far apart they are and how far from anything of the village, and its seed */
export const WOOD_AROUND = { x: [-58, 40] as Vec2, z: [-9, 58] as Vec2, target: 130, apart: 3.6, clear: 2.5, tries: 6000, seed: 22122026, heights: [3, 4] as const, pinkEvery: 4 } as const;
/** the training camp's yard and its bridge, which the wood keeps off as well (src/castle/outer/site/data.ts, CAMP_YARD and BRIDGES) */
const WOOD_KEEPS_OFF: readonly Rect[] = [{ x0: 17, x1: 28, z0: -45, z1: -9 }];

/** the trees of the wood round the village: none on anything of the village, none on another */
export function woodTrees(progress: Progress): { at: Vec2; height: number; pink: boolean }[] {
  const rng = makeRng(WOOD_AROUND.seed);
  const taken = [...villageGround(progress).map((g) => grown(g.rect, WOOD_AROUND.clear)), ...WOOD_KEEPS_OFF];
  const trees: { at: Vec2; height: number; pink: boolean }[] = [];
  for (let n = 0; n < WOOD_AROUND.tries && trees.length < WOOD_AROUND.target; n++) {
    const at: Vec2 = [Math.round(between(rng, WOOD_AROUND.x[0], WOOD_AROUND.x[1])), Math.round(between(rng, WOOD_AROUND.z[0], WOOD_AROUND.z[1]))];
    const spot: Rect = { x0: at[0] - 1 - HALF, x1: at[0] + 1 + HALF, z0: at[1] - 1 - HALF, z1: at[1] + 1 + HALF };
    if (taken.some((r) => overlap(r, spot))) continue;
    if (trees.some((t) => Math.hypot(t.at[0] - at[0], t.at[1] - at[1]) < WOOD_AROUND.apart)) continue;
    const height = WOOD_AROUND.heights[Math.floor(rng() * WOOD_AROUND.heights.length)];
    trees.push({ at, height, pink: trees.length % WOOD_AROUND.pinkEvery === WOOD_AROUND.pinkEvery - 1 });
  }
  return trees;
}

/** a tree as a building of blocks, the same blocks the trees of the world are (src/world/layout.ts, `treeBlocks`): each tree a word of its own, so the ground between trees is open */
function treeWord(tree: { at: Vec2; height: number; pink: boolean }): Word {
  const parts: BuildPart[] = treeBlocks(tree).map((b) => ({ kind: "block", material: b.material, at: b.at }));
  return { word: "build", parts, placed: parts.length, building: 0 };
}

/**
 * the village round the houses of the lessons, as words of the world: the roads, the square with its fountain, benches, lamps and bushes, the houses round the square with their yards, and
 * the wood. the sites of the lessons are the village's own picture (src/lessons/topics/plots.ts, `villagePicture`), the plots of sand are src/lib/sandboxYard.ts. `leaves`: the doors of
 * the houses stand shut in the picture; the walk leaves them out and draws them itself, so they open (src/castle/walk/gateLeaves.ts)
 */
export function villageDressing(progress: Progress, leaves = true): Picture {
  return [{ word: "decor", tiles: roadTiles(), standing: true }, ...squareWords(), ...VILLAGE_HOUSES.flatMap((house) => houseWords(house, leaves)), ...woodTrees(progress).map(treeWord)];
}

/** where the hero is set down by the map of the world: on the square, south of the fountain */
const LAND_OFF_EDGE = 1.5;
export const VILLAGE_LAND: Vec2 = [VILLAGE_SQUARE.x, VILLAGE_SQUARE.z + VILLAGE_SQUARE.half[1] - LAND_OFF_EDGE];
/** the box of the whole village with its wood, for the sheet of the map */
export const VILLAGE_BOUNDS: Rect = {
  x0: WOOD_AROUND.x[0] - 2,
  x1: WOOD_AROUND.x[1] + 2,
  z0: Math.min(WOOD_AROUND.z[0], ...VILLAGE_HOUSES.map((house) => groundOfHouse(house).z0)),
  z1: WOOD_AROUND.z[1] + 2,
};

/** the yard of a house is entered from the square or a road through its gate: the cell in front of the gate, outside the fence */
export const gateOutside = (house: VillageHouse): Vec2 => {
  const [dx, dz] = turned(house.door, [YARD.gate, YARD.fence + 1]);
  return [house.at[0] + dx, house.at[1] + dz];
};
