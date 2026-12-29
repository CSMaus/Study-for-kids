import { CAMERA_NAMES, type CameraName } from "./cameras";
import type { MaterialId } from "./materials";
import type { AnimalMode } from "./view";
import { PREVIEW_TREE, PREVIEW_TREE_HEIGHT } from "./cat";
import { housePicture, type HouseSpec } from "./houses";
import type { BuildPart, FreeBlock, Picture, Vec2 } from "./vocabulary";

/**
 * what the world's gallery page shows: the pictures that let a person look at every material, animal, flower and word
 * of the vocabulary, by the day and by the night. the gallery is a tool of development, so its names are plain ids and
 * not texts of the app.
 */

export const GALLERY = {
  title: "world",
  reset: "reset camera",
  day: "day",
  night: "night",
  auto: "as the picture says",
  still: "less motion",
  views: "views",
  cameras: "cameras",
  light: "light",
} as const;

/** blocks of every material in a row of nine, a few materials to a picture, so each row can be counted by eye */
const GROUPS: readonly (readonly MaterialId[])[] = [
  ["grass", "earth", "stone", "planks"],
  ["log", "leaves", "roofPink", "roofBlue"],
  ["door", "window", "slab", "lid"],
  ["plaster", "doorLeaf", "pathTile", "brick"],
  ["flowerBox", "porch", "blossom", "sand"],
  ["squareTile", "water", "charred"],
  ["amber", "moonstone"],
];
const ROW_LENGTH = 9;
const ROW_START = -4;
const ROW_GAP = 2;

function materialRows(group: readonly MaterialId[]): Picture {
  return group.map((material, i) => ({ word: "pile", count: ROW_LENGTH, material, at: [ROW_START, i * ROW_GAP] as Vec2 }));
}

/** the floor, the walls with a door and windows, and the roof of a small house, one block after another */
export function houseParts(): BuildPart[] {
  const parts: BuildPart[] = [];
  const spots: Vec2[] = [];
  for (let x = -2; x <= 1; x++) for (let z = -2; z <= 1; z++) spots.push([x, z]);
  for (const [x, z] of spots) parts.push({ kind: "block", material: "planks", at: [x, 1, z] });
  const edge = spots.filter(([x, z]) => x === -2 || x === 1 || z === -2 || z === 1);
  const door: Vec2 = [0, 1];
  const windows = new Set(["-1,1", "-2,0", "1,-1"]);
  for (const [x, z] of edge) if (x !== door[0] || z !== door[1]) parts.push({ kind: "block", material: "stone", at: [x, 2, z] });
  for (const [x, z] of edge) if (x !== door[0] || z !== door[1]) parts.push({ kind: "block", material: windows.has(`${x},${z}`) ? "window" : "stone", at: [x, 3, z] });
  for (const [x, z] of spots) parts.push({ kind: "block", material: "roofPink", at: [x, 4, z] });
  for (const [x, z] of spots.filter(([a, b]) => a >= -1 && a <= 0 && b >= -1 && b <= 0)) parts.push({ kind: "block", material: "roofPink", at: [x, 5, z] });
  return parts;
}

const HOUSE = houseParts();
const GARDEN: readonly Vec2[] = [-6, -5, -4, 3, 4, 5].flatMap((x) => [3, 4].map((z): Vec2 => [x, z]));
const FENCE: readonly Vec2[] = Array.from({ length: 14 }, (_, i): Vec2 => [i - 7, 6]);
const LAMPS: readonly Vec2[] = [
  [-1.5, 2.4],
  [1.5, 2.4],
];
const BLOCKS_BUILT = 10;
/** the empty space between the rows of the gallery's rows, as a share of a block */
const ROWS_GAP = 0.35;

/** the plots of a village: the first has a house on it, the second is marked and empty, the third is a lawn that waits for a theme */
const PLOT_SIZE: Vec2 = [5, 5];
const HOUSE_CENTRE: Vec2 = [-0.5, -0.5];
const PLOT_HOUSE: Vec2 = [-6, 2];
const PLOT_EMPTY: Vec2 = [0, 2];
const PLOT_LAWN: Vec2 = [6, 2];
const HOUSE_ON_PLOT: Vec2 = [PLOT_HOUSE[0] - HOUSE_CENTRE[0], PLOT_HOUSE[1] - HOUSE_CENTRE[1]];
const BUILD_ROW = 4;
const BUILD_STANDING = 4;

/** free blocks for the sandbox: two layers of a low wall in four materials, a log and a leaf on top, and a block of grass beside it */
export function sandboxBlocks(): FreeBlock[] {
  const materials: readonly MaterialId[] = ["stone", "planks", "earth", "roofPink"];
  const list: FreeBlock[] = [];
  for (let x = -2; x <= 2; x++) for (let z = -1; z <= 0; z++) list.push({ cell: [x, 1, z], material: materials[(x + 2 + z + 1) % materials.length] });
  for (let x = -1; x <= 1; x++) list.push({ cell: [x, 2, -1], material: "log" });
  list.push({ cell: [0, 3, -1], material: "leaves" });
  list.push({ cell: [3, 1, 0], material: "grass" });
  return list;
}

/** the two finished houses of the new kind: the lesson's house of stone and a wooden floor, and the homework's house of plaster and a stone floor */
export const HOUSE_A: HouseSpec = { width: 5, depth: 3, walls: "stone", floor: "planks", roof: "roofPink" };
export const HOUSE_B: HouseSpec = { width: 5, depth: 3, walls: "plaster", floor: "stone", roof: "roofBlue" };

/** six bushes in a row: low and tall, green and pink */
const BUSHES: Picture = [
  { word: "bush", at: [-5, 2] },
  { word: "bush", at: [-3, 2], tall: true },
  { word: "bush", at: [-1, 2], pink: true },
  { word: "bush", at: [1, 2], pink: true, tall: true },
  { word: "bush", at: [3, 2], tall: true },
  { word: "bush", at: [5, 2], pink: true },
];

/** a small tree of blocks that the cats of the gallery's poses sit in: a trunk of three logs, and a crown of three layers */
function previewTree(): FreeBlock[] {
  const [x, z] = PREVIEW_TREE;
  const list: FreeBlock[] = [];
  for (let y = 1; y <= PREVIEW_TREE_HEIGHT; y++) list.push({ cell: [x, y, z], material: "log" });
  for (let y = PREVIEW_TREE_HEIGHT + 1; y <= PREVIEW_TREE_HEIGHT + 2; y++) {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (y === PREVIEW_TREE_HEIGHT + 1 || Math.abs(a) + Math.abs(b) < 2) list.push({ cell: [x + a, y, z + b], material: "leaves" });
  }
  list.push({ cell: [x, PREVIEW_TREE_HEIGHT + 3, z], material: "leaves" });
  return list;
}
const REWARD_BESIDE: Vec2 = [1.5, 3.5];

export const VIEW_IDS = [
  "materials-1",
  "materials-2",
  "materials-3",
  "materials-4",
  "materials-5",
  "materials-6",
  "chest",
  "animals",
  "flowers",
  "frame10",
  "lid",
  "pile",
  "rows",
  "rows-covered",
  "build",
  "build-rows",
  "decor",
  "house-a",
  "house-b",
  "house-night",
  "bushes",
  "cats",
  "plots",
  "blocks",
  "pets",
  "village-day",
  "village-night",
] as const;

/** the small animals of the houses of the village: the cats in the row behind and the rabbits in front, each coat, trim and pose once */
const PETS: Picture = [
  { word: "pet", animal: "cat", at: [-3, 1], fur: "ginger", pose: "lie", trim: "none" },
  { word: "pet", animal: "cat", at: [-1, 1], fur: "black", trim: "bow" },
  { word: "pet", animal: "cat", at: [1, 1], fur: "white", trim: "patches" },
  { word: "pet", animal: "cat", at: [3, 1], fur: "grey", trim: "scarf" },
  { word: "pet", animal: "bunny", at: [-3, 3], fur: "cream", trim: "scarf" },
  { word: "pet", animal: "bunny", at: [-1, 3], fur: "grey", trim: "bow" },
  { word: "pet", animal: "bunny", at: [1, 3], fur: "white", pose: "lie" },
  { word: "pet", animal: "bunny", at: [3, 3], fur: "ginger", trim: "patches" },
];
export type ViewId = (typeof VIEW_IDS)[number];

export type View = { picture: Picture; camera: CameraName; animals: AnimalMode };

export const VIEWS: Record<ViewId, View> = {
  "materials-1": { picture: materialRows(GROUPS[0]), camera: "lesson", animals: "walk" },
  "materials-2": { picture: materialRows(GROUPS[1]), camera: "lesson", animals: "walk" },
  "materials-3": { picture: materialRows(GROUPS[2]), camera: "lesson", animals: "walk" },
  "materials-4": { picture: materialRows(GROUPS[3]), camera: "lesson", animals: "walk" },
  "materials-5": { picture: materialRows(GROUPS[4]), camera: "lesson", animals: "walk" },
  "materials-6": { picture: materialRows(GROUPS[5]), camera: "lesson", animals: "walk" },
  "house-a": { picture: housePicture(HOUSE_A, false), camera: "house", animals: "walk" },
  "house-b": { picture: housePicture(HOUSE_B, false), camera: "house", animals: "walk" },
  "house-night": { picture: housePicture(HOUSE_B, true), camera: "house", animals: "walk" },
  bushes: { picture: BUSHES, camera: "lesson", animals: "walk" },
  cats: { picture: [{ word: "blocks", list: previewTree() }, { word: "finale", cat: REWARD_BESIDE, night: false }], camera: "house", animals: "poses" },
  chest: { picture: [{ word: "chest", at: [-3, 3] }, { word: "chest", at: [3, 3] }], camera: "lesson", animals: "walk" },
  animals: { picture: [{ word: "finale", cat: [0, 2] }], camera: "lesson", animals: "lineup" },
  flowers: { picture: [{ word: "decor", flowers: GARDEN }], camera: "lesson", animals: "walk" },
  frame10: {
    picture: [
      { word: "frame10", frame: 0, filled: 7, material: "stone", marked: { places: [5, 6], material: "earth" } },
      { word: "frame10", frame: 1, filled: 10, material: "planks", grow: 6 },
    ],
    camera: "lesson",
    animals: "walk",
  },
  lid: { picture: [{ word: "frame10", frame: 0, filled: 7, material: "stone" }, { word: "lid", over: { frame: 0 } }, { word: "frame10", frame: 1, filled: 3, material: "planks" }], camera: "lesson", animals: "walk" },
  pile: { picture: [{ word: "frame10", frame: 0, filled: 8, material: "stone" }, { word: "pile", count: 8, material: "planks" }], camera: "lesson", animals: "walk" },
  rows: { picture: [{ word: "rows", rows: 4, perRow: 9, materials: ["stone", "planks"], gap: ROWS_GAP }], camera: "lesson", animals: "walk" },
  "rows-covered": { picture: [{ word: "rows", rows: 4, perRow: 9, materials: ["stone", "planks"], gap: ROWS_GAP }, { word: "lid", over: { rows: 4, perRow: 9, upTo: 3, gap: ROWS_GAP } }], camera: "lesson", animals: "walk" },
  build: { picture: [{ word: "build", parts: HOUSE, placed: BLOCKS_BUILT, building: BLOCKS_BUILT }], camera: "house", animals: "walk" },
  "build-rows": { picture: [{ word: "build", parts: HOUSE, placed: BUILD_STANDING, building: HOUSE.length - BUILD_STANDING, rowSize: BUILD_ROW }], camera: "house", animals: "walk" },
  decor: { picture: [{ word: "decor", flowers: GARDEN, posts: FENCE, lamps: LAMPS }], camera: "house", animals: "walk" },
  plots: {
    picture: [
      { word: "plot", at: PLOT_HOUSE, size: PLOT_SIZE, id: "plot-house", state: "empty" },
      { word: "build", parts: HOUSE, placed: HOUSE.length, building: 0, at: HOUSE_ON_PLOT },
      { word: "plot", at: PLOT_EMPTY, size: PLOT_SIZE, id: "plot-empty", state: "empty" },
      { word: "plot", at: PLOT_LAWN, size: PLOT_SIZE, id: "plot-lawn", state: "lawn" },
    ],
    camera: "village",
    animals: "walk",
  },
  blocks: { picture: [{ word: "blocks", list: sandboxBlocks() }], camera: "sandbox", animals: "walk" },
  pets: { picture: PETS, camera: "lesson", animals: "walk" },
  "village-day": { picture: [{ word: "build", parts: HOUSE, placed: HOUSE.length, building: 0 }, { word: "decor", flowers: GARDEN, posts: FENCE, lamps: LAMPS }], camera: "village", animals: "walk" },
  "village-night": {
    picture: [{ word: "build", parts: HOUSE, placed: HOUSE.length, building: 0 }, { word: "decor", flowers: GARDEN, posts: FENCE, lamps: LAMPS }, { word: "finale", cat: [0, 3] }],
    camera: "house",
    animals: "walk",
  },
};

export type GalleryLight = "auto" | "day" | "night";
export type GallerySearch = { view: ViewId; cam?: CameraName; light: GalleryLight; still: boolean };

/** the search of the gallery's address, each part kept when it is one of the known ones and dropped when it is not */
export function gallerySearch(search: Record<string, unknown>): GallerySearch {
  const view = VIEW_IDS.find((id) => id === search.view) ?? VIEW_IDS[0];
  const cam = CAMERA_NAMES.find((name) => name === search.cam);
  const light: GalleryLight = search.light === "day" || search.light === "night" ? search.light : "auto";
  return { view, cam, light, still: search.still === true || search.still === "true" || search.still === "1" };
}

/** the materials the gallery shows as rows of blocks; the chest is shown as a chest */
export const SHOWN_MATERIALS: readonly MaterialId[] = GROUPS.flat();
