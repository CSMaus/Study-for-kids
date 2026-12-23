import type { Item, Param, Picture } from "@/lessons/engine";
import type { MaterialId } from "@/world/materials";

/**
 * the pictures of the lesson of subtraction, named in the words of the world (docs/KIDS-WORLD.md, section 3): a frame of
 * ten places and a chest. every block is stone; the blocks that are to be taken away are marked as earth, a block with
 * another look and not another colour only. the first frame is frame 0, the second frame 1. `shown` names the numbers a
 * child could count or guess from the thing as it is drawn.
 */

const STONE: MaterialId = "stone";
const EARTH: MaterialId = "earth";

/** the places of a frame, as the index of the last one */
const LAST_PLACE = 9;
/** the row of the world where the chest stands, and the place in it */
const CHEST_ROW = 4;
const CHEST_PLACE = 0;

type Params = { [key: string]: Param };
const thing = (word: string, params: Params, shown: readonly string[]): Item => ({ word, params, shown });

/** the places from `from` up to the last of a frame, as the numbers of the places */
const placesFrom = (from: number): number[] => Array.from({ length: LAST_PLACE + 1 - from }, (_, i) => from + i);

/** the first frame full of stone, nothing marked */
export const fullStoneFrame: Item = thing("frame10", { frame: 0, filled: LAST_PLACE + 1, material: STONE }, []);

/** the second frame with `stone` stone blocks in it */
export const secondFrame = (stone: number, shown: readonly string[]): Item => thing("frame10", { frame: 1, filled: stone, material: STONE }, shown);

/** the second frame with nothing in it: its blocks have been taken away */
export const emptySecondFrame: Item = secondFrame(0, []);

/**
 * the second frame with nothing in it, after `gone` stone blocks have been taken out of it: those blocks (the places 0 up to
 * gone - 1) leave first, and whatever else leaves the picture at the same time leaves after a pause (KIDS-WORLD.md, `leave`)
 */
export const emptiedSecondFrame = (gone: number): Item =>
  thing("frame10", { frame: 1, filled: 0, material: STONE, leave: { first: Array.from({ length: gone }, (_, place) => place) } }, []);

/** the first frame full, and earth on the last `away` places: the blocks that are to be taken away */
export const markedFrame = (away: number, shown: readonly string[]): Item =>
  thing("frame10", { frame: 0, filled: LAST_PLACE + 1, material: STONE, marked: { places: placesFrom(LAST_PLACE + 1 - away), material: EARTH } }, shown);

/** the first frame with `stone` stone blocks in it and the other places free: what is left once the marked blocks are gone */
export const leftFrame = (stone: number, shown: readonly string[]): Item => thing("frame10", { frame: 0, filled: stone, material: STONE }, shown);

/** the places of the flowers that stand around the frame when the lesson is over */
const END_FLOWERS = [
  [-5, 3],
  [-3, 3],
  [-1, 3],
  [1, 3],
  [3, 3],
] as const;

/**
 * the picture of the end of the lesson, in the words of the world: the first frame with the stone blocks that are left
 * in it (the answer of the last task, 2 to 9) and flowers around. the engine has no field for the end of a lesson, so
 * the topic offers it from here and the shell takes it from here (22-subtraction.md, F-L2 point 6)
 */
export const lessonEnd = (left: number): Picture => [leftFrame(left, []), endDecor()];

/** the flowers of the end of the lesson */
const endDecor = (): Item => ({ word: "decor", params: { flowers: END_FLOWERS.map(([x, z]) => [x, z]) }, shown: [] });

/**
 * the end of a lesson whose last example may be within 100 (23.12.2026): what is left fits one frame within 20, and is the first frame as above; a difference of two digits is
 * drawn as the last step of its example drew it (the rods of the tens and the frame of the ones), with the flowers round it
 */
export const lessonEndOf = (left: number, last: Picture): Picture => (left <= LAST_PLACE + 1 ? lessonEnd(left) : [...last, endDecor()]);

/** a chest that holds the blocks, beside the frames; it shows nothing of what it holds */
export const chest: Item = thing("chest", { at: [CHEST_PLACE, CHEST_ROW] }, []);
