import type { Item, Param } from "@/lessons/engine";
import { extentOf } from "@/world/vocabulary";
import type { BuildPart, BuildWord, FlowerSpot, FlowerVariety, Picture as WorldPicture, Vec2, Word } from "@/world/vocabulary";
import { COLUMNS, RING, ROOF_BLOCKS, WALL_BLOCKS, WALL_LAYERS, YARD_REACH, blocksGrowing, columnBlocks, finishedWords, frameWord, frontThings, houseBlocks, namedWord, piece, roofChain, standingWord, stretchBlocks, withLast } from "../big-house/plan";
import type { Chain, Which } from "../big-house/plan";

export type { Which };

/**
 * the house of addition and subtraction (.local/lesson-houses.md, sections 1 and 2.1): the house of the village's size (../big-house/plan.ts), built in eight tasks. the
 * walls (57 blocks) are one chain and the front slope of the roof with its ridge (55 blocks) another, each laid block after block round the house, every block next to the
 * one before it or across a log of the frame. each task takes the next piece of a chain, of as many blocks as its example says (11 to 18, so that every task goes through
 * ten): four pieces close the walls and four the roof, the last piece of a chain being what is left of it. with the last piece of the walls come the door, the porch and the
 * flower boxes; with each column of the roof its back slope, and the chimney with its column. this file says where every block of a piece stands; the tasks are lesson.ts.
 *
 * the walls are laid layer after layer: the second layer round the house from the right of the door, the third back the other way, so its first block stands on the last
 * of the layer under it, the fourth round again. the roof is laid column by column from the right end, up one column and down the next.
 */

/** the tasks of a house: four pieces of the walls, then four of the roof */
export const PART_COUNT = 8;
export const PIECES = 4;
/** the task with which the door, the porch and the flower boxes come: the last piece of the walls, counted from 0 */
export const DOOR_PART = PIECES - 1;

/** the picture of the topic in the room: the law of addition, the addends turned round */
export const ART = "add.swap";

/** the chain of the walls of a house: every layer round the house, every other one the way back */
export function wallChain(which: Which): Chain {
  const parts: BuildPart[] = WALL_LAYERS.flatMap((y, n) => {
    const layer = RING.flatMap((stretch) => stretchBlocks(which, stretch, y));
    return n % 2 === 1 ? layer.reverse() : layer;
  });
  return { parts, extras: [] };
}

/** a value of a house made once for each letter: the chains and the named house are the same for every task, and every step of every lesson reads them */
function perHouse<T>(make: (which: Which) => T): (which: Which) => T {
  const made = new Map<Which, T>();
  return (which) => {
    if (!made.has(which)) made.set(which, make(which));
    return made.get(which)!;
  };
}

/** the walls with the door, the porch and the flower boxes growing with their last block */
export const wallsWithFront = perHouse((which): Chain => withLast(wallChain(which), frontThings(which)));

/** the chain of the roof: the columns from the right end, up the first, down the next */
export const roofOf = perHouse(
  (which): Chain =>
    roofChain(
      which,
      COLUMNS.map((i, n) => columnBlocks(which, i, n % 2 === 1)),
      COLUMNS,
    ),
);

/** the chain of a task, by its index: the walls for the first four, the roof for the others; and its size */
export const chainOf = (which: Which, index: number): Chain => (index < PIECES ? wallsWithFront(which) : roofOf(which));
export const CHAIN_SIZES: readonly number[] = [WALL_BLOCKS, ROOF_BLOCKS];
/**
 * the first blocks of each chain the rabbits lay with the frame, so the tasks share the rest: 54 of the walls and 53 of the roof, four pieces each of a mean near 13.4, the
 * mean whole of the examples across ten (the sums of 11 to 18 have their most at 11 and 12, the differences at 11). with all 57 and 55 the pieces had to be bigger, and the
 * few examples of 16 to 18 came three and four times as often as those of 11 (the engine's check E15)
 */
export const LAID: readonly number[] = [3, 2];
export const TASK_BLOCKS: readonly number[] = CHAIN_SIZES.map((size, chain) => size - LAID[chain]);

/** the two beds of flowers in front of the house, one each side of the path, two rows of three: no task, they stand in the yard */
const BED_ROWS: readonly number[] = [5, 6];
const BED_FROM = 3;
const BED_WIDE = 3;
const VARIETIES = 3;
export const BEDS: readonly FlowerSpot[] = [-1, 1].flatMap((side) =>
  BED_ROWS.flatMap((z) => Array.from({ length: BED_WIDE }, (_, n): FlowerSpot => [side * (BED_FROM + n), z, ((n + z + (side > 0 ? 1 : 0)) % VARIETIES) as FlowerVariety])),
);

// --- the words of the world

/** a word of the world as a thing of a lesson's picture: the word, its parameters, and the numbers of the task that could be read from it */
function thing(word: Word, shown: readonly string[]): Item {
  const { word: name, ...params } = word;
  return { word: name, params: params as unknown as { [key: string]: Param }, shown };
}

/** the whole house named and not shown, with its yard: the camera holds it all through the lesson */
const named = perHouse((which): Word[] => namedWord([...houseBlocks(which, [wallsWithFront(which), roofOf(which)]), ...YARD_REACH], BEDS));
const frame = perHouse(frameWord);

/**
 * the house at the task `index`, whose piece starts at block `start` of its chain and has `size` blocks: the frame, the pieces before it standing, and of this piece the
 * first `placed` blocks standing (the ones that are new to the picture grow in with no number) and the next `growing` growing in with their numbers, `placed + 1` on
 */
function words(which: Which, index: number, start: number, size: number, placed: number, growing: number): { words: Word[]; piece: BuildWord } {
  const walls = wallsWithFront(which);
  const roof = roofOf(which);
  const out: Word[] = [...named(which), frame(which)];
  // what stands of the chains: the blocks the rabbits laid (LAID) and the pieces before, the ones new to the picture growing in with no number
  const standing = (chain: Chain, to: number): BuildWord => ({ ...standingWord(piece(chain, 0, to)), settle: true });
  if (index < PIECES) {
    if (start > 0) out.push(standing(walls, start));
  } else {
    out.push(standingWord(walls));
    if (start > 0) out.push(standing(roof, start));
  }
  const own = piece(index < PIECES ? walls : roof, start, start + size);
  const word: BuildWord = { word: "build", parts: own.parts, placed, building: growing, extras: own.extras, settle: true };
  return { words: out, piece: word };
}

/** the picture before the answer of task `index` (counted from 0): the pieces before stand, and of this piece only the `have` blocks that are there */
export function pictureBefore(which: Which, index: number, start: number, size: number, have: number): readonly Item[] {
  const { words: rest, piece: own } = words(which, index, start, size, have, 0);
  return [...rest.map((word) => thing(word, [])), thing(own, ["h"])];
}

/** the picture after the right answer: the `added` blocks, numbered `have + 1` on, grow in one after another */
export function pictureAfter(which: Which, index: number, start: number, size: number, have: number, added: number): readonly Item[] {
  const { words: rest, piece: own } = words(which, index, start, size, have, added);
  return [...rest.map((word) => thing(word, [])), thing(own, ["n", "h", "d"])];
}

/** the blocks the right answer of a task puts up, the `added` of its piece: what the dragon may chip off once the part stands */
export function blocksAfter(which: Which, index: number, start: number, size: number, have: number, added: number): number {
  return blocksGrowing(words(which, index, start, size, have, added).piece);
}

// --- the finished house

/** the finished house by day, as the words of the world: the frame, the walls with the door, the porch and the boxes, the roof, the room, the beds, the lamps, the path and the fence */
export function houseWords(which: Which): WorldPicture {
  return finishedWords(which, [wallsWithFront(which), roofOf(which)], BEDS, ART, false);
}

/** the finished house at the end: the room and the yard grow in, the night falls, the cat sits on the path */
export function finaleWords(which: Which): WorldPicture {
  return finishedWords(which, [wallsWithFront(which), roofOf(which)], BEDS, ART, true);
}

/** the ground the finished house takes with all that stands, in whole blocks across and deep: the same for both houses */
export function houseExtent(): Vec2 {
  const box = extentOf(finaleWords("a"));
  if (!box) throw new Error("the house names nothing");
  return [Math.ceil(box.x[1] - box.x[0]), Math.ceil(box.z[1] - box.z[0])];
}
