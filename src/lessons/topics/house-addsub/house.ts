import type { Item, Param } from "@/lessons/engine";
import type { MaterialId } from "@/world/materials";
import { extentOf } from "@/world/vocabulary";
import type { BuildExtra, BuildPart, BuildWord, DecorWord, FlowerVariety, Picture as WorldPicture, Vec2, Word } from "@/world/vocabulary";

/**
 * the house of addition and subtraction (docs/story-pack-k1-addendum-1/02-ADDENDUM-1.md, section 6): a house of five
 * blocks by three, built in eight parts. the front is five blocks with the door in the middle and a window each side of
 * it, there are windows in the side walls and the back wall, the corners are logs, the roof stands out a block past the
 * walls, and every part has 11 to 18 blocks so that every task goes through ten. this file says where every part stands
 * and what it is made of, in the words of the world (docs/KIDS-WORLD.md, section 3). house a is made at the lesson, house
 * b is set for home; they differ in what the floor, the walls and the roof are made of.
 *
 * the parts, in the order they are built, and what each is made of:
 *   1 the floor            15  planks (a) or stone (b)
 *   2 the lower walls      11  logs at the corners, stone (a) or plaster (b) between, no place for the door
 *   3 the second walls     11  the same, with the five windows; with it come the door, the porch and the window boxes
 *   4 the belt             12  logs round the top of the walls, over the door too
 *   5 the lower roof       14  two rows of seven, standing out a block at the eaves and at the ends
 *   6 the second roof      14  two rows of seven
 *   7 the ridge            11  the ridge of seven, the two logs under it at the ends, the chimney of two bricks
 *   8 the garden           13, 16 or 17 flowers: the size is flexible (`GARDEN_SIZES`), the layout is the same for any
 * the numbers of the blocks of a part go round the house, each block next to the one before it, so that the blocks
 * numbered h + 1 to N stand side by side and a block that is new is not across the wall from the old ones.
 */

export type Which = "a" | "b";

/** what a house is made of */
type Stuff = { readonly floor: MaterialId; readonly walls: MaterialId; readonly roof: MaterialId };

const STUFF: Readonly<Record<Which, Stuff>> = {
  a: { floor: "planks", walls: "stone", roof: "roofPink" },
  b: { floor: "stone", walls: "plaster", roof: "roofBlue" },
};

/** the layers of the house: the first layer of the world is 1 */
const FLOOR_Y = 1;
const LOWER_Y = 2;
const UPPER_Y = 3;
const BELT_Y = 4;
const ROOF_LOW_Y = 4;
const ROOF_HIGH_Y = 5;
const RIDGE_Y = 6;

/** the house stands on x from -2 to 2 and z from -1 to 1; its front, with the door at x 0, looks toward +z */
const HALF_WIDTH = 2;
const HALF_DEPTH = 1;
/** the roof stands out a block past the walls at the ends and at the eaves */
const ROOF_X = HALF_WIDTH + 1;
const EAVES_Z = HALF_DEPTH + 1;

/** the cells of the walls in the order of a walk round the house, from the door cell: every cell of the rim, the door's first */
const RING: readonly Vec2[] = [
  [0, 1],
  [1, 1],
  [2, 1],
  [2, 0],
  [2, -1],
  [1, -1],
  [0, -1],
  [-1, -1],
  [-2, -1],
  [-2, 0],
  [-2, 1],
  [-1, 1],
];
/** the walls have no block at the door */
const WALL_RING: readonly Vec2[] = RING.slice(1);
const WINDOWS: readonly Vec2[] = [
  [-1, 1],
  [1, 1],
  [-2, 0],
  [2, 0],
  [0, -1],
];

const block = (material: MaterialId, x: number, y: number, z: number): BuildPart => ({ kind: "block", material, at: [x, y, z] });
const isCorner = ([x, z]: Vec2): boolean => Math.abs(x) === HALF_WIDTH && Math.abs(z) === HALF_DEPTH;
const isWindow = ([x, z]: Vec2): boolean => WINDOWS.some(([wx, wz]) => wx === x && wz === z);
const span = (from: number, to: number): number[] => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + Math.sign(to - from) * i);

// --- the garden

/**
 * the garden is two beds, one each side of the path, each three flowers wide and up to three rows deep (z 3 to 5): room for 18.
 * a bed is set row after row from the house, the rows turning at the ends like a snake, so that the next flower is always
 * beside the one before; the left bed is set first and then the right one
 */
const GARDEN_ROWS: readonly number[] = [3, 4, 5];
const GARDEN_FIRST = HALF_WIDTH + 1;
const GARDEN_COLUMNS = 3;
const VARIETIES = 3;

function bed(side: -1 | 1): BuildPart[] {
  return GARDEN_ROWS.flatMap((z, row) =>
    (row % 2 === 0 ? span(0, GARDEN_COLUMNS - 1) : span(GARDEN_COLUMNS - 1, 0)).map((i): BuildPart => {
      const x = side * (GARDEN_FIRST + i);
      return { kind: "flower", at: [x, z], variety: (Math.abs(x + z) % VARIETIES) as FlowerVariety };
    }),
  );
}
const LEFT_BED = bed(-1);
const RIGHT_BED = bed(1);
export const GARDEN_ROOM = LEFT_BED.length + RIGHT_BED.length;

/**
 * the sizes the garden may have. the garden is the one part of the house whose size is flexible, and its sizes are
 * those that no other part has (the other parts are 15, 11, 12 and 14), so that the houses give the examples of a sum or
 * a difference of 13, 16 and 17 as well, which the parts of fixed size cannot: house a has a garden of 13 or 17 flowers,
 * house b of 13 or 16. the garden looks right at any number of flowers from 11 to `GARDEN_ROOM`: the beds grow row by
 * row. 13 is the size the garden has when the lesson that built a house is not known
 */
export const GARDEN_SIZES: Readonly<Record<Which, readonly number[]>> = { a: [13, 17], b: [13, 16] };
export const GARDEN_DEFAULT = 13;
const GARDEN_LEAST = 11;

// --- the parts

export const PART_COUNT = 8;
/** the part that is the garden, counted from 0 */
export const GARDEN_PART = 7;
/** the part with which the door, the porch and the window boxes come, counted from 0 */
export const DOOR_PART = 2;

/** the sizes of the parts that have one size: the garden has none (see `GARDEN_SIZES`) and stands here as its default */
export const PART_SIZES: readonly number[] = [15, 11, 11, 12, 14, 14, 11, GARDEN_DEFAULT];

/** the sizes a part may have, for the task of that part */
export const sizesOf = (which: Which, index: number): readonly number[] => (index === GARDEN_PART ? GARDEN_SIZES[which] : [PART_SIZES[index]]);

function floor(material: MaterialId): BuildPart[] {
  // row after row from the back, the rows turning at the ends like a snake, so the next block is always beside the one before
  return span(-HALF_DEPTH, HALF_DEPTH).flatMap((z, row) => (row % 2 === 0 ? span(-HALF_WIDTH, HALF_WIDTH) : span(HALF_WIDTH, -HALF_WIDTH)).map((x) => block(material, x, FLOOR_Y, z)));
}

function walls(stuff: Stuff, y: number, windows: boolean): BuildPart[] {
  return WALL_RING.map((cell): BuildPart => block(isCorner(cell) ? "log" : windows && isWindow(cell) ? "window" : stuff.walls, cell[0], y, cell[1]));
}

function belt(): BuildPart[] {
  return RING.map(([x, z]) => block("log", x, BELT_Y, z));
}

/** two rows of seven along the house, the front one and then the back one from the end where the front one stopped */
function roofRows(material: MaterialId, y: number, z: number): BuildPart[] {
  return [...span(-ROOF_X, ROOF_X).map((x) => block(material, x, y, z)), ...span(ROOF_X, -ROOF_X).map((x) => block(material, x, y, -z))];
}

function ridge(stuff: Stuff): BuildPart[] {
  // the log under the left end first, then the ridge from the left, then the log under the right end and the chimney that stands near it
  return [
    block("log", -HALF_WIDTH, ROOF_HIGH_Y, 0),
    ...span(-ROOF_X, ROOF_X).map((x) => block(stuff.roof, x, RIDGE_Y, 0)),
    block("log", HALF_WIDTH, ROOF_HIGH_Y, 0),
    block("brick", HALF_WIDTH - 1, RIDGE_Y, -HALF_DEPTH),
    block("brick", HALF_WIDTH - 1, RIDGE_Y + 1, -HALF_DEPTH),
  ];
}

/**
 * the flowers of a garden of `size`: the left bed has the larger half, the right the smaller, so a garden of an even size
 * is the same on both sides. with `room` the places that have no flower follow the flowers in the list, so that the
 * word of a picture names all the room of the garden, and the picture of the house frames the same for any size
 */
function garden(size: number, room: boolean): BuildPart[] {
  const left = Math.ceil(size / 2);
  const right = Math.floor(size / 2);
  const flowers = [...LEFT_BED.slice(0, left), ...RIGHT_BED.slice(0, right)];
  return room ? [...flowers, ...LEFT_BED.slice(left), ...RIGHT_BED.slice(right)] : flowers;
}

/**
 * the eight parts of a house a or b, in the order they are built; the garden has `gardenSize` flowers. with `room` the
 * garden's list also holds its places with no flower after them, for the picture of a task (see `garden`)
 */
export function partsOf(which: Which, gardenSize: number = GARDEN_DEFAULT, room = false): readonly (readonly BuildPart[])[] {
  const stuff = STUFF[which];
  return [
    floor(stuff.floor),
    walls(stuff, LOWER_Y, false),
    walls(stuff, UPPER_Y, true),
    belt(),
    roofRows(stuff.roof, ROOF_LOW_Y, EAVES_Z),
    roofRows(stuff.roof, ROOF_HIGH_Y, HALF_DEPTH),
    ridge(stuff),
    garden(gardenSize, room),
  ];
}

/** what stands with the second row of the walls and is no part: the door, the porch, and a flower box under each window of the front */
const FRONT = HALF_DEPTH;
const DOOR: BuildPart = { kind: "box", material: "doorLeaf", at: [0, 2.5, FRONT + 0.4], size: [0.96, 2, 0.2] };
const PORCH: BuildPart = { kind: "box", material: "porch", at: [0, 0.75, FRONT + 0.9], size: [1.7, 0.5, 0.8] };
const BOXES: readonly BuildPart[] = [-(HALF_WIDTH - 1), HALF_WIDTH - 1].map((x): BuildPart => ({ kind: "box", material: "flowerBox", at: [x, 2.6, FRONT + 0.65], size: [0.9, 0.3, 0.3] }));
const FRONT_THINGS: readonly BuildPart[] = [DOOR, PORCH, ...BOXES];

/** what stands with no task at the end: the lamps by the porch, the path, and the fence with a gate in front */
const YARD: DecorWord = {
  word: "decor",
  tiles: span(0, 3).map((i): Vec2 => [0, HALF_DEPTH + 2 + i]),
  lamps: [
    [-1.4, FRONT + 1.7],
    [1.4, FRONT + 1.7],
  ],
  fence: { from: [-(HALF_WIDTH + 5), HALF_DEPTH + 6], to: [HALF_WIDTH + 5, HALF_DEPTH + 6], gate: 0 },
  standing: true,
};
/** where the cat of the end sits: on the path, in front of the door between the lamps */
const CAT: Vec2 = [0, HALF_DEPTH + 3.4];

// --- the words of the world

/** a word of the world as a thing of a lesson's picture: the word, its parameters, and the numbers of the task that could be read from it */
function thing(word: Word, shown: readonly string[]): Item {
  const { word: name, ...params } = word;
  return { word: name, params: params as unknown as { [key: string]: Param }, shown };
}

/**
 * a part of the house as a word of the world: its first `placed` blocks stand and the next `growing` grow in, numbered
 * `placed + 1` on. the door, the porch and the boxes grow with the block number `along + 1` of the second walls: before
 * the answer none of them is there, after it they grow with the first new block
 */
function part(which: Which, index: number, gardenSize: number, placed: number, growing: number, along: number): BuildWord {
  // the garden names all its room, so that the picture of the house frames the same for every size of the garden
  const parts = partsOf(which, gardenSize, true)[index];
  const extras: BuildExtra[] | undefined = index === DOOR_PART ? FRONT_THINGS.map((thingPart) => ({ along, part: thingPart })) : undefined;
  return { word: "build", parts, placed, building: growing, ...(extras ? { extras } : {}) };
}

/**
 * every part of the house as words: those before `index` all stand, this one has `placed` and `growing`, those after
 * are named and not yet there. `size` is the whole of the part in hand: it is the size of the garden when the garden is
 * the part in hand, and is not looked at otherwise
 */
function words(which: Which, index: number, size: number, placed: number, growing: number): BuildWord[] {
  const gardenSize = index === GARDEN_PART ? size : GARDEN_DEFAULT;
  return Array.from({ length: PART_COUNT }, (_, i) => {
    if (i < index) return part(which, i, gardenSize, partsOf(which, gardenSize)[i].length, 0, 0);
    if (i === index) return part(which, i, gardenSize, placed, growing, placed);
    return part(which, i, gardenSize, 0, 0, 0);
  });
}

/**
 * the picture before the answer of the task of part `index` (counted from 0), the part having `size` blocks: the parts
 * before stand, and of this part only the `have` blocks that are there
 */
export function pictureBefore(which: Which, index: number, size: number, have: number): readonly Item[] {
  return words(which, index, size, have, 0).map((word, i) => thing(word, i === index ? ["h"] : []));
}

/** the picture after the right answer: the `added` blocks, numbered `have + 1` on, grow in one after another */
export function pictureAfter(which: Which, index: number, size: number, have: number, added: number): readonly Item[] {
  return words(which, index, size, have, added).map((word, i) => thing(word, i === index ? ["n", "h", "d"] : []));
}

// --- the finished house

/** the size the garden has in a lesson: the size of its task, or the default when no lesson is known */
const gardenOf = (size: number | undefined): number => (size !== undefined && size >= GARDEN_LEAST && size <= GARDEN_ROOM ? size : GARDEN_DEFAULT);

/** the parts of the finished house, all standing, with the door, the porch and the boxes */
function standing(which: Which, gardenSize: number): BuildWord[] {
  return partsOf(which, gardenSize).map((parts, index): BuildWord => ({ word: "build", parts, placed: parts.length, building: 0, ...(index === DOOR_PART ? { extras: FRONT_THINGS.map((thingPart) => ({ along: 0, part: thingPart })) } : {}) }));
}

/**
 * the finished house by day, as the words of the world: the eight parts with the door, the porch and the boxes, and all
 * that stands with no task: the lamps, the path and the fence with its gate. no cat and no night: the village shows a
 * house this way, and the end of the house adds those (`houseFinale`). `gardenSize` is the size of the garden of the
 * lesson that built it (the size of the task of its part), the default when it is not known
 */
export function houseWords(which: Which, gardenSize?: number): WorldPicture {
  return [...standing(which, gardenOf(gardenSize)), YARD];
}

/** the finished house with the night and the cat of the reward on the path, and the light in the windows and the lamps */
export function finaleWords(which: Which, gardenSize?: number): WorldPicture {
  return [...houseWords(which, gardenSize), { word: "finale", cat: CAT }];
}

/**
 * the ground the finished house takes with all that stands: the whole width and depth in blocks, from the walls and the
 * roof to the fence and the posts of the fence (the garden, the path and the cat are inside). the same for both houses
 * and for any size of the garden
 */
export function houseExtent(): Vec2 {
  const box = extentOf(finaleWords("a", GARDEN_ROOM));
  if (!box) throw new Error("the house names nothing");
  return [Math.ceil(box.x[1] - box.x[0]), Math.ceil(box.z[1] - box.z[0])];
}
