import type { MaterialId } from "./materials";
import { GROUND_TOP, type BuildPart, type PaintingWord, type Vec2, type Vec3 } from "./vocabulary";

/**
 * the shell of a house of the village, in the house's own cells, with the door toward +z: one plan for the houses of the villagers and of the trainings (src/lib/villageHouse.ts)
 * and for the houses the child builds at the trainings and at home (src/lessons/topics/big-house), so that a house the child builds is the size of the houses of the village
 * (the owner's choice of 23.12.2026, .local/lesson-houses.md). every block of the shell is told by its role: the floor, the course of stone under the walls, the posts of logs, the
 * lintel over the door, the belt of logs round the top, the walls and their windows, the gables, the front slope of the roof, its ridge, its back slope, the chimney, the porch
 * and the flower boxes. the village draws them all at once; a house of a training lesson shares them out between what stands from the start and what the child builds.
 */

/**
 * a house in whole cells, with the door toward +z: this many cells from its middle to its side walls (x) and to its front and back walls (z), how many blocks high its walls are, and how high
 * its doorway is (one block wide, in the middle of the front)
 */
export const HOUSE = { halfX: 4, halfZ: 3, wall: 4, doorHigh: 3 } as const;
/** the roof hangs a block over the walls at the ends and at the eaves */
export const ROOF_OVER = 1;
const HALF = 0.5;
/** the floor of planks, a little over the ground */
export const FLOOR_HIGH = 0.1;
export const FLOOR_TOP = GROUND_TOP + FLOOR_HIGH;
/** the layers of the windows (two high) */
export const WINDOW_LAYERS: readonly number[] = [2, 3];
/** the windows: on the front beside the door, on the back, and in the middle of each side, by the cell along their wall */
export const WINDOWS: readonly { along: number; wall: "front" | "back" | "left" | "right" }[] = [
  { along: -2, wall: "front" },
  { along: 2, wall: "front" },
  { along: -2, wall: "back" },
  { along: 2, wall: "back" },
  { along: 0, wall: "left" },
  { along: 0, wall: "right" },
];
/** the chimney of bricks on the back slope, by its cell, and how many blocks it has */
export const CHIMNEY = { at: [2, -2] as Vec2, blocks: 3 } as const;
/** the step in front of the door, and the two lamps beside it */
const PORCH = { size: [2, 0.2, 1] as Vec3, out: 1 } as const;
export const PORCH_LAMPS: readonly Vec2[] = [
  [-1.6, HOUSE.halfZ + 1.3],
  [1.6, HOUSE.halfZ + 1.3],
];
/** a flower box under each window of the front */
const FLOWER_BOX = { size: [0.9, 0.3, 0.3] as Vec3, high: 1.6 } as const;
/** the leaf of the door: its width, its thickness, and the gap at its hinge */
export const LEAF = { wide: 0.96, thick: 0.12, gap: 0.02 } as const;

/** what a house is made of: its walls, the course under them, its roof */
export type HouseLook = { readonly walls: MaterialId; readonly base: MaterialId; readonly roof: MaterialId };

/** what a part of the shell is: the parts of a house are told apart by it */
export type ShellRole = "floor" | "base" | "post" | "lintel" | "belt" | "wall" | "window" | "gable" | "slope" | "ridge" | "back" | "chimney" | "porch" | "flowerBox";

/** a part of the shell and its role */
export type ShellPart = { readonly role: ShellRole; readonly part: BuildPart };

/** a house that has more than the corners and the posts of its door as logs: the cells across its back wall (i) that are posts of logs from the ground to the belt */
export type ShellOptions = { readonly backPosts?: readonly number[] };

export const block = (material: MaterialId, x: number, y: number, z: number): BuildPart => ({ kind: "block", material, at: [x, y, z] });
export const box = (material: MaterialId, at: Vec3, size: Vec3): BuildPart => ({ kind: "box", material, at, size });
/** the middle height of a box of a size standing on the floor, on something `on` high */
export const lift = (on: number, size: Vec3): number => FLOOR_TOP + on + size[1] / 2;

/** whether a cell of the walls has a window, on one of the layers of the windows */
export function isWindowCell(i: number, k: number): boolean {
  const { halfX: hx, halfZ: hz } = HOUSE;
  return WINDOWS.some((w) => (w.wall === "front" && k === hz && i === w.along) || (w.wall === "back" && k === -hz && i === w.along) || (w.wall === "left" && i === -hx && k === w.along) || (w.wall === "right" && i === hx && k === w.along));
}

/** the walls, the floor, the roof and what is outside (the porch, the flower boxes), in the house's own cells, each part with its role */
export function shellParts(look: HouseLook, options: ShellOptions = {}): ShellPart[] {
  const out: ShellPart[] = [];
  const put = (role: ShellRole, part: BuildPart): void => {
    out.push({ role, part });
  };
  const { halfX: hx, halfZ: hz, wall, doorHigh } = HOUSE;
  const backPosts = options.backPosts ?? [];
  // the floor of planks, a board to each cell inside the walls and in the doorway
  const board = (i: number, k: number): BuildPart => box("planks", [i, GROUND_TOP + FLOOR_HIGH / 2, k], [1, FLOOR_HIGH, 1]);
  for (let i = 1 - hx; i <= hx - 1; i++) for (let k = 1 - hz; k <= hz - 1; k++) put("floor", board(i, k));
  put("floor", board(0, hz));
  for (let i = -hx; i <= hx; i++) {
    for (let k = -hz; k <= hz; k++) {
      if (Math.abs(i) !== hx && Math.abs(k) !== hz) continue;
      const corner = Math.abs(i) === hx && Math.abs(k) === hz;
      const doorway = k === hz && i === 0;
      // the posts of the doorway are logs, as the corners are, and so are the posts of the back wall a house may have
      const post = (k === hz && Math.abs(i) === 1) || (k === -hz && backPosts.includes(i));
      for (let y = 1; y <= wall; y++) {
        if (doorway && y <= doorHigh) continue;
        if (corner || post) put("post", block("log", i, y, k));
        else if (doorway) put("lintel", block("log", i, y, k));
        else if (y === 1) put("base", block(look.base, i, y, k));
        else if (WINDOW_LAYERS.includes(y) && isWindowCell(i, k)) put("window", block("window", i, y, k));
        else put("wall", block(look.walls, i, y, k));
      }
      // the belt of logs round the top of the walls
      put("belt", block("log", i, wall + 1, k));
    }
  }
  // the roof of two slopes: rows along the house, each a block in and a block up from the one under it, from the eaves that hang over the walls to the ridge
  const ends = hx + ROOF_OVER;
  for (let step = 0; step <= hz + ROOF_OVER; step++) {
    const k = hz + ROOF_OVER - step;
    for (let i = -ends; i <= ends; i++) {
      put(k === 0 ? "ridge" : "slope", block(look.roof, i, wall + 1 + step, k));
      if (k !== 0) put("back", block(look.roof, i, wall + 1 + step, -k));
    }
  }
  // the gables: the ends of the house under the roof, filled, with a window in the middle of the lowest row and a log under the ridge
  for (const i of [-hx, hx]) {
    for (let rise = 1; rise < hz; rise++) {
      const y = wall + 1 + rise;
      for (let k = rise - hz; k <= hz - rise; k++) put("gable", block(rise === 1 && k === 0 ? "window" : look.walls, i, y, k));
    }
    put("gable", block("log", i, wall + 1 + hz, 0));
  }
  // the chimney through the back slope, over the ridge
  const [ci, ck] = CHIMNEY.at;
  const under = wall + 1 + (hz + ROOF_OVER - Math.abs(ck));
  for (let n = 1; n <= CHIMNEY.blocks; n++) put("chimney", block("brick", ci, under + n, ck));
  // the porch in front of the door, and a flower box under each window of the front
  put("porch", box("porch", [0, GROUND_TOP + PORCH.size[1] / 2, hz + PORCH.out], PORCH.size));
  for (const w of WINDOWS) if (w.wall === "front") put("flowerBox", box("flowerBox", [w.along, FLOWER_BOX.high, hz + HALF + FLOWER_BOX.size[2] / 2], FLOWER_BOX.size));
  return out;
}

/** the shut leaf of the door as a box, for the pictures that do not move it (the view from above, the start screen, the page of a house) */
export function shutLeaf(): BuildPart {
  const [w, h, t] = [LEAF.wide, HOUSE.doorHigh - FLOOR_HIGH, LEAF.thick];
  return box("doorLeaf", [-HALF + LEAF.gap + w / 2, FLOOR_TOP + h / 2, HOUSE.halfZ - HALF + t / 2], [w, h, t]);
}

/** whether a part is the shut leaf of a door (`shutLeaf`): the walk draws the leaf itself, so it leaves this box out */
export function isShutLeaf(part: BuildPart): boolean {
  const leaf = shutLeaf();
  return part.kind === "box" && leaf.kind === "box" && part.material === leaf.material && part.size.every((v, n) => v === leaf.size[n]);
}

/** the hinge of the leaf of the door, in the house's own cells: at the inner side of the doorway, so the leaf opens inward */
export const LEAF_HINGE: Vec2 = [-HALF + LEAF.gap, HOUSE.halfZ - HALF + LEAF.thick];
/** the size of the leaf: its width, its height from the floor, its thickness */
export const LEAF_SIZE: Vec3 = [LEAF.wide, HOUSE.doorHigh - FLOOR_HIGH, LEAF.thick];

/* ---------------------------------------------------------------- the furniture */

/** a table, a stool, a cupboard, a rug and a pot with a flower, in cells from the middle of the house with the door toward +z, and their sizes */
export const TABLE = { top: [1.6, 0.14, 1.1] as Vec3, high: 0.8, leg: 0.14 } as const;
export const HOME_TABLE: Vec2 = [1.2, -1.3];
export const HOME_STOOLS: readonly Vec2[] = [
  [1.2, -0.2],
  [-0.1, -1.3],
];
const STOOL = [0.5, 0.45, 0.5] as Vec3;
export const CUPBOARD = { at: [3.15, -1.5] as Vec2, size: [0.6, 1.8, 2] as Vec3 } as const;
export const RUG = { at: [0.8, 1] as Vec2, size: [2.4, 0.04, 1.6] as Vec3 } as const;
export const POT = { at: [-3, 2] as Vec2, size: [0.6, 0.45, 0.6] as Vec3 } as const;

export function table(at: Vec2): BuildPart[] {
  const [tx, tz] = at;
  const parts: BuildPart[] = [box("planks", [tx, FLOOR_TOP + TABLE.high + TABLE.top[1] / 2, tz], TABLE.top)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box("log", [tx + sx * (TABLE.top[0] / 2 - TABLE.leg), FLOOR_TOP + TABLE.high / 2, tz + sz * (TABLE.top[2] / 2 - TABLE.leg)], [TABLE.leg, TABLE.high, TABLE.leg]));
  return parts;
}

export const stool = ([x, z]: Vec2): BuildPart => box("planks", [x, lift(0, STOOL), z], STOOL);

/** the furniture of a room with no bed (a house the child builds): a table with two stools, a cupboard, a rug and a pot with a flower, as in the room of a villager */
export function plainRoom(rug: MaterialId): BuildPart[] {
  return [
    ...table(HOME_TABLE),
    ...HOME_STOOLS.map(stool),
    box("chest", [CUPBOARD.at[0], lift(0, CUPBOARD.size), CUPBOARD.at[1]], CUPBOARD.size),
    box(rug, [RUG.at[0], lift(0, RUG.size), RUG.at[1]], RUG.size),
    box("flowerBox", [POT.at[0], lift(0, POT.size), POT.at[1]], POT.size),
  ];
}

/* ---------------------------------------------------------------- a picture on the back wall */

/** the frame round a picture: how far it reaches past the picture, and how thick it is */
export const FRAME = { rim: 0.08, thick: 0.06 } as const;
/** how high the middle of a picture on a wall hangs, and the size of the picture in a room */
export const HANG_HIGH = GROUND_TOP + 2.1;
export const HOME_SIZE: Vec2 = [1.6, 1.6];

/** a picture in the middle of the inside of the back wall, in the house's own cells with the door toward +z: its frame of logs, and the picture on the frame's face */
export function backWallPicture(art: string, size: Vec2 = HOME_SIZE, high: number = HANG_HIGH): { frame: BuildPart; painting: PaintingWord } {
  const [w, h] = size;
  const face = -HOUSE.halfZ + HALF;
  return {
    frame: box("log", [0, high, face + FRAME.thick / 2], [w + FRAME.rim * 2, h + FRAME.rim * 2, FRAME.thick]),
    painting: { word: "painting", art, at: [0, high, face + FRAME.thick], size, facing: 0 },
  };
}
