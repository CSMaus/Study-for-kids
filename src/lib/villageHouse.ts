import type { Gate } from "@/castle/walk/gates";
import type { MaterialId } from "@/world/materials";
import { GROUND_TOP, type BuildPart, type PetWord, type Vec2, type Vec3, type Word } from "@/world/vocabulary";

/**
 * the houses of the village that are walked into (the owner's word of 22.12.2026: "make them prettier, with doors ... use the beauty of the houses of the lesson and the homework"): the houses
 * of the villagers and the houses of the trainings stand round the square, made in the manner of the houses the child builds (src/lessons/topics/house-addsub/house.ts) but big enough to walk
 * into: a course of stone under the walls, logs at the corners and round the top of the walls, windows with flower boxes under the front ones, a roof of two slopes in steps with a ridge and
 * a chimney of bricks, the gables filled, a porch with two lamps, and a door of one leaf on a hinge that opens inward (src/castle/walk/gates.ts; the walk draws the leaf, the other pictures a
 * shut one). a house of a villager has a room with a bed, a table, a cupboard and a small animal of its own; a house of a training has a board on its back wall with the sign of its training
 * (+, -, ×, :), the same sign over its door, and two desks; the key of action at the board opens the training's page.
 */

/** the way the door of a house looks out: a quarter turn each from +z (0), to +x (1), -z (2), -x (3) */
export type Facing = 0 | 1 | 2 | 3;

/** what a house is made of: its walls, the course of stone under them, its roof */
export type HouseLook = { readonly walls: MaterialId; readonly base: MaterialId; readonly roof: MaterialId };

/** the small animal of a house of a villager, and whether it lies on the bed */
export type HousePet = Omit<PetWord, "word" | "at" | "facing" | "on"> & { readonly onBed: boolean };

/** the sign of a training: the four ways of counting */
export type TrainingSign = "plus" | "minus" | "times" | "share";

/** a house that is walked into: its id, its middle cell, the way its door looks out, its look, and either the room of a villager or a training */
export type VillageHouse = {
  readonly id: string;
  readonly at: Vec2;
  readonly door: Facing;
  readonly look: HouseLook;
} & ({ readonly kind: "home"; readonly blanket: MaterialId; readonly rug: MaterialId; readonly pet: HousePet } | { readonly kind: "training"; readonly topic: string; readonly sign: TrainingSign });

/**
 * a house in whole cells, with the door toward +z: this many cells from its middle to its side walls (x) and to its front and back walls (z), how many blocks high its walls are, and how high
 * its doorway is (one block wide, in the middle of the front)
 */
export const HOUSE = { halfX: 4, halfZ: 3, wall: 4, doorHigh: 3 } as const;
/** the roof hangs a block over the walls at the ends and at the eaves */
const ROOF_OVER = 1;
const HALF = 0.5;
/** the floor of planks, a little over the ground */
const FLOOR_HIGH = 0.1;
const FLOOR_TOP = GROUND_TOP + FLOOR_HIGH;
/** the layers of the windows (two high) and of the window of each gable */
const WINDOW_LAYERS: readonly number[] = [2, 3];
/** the windows: on the front beside the door, on the back, and in the middle of each side, by the cell along their wall */
const WINDOWS: readonly { along: number; wall: "front" | "back" | "left" | "right" }[] = [
  { along: -2, wall: "front" },
  { along: 2, wall: "front" },
  { along: -2, wall: "back" },
  { along: 2, wall: "back" },
  { along: 0, wall: "left" },
  { along: 0, wall: "right" },
];
/** the chimney of bricks on the back slope, by its cell, and how many blocks it has */
const CHIMNEY = { at: [2, -2] as Vec2, blocks: 3 } as const;
/** the step in front of the door, and the two lamps beside it */
const PORCH = { size: [2, 0.2, 1] as Vec3, out: 1 } as const;
const PORCH_LAMPS: readonly Vec2[] = [
  [-1.6, HOUSE.halfZ + 1.3],
  [1.6, HOUSE.halfZ + 1.3],
];
/** a flower box under each window of the front */
const FLOWER_BOX = { size: [0.9, 0.3, 0.3] as Vec3, high: 1.6 } as const;
/** the leaf of the door: its width, its thickness, and the gap at its hinge */
const LEAF = { wide: 0.96, thick: 0.12, gap: 0.02 } as const;

/* ---------------------------------------------------------------- where a house is */

/** a point of a house, from its middle with the door toward +z, turned the way its door looks out */
export function turned(facing: Facing, [i, k]: Vec2): Vec2 {
  switch (facing) {
    case 1:
      return [k, -i];
    case 2:
      return [-i, -k];
    case 3:
      return [-k, i];
    default:
      return [i, k];
  }
}

const place = (house: VillageHouse, local: Vec2): Vec2 => {
  const [dx, dz] = turned(house.door, local);
  return [house.at[0] + dx, house.at[1] + dz];
};

/** a part of a house, made in its own cells with the door toward +z, put where the house stands and turned as it looks */
function placePart(house: VillageHouse, part: BuildPart): BuildPart {
  const quarter = house.door % 2 === 1;
  if (part.kind === "block" || part.kind === "slab") {
    const [x, z] = place(house, [part.at[0], part.at[2]]);
    return { ...part, at: [x, part.at[1], z] };
  }
  if (part.kind === "box") {
    const [x, z] = place(house, [part.at[0], part.at[2]]);
    return { ...part, at: [x, part.at[1], z], size: quarter ? [part.size[2], part.size[1], part.size[0]] : part.size };
  }
  return { ...part, at: place(house, part.at) };
}

/** a rectangle of the ground by its edges */
export type Rect = { readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number };

/** a rectangle of a house's own cells (half sizes across and deep), put where the house stands */
function rectOf(house: VillageHouse, across: number, deep: number): Rect {
  const [a, b] = house.door % 2 === 1 ? [deep, across] : [across, deep];
  return { x0: house.at[0] - a, x1: house.at[0] + a, z0: house.at[1] - b, z1: house.at[1] + b };
}

/** the doorway of a house: the cell of it on the floor, and the way out of it (a unit step) */
export function doorOf(house: VillageHouse): { x: number; z: number; out: Vec2 } {
  const [x, z] = place(house, [0, HOUSE.halfZ]);
  return { x, z, out: turned(house.door, [0, 1]) };
}

/** the room of a house: the ground inside its walls */
export function insideOf(house: VillageHouse): Rect {
  return rectOf(house, HOUSE.halfX - HALF, HOUSE.halfZ - HALF);
}

/** the ground a house takes with its roof over the walls and its porch in front of the door */
export function groundOfHouse(house: VillageHouse): Rect {
  return rectOf(house, HOUSE.halfX + ROOF_OVER + HALF, HOUSE.halfZ + ROOF_OVER + HALF);
}

/** the door of a house as the walk takes it: the leaf on its hinge at the inner side of the doorway, opening inward */
export function gateOf(house: VillageHouse): Gate {
  return {
    id: `door.${house.id}`,
    hinge: place(house, [-HALF + LEAF.gap, HOUSE.halfZ - HALF + LEAF.thick]),
    yaw: (house.door * Math.PI) / 2,
    size: [LEAF.wide, HOUSE.doorHigh - FLOOR_HIGH, LEAF.thick],
    foot: FLOOR_TOP,
  };
}

/** the shut leaf as a box of the picture, for the pictures that do not move it (the view from above, the start screen) */
function shutLeaf(): BuildPart {
  const [w, h, t] = [LEAF.wide, HOUSE.doorHigh - FLOOR_HIGH, LEAF.thick];
  return { kind: "box", material: "doorLeaf", at: [-HALF + LEAF.gap + w / 2, FLOOR_TOP + h / 2, HOUSE.halfZ - HALF + t / 2], size: [w, h, t] };
}

/* ---------------------------------------------------------------- the shell */

const block = (material: MaterialId, x: number, y: number, z: number): BuildPart => ({ kind: "block", material, at: [x, y, z] });
const box = (material: MaterialId, at: Vec3, size: Vec3): BuildPart => ({ kind: "box", material, at, size });
const lift = (on: number, size: Vec3): number => FLOOR_TOP + on + size[1] / 2;

/** the walls, the floor, the roof and what is outside (the porch, the flower boxes), in the house's own cells */
function shell(look: HouseLook): BuildPart[] {
  const parts: BuildPart[] = [];
  const { halfX: hx, halfZ: hz, wall, doorHigh } = HOUSE;
  // the floor of planks, a board to each cell inside the walls and in the doorway
  const board = (i: number, k: number): BuildPart => box("planks", [i, GROUND_TOP + FLOOR_HIGH / 2, k], [1, FLOOR_HIGH, 1]);
  for (let i = 1 - hx; i <= hx - 1; i++) for (let k = 1 - hz; k <= hz - 1; k++) parts.push(board(i, k));
  parts.push(board(0, hz));
  const windowAt = (i: number, k: number): boolean =>
    WINDOWS.some((w) => (w.wall === "front" && k === hz && i === w.along) || (w.wall === "back" && k === -hz && i === w.along) || (w.wall === "left" && i === -hx && k === w.along) || (w.wall === "right" && i === hx && k === w.along));
  for (let i = -hx; i <= hx; i++) {
    for (let k = -hz; k <= hz; k++) {
      if (Math.abs(i) !== hx && Math.abs(k) !== hz) continue;
      const corner = Math.abs(i) === hx && Math.abs(k) === hz;
      const doorway = k === hz && i === 0;
      // the posts of the doorway are logs, as the corners are
      const post = k === hz && Math.abs(i) === 1;
      for (let y = 1; y <= wall; y++) {
        if (doorway && y <= doorHigh) continue;
        const material: MaterialId = corner || post || doorway ? "log" : y === 1 ? look.base : WINDOW_LAYERS.includes(y) && windowAt(i, k) ? "window" : look.walls;
        parts.push(block(material, i, y, k));
      }
      // the belt of logs round the top of the walls
      parts.push(block("log", i, wall + 1, k));
    }
  }
  // the roof of two slopes: rows along the house, each a block in and a block up from the one under it, from the eaves that hang over the walls to the ridge
  const ends = hx + ROOF_OVER;
  for (let step = 0; step <= hz + ROOF_OVER; step++) {
    const k = hz + ROOF_OVER - step;
    for (let i = -ends; i <= ends; i++) {
      parts.push(block(look.roof, i, wall + 1 + step, k));
      if (k !== 0) parts.push(block(look.roof, i, wall + 1 + step, -k));
    }
  }
  // the gables: the ends of the house under the roof, filled, with a window in the middle of the lowest row and a log under the ridge
  for (const i of [-hx, hx]) {
    for (let rise = 1; rise < hz; rise++) {
      const y = wall + 1 + rise;
      for (let k = rise - hz; k <= hz - rise; k++) parts.push(block(rise === 1 && k === 0 ? "window" : look.walls, i, y, k));
    }
    parts.push(block("log", i, wall + 1 + hz, 0));
  }
  // the chimney through the back slope, over the ridge
  const [ci, ck] = CHIMNEY.at;
  const under = wall + 1 + (hz + ROOF_OVER - Math.abs(ck));
  for (let n = 1; n <= CHIMNEY.blocks; n++) parts.push(block("brick", ci, under + n, ck));
  // the porch in front of the door, and a flower box under each window of the front
  parts.push(box("porch", [0, GROUND_TOP + PORCH.size[1] / 2, hz + PORCH.out], PORCH.size));
  for (const w of WINDOWS) if (w.wall === "front") parts.push(box("flowerBox", [w.along, FLOWER_BOX.high, hz + HALF + FLOWER_BOX.size[2] / 2], FLOWER_BOX.size));
  return parts;
}

/* ---------------------------------------------------------------- the signs of the trainings */

/** the four signs as dots on three rows of three, from the top row */
const SIGN_DOTS: Readonly<Record<TrainingSign, readonly Vec2[]>> = {
  plus: [
    [1, 0],
    [0, 1],
    [1, 1],
    [2, 1],
    [1, 2],
  ],
  minus: [
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  times: [
    [0, 0],
    [2, 0],
    [1, 1],
    [0, 2],
    [2, 2],
  ],
  share: [
    [1, 0],
    [1, 2],
  ],
};

/** a board with the sign of a training: a frame of planks, a white face, and the dots of the sign in bricks, the face toward +z from the wall at `wallZ` */
function signBoard(sign: TrainingSign, middle: number, wallZ: number, size: Vec2, dot: number): BuildPart[] {
  const [w, h] = size;
  const frame = 0.1;
  const thick = 0.06;
  const parts: BuildPart[] = [box("planks", [0, middle, wallZ + thick / 2], [w + frame * 2, h + frame * 2, thick]), box("plaster", [0, middle, wallZ + thick + thick / 2], [w, h, thick])];
  const pitch = dot * 1.15;
  for (const [col, row] of SIGN_DOTS[sign]) parts.push(box("brick", [(col - 1) * pitch, middle + (1 - row) * pitch, wallZ + thick * 2 + thick / 2], [dot, dot, thick]));
  return parts;
}

/** the sign over the door (on the front wall, between the door and the belt) and the board on the back wall inside */
const OVER_DOOR = { middle: GROUND_TOP + HOUSE.doorHigh + HALF, size: [1.2, 0.9] as Vec2, dot: 0.24 } as const;
const BOARD = { middle: GROUND_TOP + 2, size: [2, 1.4] as Vec2, dot: 0.34 } as const;
/** where the child stands to read the board inside: this far from the back wall, and how near it the key of action reaches */
export const BOARD_STAND = 1.6;
export const BOARD_REACH = 1.8;

/* ---------------------------------------------------------------- the rooms */

/** the furniture of a room of a villager, in cells from the middle of the house with the door toward +z, and its sizes */
const BED = { at: [-2.45, -1] as Vec2, frame: [1.9, 0.45, 2.9] as Vec3, mattress: [1.8, 0.2, 2.7] as Vec3, blanket: [1.86, 0.1, 1.6] as Vec3, pillow: [1.2, 0.16, 0.55] as Vec3 };
const TABLE = { top: [1.6, 0.14, 1.1] as Vec3, high: 0.8, leg: 0.14 };
const HOME_TABLE: Vec2 = [1.2, -1.3];
const HOME_STOOLS: readonly Vec2[] = [
  [1.2, -0.2],
  [-0.1, -1.3],
];
const STOOL = [0.5, 0.45, 0.5] as Vec3;
const CUPBOARD = { at: [3.15, -1.5] as Vec2, size: [0.6, 1.8, 2] as Vec3 };
const RUG = { at: [0.8, 1] as Vec2, size: [2.4, 0.04, 1.6] as Vec3 };
const POT = { at: [-3, 2] as Vec2, size: [0.6, 0.45, 0.6] as Vec3 };
const LAMP_IN: Vec2 = [3, 2];
/** the room of a training: two desks with a stool each, facing the board, and a runner down the middle */
const DESKS: readonly Vec2[] = [
  [-2, 0.4],
  [2, 0.4],
];
const DESK_STOOL = 1.1;
const RUNNER = { at: [0, 0.6] as Vec2, size: [1.4, 0.04, 3.2] as Vec3 };

function table(at: Vec2): BuildPart[] {
  const [tx, tz] = at;
  const parts: BuildPart[] = [box("planks", [tx, FLOOR_TOP + TABLE.high + TABLE.top[1] / 2, tz], TABLE.top)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box("log", [tx + sx * (TABLE.top[0] / 2 - TABLE.leg), FLOOR_TOP + TABLE.high / 2, tz + sz * (TABLE.top[2] / 2 - TABLE.leg)], [TABLE.leg, TABLE.high, TABLE.leg]));
  return parts;
}
const stool = ([x, z]: Vec2): BuildPart => box("planks", [x, lift(0, STOOL), z], STOOL);

function homeRoom(house: Extract<VillageHouse, { kind: "home" }>): BuildPart[] {
  const parts: BuildPart[] = [];
  const [bx, bz] = BED.at;
  parts.push(box("log", [bx, lift(0, BED.frame), bz], BED.frame));
  const onFrame = BED.frame[1];
  parts.push(box("plaster", [bx, lift(onFrame, BED.mattress), bz], BED.mattress));
  const onMattress = onFrame + BED.mattress[1];
  parts.push(box(house.blanket, [bx, lift(onMattress, BED.blanket), bz + (BED.mattress[2] - BED.blanket[2]) / 2], BED.blanket));
  parts.push(box("plaster", [bx, lift(onMattress, BED.pillow), bz - BED.mattress[2] / 2 + BED.pillow[2] / 2 + HALF / 2], BED.pillow));
  parts.push(...table(HOME_TABLE), ...HOME_STOOLS.map(stool));
  parts.push(box("chest", [CUPBOARD.at[0], lift(0, CUPBOARD.size), CUPBOARD.at[1]], CUPBOARD.size));
  parts.push(box(house.rug, [RUG.at[0], lift(0, RUG.size), RUG.at[1]], RUG.size));
  parts.push(box("flowerBox", [POT.at[0], lift(0, POT.size), POT.at[1]], POT.size));
  return parts;
}

function trainingRoom(house: Extract<VillageHouse, { kind: "training" }>): BuildPart[] {
  const parts: BuildPart[] = [...signBoard(house.sign, BOARD.middle, -HOUSE.halfZ + HALF, BOARD.size, BOARD.dot)];
  for (const at of DESKS) parts.push(...table(at), stool([at[0], at[1] + DESK_STOOL]));
  parts.push(box(house.look.roof, [RUNNER.at[0], lift(0, RUNNER.size), RUNNER.at[1]], RUNNER.size));
  parts.push(box("flowerBox", [POT.at[0], lift(0, POT.size), POT.at[1]], POT.size));
  return parts;
}

/** where the small animal of a house of a villager sits, how high, and the way it looks: on the rug, or on the bed, looking toward the door */
export function petOf(house: Extract<VillageHouse, { kind: "home" }>): PetWord {
  const { onBed, ...look } = house.pet;
  const local: Vec2 = onBed ? [BED.at[0], BED.at[1] + HALF] : RUG.at;
  const on = FLOOR_TOP - GROUND_TOP + (onBed ? BED.frame[1] + BED.mattress[1] + BED.blanket[1] : RUG.size[1]);
  return { word: "pet", ...look, at: place(house, local), on, facing: (house.door * Math.PI) / 2 };
}

/** the point inside a house of a training where the child reads the board */
export function boardOf(house: VillageHouse): Vec2 {
  return place(house, [0, -HOUSE.halfZ + HALF + BOARD_STAND]);
}

/**
 * a house as words of the world: the house with its room (and, unless `leaf` is false, its door shut as a box: the walk draws the leaf itself), the lamps of the porch and of the room, and
 * the animal of a house of a villager
 */
export function houseWords(house: VillageHouse, leaf = true): Word[] {
  const own: BuildPart[] = [...shell(house.look), ...(house.kind === "home" ? homeRoom(house) : trainingRoom(house))];
  if (house.kind === "training") own.push(...signBoard(house.sign, OVER_DOOR.middle, HOUSE.halfZ + HALF, OVER_DOOR.size, OVER_DOOR.dot));
  if (leaf) own.push(shutLeaf());
  const parts = own.map((part) => placePart(house, part));
  const lamps = [...PORCH_LAMPS, LAMP_IN].map((at) => place(house, at));
  return [{ word: "build", parts, placed: parts.length, building: 0 }, { word: "decor", lamps, standing: true }, ...(house.kind === "home" ? [petOf(house)] : [])];
}
