import type { Gate } from "@/castle/walk/gates";
import type { MaterialId } from "@/world/materials";
import { FLOOR_TOP, FRAME, HANG_HIGH, HOME_SIZE, HOME_STOOLS, HOME_TABLE, HOUSE, LEAF_HINGE, LEAF_SIZE, POT, PORCH_LAMPS, ROOF_OVER, RUG, CUPBOARD, box, lift, shellParts, shutLeaf, stool, table, type HouseLook } from "@/world/houseShell";
import { GROUND_TOP, type BuildPart, type FenceSpec, type FlowerVariety, type PetWord, type Vec2, type Vec3, type Word } from "@/world/vocabulary";

export { HOUSE, type HouseLook };

/**
 * the houses of the village that are walked into (22.12.2026: they have doors and are as fine as the houses the child builds): the houses
 * of the villagers and the houses of the trainings stand round the square, made in the manner of the houses the child builds (src/lessons/topics/house-addsub/house.ts) but big enough to walk
 * into: a course of stone under the walls, logs at the corners and round the top of the walls, windows with flower boxes under the front ones, a roof of two slopes in steps with a ridge and
 * a chimney of bricks, the gables filled, a porch with two lamps, and a door of one leaf on a hinge that opens inward (src/castle/walk/gates.ts; the walk draws the leaf, the other pictures a
 * shut one). a house of a villager has a room with a bed, a table, a cupboard, three pictures and a small animal of its own; a house of a training has a board of chalk on its back wall
 * with the law of its training drawn on it, a picture of its way of counting on each side wall, the sign of its training over its door, and two desks; the key of action at the board
 * opens the training's page. in front of each house is a yard with a low fence, a gate, a path of tiles and a bush or flowers of its own.
 */

/** the way the door of a house looks out: a quarter turn each from +z (0), to +x (1), -z (2), -x (3) */
export type Facing = 0 | 1 | 2 | 3;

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
  /** what grows in its yard (`YardLook`) */
  readonly yard: YardLook;
} & (
    | {
        readonly kind: "home";
        readonly blanket: MaterialId;
        readonly rug: MaterialId;
        readonly pet: HousePet;
        /** its three pictures (src/world/paintings.ts): on the back wall, over the bed, by the lamp */
        readonly pictures: readonly [string, string, string];
      }
    | { readonly kind: "training"; readonly topic: string; readonly sign: TrainingSign }
  );

/* the plan of the shell (its sizes, windows, chimney, porch and door) is src/world/houseShell.ts, shared with the houses the child builds */
const HALF = 0.5;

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
  return doorGate(`door.${house.id}`, house.at, house.door);
}

/** the door of any house of the village's plan (src/world/houseShell.ts), by its id, its middle cell and the way it looks out: a house round the square, or a house the child built on its site */
export function doorGate(id: string, at: Vec2, door: Facing): Gate {
  const [dx, dz] = turned(door, LEAF_HINGE);
  return { id, hinge: [at[0] + dx, at[1] + dz], yaw: (door * Math.PI) / 2, size: LEAF_SIZE, foot: FLOOR_TOP };
}

/* ---------------------------------------------------------------- the shell */

/** the walls, the floor, the roof and what is outside (the porch, the flower boxes), in the house's own cells */
const shell = (look: HouseLook): BuildPart[] => shellParts(look).map((p) => p.part);

/* ---------------------------------------------------------------- the pictures on the walls */

/**
 * the pictures of a house (22.12.2026: each shows a law of mathematics), drawn in src/world/paintings.ts: in a house of a
 * training a board of chalk on the back wall with the law of its training, a picture of the same way of counting on each side wall, and the sign of the training over the door outside;
 * in a house of a villager a picture over the bed, one on the back wall and one by the lamp
 */
const ART_OF: Readonly<Record<TrainingSign, readonly [string, string, string, string]>> = {
  plus: ["add.board", "add.line", "add.swap", "add.sign"],
  minus: ["sub.board", "sub.line", "sub.compare", "sub.sign"],
  times: ["mul.board", "mul.area", "mul.jumps", "mul.sign"],
  share: ["div.board", "div.pie", "div.wall", "div.sign"],
};
/** a picture on a wall in the house's own cells: its name, the middle of its face along the wall (i or k) and up, the wall, and its size in blocks */
type Hung = { art: string; along: number; high: number; wall: "back" | "left" | "right" | "front"; size: Vec2 };
/** the board of a training, the pictures on the side walls, and the sign over the door (between the doorway and the belt of logs); the frame, the size of a picture of a room and its height are the shell's */
const BOARD_SIZE: Vec2 = [2.6, 1.84];
const SIDE_SIZE: Vec2 = [1.5, 1];
const SIGN_SIZE: Vec2 = [1.3, 0.81];
const SIGN_HIGH = GROUND_TOP + HOUSE.doorHigh + HALF;
/** the pictures on the side walls stand between the window in the middle of the wall and the back wall, and in a house of a villager the one by the lamp toward the front */
const SIDE_BACK = -1.5;
const SIDE_FRONT = 1.5;
/** the way the face of each wall looks, in quarter turns from +z, in the house's own cells: the inside of the back and the side walls, and the outside of the front */
const WALL_FACING: Readonly<Record<Hung["wall"], number>> = { back: 0, left: 1, right: 3, front: 0 };

function hungOf(house: VillageHouse): Hung[] {
  if (house.kind === "training") {
    const [board, left, right, sign] = ART_OF[house.sign];
    return [
      { art: board, along: 0, high: HANG_HIGH + HALF / 2, wall: "back", size: BOARD_SIZE },
      { art: left, along: SIDE_BACK, high: HANG_HIGH, wall: "left", size: SIDE_SIZE },
      { art: right, along: SIDE_BACK, high: HANG_HIGH, wall: "right", size: SIDE_SIZE },
      { art: sign, along: 0, high: SIGN_HIGH, wall: "front", size: SIGN_SIZE },
    ];
  }
  const [back, left, right] = house.pictures;
  return [
    { art: back, along: 0, high: HANG_HIGH, wall: "back", size: HOME_SIZE },
    { art: left, along: SIDE_BACK, high: HANG_HIGH, wall: "left", size: SIDE_SIZE },
    { art: right, along: SIDE_FRONT, high: HANG_HIGH + HALF / 2, wall: "right", size: SIDE_SIZE },
  ];
}

/** where the face of a wall is, in the house's own cells, and which way across it the picture lies: along x (the back and the front) or along z (the sides) */
function wallSpot(hung: Hung, out: number): Vec2 {
  const { halfX: hx, halfZ: hz } = HOUSE;
  switch (hung.wall) {
    case "back":
      return [hung.along, -hz + HALF + out];
    case "front":
      return [hung.along, hz + HALF + out];
    case "left":
      return [-hx + HALF + out, hung.along];
    default:
      return [hx - HALF - out, hung.along];
  }
}

/** the frames of the pictures, as boxes of the house's own cells */
function frames(house: VillageHouse): BuildPart[] {
  return hungOf(house).map((hung) => {
    const [w, h] = hung.size;
    const across = hung.wall === "back" || hung.wall === "front";
    const size: Vec3 = across ? [w + FRAME.rim * 2, h + FRAME.rim * 2, FRAME.thick] : [FRAME.thick, h + FRAME.rim * 2, w + FRAME.rim * 2];
    const [i, k] = wallSpot(hung, FRAME.thick / 2);
    return box("log", [i, hung.high, k], size);
  });
}

/** the pictures of a house as words of the world, on the faces of their frames */
function pictureWords(house: VillageHouse): Word[] {
  return hungOf(house).map((hung): Word => {
    const [x, z] = place(house, wallSpot(hung, FRAME.thick));
    return { word: "painting", art: hung.art, at: [x, hung.high, z], size: hung.size, facing: (house.door + WALL_FACING[hung.wall]) % 4 };
  });
}

/** where the child stands to read the board inside: this far from the back wall, and how near it the key of action reaches */
export const BOARD_STAND = 1.6;
export const BOARD_REACH = 1.8;

/* ---------------------------------------------------------------- the yard in front of a house */

/**
 * the yard in front of a house (22.12.2026: every house has one, planted, and no two are alike): from the porch
 * to a low fence of posts and rails with a gate in the middle, a path of tiles from the porch to the gate, and on each side of the path what the house has, in its own cells (across, out
 * from the middle of the house): bushes, flowers, and beds of earth. the fence is low enough to jump over, and the gate is open, so the door is reached without a jump
 */
export type YardLook = {
  readonly bushes: readonly { readonly at: Vec2; readonly tall?: boolean; readonly pink?: boolean }[];
  readonly flowers: readonly (readonly [number, number, FlowerVariety])[];
  readonly beds: readonly { readonly at: Vec2; readonly size: Vec2 }[];
};
/** the yard in the house's own cells: from the porch row to the fence's row, the fence on the side walls' lines, and the gate's cell */
export const YARD = { from: HOUSE.halfZ + 1, fence: HOUSE.halfZ + 4, side: HOUSE.halfX, gate: 0 } as const;
/** a bed of earth: how high it is over the ground */
const BED_HIGH = 0.08;

/** the ground of the yard of a house: from the ground of the house with its porch (`groundOfHouse`) to its fence, as wide as the house's walls */
export function yardRect(house: VillageHouse): Rect {
  const corners = [place(house, [-YARD.side - HALF, HOUSE.halfZ + ROOF_OVER + HALF]), place(house, [YARD.side + HALF, YARD.fence + HALF])];
  return { x0: Math.min(corners[0][0], corners[1][0]), x1: Math.max(corners[0][0], corners[1][0]), z0: Math.min(corners[0][1], corners[1][1]), z1: Math.max(corners[0][1], corners[1][1]) };
}

/** the tiles of the path of a yard, from the porch to the gate, in the cells of the world */
export function yardPath(house: VillageHouse): Vec2[] {
  const out: Vec2[] = [];
  for (let k = YARD.from + 1; k <= YARD.fence; k++) out.push(place(house, [YARD.gate, k]));
  return out;
}

/** a fence of a yard, from one cell of the house's own to another, as the world takes it; a gate given in the house's own cells across */
function fenceOf(house: VillageHouse, from: Vec2, to: Vec2, gate?: number): FenceSpec {
  const a = place(house, from);
  const b = place(house, to);
  if (gate === undefined) return { from: a, to: b };
  const g = place(house, [gate, from[1]]);
  return { from: a, to: b, gate: a[1] === b[1] ? g[0] : g[1] };
}

/** the yard as words of the world: the fence (the front with its gate, and the two sides), the path, the bushes, and the flowers and beds with the house's build */
function yardWords(house: VillageHouse): Word[] {
  const { fence, side, gate, from } = YARD;
  const fences: FenceSpec[] = [fenceOf(house, [-side, fence], [side, fence], gate), fenceOf(house, [-side, from], [-side, fence]), fenceOf(house, [side, from], [side, fence])];
  return [
    ...fences.map((f): Word => ({ word: "decor", fence: f, standing: true })),
    { word: "decor", tiles: yardPath(house), standing: true },
    ...house.yard.bushes.map((b): Word => ({ word: "bush", at: place(house, b.at), ...(b.tall ? { tall: true } : {}), ...(b.pink ? { pink: true } : {}) })),
  ];
}

/** the beds and the flowers of a yard in the cells of the world, for the models of the new look (src/look/beds.ts) */
export function yardBeds(house: VillageHouse): { beds: { at: Vec2; size: Vec2 }[]; flowers: { at: Vec2; shape: FlowerVariety }[] } {
  const across = house.door % 2 === 1;
  return {
    beds: house.yard.beds.map((b) => ({ at: place(house, b.at), size: across ? ([b.size[1], b.size[0]] as Vec2) : b.size })),
    flowers: house.yard.flowers.map(([i, k, shape]) => ({ at: place(house, [i, k]), shape })),
  };
}

/** the flowers and the beds of earth of a yard, as parts of the house's build */
function yardParts(house: VillageHouse): BuildPart[] {
  const parts: BuildPart[] = house.yard.beds.map((b) => box("earth", [b.at[0], GROUND_TOP + BED_HIGH / 2, b.at[1]], [b.size[0], BED_HIGH, b.size[1]]));
  for (const [i, k, variety] of house.yard.flowers) parts.push({ kind: "flower", at: [i, k], variety });
  return parts;
}

/* ---------------------------------------------------------------- the rooms */

/** the bed of a room of a villager, in cells from the middle of the house with the door toward +z, and its sizes (the table, the stools, the cupboard, the rug and the pot are the shell's) */
const BED = { at: [-2.45, -1] as Vec2, frame: [1.9, 0.45, 2.9] as Vec3, mattress: [1.8, 0.2, 2.7] as Vec3, blanket: [1.86, 0.1, 1.6] as Vec3, pillow: [1.2, 0.16, 0.55] as Vec3 };
const LAMP_IN: Vec2 = [3, 2];
/** the room of a training: two desks with a stool each, facing the board, and a runner down the middle */
const DESKS: readonly Vec2[] = [
  [-2, 0.4],
  [2, 0.4],
];
const DESK_STOOL = 1.1;
const RUNNER = { at: [0, 0.6] as Vec2, size: [1.4, 0.04, 3.2] as Vec3 };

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
  const parts: BuildPart[] = [];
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
 * a house as words of the world: the house with its room, the frames of its pictures and the flowers of its yard (and, unless `leaf` is false, its door shut as a box: the walk draws the
 * leaf itself), the lamps of the porch and of the room, its pictures, its yard with the fence, the path and the bushes, and the animal of a house of a villager
 */
export function houseWords(house: VillageHouse, leaf = true): Word[] {
  const own: BuildPart[] = [...shell(house.look), ...(house.kind === "home" ? homeRoom(house) : trainingRoom(house)), ...frames(house), ...yardParts(house)];
  if (leaf) own.push(shutLeaf());
  const parts = own.map((part) => placePart(house, part));
  const lamps = [...PORCH_LAMPS, LAMP_IN].map((at) => place(house, at));
  return [{ word: "build", parts, placed: parts.length, building: 0 }, { word: "decor", lamps, standing: true }, ...pictureWords(house), ...yardWords(house), ...(house.kind === "home" ? [petOf(house)] : [])];
}
