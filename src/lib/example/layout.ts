import { FIRST, GROUND, TEN, TILE_SIZE, sizeOf, type Look, type Thing, type Tone } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import type { Things } from "./steps";

/**
 * where the things of an example stand: towers, walls, groups, a number line, and a number as plates, bars and cubes. every way of showing lays its things out with these, so two
 * ways that show the same thing show it the same, and a test of one is a test of all.
 */

/** the middle of a thing of a look that stands on the ground */
export const standing = (look: Look): number => GROUND + sizeOf({ look })[1] / 2;

export const thing = (id: string, look: Look, tone: Tone, at: Vec3, more: Partial<Thing> = {}): Thing => ({ id, look, tone, at, ...more });
export const cube = (id: string, tone: Tone, at: Vec3, more: Partial<Thing> = {}): Thing => thing(id, "cube", tone, at, more);

/** a tower of cubes at x and z: `count` cubes from the layer `from` up (1 is on the ground), named prefix0, prefix1...; numbered from `num` when it is given */
export function tower(prefix: string, count: number, tone: Tone, x: number, z: number, opts: { from?: number; num?: number; first?: number; more?: Partial<Thing> } = {}): Thing[] {
  const from = opts.from ?? FIRST;
  const first = opts.first ?? 0;
  return Array.from({ length: count }, (_, i) => cube(`${prefix}${first + i}`, tone, [x, from + i, z], { ...(opts.num !== undefined ? { num: opts.num + i } : {}), ...opts.more }));
}

/**
 * a number laid as frames of ten standing up, as the textbook has it (the owner, 23.12.2026: a tower of 9 + 4 one on another went out of the picture): cube `i` goes to the column
 * of its ten, from the ground up, and the next ten starts a new column beside it. nothing stands higher than ten
 */
export const COLUMN_GAP = 1.2;
export const columnCell = (i: number, x0: number, z: number, gap = COLUMN_GAP): Vec3 => [x0 + Math.floor(i / TEN) * gap, FIRST + (i % TEN), z];
/** how many columns of ten a number takes, and how wide they stand */
export const columnsOf = (n: number): number => Math.max(1, Math.ceil(n / TEN));
export const columnsWidth = (n: number, gap = COLUMN_GAP): number => (columnsOf(n) - 1) * gap + 1;

/**
 * a number laid as frames of ten standing up, each two columns of five (the owner, 23.12.2026: on a phone held across a tower of ten kept its numbers too small): cube `i` goes to
 * the left column of its ten from the ground up, from the sixth to the right one, and the next ten starts a frame beside it. nothing stands higher than five
 */
const FRAME_HIGH = 5;
export const FRAME_STEP = 2.7;
export const frameCell = (i: number, x0: number, z: number): Vec3 => {
  const k = i % TEN;
  return [x0 + Math.floor(i / TEN) * FRAME_STEP + Math.floor(k / FRAME_HIGH), FIRST + (k % FRAME_HIGH), z];
};
/** how wide the frames of a number stand */
export const framesWidth = (n: number): number => {
  const tens = Math.max(1, Math.ceil(n / TEN));
  const last = n - (tens - 1) * TEN;
  return (tens - 1) * FRAME_STEP + (last > FRAME_HIGH ? 2 : 1);
};

/** the place of the cell `i` of a wall of `perRow` in a row, rows going up: the first cell at the left of the lowest row, the wall centred on x0 */
export function wallCell(i: number, perRow: number, x0: number, z: number, from = FIRST): Vec3 {
  return [x0 - (perRow - 1) / 2 + (i % perRow), from + Math.floor(i / perRow), z];
}

/** the place of the cell `i` of a floor of `perRow` in a row, rows coming toward the viewer, centred on x0 and z0 */
export function floorCell(i: number, perRow: number, rows: number, x0: number, z0: number): Vec3 {
  return [x0 - (perRow - 1) / 2 + (i % perRow), FIRST, z0 - (rows - 1) / 2 + Math.floor(i / perRow)];
}

/** how far apart the things of a group stand (an animal takes more room than a cube) */
export function spacing(look: Look): readonly [number, number] {
  return look === "bunny" || look === "cat" ? [1.25, 1.7] : look === "cube" ? [1, 1] : [1, 1.1];
}

/** the place of thing `i` of a group of things of a look, `perRow` in a row along x and the rows coming toward the viewer, from x0 and z0 */
export function groupSpot(i: number, look: Look, x0: number, z0: number, perRow = 5): Vec3 {
  const [dx, dz] = spacing(look);
  return [x0 + (i % perRow) * dx, standing(look), z0 + Math.floor(i / perRow) * dz];
}

/** a group of `count` things of a look, five to a row, named prefix0... */
export function group(prefix: string, count: number, look: Look, tone: Tone, x0: number, z0: number, more: (i: number) => Partial<Thing> = () => ({}), perRow = 5): Thing[] {
  return Array.from({ length: count }, (_, i) => thing(`${prefix}${i}`, look, tone, groupSpot(i, look, x0, z0, perRow), more(i)));
}

/** the width of a group of `count` things five to a row */
export const groupWidth = (count: number, look: Look, perRow = 5): number => (Math.min(count, perRow) - 1) * spacing(look)[0] + 1;

/** what a child counts with: a cube, or the animal of the set */
export const countLook = (things: Things): Look => (things === "bunnies" ? "bunny" : things === "cats" ? "cat" : things === "apples" ? "apple" : "cube");
/** what is given out: a cube, or the food of the set */
export const foodLook = (things: Things): Look => (things === "bunnies" ? "carrot" : things === "cats" ? "fish" : things === "apples" ? "apple" : "cube");

/* ---------- a number line ---------- */
const TILE_Y = GROUND + TILE_SIZE[1] / 2;
/** the tiles of a number line from `from` to `to`, one block apart, each with its number, the first at x0 */
export function numberLine(prefix: string, from: number, to: number, x0: number, z: number, tone: Tone = "tile"): Thing[] {
  return Array.from({ length: to - from + 1 }, (_, i) => thing(`${prefix}${from + i}`, "tile", tone, [x0 + i, TILE_Y, z], { num: from + i }));
}
/** the tile of the answer on a number line: lit, and counting as the number it has */
export const landing = (tiles: readonly Thing[], k: number): Thing[] => tiles.map((t) => (t.num === k ? { ...t, tone: "answer", answer: true, value: k } : t));
/** where the hero stands on the tile of a number: on top of it */
export const onTile = (k: number, from: number, x0: number, z: number): Vec3 => [x0 + (k - from), GROUND + TILE_SIZE[1] + sizeOf({ look: "bunny" })[1] / 2, z];

/* ---------- a number as plates, bars and cubes ---------- */
/**
 * a bar stands upright; bars stand this far apart, and the ones stand as a wall five across, rows going up, so the number on the face of each is seen (ones lying in blocks of two
 * by five toward the viewer hid one another's numbers: 7 + 13, 33 − 29)
 */
export const BAR_STEP = 1.35;
const PLATE_STEP = TEN + 1;
export const ONES_ACROSS = 5;
const PART_GAP = 1.2;
export const BAR_Y = GROUND + TEN / 2;

/** the place of plate `i`, bar `i`, one `i` of a number laid out from x */
export const plateSpot = (i: number, x: number, z: number): Vec3 => [x + i * PLATE_STEP + (TEN - 1) / 2, BAR_Y, z];
export const barSpot = (i: number, x: number, z: number): Vec3 => [x + i * BAR_STEP, BAR_Y, z];
export const oneSpot = (i: number, x: number, z: number): Vec3 => [x + (i % ONES_ACROSS), FIRST + Math.floor(i / ONES_ACROSS), z];

/** where the plates, the bars and the ones of a number laid out from x0 begin, and how wide it all is */
export function placeColumns(hundreds: number, tens: number, ones: number, x0: number): { plates: number; bars: number; ones: number; end: number } {
  const plates = x0;
  const bars = plates + (hundreds > 0 ? hundreds * PLATE_STEP - 1 + PART_GAP : 0);
  const onesX = bars + (tens > 0 ? (tens - 1) * BAR_STEP + 1 + PART_GAP : 0);
  const end = onesX + (ones > 0 ? Math.min(ones, ONES_ACROSS) : 0);
  return { plates, bars, ones: onesX, end };
}

export const digitsOf = (n: number): { hundreds: number; tens: number; ones: number } => ({ hundreds: Math.floor(n / 100), tens: Math.floor((n % 100) / 10), ones: n % 10 });

/** a number as plates, bars and cubes from x0 at z: the plates of a hundred (purple), the bars of ten (green), the ones in the tone given; named prefix + p0, t0, o0 */
export function placeValue(prefix: string, n: number, onesTone: Tone, x0: number, z: number, more: Partial<Thing> = {}): Thing[] {
  const { hundreds, tens, ones } = digitsOf(n);
  const at = placeColumns(hundreds, tens, ones, x0);
  return [
    ...Array.from({ length: hundreds }, (_, i) => thing(`${prefix}p${i}`, "hundred", "hundred", plateSpot(i, at.plates, z), more)),
    ...Array.from({ length: tens }, (_, i) => thing(`${prefix}t${i}`, "ten", "ten", barSpot(i, at.bars, z), more)),
    ...Array.from({ length: ones }, (_, i) => cube(`${prefix}o${i}`, onesTone, oneSpot(i, at.ones, z), more)),
  ];
}

/** the width a number takes laid out as plates, bars and cubes */
export function placeWidth(n: number): number {
  const { hundreds, tens, ones } = digitsOf(n);
  return placeColumns(hundreds, tens, ones, 0).end;
}

/** the cells of a bar standing at a place: ten points from its foot up */
export const barCells = (at: Vec3): Vec3[] => Array.from({ length: TEN }, (_, k) => [at[0], FIRST + k, at[2]]);
/** a bar laid along x (turned a quarter toward the viewer) */
export const LYING = Math.PI / 2;
/** the cells of a bar as it is: standing, from its foot up; lying, from its left end */
export const cellsOfBar = (bar: Thing): Vec3[] => (bar.spin ? Array.from({ length: TEN }, (_, k): Vec3 => [bar.at[0] - (TEN - 1) / 2 + k, bar.at[1], bar.at[2]]) : barCells(bar.at));

/** the same things with numbers from `first` on, in the order given */
export const numbered = (things: readonly Thing[], first = 1): Thing[] => things.map((t, i) => ({ ...t, num: first + i }));
/** the same thing without some of what it has (its number, its order, where it came from) */
export function without(thing: Thing, ...keys: readonly (keyof Thing)[]): Thing {
  const copy: Record<string, unknown> = { ...thing };
  for (const key of keys) delete copy[key];
  return copy as Thing;
}
/** the same things without numbers */
export const plain = (things: readonly Thing[]): Thing[] => things.map((t) => without(t, "num"));
/** the same things as part of the answer */
export const asAnswer = (things: readonly Thing[]): Thing[] => things.map((t) => ({ ...t, answer: true as const }));
/** the same things in another tone */
export const toned = (things: readonly Thing[], tone: Tone): Thing[] => things.map((t) => ({ ...t, tone }));
/** the same things moved by dx and dz */
export const moved = (things: readonly Thing[], dx: number, dz = 0, dy = 0): Thing[] => things.map((t) => ({ ...t, at: [t.at[0] + dx, t.at[1] + dy, t.at[2] + dz] as Vec3 }));
