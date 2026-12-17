import type { MaterialId } from "@/world/materials";
import { PLATE_MIDDLE } from "@/world/vocabulary";
import type { BuildExtra, BuildPart, FenceSpec, FlowerVariety, Vec2, Vec3 } from "@/world/vocabulary";

/**
 * the plans of the houses of multiplication (docs/story-pack-k1/32-house-mult.md and addendum 1, section 6). a plan is
 * the width, the depth and the wall height of a house in blocks, with the way its roof is laid in rows, the length of
 * its path and the gardens it may have. from a plan every part of the house is rows of blocks, and the two numbers of
 * those rows are in the bounds of lesson 3: (2, 2 to 9), (3, 2 to 5) or (2 to 9, 5). the house at the lesson (a) and
 * the house for home (b) take different plans and different materials; which plan a lesson takes is the choice of its
 * examples (lesson.ts), by the weights of the account.
 *
 * the house stands as in the prototype: its middle at x = 0, its back wall at z = -1 and its front wall at
 * z = depth - 2 whatever the depth, the floor on the first layer, the walls on the layers over it, then the lower layer
 * of the roof, which stands out a block past the walls on every side, then the upper layer, and on it the ridge and the
 * chimney. the floor stands from the start of the lesson. the parts, in the order they are built:
 *
 *   back    the back wall and the two side walls, rows of cells one layer each, laid as a U round the house
 *   front   the front wall without the door cell; with it stand the door, the porch and the window boxes
 *   roof    the lower layer of the roof, a block past the walls on every side
 *   top     the upper layer of the roof; with it stand the ridge and the chimney
 *   path    two rows of tiles from the porch toward the gate
 *   garden  the big garden, two rows of flowers beside the house
 *   small   the small garden, three rows of flowers on the other side
 *
 * what stands with a part and has no number (the door, the porch, the window boxes, the lintel over a tall door, the
 * ridge, the chimney) is in `extras` of the part, and not counted in its rows.
 */

export type Which = "a" | "b";

/** the parts of a house in the order they are built, which is the order of the tasks */
export const PART_KINDS = ["back", "front", "roof", "top", "path", "garden", "small"] as const;
export type PartKind = (typeof PART_KINDS)[number];

/** the parts whose blocks are flowers: they are told by a pair of gardens, the two chosen together */
export const GARDEN_KINDS: readonly PartKind[] = ["garden", "small"];
export const isGarden = (kind: PartKind): boolean => GARDEN_KINDS.includes(kind);

/** the way rows follow one another: along x (a row is a line of blocks of one x) or along z (a row is of one z) */
export type Axis = "x" | "z";

export type Plan = {
  /** blocks across (x), odd so that the door stands in the middle; blocks deep (z); layers of wall */
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  /** the axis along which the rows of the lower layer of the roof follow one another, and those of the upper layer */
  readonly roofRows: Axis;
  readonly topRows: Axis;
  /** the upper layer of the roof is a block shorter at each end across x (a house wider than the rows of lesson 3 allow) */
  readonly narrowTop: boolean;
  /** tiles in a row of the path */
  readonly path: number;
  /** the gardens the plan may have, each a pair of flowers in a row of the big garden and of the small one */
  readonly gardens: readonly (readonly [number, number])[];
};

/**
 * the plans each house may take. every plan has all the products of its parts different (agreement 29), found by
 * `planProblems` in the tests: no two parts of a house are of the same size however they are turned. a house of
 * three or more plans so that two lessons are rarely the same house; the two houses share no plan.
 */
export const PLANS: Readonly<Record<Which, readonly Plan[]>> = {
  a: [
    // the sample of the addendum: 5 by 3, the lower roof 7 rows of 5, the upper 3 rows of 5
    { width: 5, depth: 3, height: 2, roofRows: "x", topRows: "z", narrowTop: false, path: 5, gardens: [[8, 3], [9, 4]] },
    { width: 3, depth: 3, height: 2, roofRows: "x", topRows: "z", narrowTop: false, path: 3, gardens: [[8, 4], [9, 4]] },
    { width: 3, depth: 5, height: 2, roofRows: "z", topRows: "x", narrowTop: false, path: 3, gardens: [[6, 3], [8, 4]] },
  ],
  b: [
    { width: 3, depth: 4, height: 2, roofRows: "z", topRows: "x", narrowTop: false, path: 4, gardens: [[8, 3], [9, 3]] },
    { width: 7, depth: 3, height: 2, roofRows: "x", topRows: "z", narrowTop: true, path: 3, gardens: [[8, 3]] },
    { width: 3, depth: 3, height: 3, roofRows: "x", topRows: "z", narrowTop: false, path: 4, gardens: [[8, 4], [9, 4]] },
  ],
};

/** what the three big surfaces of a house are made of: stone walls at the lesson, light plaster for home; the corners are always logs */
export const MATERIALS: Readonly<Record<Which, { floor: MaterialId; wall: MaterialId; roof: MaterialId }>> = {
  a: { floor: "planks", wall: "stone", roof: "roofPink" },
  b: { floor: "stone", wall: "plaster", roof: "roofBlue" },
};

/** the layer of the floor; the walls start on the next one */
export const FLOOR_LAYER = 1;
const FIRST_WALL_LAYER = 2;
/** the door is two layers high, from the first wall layer */
const DOOR_LAYERS = 2;
/** the back wall of every house is on this z; the front wall is on `frontOf(plan)` */
export const Z_BACK = -1;

const DOOR_SIZE: Vec3 = [0.96, 2, 0.2];
const PORCH_SIZE: Vec3 = [1.7, 0.5, 0.8];
const BOX_SIZE: Vec3 = [0.9, 0.3, 0.3];
const DOOR_MIDDLE = 2.5;
const PORCH_MIDDLE = 0.75;
const BOX_MIDDLE = 2.6;
const DOOR_FRONT = 0.4;
const PORCH_FRONT = 0.9;
const BOX_FRONT = 0.65;
/** the first tile of the path is this many blocks in front of the front wall; the two rows of tiles stand half a block either side of the middle */
const PATH_FROM = 2;
const PATH_SIDE = 0.5;
/** the nearest flower of a garden stands on this z, the rest of its row goes back from it; the gardens stand beside the house, from this many blocks outside the roof's edge */
const GARDEN_NEAR = 5;
const GARDEN_BIG_FROM = 2;
const GARDEN_SMALL_FROM = 2;
const GARDEN_BIG_ROWS = 2;
const GARDEN_SMALL_ROWS = 3;
/** the fence runs across the front, this far each way, with the gate in the middle */
const FENCE_Z = 7;
const FENCE_HALF = 7;
const LAMP_SIDE = 1.4;
const LAMP_FRONT = 1.7;

const range = (from: number, to: number): number[] => (to < from ? [] : Array.from({ length: to - from + 1 }, (_, i) => from + i));
/** from the larger to the smaller: the rows and the blocks of a row that run toward the back go from the front */
const down = (from: number, to: number): number[] => range(to, from).reverse();
const half = (plan: Plan): number => (plan.width - 1) / 2;
export const frontOf = (plan: Plan): number => plan.depth - 2;
const across = (hw: number): number[] => range(-hw, hw);
const block = (material: MaterialId, x: number, y: number, z: number): BuildPart => ({ kind: "block", material, at: [x, y, z] });
const box = (material: MaterialId, at: Vec3, size: Vec3): BuildPart => ({ kind: "box", material, at, size });
const variety = (row: number): FlowerVariety => (row % 3) as FlowerVariety;

const wallLayers = (plan: Plan): number[] => range(FIRST_WALL_LAYER, FIRST_WALL_LAYER + plan.height - 1);
/** the layer of the lower roof, of the upper roof, and of the ridge */
export const roofLayer = (plan: Plan): number => FIRST_WALL_LAYER + plan.height;
const topLayer = (plan: Plan): number => roofLayer(plan) + 1;
const ridgeLayer = (plan: Plan): number => roofLayer(plan) + 2;

type Cell = { x: number; z: number; corner: boolean; window: boolean };

/** the cells of the back wall and the side walls, in the order of a U: up the left side from the front, along the back, down the right side */
function backCells(plan: Plan): Cell[] {
  const hw = half(plan);
  const sides = range(Z_BACK + 1, frontOf(plan) - 1);
  const middle = sides.length % 2 ? [(sides.length - 1) / 2] : [sides.length / 2 - 1, sides.length / 2];
  const window = (z: number): boolean => middle.includes(z - (Z_BACK + 1));
  return [
    ...[...sides].reverse().map((z): Cell => ({ x: -hw, z, corner: false, window: window(z) })),
    ...across(hw).map((x): Cell => ({ x, z: Z_BACK, corner: Math.abs(x) === hw, window: x === 0 })),
    ...sides.map((z): Cell => ({ x: hw, z, corner: false, window: window(z) })),
  ];
}

/** the cells of the front wall left to right, without the door cell; a window each side of the door when the wall is wide enough to have a post between window and corner */
function frontCells(plan: Plan): Cell[] {
  const hw = half(plan);
  return across(hw)
    .filter((x) => x !== 0)
    .map((x): Cell => ({ x, z: frontOf(plan), corner: Math.abs(x) === hw, window: hw >= 2 && Math.abs(x) === hw - 1 }));
}

/** the floor of a house: it stands from the start of the lesson and is no part of a task */
export function floorOf(which: Which, plan: Plan): BuildPart[] {
  return down(frontOf(plan), Z_BACK).flatMap((z) => across(half(plan)).map((x) => block(MATERIALS[which].floor, x, FLOOR_LAYER, z)));
}

/** the span of the upper layer of the roof across x */
const topSpan = (plan: Plan): number[] => across(half(plan) - (plan.narrowTop ? 1 : 0));

export type PartOf = {
  /** the rows of the part, each a list of what is put down in the order it is put down */
  readonly rows: BuildPart[][];
  /** what stands with the part and has no number */
  readonly extras: BuildPart[];
};

/**
 * one part of a house of a plan: its rows, and what stands with it. `pair` is the choice of gardens of the lesson, an
 * index into `plan.gardens`, read only for the two gardens.
 */
export function partOf(which: Which, plan: Plan, kind: PartKind, pair = 0): PartOf {
  const { wall, roof } = MATERIALS[which];
  const hw = half(plan);
  const zf = frontOf(plan);
  const layers = wallLayers(plan);
  const wallBlock = (cell: Cell, layer: number, y: number): BuildPart => block(cell.corner ? "log" : layer === 1 && cell.window ? "window" : wall, cell.x, y, cell.z);
  switch (kind) {
    case "back":
      return { rows: layers.map((y, layer) => backCells(plan).map((cell) => wallBlock(cell, layer, y))), extras: [] };
    case "front": {
      const extras: BuildPart[] = [box("doorLeaf", [0, DOOR_MIDDLE, zf + DOOR_FRONT], DOOR_SIZE), box("porch", [0, PORCH_MIDDLE, zf + PORCH_FRONT], PORCH_SIZE)];
      if (hw >= 2) for (const x of [-(hw - 1), hw - 1]) extras.push(box("flowerBox", [x, BOX_MIDDLE, zf + BOX_FRONT], BOX_SIZE));
      // over the door a wall of more than two layers has the logs of a lintel
      for (const y of range(FIRST_WALL_LAYER + DOOR_LAYERS, FIRST_WALL_LAYER + plan.height - 1)) extras.push(block("log", 0, y, zf));
      return { rows: layers.map((y, layer) => frontCells(plan).map((cell) => wallBlock(cell, layer, y))), extras };
    }
    case "roof": {
      const xs = range(-(hw + 1), hw + 1);
      const zs = down(zf + 1, Z_BACK - 1);
      const y = roofLayer(plan);
      return { rows: plan.roofRows === "x" ? xs.map((x) => zs.map((z) => block(roof, x, y, z))) : zs.map((z) => xs.map((x) => block(roof, x, y, z))), extras: [] };
    }
    case "top": {
      const xs = topSpan(plan);
      const zs = down(zf, Z_BACK);
      const y = topLayer(plan);
      const ridge = ridgeLayer(plan);
      // the ridge is the middle row of the layer without its two end blocks, one layer up; the chimney is at the back corner on the right
      const middle = plan.topRows === "z" ? xs.slice(1, -1).map((x): Vec2 => [x, (Z_BACK + zf) / 2]) : zs.slice(1, -1).map((z): Vec2 => [0, z]);
      const extras: BuildPart[] = [...middle.map(([x, z]) => block(roof, x, ridge, z)), block("brick", xs[xs.length - 1], ridge, Z_BACK), block("brick", xs[xs.length - 1], ridge + 1, Z_BACK)];
      const rows = plan.topRows === "z" ? zs.map((z) => xs.map((x) => block(roof, x, y, z))) : xs.map((x) => zs.map((z) => block(roof, x, y, z)));
      return { rows, extras };
    }
    case "path":
      return { rows: [-PATH_SIDE, PATH_SIDE].map((x) => range(0, plan.path - 1).map((i): BuildPart => ({ kind: "slab", material: "pathTile", at: [x, PLATE_MIDDLE, zf + PATH_FROM + i] }))), extras: [] };
    case "garden": {
      const flowers = plan.gardens[pair][0];
      return { rows: range(0, GARDEN_BIG_ROWS - 1).map((row) => down(GARDEN_NEAR, GARDEN_NEAR - flowers + 1).map((z): BuildPart => ({ kind: "flower", at: [hw + GARDEN_BIG_FROM + row, z], variety: variety(row) }))), extras: [] };
    }
    case "small": {
      const flowers = plan.gardens[pair][1];
      return { rows: range(0, GARDEN_SMALL_ROWS - 1).map((row) => down(GARDEN_NEAR, GARDEN_NEAR - flowers + 1).map((z): BuildPart => ({ kind: "flower", at: [-(hw + GARDEN_SMALL_FROM + GARDEN_SMALL_ROWS - 1) + row, z], variety: variety(row) }))), extras: [] };
    }
  }
}

/** the rows and the blocks in a row of a part: the two numbers the child multiplies */
export function sizeOf(which: Which, plan: Plan, kind: PartKind, pair = 0): { r: number; c: number } {
  const { rows } = partOf(which, plan, kind, pair);
  return { r: rows.length, c: rows[0].length };
}

/** the parts before `kind` in the order of building */
export const kindsBefore = (kind: PartKind): readonly PartKind[] => PART_KINDS.slice(0, PART_KINDS.indexOf(kind));

/**
 * the floor and then the named parts as the parts and extras of one word of the world; the extras of a part stand along
 * with its last block, which is what makes them grow in as the part ends
 */
export function builtOf(which: Which, plan: Plan, kinds: readonly PartKind[], pair = 0): { parts: BuildPart[]; extras: BuildExtra[] } {
  const parts = floorOf(which, plan);
  const extras: BuildExtra[] = [];
  for (const kind of kinds) {
    const part = partOf(which, plan, kind, pair);
    parts.push(...part.rows.flat());
    for (const extra of part.extras) extras.push({ along: parts.length - 1, part: extra });
  }
  return { parts, extras };
}

/** the lamps by the door, the fence across the front with its gate, and the place of the cat of the reward on the path */
export function yardFor(plan: Plan): { lamps: Vec2[]; fence: FenceSpec; cat: Vec2 } {
  const zf = frontOf(plan);
  return {
    lamps: [
      [-LAMP_SIDE, zf + LAMP_FRONT],
      [LAMP_SIDE, zf + LAMP_FRONT],
    ],
    fence: { from: [-FENCE_HALF, FENCE_Z], to: [FENCE_HALF, FENCE_Z], gate: 0 },
    cat: [0, zf + PATH_FROM + (plan.path - 1) / 2],
  };
}

/** one example the lessons of a house can have: a part of a plan (and the pair of gardens when it is a garden) and its rows and blocks in a row */
export type Example = { readonly kind: PartKind; readonly plan: number; readonly pair?: number; readonly r: number; readonly c: number };

/** every example of a house, the parts in the order of building and, in each, the plans in order and for a garden its pairs */
export function examplesOf(which: Which): Example[] {
  return PART_KINDS.flatMap((kind) =>
    PLANS[which].flatMap((plan, index) =>
      isGarden(kind)
        ? plan.gardens.map((_, pair): Example => ({ kind, plan: index, pair, ...sizeOf(which, plan, kind, pair) }))
        : [{ kind, plan: index, ...sizeOf(which, plan, kind) } satisfies Example],
    ),
  );
}
