import type { MaterialId } from "./materials";
import { makeRng, seedOf } from "./rng";

/**
 * the words a theme describes a picture with, and what each word becomes: a list of things in the scene. this file is
 * pure data in, data out, with no drawing, so a test can count what a picture holds without a canvas. the list of words
 * is open: a new word comes with a test and a line in docs/KIDS-WORLD.md.
 *
 * the picture is a list of words. a word that closes something (`lid`) takes out of the scene every block, plate and
 * plant under it, so nothing is left to count it by, however the rest of the words were written.
 */

export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

/** the height of the ground's top face; a block of the first layer has its middle one above it */
export const GROUND_TOP = 0.5;
export const FIRST_LAYER = 1;
/** the middle height of a plate of a frame: it lies on the ground, a tenth thick */
export const SLAB_MIDDLE = 0.55;

/** places in a frame: two rows of five */
export const FRAME_PLACES = 10;
export const FRAME_ROW = 5;
/** the x of the first place of each of the two frames, and the rows' z */
export const FRAME_X = [-5, 1] as const;
export const FRAME_Z = [0, 1] as const;
const FRAME_FIRST = 0;

/** the lid is a little wider than what it covers, and higher than any block under it */
const LID_PAD = 0.07;
const LID_HEIGHT = 1.3;
const LID_MIDDLE = 1.12;
const HALF = 0.5;
export const LID_KNOB_HEIGHT = 1.9;

/** where a pile starts when the theme gives no place, and where a chest stands by default */
export const PILE_START: Vec2 = [-5, 4];
export const CHEST_ROW_Z = 4;

const ORIGIN: Vec2 = [0, 0];

/** a plot: how few and how many cells across it may be, the rim's height and width, the corner pegs, the sign, the lawn */
export const PLOT_LEAST = 2;
export const PLOT_MOST = 30;
export const KERB_HEIGHT = 0.22;
export const KERB_WIDTH = 0.3;
export const PEG = 0.5;
export const PEG_HEIGHT = 0.6;
/** how far in front of the plot the sign stands, how tall its post is, and how high over its board a page's label hangs */
export const SIGN_OUT = 0.6;
export const SIGN_HEIGHT = 1.9;
export const LABEL_LIFT = 0.7;
export const TURF_HEIGHT = 0.08;
const LAWN_FLOWERS_LEAST = 4;
const LAWN_CELLS_PER_FLOWER = 3;
const LAWN_MARGIN = 1;

export type FrameWord = {
  word: "frame10";
  /** which of the two frames */
  frame: 0 | 1;
  /** how many places are taken, from the first */
  filled: number;
  material: MaterialId;
  /** places (0 to 9) that are of another material */
  marked?: { places: readonly number[]; material: MaterialId };
  /** from this place on, the blocks grow in one after another instead of standing already */
  grow?: number;
  /**
   * leaving in two goes: the things of the picture before that are gone from this one and are of the places named here
   * (numbers 0 to 9 of this frame, or keys) go first, and the others that go with them go after a pause. left out, all go together
   */
  leave?: { first: readonly (number | string)[] };
};

export type LidWord = {
  word: "lid";
  over: { frame: 0 | 1 } | { rows: number; perRow: number; upTo: number; gap?: number };
};

export type ChestWord = { word: "chest"; at: Vec2 };

export type PileWord = { word: "pile"; count: number; material: MaterialId; at?: Vec2; grow?: number };

export type RowsWord = {
  word: "rows";
  rows: number;
  perRow: number;
  /** the rows take these two in turn */
  materials: readonly [MaterialId, MaterialId];
  /** from this row on, the blocks grow in */
  grow?: number;
  /** the empty space between two rows, as a share of a block (0 to 2), so the rows read as rows; left out, the rows touch */
  gap?: number;
};

/** the three kinds of flower, by the colour of petals and middle: 0 pink on yellow (the first, and the default), 1 white on pink, 2 deep pink on yellow */
export type FlowerVariety = 0 | 1 | 2;
export const FLOWER_VARIETIES: readonly FlowerVariety[] = [0, 1, 2];

/** the size of a low plate (a path tile, a step of a fence) and what a flower and a post reach, for the box a picture names */
export const PLATE_SIZE: Vec3 = [0.92, 0.1, 0.92];
export const PLATE_MIDDLE = 0.55;
const FLOWER_REACH = 0.25;
const FLOWER_TOP = 0.9;
const POST_REACH = 0.2;
const POST_TOP = 1.5;
const LAMP_REACH = 0.4;
const LAMP_TOP = 2.6;
const CAT_REACH = 1;
const CAT_TOP = 2.8;
const BUSH_REACH = 1;
const BUSH_TOP = 2.2;
const SIGN_REACH = 0.2;
/** what a small animal of a house takes: round its feet, and up from what it sits on */
export const PET_REACH = 0.5;
export const PET_TOP = 1.4;

/**
 * a part of a building has a shape: a whole `block`, a low `slab` (a plate: a tile of the path), a `box` of any size
 * (a half block, the door, a porch step, a window box), a `flower` or a `post`. every part is counted and numbered
 */
export type BuildPart =
  | { kind: "block"; material: MaterialId; at: Vec3 }
  | { kind: "slab"; material: MaterialId; at: Vec3 }
  | { kind: "box"; material: MaterialId; at: Vec3; size: Vec3 }
  | { kind: "flower"; at: Vec2; variety?: FlowerVariety }
  | { kind: "post"; at: Vec2 };

/** a thing that stands with a part and is not one of the parts: it grows with the part of that index, has no number and is not counted */
export type BuildExtra = { along: number; part: BuildPart };

export type Box3 = { x: readonly [number, number]; y: readonly [number, number]; z: readonly [number, number] };

/** the seats a pause between two rows of a build takes, counted in the gaps between one part's growing and the next's */
export const ROW_PAUSE_SLOTS = 4;

export type BuildWord = {
  word: "build";
  parts: readonly BuildPart[];
  /** how many of the first parts already stand */
  placed: number;
  /** how many after those grow in, each with its number (placed + 1 on) */
  building: number;
  /** parts to a row: the parts grow in row after row, with a pause between rows, the numbers going on by rows; left out, one after another */
  rowSize?: number;
  /** with `rowSize`: only the last part of each row is numbered, with how many parts stand when that row is done (5, 10, 15 for rows of 5); the numbers stay till the last row is up and two seconds more. left out, every part has its number */
  rowTotals?: boolean;
  /** moves the whole building by x and z */
  at?: Vec2;
  /** what stands with a part of that index (the door with the second row of walls): grows with it, has no number, is not counted */
  extras?: readonly BuildExtra[];
  /**
   * the parts that stand, when the picture before did not have them, grow in a few at a time with no number, as the things of a decor word do (the frame of a house the
   * rabbits put up, the blocks already there that a new example asks for); left out, they are there at once. what the picture before had stands as it stood
   */
  settle?: boolean;
  /**
   * the dragon by the field of a house (.local/sandbox/spec-table-dragon.md, 3): the indices of the parts it chipped off. they are not in the picture; going from it they fall apart
   * (the view crumbles each block into small bits that drop to the ground), where a thing that goes otherwise shrinks
   */
  chipped?: readonly number[];
  /** the indices of the parts it scorched: they stand with the charred material (its fire chars them, and then they fall) */
  charred?: readonly number[];
  /** the indices of the parts that are mended: they grow back one after another, quickly, with no number (a block that was chipped off comes back), the rest of the word standing */
  mended?: readonly number[];
};

/**
 * the seats (of the time between two parts that grow, labels.ts `STAGGER`, 0.13 s) before the first mended part grows back, while the dragon draws its paw back, and over which the others
 * follow it: three seats and five and a half, so a mend is whole in some 1.3 s whether one block or six come back (the spec asks 1 to 1.5 s)
 */
export const MEND_FROM = 3;
export const MEND_SPREAD = 5.5;

/** a flower of a decor word: x and z, and the kind of it when it is not the first */
export type FlowerSpot = Vec2 | readonly [number, number, FlowerVariety];
/** a fence runs along x (the same z at both ends) or along z; posts every block, two rails between them, and a gap of one post at the gate */
export type FenceSpec = { from: Vec2; to: Vec2; gate?: number };

export type DecorWord = {
  word: "decor";
  flowers?: readonly FlowerSpot[];
  posts?: readonly Vec2[];
  lamps?: readonly Vec2[];
  /** tiles of a path, flat plates of `pathTile` */
  tiles?: readonly Vec2[];
  /** the plates the tiles are of, when not of `pathTile` (the square of the village is paved with `squareTile`) */
  paving?: MaterialId;
  fence?: FenceSpec;
  /** the things stand at once; left out, a thing that is new grows in, one after another */
  standing?: boolean;
  at?: Vec2;
};

/** a bush of the world, put where a picture says (a gallery shows bushes so; the world's own stand at its edges) */
export type BushWord = { word: "bush"; at: Vec2; tall?: boolean; pink?: boolean };

/** the reward cat, and the night; `night: false` brings the cat by day (a gallery shows it so) */
export type FinaleWord = { word: "finale"; cat: Vec2; at?: Vec2; night?: boolean; /** the coat of the cat: 0 white, 1 black, 2 ginger, 3 white with ginger patches (see COATS) */ coat?: number };
/** how many coats a reward cat may wear */
export const COATS = 4;

/** a piece of ground of a theme: marked and empty, or a lawn with flowers that waits for a theme. `at` is its middle, `size` is its width (x) and depth (z) */
export type PlotState = "empty" | "lawn";
export type PlotWord = { word: "plot"; at: Vec2; size: Vec2; id: string; state: PlotState };

/** free blocks, each in its cell: x, the height of its middle (1 is the first layer) and z */
export type FreeBlock = { cell: Vec3; material: MaterialId };
export type BlocksWord = { word: "blocks"; list: readonly FreeBlock[] };

/**
 * a small animal that lives in a house of the village (docs/KIDS-WORLD.md, section 3): a cat or a rabbit of the world's own shapes, in a coat of its own and with a trim of its own, sitting or lying
 * still. `on` is how high above the ground it sits (a floor, a rug, a bed), `facing` the way it looks (radians about the vertical, 0 looks toward +z)
 */
export const PET_ANIMALS = ["cat", "bunny"] as const;
export type PetAnimal = (typeof PET_ANIMALS)[number];
export const PET_FURS = ["white", "ginger", "grey", "black", "cream"] as const;
export type PetFur = (typeof PET_FURS)[number];
export const PET_TRIMS = ["none", "bow", "scarf", "patches"] as const;
export type PetTrim = (typeof PET_TRIMS)[number];
export const PET_POSES = ["sit", "lie"] as const;
export type PetPose = (typeof PET_POSES)[number];
export type PetWord = { word: "pet"; animal: PetAnimal; at: Vec2; fur: PetFur; trim?: PetTrim; pose?: PetPose; facing?: number; on?: number };

/**
 * a picture on a wall (src/world/paintings.ts names them): `art` is its name, `at` the middle of its face (x, the height, z), `size` its width and height in blocks, `facing` the way its face
 * looks, in quarter turns from +z (0 looks to +z, 1 to +x, 2 to -z, 3 to -x). it lies flat on what it hangs on; it is drawn, not walked into
 */
export type PaintingWord = { word: "painting"; art: string; at: Vec3; size: Vec2; facing: number };

export type Word = FrameWord | LidWord | ChestWord | PileWord | RowsWord | BuildWord | DecorWord | FinaleWord | PlotWord | BlocksWord | BushWord | PetWord | PaintingWord;
export type Picture = readonly Word[];

/** `extra` marks a thing that stands with a part and is no part: no number, not in the count of the part */
export type Item =
  /** `hold`: the number of this thing is a row's total (`rowTotals`), and stays till the whole building is up and two seconds after. `pop`: it grows in like a spring (a free block of the sandbox) */
  | { kind: "block"; key: string; material: MaterialId; at: Vec3; order?: number; num?: number; extra?: true; hold?: true; pop?: true }
  /** a plate: of the frame (no material, the plate of the frame) or a flat part of a building (a material, `PLATE_SIZE`) */
  | { kind: "slab"; key: string; at: Vec3; material?: MaterialId; order?: number; num?: number; extra?: true; hold?: true }
  | { kind: "box"; key: string; material: MaterialId; at: Vec3; size: Vec3; order?: number; num?: number; extra?: true; hold?: true }
  | { kind: "lid"; key: string; at: Vec3; size: Vec3 }
  | { kind: "chest"; key: string; at: Vec3 }
  | { kind: "flower"; key: string; at: Vec3; order?: number; num?: number; plot?: string; variety?: FlowerVariety; extra?: true; hold?: true }
  | { kind: "post"; key: string; at: Vec3; order?: number; num?: number; extra?: true; hold?: true }
  | { kind: "rail"; key: string; at: Vec3; size: Vec3; order?: number }
  | { kind: "lamp"; key: string; at: Vec3; order?: number }
  | { kind: "bush"; key: string; at: Vec3; tall: boolean; pink: boolean }
  | { kind: "reward"; key: string; at: Vec3; coat?: number }
  /** the low edge of a marked plot: a piece of its rim or of its corner */
  | { kind: "kerb"; key: string; at: Vec3; size: Vec3; plot: string }
  /** the post with a blank board by a marked plot; the name of the theme is put over it by the page */
  | { kind: "sign"; key: string; at: Vec3; plot: string }
  /** the flat lawn of a plot that waits for a theme */
  | { kind: "turf"; key: string; at: Vec3; size: Vec3; plot: string }
  /** a small animal of a house: `at` is where its feet are, on the floor it sits on */
  | { kind: "pet"; key: string; at: Vec3; animal: PetAnimal; fur: PetFur; trim: PetTrim; pose: PetPose; facing: number }
  /** a picture on a wall: `at` the middle of its face */
  | { kind: "painting"; key: string; at: Vec3; art: string; size: Vec2; facing: number };

/** what is under a short touch: a cell of the ground, a thing, or a plot */
export type Tap = { kind: "ground"; cell: readonly [number, number] } | { kind: "item"; key: string; cell: readonly [number, number]; normal: Vec3 } | { kind: "plot"; id: string };

/** a point of the scene the page wants the place on the screen of, and where it lands: pixels from the top left of the picture */
export type Anchor = { id: string; at: Vec3 };
export type AnchorSpot = { id: string; x: number; y: number; visible: boolean };

export type ItemKind = Item["kind"];

export type Scene = {
  items: Item[];
  /** the picture asks for the night: dark sky, stars, light in windows and lamps */
  night: boolean;
  /** the keys of things that, when they are gone from the picture, go first; the others that go with them go after a pause */
  leaveFirst: ReadonlySet<string>;
  /** the keys of the parts of buildings chipped off (`BuildWord.chipped`): when a thing of these is gone from the picture, it falls apart instead of shrinking */
  crumbles?: ReadonlySet<string>;
};

/** the things of an earlier picture that are gone from a new one, told into those that go first and those that go after */
export function leaveWaves<T extends { key: string }>(going: readonly T[], first: ReadonlySet<string>): { first: T[]; later: T[] } {
  return { first: going.filter((i) => first.has(i.key)), later: going.filter((i) => !first.has(i.key)) };
}

/** the keys a frame word marks to leave first: the blocks of its places (as the word would set them), and keys given whole */
function leaveKeys(word: FrameWord): string[] {
  const marks = word.leave?.first ?? [];
  const keys: string[] = [];
  for (const mark of marks) {
    if (typeof mark === "string") {
      keys.push(mark);
      continue;
    }
    whole("leave place", mark, 0, FRAME_PLACES - 1);
    const [x, z] = framePlace(word.frame, mark);
    const material = word.marked?.places.includes(mark) ? word.marked.material : word.material;
    keys.push(blockKey("block", material, [x, FIRST_LAYER, z]));
  }
  return keys;
}

/** whether two taps (or none) are the same place, so a pointer that moves within one place says it once */
export function sameTap(a: Tap | null, b: Tap | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** the frame of a cell the page asks for: the cell of the ground [x, z], or of a block [x, z, height of its middle] */
export type HighlightTone = "good" | "warn" | "soft";
export type Highlight = { cell: readonly [number, number] | readonly [number, number, number]; tone: HighlightTone };

/** a flat piece of ground the things under a lid stand on, as the x and z it spans */
export type Footprint = { x0: number; x1: number; z0: number; z1: number };

function whole(name: string, n: number, lo: number, hi: number): void {
  if (!Number.isInteger(n) || n < lo || n > hi) throw new RangeError(`${name} must be a whole number from ${lo} to ${hi}, not ${n}`);
}

/** the place of a spot of a frame, as x and z */
export function framePlace(frame: 0 | 1, index: number): Vec2 {
  return [FRAME_X[frame] + (index % FRAME_ROW), index < FRAME_ROW ? FRAME_Z[0] : FRAME_Z[1]];
}

/** the place of a block of a block of rows, as x and z: rows go toward the viewer, blocks along x, centred */
export function rowPlace(rows: number, perRow: number, row: number, block: number, gap = 0): Vec2 {
  return [-Math.floor(perRow / 2) + block, 1 - Math.floor(rows / 2) + row * (1 + gap)];
}

/** the most a row may be set apart from the next, as a share of a block */
export const ROW_GAP_MOST = 2;

function framesFootprint(frame: 0 | 1): Footprint {
  const [x] = framePlace(frame, FRAME_FIRST);
  return { x0: x - HALF, x1: x + FRAME_ROW - HALF, z0: FRAME_Z[0] - HALF, z1: FRAME_Z[1] + HALF };
}

function rowsFootprint(rows: number, perRow: number, upTo: number, gap = 0): Footprint {
  const first = rowPlace(rows, perRow, 0, 0, gap);
  const far = rowPlace(rows, perRow, upTo - 1, perRow - 1, gap);
  return { x0: first[0] - HALF, x1: far[0] + HALF, z0: first[1] - HALF, z1: far[1] + HALF };
}

/** the ground a lid word covers */
export function lidFootprint(word: LidWord): Footprint {
  const over = word.over;
  return "frame" in over ? framesFootprint(over.frame) : rowsFootprint(over.rows, over.perRow, over.upTo, over.gap);
}

function under(at: Vec3, area: Footprint): boolean {
  return at[0] > area.x0 && at[0] < area.x1 && at[2] > area.z0 && at[2] < area.z1;
}

function blockKey(kind: string, material: string, at: Vec3): string {
  return `${kind}:${material}:${at.join(",")}`;
}

function frameItems(word: FrameWord): Item[] {
  whole("frame", word.frame, 0, 1);
  whole("filled", word.filled, 0, FRAME_PLACES);
  const items: Item[] = [];
  for (let i = 0; i < FRAME_PLACES; i++) {
    const [x, z] = framePlace(word.frame, i);
    items.push({ kind: "slab", key: blockKey("slab", "slab", [x, SLAB_MIDDLE, z]), at: [x, SLAB_MIDDLE, z] });
  }
  for (let i = 0; i < word.filled; i++) {
    const [x, z] = framePlace(word.frame, i);
    const material = word.marked?.places.includes(i) ? word.marked.material : word.material;
    const at: Vec3 = [x, FIRST_LAYER, z];
    items.push({ kind: "block", key: blockKey("block", material, at), material, at, order: word.grow !== undefined && i >= word.grow ? i - word.grow : undefined });
  }
  return items;
}

function pileItems(word: PileWord): Item[] {
  whole("count", word.count, 0, FRAME_PLACES * 2);
  const [x0, z] = word.at ?? PILE_START;
  const items: Item[] = [];
  for (let i = 0; i < word.count; i++) {
    const at: Vec3 = [x0 + i, FIRST_LAYER, z];
    items.push({ kind: "block", key: blockKey("block", word.material, at), material: word.material, at, order: word.grow !== undefined && i >= word.grow ? i - word.grow : undefined });
  }
  return items;
}

function rowsItems(word: RowsWord): Item[] {
  whole("rows", word.rows, 1, FRAME_PLACES);
  whole("perRow", word.perRow, 1, FRAME_PLACES);
  const gap = word.gap ?? 0;
  if (!(gap >= 0 && gap <= ROW_GAP_MOST)) throw new RangeError(`gap must be from 0 to ${ROW_GAP_MOST}, not ${gap}`);
  const items: Item[] = [];
  for (let r = 0; r < word.rows; r++) {
    const material = word.materials[r % 2];
    for (let b = 0; b < word.perRow; b++) {
      const [x, z] = rowPlace(word.rows, word.perRow, r, b, gap);
      const at: Vec3 = [x, FIRST_LAYER, z];
      items.push({ kind: "block", key: blockKey("block", material, at), material, at, order: word.grow !== undefined && r >= word.grow ? (r - word.grow) * word.perRow + b : undefined });
    }
  }
  return items;
}

/** how many parts that stand and are new to the scene (`settle`) grow in at one moment, so the frame of a house is up in a second or two */
export const SETTLE_BATCH = 6;

function buildItems(word: BuildWord): Item[] {
  whole("placed", word.placed, 0, word.parts.length);
  whole("building", word.building, 0, word.parts.length - word.placed);
  const rowSize = word.rowSize;
  if (rowSize !== undefined) whole("rowSize", rowSize, 1, Math.max(1, word.parts.length));
  const [dx, dz] = word.at ?? ORIGIN;
  /** the row a part belongs to, counted from the first part of the whole building; one row only when no row size is given */
  const rowOf = (i: number): number => (rowSize === undefined ? 0 : Math.floor(i / rowSize));
  const orderOf = (i: number): number | undefined => (i >= word.placed ? i - word.placed + (rowOf(i) - rowOf(word.placed)) * ROW_PAUSE_SLOTS : word.settle ? Math.floor(i / SETTLE_BATCH) : undefined);
  const shown = word.placed + word.building;
  const items: Item[] = [];
  // with `rowTotals` only the last part of each row is numbered, and its number is how many parts stand at the end of that row
  const totals = word.rowTotals === true && rowSize !== undefined;
  const numbered = (i: number): boolean => !totals || (i + 1) % (rowSize ?? 1) === 0 || i === shown - 1;
  // the dragon's marks: what it chipped off is not there, what it scorched is charred, what is mended grows back in its turn with no number
  // (only what stands is marked: a part that grows in now is never chipped, scorched or mended)
  const off = new Set((word.chipped ?? []).filter((i) => i < word.placed));
  const charred = new Set((word.charred ?? []).filter((i) => i < word.placed));
  const mended = (word.mended ?? []).filter((i) => i < word.placed && !off.has(i));
  const mendSeat = new Map(mended.map((i, n) => [i, MEND_FROM + (mended.length > 1 ? (n * MEND_SPREAD) / (mended.length - 1) : 0)]));
  word.parts.slice(0, shown).forEach((part, i) => {
    if (off.has(i)) return;
    const seat = mendSeat.get(i);
    const made = partItem(charred.has(i) && part.kind === "block" ? { ...part, material: "charred" } : part, [dx, dz], seat ?? orderOf(i), seat === undefined && i >= word.placed && numbered(i) ? i + 1 : undefined, false);
    // a charred block keeps the key it had: it is the same block, scorched, and is not made again
    const keyed = charred.has(i) && part.kind === "block" ? ({ ...made, key: partItem(part, [dx, dz], undefined, undefined, false).key } as Item) : made;
    items.push(totals && keyed.kind !== "lid" && keyed.kind !== "chest" ? ({ ...keyed, hold: true } as Item) : keyed);
  });
  for (const extra of word.extras ?? []) {
    whole("extra along", extra.along, 0, word.parts.length - 1);
    if (extra.along < shown) items.push(partItem(extra.part, [dx, dz], orderOf(extra.along), undefined, true));
  }
  return items;
}

/** the keys of the things the building words of a picture show (every part that stands or grows, and the things that stand with them), as `describe` keys them: what sways together when the building is touched (touch.ts) */
export function buildingKeys(picture: Picture): string[] {
  return picture.flatMap((w) => (w.word === "build" ? buildItems(w).map((i) => i.key) : []));
}

/** the key of each part of a building word, by its index, as `describe` keys the thing it is (whether it is shown or not): what the dragon's marks of a word are told by (picture.ts) */
export function partKeys(word: BuildWord): string[] {
  const at = word.at ?? ORIGIN;
  return word.parts.map((part) => partItem(part, at, undefined, undefined, false).key);
}

/** the keys of the parts a building word says are chipped off: they fall apart when they go */
function chippedKeysOf(word: BuildWord): string[] {
  if (!word.chipped?.length) return [];
  const keys = partKeys(word);
  return word.chipped.filter((i) => i >= 0 && i < word.placed).map((i) => keys[i]);
}

/** the thing a part of a building is, moved by the building's place; a thing that is not a part carries `extra` and no number */
function partItem(part: BuildPart, [dx, dz]: Vec2, order: number | undefined, num: number | undefined, extra: boolean): Item {
  const mark = extra ? { extra: true as const } : {};
  if (part.kind === "block") {
    const at: Vec3 = [part.at[0] + dx, part.at[1], part.at[2] + dz];
    return { kind: "block", key: blockKey("block", part.material, at), material: part.material, at, order, num, ...mark };
  }
  if (part.kind === "slab") {
    const at: Vec3 = [part.at[0] + dx, part.at[1], part.at[2] + dz];
    return { kind: "slab", key: blockKey("slab", part.material, at), material: part.material, at, order, num, ...mark };
  }
  if (part.kind === "box") {
    const at: Vec3 = [part.at[0] + dx, part.at[1], part.at[2] + dz];
    return { kind: "box", key: blockKey("box", `${part.material}:${part.size.join("x")}`, at), material: part.material, at, size: part.size, order, num, ...mark };
  }
  if (part.kind === "flower") {
    const at: Vec3 = [part.at[0] + dx, GROUND_TOP, part.at[1] + dz];
    const variety = part.variety ?? FLOWER_VARIETIES[0];
    return { kind: "flower", key: blockKey("flower", variety === FLOWER_VARIETIES[0] ? "" : String(variety), at), at, order, num, ...(variety === FLOWER_VARIETIES[0] ? {} : { variety }), ...mark };
  }
  const at: Vec3 = [part.at[0] + dx, GROUND_TOP + HALF, part.at[1] + dz];
  return { kind: "post", key: blockKey("post", "", at), at, order, num, ...mark };
}

/** how many things of a decor word grow in at one moment, so a long fence does not take long */
const DECOR_BATCH = 2;
/** a flower spot with three numbers names its kind in the third */
const VARIETY_SPOT = 3;
const RAIL_HEIGHTS = [0.85, 1.2] as const;
/** a rail is as thick as the thinnest thing may be to stay at least a pixel and a half on the village camera at the width of a phone (see cameras.test.ts) */
export const RAIL_THICK = 0.14;
const GATE_GAP = 1;

function fenceItems(fence: FenceSpec, [dx, dz]: Vec2): { posts: Vec3[]; rails: { at: Vec3; size: Vec3 }[] } {
  const alongX = fence.from[1] === fence.to[1];
  if (!alongX && fence.from[0] !== fence.to[0]) throw new RangeError("a fence runs along x or along z");
  const a = alongX ? fence.from[0] : fence.from[1];
  const b = alongX ? fence.to[0] : fence.to[1];
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  whole("fence length", hi - lo, 1, PLOT_MOST * 2);
  if (fence.gate !== undefined) whole("gate", fence.gate, lo + 1, hi - 1);
  const across = alongX ? fence.from[1] : fence.from[0];
  const place = (t: number, y: number): Vec3 => (alongX ? [t + dx, y, across + dz] : [across + dx, y, t + dz]);
  const posts: Vec3[] = [];
  for (let t = lo; t <= hi; t++) if (t !== fence.gate) posts.push(place(t, GROUND_TOP + HALF));
  const spans: [number, number][] = fence.gate === undefined ? [[lo, hi]] : [[lo, fence.gate - GATE_GAP], [fence.gate + GATE_GAP, hi]];
  const rails: { at: Vec3; size: Vec3 }[] = [];
  for (const [from, to] of spans) {
    if (to <= from) continue;
    for (const y of RAIL_HEIGHTS) rails.push({ at: place((from + to) / 2, y), size: alongX ? [to - from, RAIL_THICK, RAIL_THICK] : [RAIL_THICK, RAIL_THICK, to - from] });
  }
  return { posts, rails };
}

function decorItems(word: DecorWord): Item[] {
  const [dx, dz] = word.at ?? ORIGIN;
  const items: Item[] = [];
  for (const spot of word.flowers ?? []) {
    const at: Vec3 = [spot[0] + dx, GROUND_TOP, spot[1] + dz];
    const kind: FlowerVariety = spot.length === VARIETY_SPOT ? spot[2] : FLOWER_VARIETIES[0];
    items.push({ kind: "flower", key: blockKey("flower", kind === FLOWER_VARIETIES[0] ? "" : String(kind), at), at, ...(kind === FLOWER_VARIETIES[0] ? {} : { variety: kind }) });
  }
  for (const [x, z] of word.posts ?? []) items.push({ kind: "post", key: blockKey("post", "", [x + dx, GROUND_TOP + HALF, z + dz]), at: [x + dx, GROUND_TOP + HALF, z + dz] });
  for (const [x, z] of word.tiles ?? []) {
    const at: Vec3 = [x + dx, PLATE_MIDDLE, z + dz];
    const material = word.paving ?? "pathTile";
    items.push({ kind: "slab", key: blockKey("slab", material, at), material, at });
  }
  if (word.fence) {
    const { posts, rails } = fenceItems(word.fence, [dx, dz]);
    for (const at of posts) items.push({ kind: "post", key: blockKey("post", "", at), at });
    for (const r of rails) items.push({ kind: "rail", key: blockKey("rail", r.size.join("x"), r.at), at: r.at, size: r.size });
  }
  for (const [x, z] of word.lamps ?? []) items.push({ kind: "lamp", key: blockKey("lamp", "", [x + dx, GROUND_TOP, z + dz]), at: [x + dx, GROUND_TOP, z + dz] });
  if (word.standing) return items;
  // what is new grows in a few at a time; what the picture before already had keeps its key and does not grow again
  // every kind a decor word makes (flower, post, slab, rail, lamp) can grow in
  return items.map((item, i) => ({ ...item, order: Math.floor(i / DECOR_BATCH) }) as Item);
}

function bushItem(word: BushWord): Item {
  const at: Vec3 = [word.at[0], GROUND_TOP, word.at[1]];
  return { kind: "bush", key: blockKey("bush", word.pink ? "pink" : "green", at), at, tall: word.tall === true, pink: word.pink === true };
}

function petItem(word: PetWord): Item {
  const at: Vec3 = [word.at[0], GROUND_TOP + (word.on ?? 0), word.at[1]];
  const trim = word.trim ?? PET_TRIMS[0];
  const pose = word.pose ?? PET_POSES[0];
  return { kind: "pet", key: blockKey("pet", `${word.animal}:${word.fur}:${trim}:${pose}`, at), at, animal: word.animal, fur: word.fur, trim, pose, facing: word.facing ?? 0 };
}

/** the box of the world that the things a picture names stand in (the building with its extras, the garden, the fence, the lamps, the cat, the plots, the free blocks, the bushes); null when it names none. `standing` leaves out the parts of a building that are not yet going up: that is what the camera holds */
export function extentOf(picture: Picture, only: "named" | "standing" = "named"): Box3 | null {
  const now = only === "standing";
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const take = (x: number, _y: number, z: number, reachX: number, reachY: readonly [number, number], reachZ: number): void => {
    lo[0] = Math.min(lo[0], x - reachX);
    lo[1] = Math.min(lo[1], reachY[0]);
    lo[2] = Math.min(lo[2], z - reachZ);
    hi[0] = Math.max(hi[0], x + reachX);
    hi[1] = Math.max(hi[1], reachY[1]);
    hi[2] = Math.max(hi[2], z + reachZ);
  };
  const fromPart = (part: BuildPart, [dx, dz]: Vec2): void => {
    if (part.kind === "block") take(part.at[0] + dx, 0, part.at[2] + dz, HALF, [part.at[1] - HALF, part.at[1] + HALF], HALF);
    else if (part.kind === "slab") take(part.at[0] + dx, 0, part.at[2] + dz, PLATE_SIZE[0] / 2, [part.at[1] - PLATE_SIZE[1] / 2, part.at[1] + PLATE_SIZE[1] / 2], PLATE_SIZE[2] / 2);
    else if (part.kind === "box") take(part.at[0] + dx, 0, part.at[2] + dz, part.size[0] / 2, [part.at[1] - part.size[1] / 2, part.at[1] + part.size[1] / 2], part.size[2] / 2);
    else if (part.kind === "flower") take(part.at[0] + dx, 0, part.at[1] + dz, FLOWER_REACH, [GROUND_TOP, GROUND_TOP + FLOWER_TOP], FLOWER_REACH);
    else take(part.at[0] + dx, 0, part.at[1] + dz, POST_REACH, [GROUND_TOP, POST_TOP], POST_REACH);
  };
  for (const word of picture) {
    const [dx, dz] = word.word === "build" || word.word === "finale" ? (word.at ?? ORIGIN) : ORIGIN;
    if (word.word === "build") {
      // `standing`: only what stands and what is going up now, not the parts of the building that are still to come
      const shown = now ? word.placed + word.building : word.parts.length;
      word.parts.slice(0, shown).forEach((part) => fromPart(part, [dx, dz]));
      for (const extra of word.extras ?? []) if (extra.along < shown) fromPart(extra.part, [dx, dz]);
    } else if (word.word === "decor") {
      for (const item of decorItems({ ...word, standing: true })) take(item.at[0], 0, item.at[2], item.kind === "rail" ? item.size[0] / 2 : LAMP_REACH, [GROUND_TOP, item.kind === "lamp" ? LAMP_TOP : POST_TOP], item.kind === "rail" ? item.size[2] / 2 : LAMP_REACH);
    } else if (word.word === "finale") {
      take(word.cat[0] + dx, 0, word.cat[1] + dz, CAT_REACH, [GROUND_TOP, CAT_TOP], CAT_REACH);
    } else if (word.word === "plot") {
      take(word.at[0], 0, word.at[1] + SIGN_OUT / 2, word.size[0] / 2, [GROUND_TOP, GROUND_TOP + SIGN_HEIGHT + LABEL_LIFT], word.size[1] / 2 + SIGN_OUT / 2 + SIGN_REACH);
    } else if (word.word === "blocks") {
      for (const b of word.list) take(b.cell[0], 0, b.cell[2], HALF, [b.cell[1] - HALF, b.cell[1] + HALF], HALF);
    } else if (word.word === "bush") {
      take(word.at[0], 0, word.at[1], BUSH_REACH, [GROUND_TOP, BUSH_TOP], BUSH_REACH);
    } else if (word.word === "pet") {
      const foot = GROUND_TOP + (word.on ?? 0);
      take(word.at[0], 0, word.at[1], PET_REACH, [foot, foot + PET_TOP], PET_REACH);
    }
  }
  return lo[0] <= hi[0] ? { x: [lo[0], hi[0]], y: [lo[1], hi[1]], z: [lo[2], hi[2]] } : null;
}

/** the ground, as x and z, that a picture takes for itself with a margin all round: what animals keep out of. null when the picture names no building, garden, fence or cat */
export function yardOf(picture: Picture, margin: number): Footprint | null {
  const box = extentOf(picture);
  return box ? { x0: box.x[0] - margin, x1: box.x[1] + margin, z0: box.z[0] - margin, z1: box.z[1] + margin } : null;
}

/** a word that only lays tiles of a path: ground to walk on, not a yard */
const onlyTiles = (word: Word): boolean => word.word === "decor" && (word.tiles?.length ?? 0) > 0 && !word.flowers?.length && !word.posts?.length && !word.lamps?.length && !word.fence;

const meets = (a: Footprint, b: Footprint): boolean => a.x0 <= b.x1 && b.x0 <= a.x1 && a.z0 <= b.z1 && b.z0 <= a.z1;

/**
 * the yards of a picture, each with a margin all round: the ground of each word, and words whose ground meets are one yard (a house, its garden, its fence and its cat). a picture of one
 * house is one yard, the same as `yardOf`; a village of houses far apart is a yard for each, and the open ground and the paths between them are not yards (a word that only lays tiles of
 * a path is ground to walk on). what animals keep out of
 */
export function yardsOf(picture: Picture, margin: number): Footprint[] {
  let out: Footprint[] = [];
  for (const word of picture) {
    if (onlyTiles(word)) continue;
    const box = extentOf([word]);
    if (!box) continue;
    let yard: Footprint = { x0: box.x[0] - margin, x1: box.x[1] + margin, z0: box.z[0] - margin, z1: box.z[1] + margin };
    // a yard that meets others takes them in, and may then meet more
    for (let met = out.filter((other) => meets(other, yard)); met.length > 0; met = out.filter((other) => meets(other, yard))) {
      out = out.filter((other) => !met.includes(other));
      for (const m of met) yard = { x0: Math.min(yard.x0, m.x0), x1: Math.max(yard.x1, m.x1), z0: Math.min(yard.z0, m.z0), z1: Math.max(yard.z1, m.z1) };
    }
    out.push(yard);
  }
  return out;
}

function blocksItems(word: BlocksWord): Item[] {
  // a block with a key not seen before pops in like a spring; a block of the picture before that is not in this one is taken away by the view
  return word.list.map((b): Item => ({ kind: "block", key: blockKey("block", b.material, b.cell), material: b.material, at: b.cell, order: 0, pop: true }));
}

/** the place over a plot's sign where the page hangs the theme's name: x, y, z of the scene */
export function plotAnchor(word: PlotWord): Vec3 {
  return [word.at[0], GROUND_TOP + SIGN_HEIGHT + LABEL_LIFT, word.at[1] + word.size[1] / 2 + SIGN_OUT];
}

function plotItems(word: PlotWord): Item[] {
  whole("plot width", word.size[0], PLOT_LEAST, PLOT_MOST);
  whole("plot depth", word.size[1], PLOT_LEAST, PLOT_MOST);
  const [cx, cz] = word.at;
  const [w, d] = word.size;
  const plot = word.id;
  const items: Item[] = [];
  if (word.state === "lawn") {
    const turf: Vec3 = [cx, GROUND_TOP + TURF_HEIGHT / 2, cz];
    items.push({ kind: "turf", key: blockKey("turf", plot, turf), at: turf, size: [w, TURF_HEIGHT, d], plot });
    const rng = makeRng(seedOf(plot));
    const count = Math.max(LAWN_FLOWERS_LEAST, Math.round((w * d) / LAWN_CELLS_PER_FLOWER));
    for (let i = 0; i < count; i++) {
      const at: Vec3 = [cx + (rng() - HALF) * (w - LAWN_MARGIN), GROUND_TOP + TURF_HEIGHT, cz + (rng() - HALF) * (d - LAWN_MARGIN)];
      items.push({ kind: "flower", key: blockKey("flower", plot, at), at, plot });
    }
    return items;
  }
  const rimY = GROUND_TOP + KERB_HEIGHT / 2;
  const pegY = GROUND_TOP + PEG_HEIGHT / 2;
  const edge = (name: string, at: Vec3, size: Vec3): void => {
    items.push({ kind: "kerb", key: blockKey("kerb", `${plot}:${name}`, at), at, size, plot });
  };
  // the sides stop where the corner pegs begin: a side that ran in under a peg shared its outer face with it and the two flickered
  edge("north", [cx, rimY, cz - d / 2 + KERB_WIDTH / 2], [w - PEG * 2, KERB_HEIGHT, KERB_WIDTH]);
  edge("south", [cx, rimY, cz + d / 2 - KERB_WIDTH / 2], [w - PEG * 2, KERB_HEIGHT, KERB_WIDTH]);
  edge("west", [cx - w / 2 + KERB_WIDTH / 2, rimY, cz], [KERB_WIDTH, KERB_HEIGHT, d - PEG * 2]);
  edge("east", [cx + w / 2 - KERB_WIDTH / 2, rimY, cz], [KERB_WIDTH, KERB_HEIGHT, d - PEG * 2]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) edge(`peg${sx}${sz}`, [cx + sx * (w / 2 - PEG / 2), pegY, cz + sz * (d / 2 - PEG / 2)], [PEG, PEG_HEIGHT, PEG]);
  const sign: Vec3 = [cx, GROUND_TOP, cz + d / 2 + SIGN_OUT];
  items.push({ kind: "sign", key: blockKey("sign", plot, sign), at: sign, plot });
  return items;
}

function lidItem(word: LidWord): Item {
  const area = lidFootprint(word);
  const width = area.x1 - area.x0 + LID_PAD * 2;
  const depth = area.z1 - area.z0 + LID_PAD * 2;
  const at: Vec3 = [(area.x0 + area.x1) / 2, LID_MIDDLE, (area.z0 + area.z1) / 2];
  return { kind: "lid", key: blockKey("lid", "", at), at, size: [width, LID_HEIGHT, depth] };
}

/**
 * what a picture holds: every word turned into things, and whatever is under a lid taken out. the first thing in the
 * result of each kind the words gave is the first of its word; the order within a word is the order of the places.
 */
export function describe(picture: Picture): Scene {
  const items: Item[] = [];
  const covered: Footprint[] = [];
  let night = false;
  const leaveFirst = new Set<string>();
  const crumbles = new Set<string>();
  for (const word of picture) {
    switch (word.word) {
      case "frame10":
        items.push(...frameItems(word));
        for (const key of leaveKeys(word)) leaveFirst.add(key);
        break;
      case "pile":
        items.push(...pileItems(word));
        break;
      case "rows":
        items.push(...rowsItems(word));
        break;
      case "build":
        items.push(...buildItems(word));
        for (const key of chippedKeysOf(word)) crumbles.add(key);
        break;
      case "decor":
        items.push(...decorItems(word));
        break;
      case "chest":
        items.push({ kind: "chest", key: blockKey("chest", "", [word.at[0], GROUND_TOP, word.at[1]]), at: [word.at[0], GROUND_TOP, word.at[1]] });
        break;
      case "lid":
        covered.push(lidFootprint(word));
        items.push(lidItem(word));
        break;
      case "finale": {
        if (word.night !== false) night = true;
        const at: Vec3 = [word.cat[0] + (word.at?.[0] ?? 0), GROUND_TOP, word.cat[1] + (word.at?.[1] ?? 0)];
        items.push({ kind: "reward", key: blockKey("reward", "", at), at, ...(word.coat ? { coat: word.coat } : {}) });
        break;
      }
      case "plot":
        items.push(...plotItems(word));
        break;
      case "blocks":
        items.push(...blocksItems(word));
        break;
      case "bush":
        items.push(bushItem(word));
        break;
      case "pet":
        items.push(petItem(word));
        break;
      case "painting":
        items.push({ kind: "painting", key: blockKey("painting", word.art, word.at), at: word.at, art: word.art, size: word.size, facing: word.facing });
        break;
    }
  }
  const open = items.filter((item) => item.kind === "lid" || item.kind === "chest" || item.kind === "reward" || item.kind === "kerb" || item.kind === "sign" || item.kind === "turf" || !covered.some((area) => under(item.at, area)));
  return { items: open, night, leaveFirst, ...(crumbles.size > 0 ? { crumbles } : {}) };
}

const isExtra = (item: Item): boolean => "extra" in item && item.extra === true;

/** how many things of a kind a scene holds, of one material when it is named; what stands with a part and is no part (`extras`) is not counted */
export function countItems(scene: Scene, kind: ItemKind, material?: MaterialId): number {
  return scene.items.filter((item) => item.kind === kind && !isExtra(item) && (material === undefined || ("material" in item && item.material === material))).length;
}

/** the things that stand with the parts of a building and are no part: the door, the porch, the window boxes, the ridge, the chimney */
export function extraItems(scene: Scene): Item[] {
  return scene.items.filter(isExtra);
}
