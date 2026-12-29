import type { BurrowData } from "../types";

/**
 * the hall of the burrow as numbers (.local/labyrinth/v2/pieces/03-hall.md, section 2): 30 blocks from west to east, 26 from south to north, the vault 12 over the far floor. the middle
 * of the hall is (0, 0); north is -z, east is +x. from the south wall to the north: the near bank, a strip 4 deep and a block higher than the far floor; the little river, 14 across,
 * its top two blocks under the far floor; the far bank, 8 deep, at 0. in the south-west corner the platform one comes in on stands 8 blocks over the near bank, and a stair of 16 rises of
 * half a block comes down from it onto the near bank. at the east wall the river has a shoal, with low steps from it up to the near bank: the one dry way out of the water.
 *
 * the stair runs east along the south wall, not north along the west one as the piece says: the near bank is 4 deep, so a stair of 16 steps a block deep along the west wall would end 13
 * blocks past the bank, over the river.
 */

/** (the vault is 14 over the far floor, not the 12 of the piece: the platform stands at 9, and the camera behind the one who comes in needs 5 blocks over it) */
export const HALL = { w: 30, h: 26, vault: 14 } as const;
const HALF = 2;
export const EDGE = { west: -HALL.w / HALF, east: HALL.w / HALF, north: -HALL.h / HALF, south: HALL.h / HALF } as const;

/** the near bank: how deep it is from the south wall, and its height */
export const BANK = { depth: 4, top: 1 } as const;
/** the river: its width, the height of its top, the height of its bed; the far bank is what is left to the north wall, at 0 */
/** (the river is shallow, a block deep: the one in it wades to the waist and does not swim) */
export const RIVER = { width: 14, top: -2, bed: -3 } as const;
export const RIVER_ZONE = { x0: EDGE.west, x1: EDGE.east, z0: EDGE.south - BANK.depth - RIVER.width, z1: EDGE.south - BANK.depth } as const;
/** the platform one comes in on: its size along the south wall and from it, and how high it is over the near bank */
/** (6 by 5, not the 4 by 3 of the piece, so the camera has room behind the one who stands at its edge; its north side hangs a block over the river) */
export const PLATFORM = { wide: 6, deep: 5, rise: 8 } as const;
export const PLATFORM_TOP = BANK.top + PLATFORM.rise;
/** the stair: how many rises it has from the platform down to the bank, the height of one, the width of the flight and the depth of a tread */
export const STAIR = { rises: 16, rise: 0.5, wide: 2, tread: 1 } as const;
/** the shoal at the east wall: its size along the river and across it, the height of its floor (one wades on it) and of the rim one comes onto it by from the deep, and the width of the rim */
export const SHOAL = { long: 6, across: 4, top: -2.44, rim: -2.9, rimWide: 0.5 } as const;
/** the steps from the shoal up to the near bank, at the east wall: how wide they are, how many, the height and depth of one */
/** (a rise is 0.49, counted down from the bank, so no step has its top at the top of the water: the lowest stands 0.06 out of it, and two faces at one height flicker) */
export const OUT = { wide: 3, steps: 6, rise: 0.49, tread: 0.5 } as const;
/** the side of a bank over the water has a sheet of its own, which goes this far under the top of the water; under that the bank is the bed */
export const SIDE_WET = 0.5;

/** a piece of the floor of the hall that is no flat far floor: a box of ground with its top at a height */
export type Level = { name: string; x0: number; x1: number; z0: number; z1: number; top: number };

const stairZ0 = EDGE.south - STAIR.wide;
const stairX0 = EDGE.west + PLATFORM.wide;
const shoalX0 = EDGE.east - SHOAL.long;
const shoalZ0 = RIVER_ZONE.z1 - SHOAL.across;
const outZ0 = RIVER_ZONE.z1 - OUT.steps * OUT.tread;

/** the treads of the stair: the first is a rise under the platform, the last a rise over the bank (the bank is the sixteenth step down) */
const TREADS: readonly Level[] = Array.from({ length: STAIR.rises - 1 }, (_, k) => ({
  name: `stair.${k}`,
  x0: stairX0 + k * STAIR.tread,
  x1: stairX0 + (k + 1) * STAIR.tread,
  z0: stairZ0,
  z1: EDGE.south,
  top: PLATFORM_TOP - (k + 1) * STAIR.rise,
}));

/** the steps out of the water: the first is a rise over the shoal, the last a rise under the bank */
const OUT_STEPS: readonly Level[] = Array.from({ length: OUT.steps }, (_, k) => ({
  name: `out.${k}`,
  x0: EDGE.east - OUT.wide,
  x1: EDGE.east,
  z0: outZ0 + k * OUT.tread,
  z1: outZ0 + (k + 1) * OUT.tread,
  top: BANK.top - (OUT.steps - k) * OUT.rise,
}));

/** every piece of the floor that is not the far floor at 0: where two lie over one another the higher is the floor */
export const LEVELS: readonly Level[] = [
  { name: "bank", x0: EDGE.west, x1: EDGE.east, z0: RIVER_ZONE.z1, z1: EDGE.south, top: BANK.top },
  { name: "platform", x0: EDGE.west, x1: EDGE.west + PLATFORM.wide, z0: EDGE.south - PLATFORM.deep, z1: EDGE.south, top: PLATFORM_TOP },
  ...TREADS,
  { name: "shoal.rim", x0: shoalX0, x1: EDGE.east, z0: shoalZ0, z1: RIVER_ZONE.z1, top: SHOAL.rim },
  { name: "shoal", x0: shoalX0 + SHOAL.rimWide, x1: EDGE.east, z0: shoalZ0 + SHOAL.rimWide, z1: RIVER_ZONE.z1, top: SHOAL.top },
  ...OUT_STEPS,
];

/** the height of the ground at a point of the hall: the highest piece of the floor over it, else the bed of the river in the river, else the far floor at 0 */
export function groundAt(x: number, z: number): number {
  let top: number | null = null;
  for (const l of LEVELS) if (x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1 && (top === null || l.top > top)) top = l.top;
  if (top !== null) return top;
  return z > RIVER_ZONE.z0 && z < RIVER_ZONE.z1 ? RIVER.bed : 0;
}

/** the root one goes up by: a post in the south-west corner of the platform; and the ground at it where the key of action takes one up */
/** (a block thick, and it goes up into the vault: 03-hall.md) */
export const ROOT = { x: EDGE.west + 0.5, z: EDGE.south - 0.5, side: 1, height: HALL.vault - PLATFORM_TOP } as const;

/** the slit of the vault the beam comes in by, over the east part of the near bank; and the patch the beam lights on the bank, 6 blocks by 4 */
/** (the patch is where the boards lie: east of the foot of the stair) */
export const SLIT = { x0: 7, x1: 10, z0: 10.6, z1: 11.4 } as const;
export const BEAM_SPOT = { x0: 5.5, x1: 11.5, z0: RIVER_ZONE.z1, z1: EDGE.south } as const;
/**
 * the thick cushion of moss under the stair, on the strip of the near bank between the stair and the water, where one who steps off the high treads lands. (3 blocks by 2, not the 3 by 3
 * of the list: the strip is 2 deep)
 */
export const CUSHION = { x0: EDGE.west + PLATFORM.wide + 1, x1: EDGE.west + PLATFORM.wide + 4, z0: RIVER_ZONE.z1, z1: EDGE.south - STAIR.wide, high: 0.3 } as const;
/** the two great roots that stand in the far corners from the floor to the vault: the side of each, and of its foot, and the height of the foot */
export const PILLAR = { side: 1.5, foot: 2.25, footHigh: 1.2 } as const;
export const PILLARS: readonly (readonly [number, number])[] = [
  [EDGE.west, EDGE.north],
  [EDGE.east, EDGE.north],
];
export const ROOT_ZONE = { x0: EDGE.west, x1: EDGE.west + 2, z0: EDGE.south - 1.6, z1: EDGE.south } as const;

/** where the one who comes down stands: at the corner of the platform nearest the hall, a block from its edges, with the whole platform behind it for the camera; and the point it looks at, north-east and down, on the far bank past the middle of the river */
const COME_IN = { x: EDGE.west + PLATFORM.wide - 1, z: EDGE.south - PLATFORM.deep + 1 } as const;
/** (east of north-east: the boards in the beam are in the right of the first view, the poles over the river in its middle, the ledge with the chest in its left) */
const LOOK_AT = { x: 8, z: -1.5 } as const;

export const data: BurrowData = {
  id: "hall",
  name: "walk.ground.burrow",
  set: null,
  third: "walk.ground.burrow",
  grid: { w: HALL.w, h: HALL.h, wallHeight: HALL.vault },
  // (the hall is dark: the beam, the lantern, the river and the veins light it, and the lamps of the stage of a room do not burn in it)
  ownLight: true,
  floor: (gx, gy) => gx >= 0 && gx < HALL.w && gy >= 0 && gy < HALL.h,
  doors: [],
  chests: [],
  seats: [],
  finds: [],
  // the one who comes down looks north-east and down: the river from wall to wall, both banks and the far wall are before it
  spawn: { burrow: { at: [COME_IN.x, PLATFORM_TOP, COME_IN.z], look: [LOOK_AT.x, 0, LOOK_AT.z] } },
  views: {
    main: { position: [0, 30, 36], target: [0, 0, 0] },
    door: { position: [COME_IN.x, PLATFORM_TOP + 2, COME_IN.z], target: [0, 0, EDGE.north] },
    near: { position: [0, 6, 8], target: [0, 0, -6] },
    top: { position: [0, 60, 0.1], target: [0, 0, 0] },
  },
  windows: [],
  ground: groundAt,
  water: { top: RIVER.top, bed: RIVER.bed },
  up: { at: [ROOT.x, PLATFORM_TOP, ROOT.z], zone: ROOT_ZONE },
};
