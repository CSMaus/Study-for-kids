import type { Item, Param } from "@/lessons/engine";
import type { MaterialId } from "@/world/materials";

/**
 * the pictures of the lesson of addition, named in the words of the world (docs/KIDS-WORLD.md, section 3): a frame of ten
 * places, a lid, a chest and a pile. stone is the first addend, wood the second. the first frame is frame 0, the second
 * frame 1; the second frame is in a picture only when the condition of the step speaks of it (the picture and the
 * condition say the same: one frame is one frame). `shown` names the numbers a child could count or guess from the thing as it is drawn; a thing under a lid or
 * a chest, which hides its blocks, shows none.
 */

const STONE: MaterialId = "stone";
const WOOD: MaterialId = "planks";

/** the places of a frame, as the index of the last one */
const LAST_PLACE = 9;
/**
 * the row of the world where chests stand, and the two places a lesson puts them in. the row is as far in front of the
 * frames as the lesson's camera keeps in the picture (its box ends at 4.5): a chest is tall, and one nearer the frames
 * stands on their tiles in the picture, though it is a row clear of them in the world (addition.test.ts holds it)
 */
const CHEST_ROW = 4.5;
const CHEST_BESIDE = 3;
const CHEST_FIRST = -3;

type Params = { [key: string]: Param };
const thing = (word: string, params: Params, shown: readonly string[]): Item => ({ word, params, shown });

/** the places from `from` up to the last of a frame, as the numbers of the places */
const placesFrom = (from: number): number[] => Array.from({ length: LAST_PLACE + 1 - from }, (_, i) => from + i);

/** the first frame with `stone` stone blocks in it and the other places free */
export const stoneFrame = (stone: number, shown: readonly string[]): Item => thing("frame10", { frame: 0, filled: stone, material: STONE }, shown);

/**
 * the first frame full: `stone` stone blocks and wood on every other place. with `growing` the wood has just been
 * put in, one block after another on the free places, the first of them at place `stone`
 */
export const fullFrame = (stone: number, growing: boolean, shown: readonly string[]): Item =>
  thing("frame10", { frame: 0, filled: LAST_PLACE + 1, material: STONE, marked: { places: placesFrom(stone), material: WOOD }, ...(growing ? { grow: stone } : {}) }, shown);

/** the second frame with `wood` wood blocks in it; with `growing` they have just been put in, one after another */
export const woodFrame = (wood: number, growing: boolean, shown: readonly string[]): Item => thing("frame10", { frame: 1, filled: wood, material: WOOD, ...(growing ? { grow: 0 } : {}) }, shown);

/** wood blocks lying in a row beside the frames */
export const woodPile = (count: number, shown: readonly string[]): Item => thing("pile", { count, material: WOOD }, shown);

/** the lid over the first frame: it hides every block and every free place of it */
export const lidOnFrame: Item = thing("lid", { over: { frame: 0 } }, []);

/** a chest that holds wood, beside the frames; it shows nothing of what it holds */
export const chestBeside: Item = thing("chest", { at: [CHEST_BESIDE, CHEST_ROW] }, []);

/** the two chests of the level where every block lies in one */
export const twoChests: readonly Item[] = [thing("chest", { at: [CHEST_FIRST, CHEST_ROW] }, []), chestBeside];

/** the places of the flowers that stand around the frames when the lesson is over, one of each of the three kinds in turn (the third number is the kind) */
const END_FLOWERS = [
  [-5, 3, 0],
  [-3, 3, 1],
  [-1, 3, 2],
  [1, 3, 0],
  [3, 3, 1],
];

/** the end of the lesson of addition: both frames full, stone in the first and wood in the second, and flowers standing round them */
export const additionEnd: readonly Item[] = [
  thing("frame10", { frame: 0, filled: LAST_PLACE + 1, material: STONE }, []),
  thing("frame10", { frame: 1, filled: LAST_PLACE + 1, material: WOOD }, []),
  thing("decor", { flowers: END_FLOWERS, standing: true }, []),
];
