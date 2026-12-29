import { HOUSE, PORCH_LAMPS, backWallPicture, plainRoom, shellParts, shutLeaf, type HouseLook, type ShellPart, type ShellRole } from "@/world/houseShell";
import type { BuildExtra, BuildPart, BuildWord, DecorWord, FenceSpec, FinaleWord, FlowerSpot, PaintingWord, Vec2, Word } from "@/world/vocabulary";

/**
 * the house the child builds at a training (a) and at home (b), for every topic (.local/lesson-houses.md, the owner's choice of 23.12.2026): the size of the houses of the
 * village, on the very plan of their shell (src/world/houseShell.ts), with two posts of logs more in the back wall, and a door that opens with F once it stands on its
 * site. the rabbits put up the frame (the floor, the course of the walls, the posts, the lintel, the belt and the gables); the child fills the walls (57 blocks on three
 * layers, 12 of them windows) and lays the front slope of the roof with its ridge (55 blocks, 11 columns of 5). the back slope (44 blocks) and the chimney (3) grow with their
 * columns, with no number: the camera of the building does not see them. this file says where every block stands and in what order it may be laid; the topics of the houses
 * (house-addsub, house-mult) share the walls and the roof out into their tasks.
 *
 * the cells of the house: i from -4 (left) to 4 (right), k from -3 (back) to 3 (front), the door in the cell (0, 3) looking toward +z, the layers counted from the ground (1).
 */

export type Which = "a" | "b";
/** the look of a house: the letter for the houses that have the look of their letter, or a look of its own (`LOOK`); every function of this file that takes the letter takes a look */
export type Style = Which | "divA" | "divB";

/** what each house is made of: the walls stone and the roof pink at the training, plaster and blue at home; the course under the walls differs so it is not lost in the walls */
export const LOOK: Readonly<Record<Style, HouseLook>> = {
  a: { walls: "stone", base: "brick", roof: "roofPink" },
  b: { walls: "plaster", base: "stone", roof: "roofBlue" },
  // the houses of division (28.12.2026): the same materials of the world set another way, so no house of the village looks like them: stone under a blue roof, planks under a pink one
  divA: { walls: "stone", base: "brick", roof: "roofBlue" },
  divB: { walls: "planks", base: "stone", roof: "roofPink" },
};
/** the looks a house may have: the two of the houses of addition and multiplication (the letters), and the two of the houses of division */
export const STYLES: readonly Style[] = ["a", "b", "divA", "divB"];

/** the cells of the back wall that are posts of logs: the back wall between them is five cells, a row of five for multiplication */
export const BACK_POSTS: readonly number[] = [-3, 3];
/** the layers of the walls the child fills, from the course of the frame to the belt */
export const WALL_LAYERS: readonly number[] = [2, 3, 4];
/** the blocks of the walls and of the front slope of the roof with its ridge: what the tasks build */
export const WALL_BLOCKS = 57;
export const ROOF_BLOCKS = 55;
/** the roof: its columns across (i from -5 to 5, a block over each end) and the blocks of a column, the eaves to the ridge */
export const ROOF_HALF = HOUSE.halfX + 1;
export const COLUMN = 5;

/** the roles of the shell that stand from the start: the frame */
const FRAME_ROLES: readonly ShellRole[] = ["floor", "base", "post", "lintel", "belt", "gable"];

const shells = new Map<Style, ShellPart[]>();
const shellOf = (which: Style): ShellPart[] => {
  let found = shells.get(which);
  if (!found) {
    found = shellParts(LOOK[which], { backPosts: BACK_POSTS });
    shells.set(which, found);
  }
  return found;
};

const same = (part: BuildPart, i: number, y: number, k: number): boolean => part.kind === "block" && part.at[0] === i && part.at[1] === y && part.at[2] === k;

/** the frame of the house, which the rabbits put up and which stands from the start */
export function frameParts(which: Style): BuildPart[] {
  return shellOf(which)
    .filter((p) => FRAME_ROLES.includes(p.role))
    .map((p) => p.part);
}

/** the layer of the walls on the ground: the course under the walls and the feet of the posts, which stay with the floor whatever the dragon does */
const GROUND_LAYER = 1;

/**
 * the blocks of the frame the dragon may chip off (26.12.2026: wrong answers may bring the house down to its foot): every block of the frame above its foot,
 * the posts, the lintel, the belt and the gables. the foot stays: the floor and the lowest row of the frame on the ground. the engine is told how many they are (the lesson's
 * `frameBlocks`), the picture which they are (houseDragon.ts, `chipQueueOf`), both from here, so the two always agree
 */
export function frameChippable(which: Style): BuildPart[] {
  return frameParts(which).filter((p) => p.kind === "block" && p.at[1] > GROUND_LAYER);
}

/** the block of the shell at a cell of the walls or the roof */
function cellOf(which: Style, i: number, y: number, k: number): BuildPart {
  const found = shellOf(which).find((p) => same(p.part, i, y, k));
  if (!found) throw new Error(`the house has no block at ${i}, ${y}, ${k}`);
  return found.part;
}

/** the stretches of a layer of the walls between the logs, each in the order of a walk round the house from the right of the door: their cells (i, k) */
export const WALL_STRETCHES = {
  frontRight: [
    [2, 3],
    [3, 3],
  ],
  right: [
    [4, 2],
    [4, 1],
    [4, 0],
    [4, -1],
    [4, -2],
  ],
  back: [
    [2, -3],
    [1, -3],
    [0, -3],
    [-1, -3],
    [-2, -3],
  ],
  left: [
    [-4, -2],
    [-4, -1],
    [-4, 0],
    [-4, 1],
    [-4, 2],
  ],
  frontLeft: [
    [-3, 3],
    [-2, 3],
  ],
} as const satisfies Record<string, readonly Vec2[]>;
export type Stretch = keyof typeof WALL_STRETCHES;
/** the stretches of a layer in the order of a walk round the house, from the right of the door to its left */
export const RING: readonly Stretch[] = ["frontRight", "right", "back", "left", "frontLeft"];

/** the blocks of a stretch of the walls on a layer, in the order of the walk, or the other way round */
export function stretchBlocks(which: Style, stretch: Stretch, y: number, backward = false): BuildPart[] {
  const cells = WALL_STRETCHES[stretch].map(([i, k]) => cellOf(which, i, y, k));
  return backward ? cells.reverse() : cells;
}

/** the blocks of a column of the front slope of the roof with the ridge, from the eaves up (or the ridge down) */
export function columnBlocks(which: Style, i: number, down = false): BuildPart[] {
  const blocks = Array.from({ length: COLUMN }, (_, n) => cellOf(which, i, HOUSE.wall + 1 + n, ROOF_HALF - 1 - n));
  return down ? blocks.reverse() : blocks;
}

/** the back slope of a column, the eaves to the ridge, and the chimney when it stands in the column */
export function columnBack(which: Style, i: number): BuildPart[] {
  return shellOf(which)
    .filter((p) => (p.role === "back" || p.role === "chimney") && p.part.kind === "block" && p.part.at[0] === i)
    .map((p) => p.part);
}

/** the columns of the roof from the right end to the left */
export const COLUMNS: readonly number[] = Array.from({ length: ROOF_HALF * 2 + 1 }, (_, n) => ROOF_HALF - n);

/** a chain of blocks the tasks share out, and what grows with them: each thing with the block of the chain it grows with */
export type Chain = { readonly parts: readonly BuildPart[]; readonly extras: readonly BuildExtra[] };

/** the columns of the roof as a chain, the columns `order` in turn (each with its blocks in its own order), the back slope and the chimney of a column growing with its last block */
export function roofChain(which: Style, columns: readonly (readonly BuildPart[])[], order: readonly number[]): Chain {
  const parts: BuildPart[] = [];
  const extras: BuildExtra[] = [];
  columns.forEach((column, n) => {
    parts.push(...column);
    for (const part of columnBack(which, order[n])) extras.push({ along: parts.length - 1, part });
  });
  return { parts, extras };
}

/** what stands with the last blocks of the walls and is no part: the door (shut), the porch and the flower boxes under the front windows */
export function frontThings(which: Style): BuildPart[] {
  return [
    shutLeaf(),
    ...shellOf(which)
      .filter((p) => p.role === "porch" || p.role === "flowerBox")
      .map((p) => p.part),
  ];
}

/** a piece of a chain, from block `from` to block `to` (not included), with the things that grow with its blocks, counted in the piece */
export function piece(chain: Chain, from: number, to: number): Chain {
  return {
    parts: chain.parts.slice(from, to),
    extras: chain.extras.filter((e) => e.along >= from && e.along < to).map((e) => ({ along: e.along - from, part: e.part })),
  };
}

/** a chain with things more growing with its last block (the door, the porch and the boxes with the last of the walls) */
export const withLast = (chain: Chain, things: readonly BuildPart[]): Chain => ({ parts: chain.parts, extras: [...chain.extras, ...things.map((part) => ({ along: chain.parts.length - 1, part }))] });

/** every part and thing of a chain, as one list */
export const allOf = (chain: Chain): BuildPart[] => [...chain.parts, ...chain.extras.map((e) => e.part)];

/* ---------------------------------------------------------------- the yard and the room */

/**
 * the fence across the front with its gate in the middle, the path of tiles from the porch to the gate, the cat of the reward beside the path (23.12.2026: on the path it sat in the way of
 * the walk to the door, right in front of the eyes, its heart hanging over the doorway), between the path and the flowers of the right, clear of the lamp of the porch
 */
// the fence runs along the outer edge of the last tile of the path, so the whole yard, posts and all, is 11.4 blocks deep and sits by whole cells on a site 13 deep
const FENCE_Z = 6.5;
const FENCE_HALF = 7;
const PATH: readonly Vec2[] = [
  [0, 5],
  [0, 6],
];
export const CAT: Vec2 = [2, 5.5];
const FENCE: FenceSpec = { from: [-FENCE_HALF, FENCE_Z], to: [FENCE_HALF, FENCE_Z], gate: 0 };

/** the yard as words: the lamps by the porch, the path, the fence, and the flowers of the yard (the beds of a house of addition), growing in or standing */
export function yardWord(flowers: readonly FlowerSpot[], standing: boolean): DecorWord {
  return { word: "decor", tiles: [...PATH], lamps: [...PORCH_LAMPS], fence: FENCE, ...(flowers.length ? { flowers: [...flowers] } : {}), ...(standing ? { standing: true } : {}) };
}

/** the room inside: the furniture of a room of a villager with no bed, and one picture of the topic on the back wall in its frame */
export function roomParts(which: Style, art: string): { parts: BuildPart[]; painting: PaintingWord } {
  const { frame, painting } = backWallPicture(art);
  return { parts: [...plainRoom(LOOK[which].roof), frame], painting };
}

/** a word of the frame of the house: it stands, and the first time it is in the picture it grows in, with no number */
export function frameWord(which: Style): BuildWord {
  const parts = frameParts(which);
  return { word: "build", parts, placed: parts.length, building: 0, settle: true };
}

/**
 * the blocks a word puts up as it grows: of the parts that grow (after the `placed`, `building` of them) only the blocks, never a flower; not the things that grow with them.
 * a part of a house that stands may have these chipped off by the dragon (the engine's `blocks` of a step)
 */
export const blocksGrowing = (word: BuildWord): number => word.parts.slice(word.placed, word.placed + word.building).filter((part) => part.kind === "block").length;

/** a chain or a piece of it standing whole */
export const standingWord = (chain: Chain): BuildWord => ({ word: "build", parts: chain.parts, placed: chain.parts.length, building: 0, extras: chain.extras });

/** the whole of what a house may show, named and not shown: the camera holds it from the first task to the end and does not move while the house grows */
export function namedWord(parts: readonly BuildPart[], flowers: readonly FlowerSpot[]): Word[] {
  return [
    { word: "build", parts, placed: 0, building: 0 },
    { word: "build", parts: flowers.map((f): BuildPart => ({ kind: "flower", at: [f[0], f[1]] })), placed: 0, building: 0 },
  ];
}

/** the frame, the walls, the roof and the things of a house that may be named: for the word that names the whole house */
export function houseBlocks(which: Style, chains: readonly Chain[]): BuildPart[] {
  return [...frameParts(which), ...chains.flatMap(allOf), ...frontThings(which)];
}

/** the fence posts and the lamps as parts, for the word that names the whole house: the camera keeps the yard in the picture from the first task */
export const YARD_REACH: readonly BuildPart[] = [
  { kind: "post", at: [-FENCE_HALF, FENCE_Z] },
  { kind: "post", at: [FENCE_HALF, FENCE_Z] },
];

/**
 * the finished house by day or at its end: the frame, the walls with the door, the porch and the boxes, the roof with its back slope and chimney, the flowers of the topic,
 * the room with its picture, and the yard. at the end (`finale`) the room and the yard grow in, the night falls and the cat sits by the path
 */
export function finishedWords(which: Style, built: readonly Chain[], yardFlowers: readonly FlowerSpot[], art: string, finale: boolean): Word[] {
  const room = roomParts(which, art);
  const words: Word[] = [frameWord(which), ...built.map(standingWord), { word: "build", parts: room.parts, placed: room.parts.length, building: 0, settle: true }, room.painting, yardWord(yardFlowers, !finale)];
  if (finale) words.push({ word: "finale", cat: CAT } satisfies FinaleWord);
  return words;
}
