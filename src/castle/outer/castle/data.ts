import { ANNEX_IDS, STAGE_IDS, type AnnexId, type StageId } from "../../ids";

/**
 * the numbers of the castle seen from outside, from the prototype (docs/story-pack-k2-cas/prototypes/castle-outer.html), with no three.js.
 * the prototype's block is one block of the world; its x runs to the east, its z to the south, the gate looks to the south, the middle of the terrace is 0
 * and the ground is 0. the place of the castle in the world is outer/place.ts; a point of this file is moved there by `toWorld`.
 */

export type Vec3 = readonly [number, number, number];

/** a part of the castle that is built at one time: one of the twenty stages or one of the three annexes */
export type PartId = StageId | AnnexId;
export const PART_IDS: readonly PartId[] = [...STAGE_IDS, ...ANNEX_IDS];

/* ---------- the measures of the castle ---------- */
/** half the width and half the depth of the walls' rectangle (the walls are 36 by 24), the height of the terrace, the height of the walls */
export const WX = 18;
export const WZ = 12;
export const TY = 2;
export const WH = 8;
/** the middle of each little garden: how far from the path and how far south of the middle of the castle */
export const GX = 12;
export const GZ = 5.5;
/** the terrace: from the middle to its edge along x and along z */
export const TERRACE = { x: 24, z: 17 } as const;
/** the gate: half its width, its height; the doorway through the wall */
export const GATE = { half: 2, height: 5 } as const;
/** the floor of the nest on the top of the dragon's tower and the middle of the tower */
export const DRAGON_TOWER = { x: 0, z: -9, radius: 3, floor: TY + 28 } as const;

/* ---------- where the dragon sits (D1 reads this): the point of the nest, its turn, its size, and the round it sits on ---------- */
export const DRAGON_PERCH = {
  /** the foot of the dragon on the straw, in the blocks of the castle */
  at: [0, TY + 28.3, -9],
  /** the turn about the vertical in radians: the muzzle looks to the court (the south) */
  yaw: -Math.PI / 2,
  /** the dragon's own model is made large; this is the scale it has on the tower */
  scale: 0.36,
  /** the round of the platform: the walls' ring from the middle to its edge, and the nest of logs inside it */
  platform: { radius: 6, nest: 4.4, straw: 3.3, floor: TY + 28.25 },
  /** the breach in the wall of the platform toward the court, the half width of it along x */
  breach: 2,
  /** where the dragon alights on the meadow in front of the castle, and the point it flies from */
  meadow: [18, 0.12, 34],
} as const;

/* ---------- the cameras of the prototype (position, then the point looked at) ---------- */
export const VIEW_NAMES = ["front", "side", "top", "gate", "court"] as const;
export type OuterViewName = (typeof VIEW_NAMES)[number];
export const VIEWS: Readonly<Record<OuterViewName, { position: Vec3; target: Vec3 }>> = {
  front: { position: [0, 26, 104], target: [0, 19, 0] },
  side: { position: [100, 30, 30], target: [0, 18, -2] },
  top: { position: [0, 104, 36], target: [0, 6, 0] },
  gate: { position: [9, 7, 36], target: [0, 9, 6] },
  /** not the prototype's: the court seen from above, for the sheet of the acceptance ("двор сверху") */
  court: { position: [0, 58, 24], target: [0, 2, 2] },
};

/** the places a child stands at on foot (eye 1.8 above what is walked on), for the sheets: the point stood at and the point looked at */
export const WALK_NAMES = ["bridge", "gate-door", "vestibule", "fountain", "kitchen", "library", "dragon-tower"] as const;
export type WalkName = (typeof WALK_NAMES)[number];
export const WALKS: Readonly<Record<WalkName, { position: Vec3; target: Vec3 }>> = {
  bridge: { position: [0, 2.8, 22], target: [0, 5, 12] },
  "gate-door": { position: [0, 3.8, 15.5], target: [0, 5, 4] },
  vestibule: { position: [0, 3.8, 9.5], target: [0, 5, 4] },
  fountain: { position: [0, 3.8, 11.5], target: [0, 3, 8] },
  kitchen: { position: [-13, 3.8, -7.9], target: [-13, 3.4, -9] },
  library: { position: [12, 3.8, -7.9], target: [12, 3.4, -9] },
  "dragon-tower": { position: [0, 3.8, -4.5], target: [0, 18, -9] },
};

/**
 * the ground the castle stands on, as flat rectangles in the blocks of the castle (x0 to x1, z0 to z1): the walls with the moat and the bridge, the greenhouse's platform, the star tower's islet,
 * and the strip of the sky in front of the facade: the world's clouds pass between the camera and the gate there (they drift in the band of z from -30 to -20 of the world, 10 blocks and more
 * in front of the moat), so the world keeps them off it as it does off the walls. it ends at z = -18 of the world, short of the trees the world keeps north of its farms
 */
export const FOOTPRINTS: readonly { x0: number; x1: number; z0: number; z1: number }[] = [
  { x0: -29, x1: 29, z0: -22, z1: 36 },
  { x0: -33, x1: -28, z0: -14, z1: 2 },
  { x0: 27, x1: 38, z0: -12, z1: 0 },
];

/** the water of the moat: four stretches round the terrace, five blocks wide, that lie side by side and do not cover one another */
export const MOAT_WATER: readonly { x0: number; x1: number; z0: number; z1: number }[] = [
  { x0: -29, x1: 29, z0: -22, z1: -17 },
  { x0: -29, x1: 29, z0: 17, z1: 22 },
  { x0: -29, x1: -24, z0: -17, z1: 17 },
  { x0: 24, x1: 29, z0: -17, z1: 17 },
];

/* ---------- how a part grows ---------- */
/** the seconds a part takes to stand: more for a large one, never less than the first and never more than the last (11-EXTERIOR.md: three to five seconds at any size) */
export const GROW_SECONDS = { least: 3, most: 5, pieces: 4000 } as const;
/** the seconds a part of this many blocks takes to stand */
export const growSeconds = (count: number): number => Math.min(GROW_SECONDS.most, GROW_SECONDS.least + ((GROW_SECONDS.most - GROW_SECONDS.least) * count) / GROW_SECONDS.pieces);
/** the part of the time a block waits before it begins to grow, from the lowest row to the highest; the rest is the time a block takes to grow */
export const GROW_SPREAD = 0.8;

/* ---------- the numbers of the little things ---------- */
/** the seeds the scattered things are made from: the court (bushes, flowers) and the grass */
export const SEEDS = { court: 5, grass: 11 } as const;
/**
 * the blades of grass: how many in the court and round the castle, the ground they stand on round the castle (half its width, and where it begins and ends on z: not in front of the
 * bridge, which is the site's), and how far the camera sees them (90-ACCEPTANCE.md, section 7)
 */
export const GRASS = { court: 1800, around: 1400, x: 36, z0: -29, z1: 22, seen: 60 } as const;
/** the smoke over the kitchen's chimney: how many puffs, how long one lives in seconds, how high it rises */
export const SMOKE = { puffs: 5, life: 7, rise: 3.2 } as const;
/** the sway of a flag: the speed, and how far it turns */
export const FLAG = { rate: 0.9, turn: 0.35 } as const;
/** the lights of the place by night: how many are lit (not more than four) */
export const NIGHT_LIGHTS = 4;
