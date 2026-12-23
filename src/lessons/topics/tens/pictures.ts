import type { Item, Param } from "@/lessons/engine";
import type { MaterialId } from "@/world/materials";

/**
 * the pictures of the examples within 100, in the words of the world (docs/KIDS-WORLD.md, section 3): a ten is a long row of ten blocks (a rod), the ones stand in the frames
 * of ten places the trainings within 20 have, so that a full frame is seen to be a ten. the rods lie behind the frames, one behind another, each along x from the left; what
 * is still to be added lies in front of the frames: its rods, and its ones in a row.
 *
 * the count of a picture (the owner, 23.12.2026): each place is counted in its own column. a rod that comes into the column gets, on its last block, how many blocks the
 * rods of the column hold then (10, 20, 30: the build word's `rowTotals`), and nothing else of the picture is numbered, so a count never runs on from the tens into the ones
 * nor starts again. a thing that goes leaves without a number.
 */

export const STONE: MaterialId = "stone";
export const WOOD: MaterialId = "planks";
export const EARTH: MaterialId = "earth";

const TEN = 10;
/** the height of the middle of a block of the first layer */
const LAYER = 1;
/** the x of the first block of a rod, and of the first one of a row of ones in front */
const ROD_X = -5;
/** the z of the first rod of the column, behind the frames, and how far apart two rods are */
const COLUMN_Z = -1.75;
const ROD_STEP = 1.25;
/** the z of the first rod waiting in front of the frames, and of the row of its ones */
const FRONT_Z = 3.25;

type Params = { [key: string]: Param };
const thing = (word: string, params: Params, shown: readonly string[]): Item => ({ word, params, shown });

/** a rod: one material for all its blocks, or one for each block (a ten made of the ones of a full frame: stone and then wood) */
export type Rod = MaterialId | readonly MaterialId[];

const materialAt = (rod: Rod, block: number): MaterialId => (typeof rod === "string" ? rod : rod[block]);

/**
 * the column of tens behind the frames: the rods one behind another, the first nearest. the first `standing` stand already; the others come in block by block, rod after
 * rod, and the last block of each of them is numbered with the blocks of the column so far (10, 20, 30)
 */
export function tensColumn(rods: readonly Rod[], standing: number, shown: readonly string[]): Item {
  const parts = rods.flatMap((rod, r) => Array.from({ length: TEN }, (_, b) => ({ kind: "block", material: materialAt(rod, b), at: [ROD_X + b, LAYER, COLUMN_Z - r * ROD_STEP] }) as Params));
  return thing("build", { parts, placed: standing * TEN, building: (rods.length - standing) * TEN, rowSize: TEN, rowTotals: true }, shown);
}

/** rods of one material, as many as `count` */
export const rodsOf = (count: number, material: MaterialId): Rod[] => Array.from({ length: count }, () => material);

/** the rods of a number that are still to be added, lying in front of the frames */
export function waitingRods(count: number, material: MaterialId, shown: readonly string[]): Item {
  const parts = Array.from({ length: count * TEN }, (_, i) => ({ kind: "block", material, at: [ROD_X + (i % TEN), LAYER, FRONT_Z + Math.floor(i / TEN) * ROD_STEP] }) as Params);
  return thing("build", { parts, placed: parts.length, building: 0 }, shown);
}

/** the ones of a number that are still to be added, in a row in front of the frames, behind the rods that wait there (`after` of them) */
export function waitingOnes(count: number, material: MaterialId, after: number, shown: readonly string[]): Item {
  const parts = Array.from({ length: count }, (_, i) => ({ kind: "block", material, at: [ROD_X + i, LAYER, FRONT_Z + after * ROD_STEP] }) as Params);
  return thing("build", { parts, placed: parts.length, building: 0 }, shown);
}

/** the places of a frame from `from` up to, not including, `to` */
const places = (from: number, to: number): number[] => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

/**
 * a frame of ten places for the ones: `filled` blocks of `material` from the first place, and the places from `markFrom` up to `filled` of `marked` (the wood put in, the
 * earth to be taken away). `grow`: the blocks from this place on have just come, one after another. `leaving`: the blocks of these places go first when they leave
 */
export function onesFrame(
  frame: 0 | 1,
  filled: number,
  material: MaterialId,
  shown: readonly string[],
  options: { markFrom?: number; marked?: MaterialId; grow?: number; leaving?: readonly number[] } = {},
): Item {
  const params: Params = { frame, filled, material };
  if (options.marked !== undefined && options.markFrom !== undefined && options.markFrom < filled) params.marked = { places: places(options.markFrom, filled), material: options.marked };
  if (options.grow !== undefined) params.grow = options.grow;
  if (options.leaving) params.leave = { first: [...options.leaving] };
  return thing("frame10", params, shown);
}

/** the places of a frame from the first up to `count`, for the blocks that leave first */
export const firstPlaces = (count: number): number[] => places(0, count);

/** the rod a full frame becomes: its stone blocks and then the wood that filled it */
export const rodOfFrame = (stone: number): Rod => Array.from({ length: TEN }, (_, i) => (i < stone ? STONE : WOOD));
