import type { Item, Param, Picture } from "@/lessons/engine";
import type { MaterialId } from "@/world/materials";

/**
 * the pictures of the lesson of multiplication, named in the words of the world (docs/KIDS-WORLD.md, section 3): rows of
 * blocks, a lid over rows and a chest. the rows take stone and wood in turn, so that two rows next to each other differ by
 * the look of the blocks and not by colour alone. `shown` names the numbers a child could count or guess from the thing as it
 * is drawn; a thing under a lid or in a chest shows none.
 */

const STONE: MaterialId = "stone";
const WOOD: MaterialId = "planks";

/** where the chest of the level of numbers stands: in the middle of the ground the rows will fill */
const CHEST_AT = [0, 2] as const;

type Params = { [key: string]: Param };
const thing = (word: string, params: Params, shown: readonly string[]): Item => ({ word, params, shown });

/**
 * every row, `rows` rows of `perRow` blocks; with `growing` the blocks have just been put down, one after another from the
 * first row; with `gap` there is that much empty space (a share of a block) between one row and the next, so the rows read
 * as rows. the lesson's camera holds a fixed box of ground, so a gap is only one the rows still fit in the picture with
 * (multiplication.test.ts holds it)
 */
export const allRows = (rows: number, perRow: number, shown: readonly string[], growing = false, gap = 0): Item =>
  thing("rows", { rows, perRow, materials: [STONE, WOOD], ...(growing ? { grow: 0 } : {}), ...(gap > 0 ? { gap } : {}) }, shown);

/**
 * the gap between rows at the level of visible, by the number of rows: the more rows, the less room each gap has, because
 * the lesson's camera holds a fixed box of ground (z up to 4.5) and the nearest row must stay in the picture on a wide
 * screen. nine rows have no room for any gap at all: the camera is the world's, and it does not move for the rows
 */
const ROW_GAPS: Readonly<Record<number, number>> = { 2: 0.6, 3: 0.6, 4: 0.6, 5: 0.45, 6: 0.35, 7: 0.15, 8: 0.12, 9: 0 };
export const rowGapFor = (rows: number): number => ROW_GAPS[rows] ?? 0;

/** the lid over every row but the nearest: it is one solid piece, so nothing under it can be counted */
export const lidOverRows = (rows: number, perRow: number): Item => thing("lid", { over: { rows, perRow, upTo: rows - 1 } }, []);

/** the chest that holds every block of the rows; it shows nothing of what it holds */
export const chestOfRows: Item = thing("chest", { at: CHEST_AT }, []);

/** the flowers of the end of the lesson, in a line behind the rows (rows of up to nine lie at z from -3 to 5), in the three kinds of flower in turn */
const END_FLOWERS = [-6, -4, -2, 0, 2, 4, 6].map((x, i) => [x, 7, i % 3] as const);

/**
 * the picture of the end of the lesson of multiplication: the rows of its last example, standing, and flowers
 * behind them. the lesson's own, so that the end of this topic does not show the frames of addition.
 */
export const endRows = (rows: number, perRow: number): Picture =>
  [thing("rows", { rows, perRow, materials: [STONE, WOOD] }, ["r", "c", "p"]), thing("decor", { flowers: END_FLOWERS, standing: true }, [])];
