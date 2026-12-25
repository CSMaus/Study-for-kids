import type { Rect } from "@/world/guest";
import type { PartId } from "../castle/data";

/**
 * the numbers of the place the castle will stand on, from docs/story-pack-k2-cas/11-EXTERIOR.md (section 2) and docs/KIDS-CASTLE-MAP.md (Z2), with no three.js.
 * the wood, the path, the lawn and the benches are written in the blocks of the world (x to the east, z to the south, the village at z above -12). what marks the castle
 * out (the kerb, the pegs, the posts of the gate, the sign) is written in the blocks of the castle's prototype, the middle of the terrace at 0, and is moved by outer/place.ts.
 */

export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];

/** the seed of the world's mountains and plants, so the site keeps clear of the same ones */
export const WORLD_SEED = 7;

/* ---------- the ground ---------- */

/** the platform of the village ends here on the north (its tiles run from -18 to 17, each centred on a whole number) */
export const PLATFORM_NORTH = -18.5;
/** the lawn laid beyond the platform: whole blocks, with its edges between whole numbers as the platform's tiles have, so its pattern goes on the village's */
export const LAWN: readonly Rect[] = [
  { x0: -70.5, x1: 42.5, z0: -84.5, z1: PLATFORM_NORTH },
  /* the strip of the wood that lies west of the platform */
  { x0: -32.5, x1: -18.5, z0: PLATFORM_NORTH, z1: -11.5 },
];
/**
 * where the blades of grass may grow round the castle and the village (world/grass.ts; the owner, 23.12.2026: "where is the grass between the houses and on the way to the sandbox?"): the
 * whole ground a child walks on (walk/world.ts, BOUNDS: x from -60 to 42, z from -86 to 62) and `GRASS_BEYOND` blocks past it, so from the edge of the walk the grass thins away with
 * the distance and not in a line. the village's paths, square, houses and plots of sand, and the site's river, path, bridges and benches keep it off themselves
 */
const GRASS_BEYOND = 8;
export const GRASS_LAWN: Rect = { x0: Math.min(LAWN[0].x0, -60.5 - GRASS_BEYOND), x1: 42.5 + GRASS_BEYOND, z0: -86.5 - GRASS_BEYOND, z1: 62.5 + GRASS_BEYOND };
/** the ground of the site as the world is told it: no tree or bush of the world stands in it, no animal walks in it, no cloud passes over it (from the village's edge to the back of the castle's margin) */
export const FOOTPRINT: Rect = { x0: -55, x1: 32, z0: -84, z1: -11 };
/** the flat site of the castle: the walls with the moat and the annexes, with the margin of eight blocks on every side */
export const SITE: Rect = { x0: -55, x1: 32, z0: -84, z1: -24 };
/** the little wood: the strip between the village and the site */
export const WOOD: Rect = { x0: -32, x1: 8, z0: -24, z1: -12 };

/* ---------- the path ---------- */

/** the path of tiles from the village to the bridge, three blocks wide: the points it bends through, from the village's edge to the foot of the bridge */
export const PATH = {
  width: 3,
  /* it goes straight north where it crosses the river (from z = -21 to z = -25 it keeps to x = -11), so its bridge lies square across the water */
  points: [[-2, -11.5], [-5, -14.5], [-9, -18.5], [-11, -21], [-11, -25], [-13, -28], [-14, -30]] as readonly Vec2[],
  /** how many steps the curve is walked in to find its tiles */
  steps: 240,
} as const;

/* ---------- the river and its bridges ---------- */

/**
 * the river: whole blocks of water in a channel cut a block into the lawn, three blocks wide (two where it passes between the dragon's meadow and the moat), with bends in whole blocks.
 * it comes in at the west edge of the lawn and goes out at the east one, beyond the ground a child walks on, so it has no end to walk round: the way from the village to the castle
 * crosses it by a bridge. from the west: behind the wood, a bend to the south, east along the back of the wood (the two bridges are here), a bend to the north before the
 * meadow, east between the meadow and the moat, a bend to the south past the meadow, and east to the edge. the stretches lie side by side and do not cover one another.
 */
export const RIVER: readonly Rect[] = [
  { x0: -70.5, x1: -37.5, z0: -28.5, z1: -25.5 },
  { x0: -40.5, x1: -37.5, z0: -25.5, z1: -21.5 },
  { x0: -37.5, x1: -4.5, z0: -24.5, z1: -21.5 },
  { x0: -7.5, x1: -4.5, z0: -28.5, z1: -24.5 },
  { x0: -7.5, x1: 14.5, z0: -30.5, z1: -28.5 },
  { x0: 14.5, x1: 17.5, z0: -30.5, z1: -23.5 },
  { x0: 17.5, x1: 42.5, z0: -26.5, z1: -23.5 },
];
/** the bank of the river: the block of lawn beside the water, on which no tree, bush, flower, bench or lantern stands */
export const BANK = 1;
/**
 * the bridges over the river, of planks, each square across the water: the whole blocks its deck lies on, from x to x and from z to z (it runs along z, a block onto each bank). the first
 * carries the path of tiles, three blocks wide as the path is; the second is a footbridge in the west of the wood, two blocks wide
 */
export const BRIDGES: readonly { name: string; x: Vec2; z: Vec2 }[] = [
  { name: "path", x: [-12, -10], z: [-25, -21] },
  { name: "wood", x: [-27, -26], z: [-25, -21] },
  // to the training camp (src/lib/campYard.ts): over the east stretch of the river, landing at the camp's gate
  { name: "camp", x: [21, 23], z: [-27, -23] },
];
/** the yard of the training camp (src/lib/campYard.ts) in whole blocks of the world: its fence runs half a block outside, and the site keeps everything it scatters off the ground it takes */
export const CAMP_YARD = { x: [18, 27] as Vec2, z: [-44, -28] as Vec2 } as const;
/** how far round its yard the camp takes the ground: the half block to its fence and the fence's posts */
const CAMP_ROUND = 0.75;
export const CAMP_GROUND: Rect = { x0: CAMP_YARD.x[0] - CAMP_ROUND, x1: CAMP_YARD.x[1] + CAMP_ROUND, z0: CAMP_YARD.z[0] - CAMP_ROUND, z1: CAMP_YARD.z[1] + CAMP_ROUND };
/**
 * a bridge: the top of its deck above the ground (a step the walk climbs), how thick a board is and how deep (a gap is left between two), how far a board reaches past the deck at each
 * side; the posts of the rails (three at each side: at the two edges of the water and in the middle) and the two rails between them, by the height of their middles and their thickness
 */
export const BRIDGE = { top: 0.3, thick: 0.2, board: 0.92, over: 0.08, post: [0.2, 1.2, 0.2] as Vec3, rails: [0.62, 1.08] as readonly number[], rail: 0.1 } as const;

/** the kinds of things that stand on the ground of the site, and how far apart two of them are kept (the gap between their boxes on the ground; the second of a pair is looked up in the first's row, else the first in the second's) */
export type Kind = "tree" | "bush" | "bloom" | "bench" | "lantern" | "path" | "water" | "bridge" | "camp";
export const GAPS: Readonly<Record<Kind, Partial<Record<Kind, number>>>> = {
  tree: { tree: 0, bush: 0.4, bloom: 0.4, bench: 1, lantern: 1, path: 2, water: BANK, bridge: 2, camp: 2 },
  bush: { bush: 1.2, bloom: 0.3, bench: 0.6, lantern: 0.6, path: 1, water: BANK, bridge: 1, camp: 1 },
  bloom: { bloom: 0.6, bench: 0.4, lantern: 0.4, path: 0.5, water: BANK, bridge: 0.5, camp: 0.3 },
  bench: { bench: 3, lantern: 0.8, path: 0.6, water: BANK, bridge: 0.6, camp: 1 },
  lantern: { lantern: 3, path: 0.4, water: BANK, bridge: 0.4, camp: 1 },
  path: {},
  water: {},
  bridge: {},
  // the training camp (src/lib/campYard.ts): its fenced yard, which nothing of the site stands in
  camp: {},
};
/**
 * how far from the middle of its cell a thing stands on the ground: a tree's trunk, a bush, a flower, a lantern. the gaps above are from these, so "not nearer than two blocks to the
 * path" is the trunk's. a tree's crown, which is 3 blocks wide and begins higher than a child is tall, is `CROWN` and has its own rules: it lies inside the wood, off the meadow and off the mountains
 */
export const REACH: Readonly<Record<"tree" | "bush" | "bloom" | "lantern", number>> = { tree: 0.5, bush: 0.85, bloom: 0.2, lantern: 0.25 };
export const CROWN = 1.5;
/** two trees stand so that their crowns, whole blocks of leaves three across, do not share a block: their middles are this far apart along x or along z */
export const TREES_APART = 3;

/* ---------- what is scattered ---------- */

/** the seeds of the scattering: the wood, and the ring of trees and flowers round the castle */
export const SEEDS = { wood: 3, ring: 5 } as const;
/** the trees of the wood (the world's two heights, every third pink), how far apart they stand, and the tries the scattering is given */
export const WOOD_TREES = { target: 16, apart: 4.5, heights: [3, 4] as readonly number[], pinkEvery: 3, tries: 1500 } as const;
export const WOOD_BUSHES = { target: 12, apart: 2.2, reach: 1.5, tallChance: 0.35, pinkEvery: 4, tries: 1500 } as const;
export const WOOD_BLOOMS = { target: 44, apart: 1.6, tries: 800, treeReach: 1.9, bushReach: 1.4 } as const;
/** the prototype's ring of fourteen trees round the castle, a ring of ninety flowers over the ground round it, and what they keep clear of */
export const RING = { trees: 14, treeNear: 38, treeFar: 14, flat: 0.8, lift: 2, radius: 2.6, flowers: 90, spread: 56, flowerRadius: 0.4, flowerApart: 0.5, step: 3, tries: 40, turns: 16, turn: 0.1 } as const;
/** the blades of grass laid on the lawn in front of the bridge, which the castle's own grass does not reach; drawn only while the camera is within `seen` */
export const BLADES = { count: 420, x0: -50, x1: 22, z0: -31.5, z1: PLATFORM_NORTH, seen: 60, wide: 36 } as const;

/* ---------- the benches and the lanterns of the path ---------- */

/** where on the path (0 at the village, 1 at the bridge) a bench stands, and on which side of it (-1 west or north, 1 east or south) */
export const BENCHES: readonly { at: number; side: -1 | 1 }[] = [{ at: 0.15, side: -1 }, { at: 0.34, side: -1 }];
/** a bench: the seat's length along the path, its depth, its height, the leg and the back; the seat is sat on at this height, looking at the path */
export const BENCH = { length: 1.8, depth: 0.6, seat: 0.45, thick: 0.1, leg: 0.16, back: 0.45, away: 0.5 } as const;
/** the lanterns along the path: the length of path between two, how far from its middle one stands, the post and the bulb; the first at `first` of the path's length */
export const LANTERN = { every: 5, first: 0.1, off: 2.1, post: [0.2, 1.5, 0.2] as Vec3, bulb: 0.45, halo: 0.9 } as const;

/* ---------- the marks on the site ---------- */

/** the walls of the castle (wall.front, wall.back, wall.west, wall.east in build-walls.ts): the part that builds them, the cells from x to x and from z to z; the front wall has the gate's doorway */
export const WALLS: readonly { part: PartId; x: Vec2; z: Vec2; gate: boolean }[] = [
  { part: "wall-front", x: [-18, 18], z: [12, 13], gate: true },
  { part: "walls", x: [-18, 18], z: [-13, -12], gate: false },
  { part: "walls", x: [-19, -18], z: [-11, 11], gate: false },
  { part: "walls", x: [18, 19], z: [-11, 11], gate: false },
];
/** the towers (the corners' and the gate's): the part that builds each, its middle and its radius */
export const RINGS: readonly { part: PartId; at: Vec2; radius: number }[] = [
  { part: "towers-front", at: [-18.5, 12.5], radius: 3.5 },
  { part: "towers-front", at: [18.5, 12.5], radius: 3.5 },
  { part: "towers-back", at: [-18.5, -12.5], radius: 3.5 },
  { part: "towers-back", at: [18.5, -12.5], radius: 3.5 },
  { part: "gate-towers", at: [-5, 12.5], radius: 2.5 },
  { part: "gate-towers", at: [5, 12.5], radius: 2.5 },
];
/** the gate's doorway (the cells from -2 to 2 are open), its height, and the middle of the front wall along z */
export const GATE = { half: 2.5, height: 5, z: 12.5, post: 0.5, lintel: 0.4 } as const;
/** the low stone edge laid along the walls and round the towers: how high; it is cut on a grid of this many blocks so the towers' rounds and the walls' lines never lie one over the other */
export const KERB = { high: 0.3, grid: 0.5 } as const;
/** the pegs and the rope: the pegs stand this far outside the wall, this many blocks apart, this size; the rope hangs at `y` and is this thick; the pegs keep this far from a tower's round */
export const PEGS = { off: 0.55, every: 3, size: [0.2, 0.9, 0.2] as Vec3, rope: 0.06, y: 0.65, keep: 0.5, gate: 3.4 } as const;
/** the part of the castle that takes each mark away: the gate's posts go with the front wall, the sign with the hall */
export const SIGN_GOES: PartId = "hall-walls";
/** the sign stands in the middle of the future hall: the little stone, the post, the board and its pixels, the diamond over it */
export const SIGN = { at: [0, -6] as Vec2, base: [1.4, 0.3, 1.4] as Vec3, post: [0.6, 7, 0.6] as Vec3, board: [5.2, 3.4, 0.3] as Vec3, boardFoot: 3.4, pixel: 0.3, pixelDepth: 0.1, pixelFoot: 3.6, diamond: 1.9, diamondScale: 3 } as const;
/** the lozenge over the sign is the one over a chest (kit/chest.ts), larger so that it is seen from the village: how fast it turns, how high and how fast it bobs, how bright its glow is and how fast that breathes */
export const LOZENGE = { turn: 1.2, bob: 0.12, bobRate: 1.6, glow: 0.4, glowSwing: 0.15, glowRate: 2.2, glowSize: 1.5 } as const;
/** the lantern's bulb shines this much by day and this much more by night; the glow round it is this strong at night (the prototype's lamps: .1 and 1.1) */
export const SHINE = { day: 0.1, night: 1.1, halo: 0.28 } as const;
/** the castle drawn on the board in pixels, from the top; a letter is a colour (S stone, B roof, R flag, W window, D gate, G ground) and a dot is the board */
export const GLYPH: readonly string[] = [
  "..R....RR....R..",
  ".BBB...BB...BBB.",
  ".SSS..BBBB..SSS.",
  ".SWS..SSSS..SWS.",
  ".SSS..SWWS..SSS.",
  ".SSSSSSSSSSSSSS.",
  ".SSSSSSDDSSSSSS.",
  ".SWSSSDDDDSSWSS.",
  ".SSSSSDDDDSSSSS.",
  "GGGGGGDDDDGGGGGG",
];
/** the time a mark takes to go once the part that takes it is built, in seconds (the world's things shrink away) */
export const LEAVE_SECONDS = 0.6;
/** how high the terrace lifts the marks when the first stage is built (the terrace's top) */
export const TERRACE_TOP = 2;
/** the stage that lays the terrace, the marks are lifted onto it */
export const LIFTED_BY: PartId = "moat";
