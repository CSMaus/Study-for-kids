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
  { x0: -36.5, x1: -18.5, z0: PLATFORM_NORTH, z1: -11.5 },
];
/**
 * where the blades of grass may grow round the castle and the village (world/grass.ts; 23.12.2026: between the houses and by the way to the sandbox too): the
 * whole ground a child walks on (walk/world.ts, BOUNDS: x from -60 to 42, z from -86 to 62) and `GRASS_BEYOND` blocks past it, so from the edge of the walk the grass thins away with
 * the distance and not in a line. the village's paths, square, houses and plots of sand, and the site's river, path, bridges and benches keep it off themselves
 */
const GRASS_BEYOND = 8;
/* (the wattle fence of the world's edge, `FENCE` below, stands as far as x = -70 in the west, x = 54 in the east and z = 74 in the south: the grass grows the same eight blocks past it) */
export const GRASS_LAWN: Rect = { x0: -70.5 - GRASS_BEYOND, x1: 54.5 + GRASS_BEYOND, z0: -86.5 - GRASS_BEYOND, z1: 74.5 + GRASS_BEYOND };
/** the ground of the site as the world is told it: no tree or bush of the world stands in it, no animal walks in it, no cloud passes over it (from the village's edge to the back of the castle's margin) */
export const FOOTPRINT: Rect = { x0: -55, x1: 32, z0: -84, z1: -11 };
/** the flat site of the castle: the walls with the moat and the annexes, with the margin of eight blocks on every side */
export const SITE: Rect = { x0: -55, x1: 32, z0: -84, z1: -24 };
/** the little wood: the strip between the village and the site */
export const WOOD: Rect = { x0: -36, x1: 8, z0: -24, z1: -12 };
/**
 * the part of the wood its trees, bushes and flowers are scattered over by chance (the whole wood as it was before the old stump took its glade; the four blocks west of it were added
 * for the trees the glade cost, which are put there by looking, not by chance: so every tree that stood stands where it stood)
 */
export const WOOD_SOWN: Rect = { x0: -32, x1: 8, z0: -24, z1: -12 };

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
/**
 * the river beyond the lawn: it comes out of the foot of the western mountain (world/sky.ts, the range at x = -125) and goes out to the sea of the east, where its water ends at the
 * edge of the sea's sheet (world/far.ts, SEA.west and SEA.mouth: the one does not lie in the other), so it has no end in the grass on either side of the fence of the world's edge.
 * these stretches are drawn with the river; the walk does not know them yet (walk/world.ts)
 */
export const RIVER_BEYOND: readonly Rect[] = [
  { x0: -146.5, x1: -70.5, z0: -28.5, z1: -25.5 },
  { x0: 42.5, x1: 54, z0: -26.5, z1: -23.5 },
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
export type Kind = "tree" | "bush" | "bloom" | "bench" | "lantern" | "path" | "water" | "bridge" | "camp" | "stump" | "nook" | "view" | "mouth" | "stage";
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
  // the old stump by the river (stump.ts): its trunk stands in a glade, no trunk of a tree within two blocks of it; the flowers stay
  stump: { tree: 2, bush: 1, bloom: 0.3, bench: 1, lantern: 1.5, path: 2, water: BANK, bridge: 2 },
  // what lies round the stump: its roots, its mushrooms and molehills, the trodden way from its slit to the bank. nothing grows in them, and no lantern stands before the slit
  nook: { tree: 0.5, bush: 0.6, bloom: 0.3, bench: 0.6, lantern: 0.3 },
  // the strip of the glade from the slit to the path (STUMP_VIEW): no trunk, no bush and no bench stands in it, so nothing is between the path and the slit (a lantern is thin: it may, outside the strip of the mouth)
  view: { tree: 0.25, bush: 0.25, bench: 0.05 },
  // the strip straight before the slit, to the path (STUMP_MOUTH): no lantern and no bench stands in it, so the slit's light is seen from the path
  mouth: { lantern: 0.05, bench: 0.05 },
  // where the camera stands behind a hero that looks into the slit (STUMP_STAGE): no lantern
  stage: { lantern: 0.05 },
};
/**
 * the old stump with the glowing slit (.local/labyrinth/v2/pieces/01-stump.md): the middle of its trunk on the ground of the world, the trunk's side and height, the seed of its bark
 * and grass. the slit looks east, to the path. its light is even: by day `day` of its colour, by night the whole of it; the glow before the slit and the patch of light on the grass
 * are this strong by day and by night, and the patch is this long (to the east) and this wide. `view` is the strip of the glade from the slit to the path, three blocks wide: no
 * trunk, bush, bench or lantern stands in it, so the slit is seen from the path (the flowers and the grass stay)
 */
export const STUMP_VIEW: Rect = { x0: -16.5, x1: -9.5, z0: -20, z1: -17 };
/** the strip two blocks wide straight before the slit, to the path (the line from the slit to the point (-9; -18.5)): no lantern and no bench stands in it */
export const STUMP_MOUTH: Rect = { x0: -16.5, x1: -9, z0: -19.5, z1: -17.5 };
/** the ground before the slit where the camera stands behind a hero that looks into it: no lantern stands in it either, so none fills the picture (the corridor's whole width, four and a half blocks from the slit) */
export const STUMP_STAGE: Rect = { x0: -16.5, x1: -12, z0: -20.5, z1: -16.5 };
export const STUMP = {
  at: [-18, -18.5] as Vec2,
  side: 3,
  height: 2.5,
  seed: 11,
  shine: { day: 1, night: 1 },
  halo: { day: 0.55, night: 0.5, size: [2.6, 3.6] as Vec2 },
  // by night a wide soft light stands behind the trunk, so its shape is seen dark against it
  aura: { day: 0, night: 0.34, size: 8 },
  patch: { day: 0.6, night: 0.9, long: [3, 5] as Vec2, wide: [2, 3] as Vec2 },
  // by night the mushrooms are dark (their colour is this much of the day's) and only the spots of their caps shine
  spots: { day: 0, night: 1 },
  caps: { day: 1, night: 0.14 },
  // the board with the watering can is this much of its colours in the stump's amber light by night
  board: { night: 0.8 },
  /* ---------- what the stump does (section 4 of the piece) ---------- */
  // its light breathes between `low` and 1 in `slow` seconds, in `fast` when the hero is within `near` blocks; with less motion it is `even`
  breath: { low: 0.55, slow: 4, fast: 3, near: 6, even: 0.8, heard: 12 },
  // within `near` blocks the mushrooms turn their caps to the hero one after another, each in `turn` seconds; a mushroom stepped on springs down a quarter of its height and back in `spring`
  mushrooms: { near: 6, turn: 0.4, spring: 0.3, press: 0.25, reach: 0.25 },
  // within `near` blocks of the slit, on its side, the rootlets part one after another (`each` seconds apart, each in `part`) in `open` seconds and the light grows to `bright`;
  // farther than `far` from the stump they close in `close` seconds. the hero stands in the mouth when it is within `mouth` blocks before the slit and half that to each side
  slit: { near: 3, far: 8, open: 1.2, close: 1.5, each: 0.14, part: 0.64, bright: 1.2, mouth: 1.3, sparkle: 0.9 },
  // a push of the body against the trunk: crumbs of bark fall for `fall` seconds and the light flinches by `flinch`; not again for `again` seconds
  // (each crumb is `size` blocks, flies an arc `arc` blocks out from the trunk and lies `lie` seconds where it fell)
  knock: { touch: 0.36, crumbs: 9, size: [0.12, 0.18] as readonly number[], arc: [0.6, 1] as readonly number[], lie: 1, fall: 0.5, flinch: 0.35, again: 1, dust: 0.1 },
  // a look into the slit: sparks fly out of it and die in `sparks` seconds; the line stays `said` seconds
  peek: { count: 6, sparks: 1.1, said: 3 },
} as const;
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
export const WOOD_TREES = { target: 16, least: 12, apart: 4.5, heights: [3, 4] as readonly number[], pinkEvery: 3, tries: 1500 } as const;
export const WOOD_BUSHES = { target: 12, apart: 2.2, reach: 1.5, tallChance: 0.35, pinkEvery: 4, tries: 1500 } as const;
export const WOOD_BLOOMS = { target: 44, apart: 1.6, tries: 800, treeReach: 1.9, bushReach: 1.4 } as const;
/** the prototype's ring of fourteen trees round the castle, a ring of ninety flowers over the ground round it, and what they keep clear of */
export const RING = { trees: 14, treeNear: 38, treeFar: 14, flat: 0.8, lift: 2, radius: 2.6, flowers: 90, spread: 56, flowerRadius: 0.4, flowerApart: 0.5, step: 3, tries: 40, turns: 16, turn: 0.1 } as const;
/** the blades of grass laid on the lawn in front of the bridge, which the castle's own grass does not reach; drawn only while the camera is within `seen` */
export const BLADES = { count: 420, x0: -50, x1: 22, z0: -31.5, z1: PLATFORM_NORTH, seen: 60, wide: 36 } as const;

/* ---------- the fence of the world's edge ---------- */

/**
 * the wattle fence that stands where the world a child walks in ends (the owner, 27.12.2026: an unseen wall stops the player; a fence two blocks high, farther out than the edge is).
 * `corners` is its line, a closed round of the world's ground: each corner is [x, z, the radius it is rounded by]. it goes from the south-west corner east along the south, north along
 * the east, and round the feet of the mountains in the north (world/sky.ts; a foot is the lowest step of a range): there it stands three or four blocks of grass before the foot, so the
 * slope is seen behind it, and nowhere inside a mountain. the edge of the walk as it was (walk/world.ts, BOUNDS: x -60..42, z -86..62) lay inside two feet in the north.
 * the line sways `sway` blocks to either side of the straight (two slow waves, `waves` blocks long). a post stands every `post.every` blocks or so; between two posts stakes stand
 * `stake.every` apart, every second of them a body and the others painted on the woven sheet between (fencePaint.ts). where the line crosses the river (RIVER, RIVER_BEYOND) a low
 * arch of stone stands over the water with roots hanging in it.
 */
export const FENCE = {
  seed: 23,
  corners: [
    [-70, 74, 7],
    [54, 74, 7],
    [54, -66.8, 5],
    [18.6, -66.8, 2],
    [18.6, -80.7, 2],
    [-45.4, -80.7, 2],
    [-45.4, -72, 2],
    [-59.4, -72, 2],
    [-59.4, -51.6, 2],
    [-70, -51.6, 3],
  ] as readonly Vec3[],
  sway: 0.55,
  waves: [37, 13] as Vec2,
  /** the woven sheet is this high; a stake is `wide` thick and `high` tall (from, to), leans as much as `lean` (radians), its top cut aslant by `cut` of a block */
  high: 2,
  stake: { every: 0.5, wide: [0.18, 0.25] as Vec2, high: [1.9, 2.2] as Vec2, lean: 0.05, cut: 0.12 },
  /** a post: a taller stake with a little cap; on every second a jar with a firefly hangs, on every fifth a bird's house */
  post: { every: 7, wide: 0.4, high: 2.8, cap: [0.58, 0.14, 0.58] as Vec3, jarEvery: 2, houseEvery: 5 },
  jar: { size: [0.3, 0.34, 0.3] as Vec3, out: 0.5, hang: 2.1, core: 0.4, halo: 0.95 },
  house: { size: [0.42, 0.42, 0.36] as Vec3, at: 2.05, roof: [0.36, 0.07, 0.5] as Vec3, hole: 0.14 },
  /** ivy hangs on a span in every `every`; flowers stand at the foot of a span in every `flowersEvery`, `flowers` of them */
  ivy: { every: 3, long: 4, out: 0.14 },
  bloom: { every: 4, count: 2 },
  /** the arch over the river: its piers stand this far outside the water, this wide and high; the stones of its vault are this thick and their undersides this high over the ground; the roots */
  arch: { bank: 0.55, pier: [1, 1.5, 1] as Vec3, cap: [1.16, 0.3, 1.16] as Vec3, under: [0.8, 1.05, 1.2, 1.05, 0.8] as readonly number[], thick: 0.8, deep: 0.9, roots: 6, root: [0.1, 0.17] as Vec2, glow: { day: 0, night: 0.5 } },
  /**
   * the wicket gate, the one way out of the village (the new look only: behind it goes the road to the dragons): where the line is open (at `z`, `half` to either side), its two posts, the
   * beam over them, and its two leaves of pales, which open outward by themselves when the hero comes `near`, in `seconds`, and shut behind it. an open leaf is a body
   */
  wicket: { x: -70, z: 0, half: 2.2, post: [0.5, 5, 0.5] as Vec3, beam: [0.42, 0.34] as Vec2, over: 0.7, leaf: { high: 1.75, foot: 0.14, thick: 0.1, pales: 7, play: 0.05 }, near: 4.6, seconds: 0.55 },
  /** the light of a jar: this strong by day and by night */
  shine: { day: 0.07, night: 0.62 },
  /**
   * the wood of the edge: trees stand in a band before the fence (`inner`: from `near` to `far` blocks inside it, one for about every `every` blocks of the line, with ways between
   * them) and thicker behind it (`outer`), where the ground is free of a mountain's foot, of the river, of the village and of all the site has
   */
  /** the ground that was walked before the fence was put (walk/world.ts, BOUNDS, and a block round it): the village and the site have their things on it, so no tree of the edge is put there */
  walked: { x0: -61, x1: 43, z0: -87, z1: 63 },
  wood: { seed: 41, inner: { near: 2.5, far: 9, every: 16 }, outer: { near: 2.5, far: 10.5, every: 8 }, heights: [3, 4] as readonly number[], tries: 6 },
  /** the wood along the road to the gate of the dragons: a row on either side, `row` from its middle, a tree in every `every` blocks, moved by up to `stray` */
  grove: { seed: 7, row: 6.9, every: 5, stray: 0.5, /** and the wood outside its fence, thick, so the two gates do not see one another */ behind: { near: 2.5, far: 10.5, every: 3.4, heights: [4, 5, 6] as readonly number[] }, /** tall trees that stand where the road turns, right in the line from one gate to the other */ screen: { height: 7, at: [[-91, -7], [-96, -2], [-98, -9], [-102, 1], [-104, -6]] as readonly Vec2[] } },
} as const;

/* ---------- the benches and the lanterns of the path ---------- */

/** where on the path (0 at the village, 1 at the bridge) a bench stands, and on which side of it (-1 west or north, 1 east or south) */
export const BENCHES: readonly { at: number; side: -1 | 1 }[] = [{ at: 0.15, side: -1 }, { at: 0.34, side: -1 }];
/** a bench: the seat's length along the path, its depth, its height, the leg and the back; the seat is sat on at this height, looking at the path */
export const BENCH = { length: 1.8, depth: 0.6, seat: 0.45, thick: 0.1, leg: 0.16, back: 0.45, away: 0.5 } as const;
/** the lanterns along the path: the length of path between two, how far from its middle one stands, the post and the bulb; the first at `first` of the path's length */
export const LANTERN = { every: 5, first: 0.1, off: 2.1, post: [0.2, 1.5, 0.2] as Vec3, bulb: 0.45, halo: 0.9, /** the soft spot of light of the new look: how wide, and how high over the ground the light of the model is */ spot: { size: 2.6, high: 1.72 } } as const;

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
