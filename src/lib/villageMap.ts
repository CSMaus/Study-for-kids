import type { Progress } from "@/lessons/engine";
import { HOUSE_WHICH, PLOTS, VILLAGE_SQUARE, layoutOf, siteSizeOf } from "@/lessons/topics/plots";
import { treeBlocks } from "@/world/layout";
import { between, makeRng } from "@/world/rng";
import type { Gate } from "@/castle/walk/gates";
import { type BuildPart, type Picture, type Vec2, type Word, SIGN_OUT } from "@/world/vocabulary";
import { boardOf, doorOf, gateOf, groundOfHouse, houseWords, insideOf, petOf, turned, HOUSE, type Facing, type Rect, type VillageHouse } from "./villageHouse";

export { boardOf, doorOf, gateOf, groundOfHouse, houseWords, insideOf, petOf, turned, HOUSE, type Facing, type Rect, type VillageHouse };

/**
 * the village of the rabbits (the owner's decisions of 22.12.2026, docs/KIDS-TRAINING.md 2.1): one village on this bank of the river. a square of tiles in the middle with a big oak, and the
 * houses round it, their doors on it: the four houses of the trainings (addition, subtraction, multiplication, division; the key of action at the board inside opens the page of the
 * training) and the houses of the villagers, each open to walk into, with a door that opens and shuts. roads go out of the square: north to the path and its bridge, south to the six plots
 * of sand where the child builds (the sandbox), west and east to the sites of the houses that the child builds in the trainings (src/lessons/topics/plots.ts, `SITE_PLACES`), and north-east
 * to the bridge of the camp. a wood all round. this file says where each thing stands and draws the roads, the square, the houses and the wood as words of the world; the houses themselves
 * are src/lib/villageHouse.ts, the plots of sand src/lib/sandboxYard.ts.
 */

const HALF = 0.5;
/** the cells a rectangle of whole cells covers, by its first and last cell each way */
const cellsRect = (x: Vec2, z: Vec2): Rect => ({ x0: x[0] - HALF, x1: x[1] + HALF, z0: z[0] - HALF, z1: z[1] + HALF });

/* ---------------------------------------------------------------- the roads */

/** the roads of the village, each as its first and last cell along x and z */
export const ROADS: readonly { id: string; x: Vec2; z: Vec2 }[] = [
  // north from the square, between the houses of addition and subtraction, to the path of tiles that goes on to the bridge and the castle (src/castle/outer/site/data.ts, PATH)
  { id: "north", x: [-1, 1], z: [-9, -1] },
  // south from the square, between the houses of multiplication and division, to the plots of sand
  { id: "south", x: [-1, 1], z: [13, 42] },
  // from the south corners of the square, west and east under the houses of the villagers, to the sites of the houses that are built
  { id: "west", x: [-35, -10], z: [12, 12] },
  { id: "east", x: [10, 35], z: [12, 12] },
  // in front of the sites of the north, west and east
  { id: "front-west", x: [-35, -19], z: [5, 6] },
  { id: "front-east", x: [19, 35], z: [5, 6] },
  // the lane in front of the sites of the south and the plots of sand
  { id: "lane", x: [-35, 35], z: [27, 28] },
  // north-east to the bridge over the river to the training camp: from the road of the north past the house of the north-east, then north to the bridge
  { id: "back", x: [2, 23], z: [-11, -10] },
  { id: "camp", x: [21, 23], z: [-22, -12] },
];

/** the oak in the middle of the square, how tall its trunk is, and how far round it the square leaves grass and flowers */
export const OAK = { height: 5, round: 1.6 } as const;
/** the lamps of the square: round the oak, this far from its middle each way */
const SQUARE_LAMP = 3.5;

/** a cell of the ground as a text, so a cell is laid once */
const cellKey = (x: number, z: number): string => `${x},${z}`;

/** whether a cell is on the square */
export const onSquare = (x: number, z: number): boolean => Math.abs(x - VILLAGE_SQUARE.x) <= VILLAGE_SQUARE.half[0] && Math.abs(z - VILLAGE_SQUARE.z) <= VILLAGE_SQUARE.half[1];

/** the tiles of the roads and the square, each cell once: the square is every cell of its rectangle but for the grass round the oak */
export function roadTiles(): Vec2[] {
  const seen = new Set<string>();
  const out: Vec2[] = [];
  const lay = (x: number, z: number) => {
    const key = cellKey(x, z);
    if (seen.has(key)) return;
    seen.add(key);
    out.push([x, z]);
  };
  const { x: cx, z: cz, half } = VILLAGE_SQUARE;
  for (let x = cx - half[0]; x <= cx + half[0]; x++) {
    for (let z = cz - half[1]; z <= cz + half[1]; z++) if (Math.hypot(x - cx, z - cz) > OAK.round) lay(x, z);
  }
  for (const road of ROADS) {
    for (let x = road.x[0]; x <= road.x[1]; x++) {
      // the roads end at the square: on it the square's own tiles are laid, and the grass of the oak is left
      for (let z = road.z[0]; z <= road.z[1]; z++) if (!onSquare(x, z)) lay(x, z);
    }
  }
  return out;
}

/** where the lamps of the square stand: round the oak, on the four corners of a box about it */
export function squareLamps(): Vec2[] {
  const { x, z } = VILLAGE_SQUARE;
  return [-1, 1].flatMap((sx) => [-1, 1].map((sz): Vec2 => [x + sx * SQUARE_LAMP, z + sz * SQUARE_LAMP]));
}

/* ---------------------------------------------------------------- the houses round the square */

/**
 * the houses that stand round the square, their doors on it (the owner's word of 22.12.2026: "where is the central square with the houses round it?"), made in the manner of the houses the
 * child builds (src/lib/villageHouse.ts): the four houses of the trainings, addition and subtraction on the north side and multiplication and division on the south, and the houses of the
 * villagers, one at each end of the square, west and east, and the third on the road of the north-east behind them. the villagers themselves come later
 */
export const VILLAGE_HOUSES: readonly VillageHouse[] = [
  { id: "training-addition", kind: "training", topic: "addition", sign: "plus", at: [-8, -5], door: 0, look: { walls: "plaster", base: "stone", roof: "roofPink" } },
  { id: "training-subtraction", kind: "training", topic: "subtraction", sign: "minus", at: [8, -5], door: 0, look: { walls: "planks", base: "stone", roof: "roofBlue" } },
  { id: "training-multiplication", kind: "training", topic: "multiplication", sign: "times", at: [-8, 17], door: 2, look: { walls: "planks", base: "stone", roof: "roofPink" } },
  { id: "training-division", kind: "training", topic: "division", sign: "share", at: [8, 17], door: 2, look: { walls: "plaster", base: "stone", roof: "roofBlue" } },
  {
    id: "home-1",
    kind: "home",
    at: [-14, 6],
    door: 1,
    look: { walls: "planks", base: "stone", roof: "roofPink" },
    blanket: "roofBlue",
    rug: "roofBlue",
    pet: { animal: "cat", fur: "ginger", trim: "none", pose: "lie", onBed: false },
  },
  {
    id: "home-2",
    kind: "home",
    at: [14, 6],
    door: 3,
    look: { walls: "plaster", base: "stone", roof: "roofBlue" },
    blanket: "roofPink",
    rug: "roofPink",
    pet: { animal: "bunny", fur: "grey", trim: "bow", pose: "sit", onBed: false },
  },
  {
    id: "home-3",
    kind: "home",
    at: [9, -16],
    door: 0,
    look: { walls: "stone", base: "brick", roof: "roofPink" },
    blanket: "flowerBox",
    rug: "roofBlue",
    pet: { animal: "cat", fur: "black", trim: "scarf", pose: "sit", onBed: true },
  },
];

/** the houses of the villagers, and the houses of the trainings */
export const VILLAGER_HOMES = VILLAGE_HOUSES.filter((house): house is Extract<VillageHouse, { kind: "home" }> => house.kind === "home");
export const TRAINING_HOUSES = VILLAGE_HOUSES.filter((house): house is Extract<VillageHouse, { kind: "training" }> => house.kind === "training");

/** the doors of the houses, as the walk takes them (src/castle/walk/gates.ts) */
export const VILLAGE_GATES: readonly Gate[] = VILLAGE_HOUSES.map(gateOf);

/* ---------------------------------------------------------------- the plots of sand */

/** the six plots where the child builds houses and gardens: each six cells by six, by its first and last cell each way */
export const BUILD_PLOTS: readonly { id: string; x: Vec2; z: Vec2 }[] = [
  { id: "build-1", x: [-8, -3], z: [29, 34] },
  { id: "build-2", x: [3, 8], z: [29, 34] },
  { id: "build-3", x: [-16, -11], z: [29, 34] },
  { id: "build-4", x: [11, 16], z: [29, 34] },
  { id: "build-5", x: [-8, -3], z: [37, 42] },
  { id: "build-6", x: [3, 8], z: [37, 42] },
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
 * the ground every thing of the village takes, by name: the sites of the lessons with their signs, the lawns, the houses round the square with their roofs and porches, the plots of sand, the
 * roads and the square. nothing else is put on it, and no two of these lie on one another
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
  for (const house of VILLAGE_HOUSES) out.push({ id: house.id, rect: groundOfHouse(house) });
  for (const plot of BUILD_PLOTS) out.push({ id: plot.id, rect: cellsRect(plot.x, plot.z) });
  out.push({ id: "square", rect: squareRect() });
  for (const road of ROADS) out.push({ id: `road.${road.id}`, rect: cellsRect(road.x, road.z) });
  return out;
}

/* ---------------------------------------------------------------- the wood */

/** the wood round the village: where its trees may stand, how many it has, how far apart they are and how far from anything of the village, and its seed */
export const WOOD_AROUND = { x: [-50, 34] as Vec2, z: [-9, 50] as Vec2, target: 120, apart: 3.6, clear: 2.5, tries: 4000, seed: 22122026, heights: [3, 4] as const, pinkEvery: 4 } as const;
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

/** the big oak of the square: a tall trunk and a wide crown, with flowers round its foot */
function oakWords(): Word[] {
  const { x, z } = VILLAGE_SQUARE;
  const parts: BuildPart[] = [];
  for (let y = 1; y <= OAK.height; y++) parts.push({ kind: "block", material: "log", at: [x, y, z] });
  const crown: readonly { y: number; reach: number; corners: boolean }[] = [
    { y: OAK.height + 1, reach: 2, corners: false },
    { y: OAK.height + 2, reach: 2, corners: true },
    { y: OAK.height + 3, reach: 1, corners: true },
    { y: OAK.height + 4, reach: 0, corners: true },
  ];
  for (const layer of crown) {
    for (let a = -layer.reach; a <= layer.reach; a++) {
      for (let b = -layer.reach; b <= layer.reach; b++) {
        const corner = Math.abs(a) === layer.reach && Math.abs(b) === layer.reach && layer.reach > 0;
        if (corner && !layer.corners) continue;
        if (corner && layer.y === OAK.height + 2) continue;
        parts.push({ kind: "block", material: "leaves", at: [x + a, layer.y, z + b] });
      }
    }
  }
  const flowers: [number, number, 0 | 1 | 2][] = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a !== 0 || b !== 0) flowers.push([x + a, z + b, ((a + b + 2) % 3) as 0 | 1 | 2]);
  return [
    { word: "build", parts, placed: parts.length, building: 0 },
    { word: "decor", flowers, lamps: squareLamps(), standing: true },
  ];
}

/**
 * the village round the houses of the lessons, as words of the world: the roads and the square with its oak and lamps, the houses round the square, and the wood. the sites of the
 * lessons are the village's own picture (src/lessons/topics/plots.ts, `villagePicture`), the plots of sand are src/lib/sandboxYard.ts. `leaves`: the doors of the houses stand shut in the
 * picture; the walk leaves them out and draws them itself, so they open (src/castle/walk/gateLeaves.ts)
 */
export function villageDressing(progress: Progress, leaves = true): Picture {
  return [{ word: "decor", tiles: roadTiles(), standing: true }, ...oakWords(), ...VILLAGE_HOUSES.flatMap((house) => houseWords(house, leaves)), ...woodTrees(progress).map(treeWord)];
}

/** where the hero is set down by the map of the world: on the square, south of the oak, between its lamps */
const LAND_OFF_EDGE = 1.5;
export const VILLAGE_LAND: Vec2 = [VILLAGE_SQUARE.x, VILLAGE_SQUARE.z + VILLAGE_SQUARE.half[1] - LAND_OFF_EDGE];
/** the box of the whole village with its wood, for the sheet of the map */
export const VILLAGE_BOUNDS: Rect = {
  x0: WOOD_AROUND.x[0] - 2,
  x1: WOOD_AROUND.x[1] + 2,
  // the house of the north-east stands past the north edge of the wood
  z0: Math.min(WOOD_AROUND.z[0], ...VILLAGE_HOUSES.map((house) => groundOfHouse(house).z0)),
  z1: WOOD_AROUND.z[1] + 2,
};
