import { between, makeRng } from "@/world/rng";
import { mountains } from "@/world/sky";
import { blocked as castleBlocked } from "../castle/court";
import { DRAGON_PERCH } from "../castle/data";
import { CASTLE_AT } from "../place";
import { CAMP_GROUND, BENCH, BENCHES, BLADES, CROWN, GAPS, LANTERN, LAWN, REACH, RING, RIVER, SEEDS, STUMP_MOUTH, STUMP_STAGE, STUMP_VIEW, TREES_APART, WOOD, WOOD_BLOOMS, WOOD_SOWN, WOOD_BUSHES, WOOD_TREES, WORLD_SEED, type Kind, type Vec2, type Vec3 } from "./data";
import { bridgesOf, type Bridge } from "./river";
import { stumpOf } from "./stump";
import { gapBetween, pathAt, pathCells, pathLength, type Box, type Cell } from "./route";

/**
 * what stands on the ground of the site besides the castle: the benches and lanterns of the path, the trees, bushes and flowers of the little wood, the prototype's ring of
 * fourteen trees and ninety flowers round the castle, and the blades of grass in front of the bridge. the free place is looked for before each thing is put (the lesson of the
 * prototype's `blocked` and `occ`): nothing is put where the path, the castle with its moat and annexes, a mountain or another thing is, and each kind keeps the gap
 * data.ts names. the same seed gives the same ground; a test makes a thousand of them. nothing here draws.
 */

export type Thing = { kind: Kind; box: Box };
export type Tree = { at: Vec2; height: number; pink: boolean; ring: boolean };
export type Bush = { at: Vec2; tall: boolean; pink: boolean };
export type Bloom = { at: Vec2; head: 0 | 1 | 2; ring: boolean };
/** a box of a bench: its middle on the ground, its foot above the ground, its size */
export type BenchPiece = { name: string; mat: "plank" | "log"; at: Vec3; size: Vec3 };
export type Bench = { box: Box; pieces: BenchPiece[]; seat: { at: Vec3; facing: Vec2 } };
export type Lantern = { at: Vec2 };
export type Blade = { at: Vec3; height: number; lean: Vec3; shade: number };
/** `cells` are the tiles of the path that are laid: where a bridge carries the path, its deck is the way and no tile lies under it */
export type SitePlan = { cells: Cell[]; trees: Tree[]; bushes: Bush[]; blooms: Bloom[]; benches: Bench[]; lanterns: Lantern[]; blades: Blade[]; bridges: Bridge[]; things: Thing[] };

const GRID = 4;
const NEAR = 3;

/** the gap two kinds keep apart */
export const gapOf = (a: Kind, b: Kind): number => GAPS[a][b] ?? GAPS[b][a] ?? 0;

export const boxAt = (at: Vec2, reach: number): Box => ({ x0: at[0] - reach, x1: at[0] + reach, z0: at[1] - reach, z1: at[1] + reach });

/** whether the trunks of two trees (boxes round their middles) stand so far apart along x or z that their crowns share no block */
export const crownsApart = (a: Box, b: Box): boolean => Math.abs((a.x0 + a.x1) / 2 - (b.x0 + b.x1) / 2) >= TREES_APART || Math.abs((a.z0 + a.z1) / 2 - (b.z0 + b.z1) / 2) >= TREES_APART;

/** the meadow where the dragon alights in front of the castle (11-EXTERIOR.md, the nest): a round of this radius in the world, nothing of the site stands in it */
const MEADOW = { at: [CASTLE_AT.x + DRAGON_PERCH.meadow[0], CASTLE_AT.z + DRAGON_PERCH.meadow[2]] as Vec2, radius: 8 } as const;
/** whether a box is in the meadow: its nearest point to the middle is within the radius */
export const onMeadow = (box: Box): boolean => {
  const x = Math.min(box.x1, Math.max(box.x0, MEADOW.at[0]));
  const z = Math.min(box.z1, Math.max(box.z0, MEADOW.at[1]));
  return Math.hypot(x - MEADOW.at[0], z - MEADOW.at[1]) < MEADOW.radius;
};

/** the things that stand, kept by the cell of a grid they are in, so a place is looked at against the few that are near it */
class Ground {
  readonly things: Thing[] = [];
  private readonly grid = new Map<string, Thing[]>();

  private cells(box: Box, pad: number): string[] {
    const out: string[] = [];
    for (let x = Math.floor((box.x0 - pad) / GRID); x <= Math.floor((box.x1 + pad) / GRID); x++) for (let z = Math.floor((box.z0 - pad) / GRID); z <= Math.floor((box.z1 + pad) / GRID); z++) out.push(`${x},${z}`);
    return out;
  }

  add(kind: Kind, box: Box): void {
    const thing = { kind, box };
    this.things.push(thing);
    for (const key of this.cells(box, 0)) this.grid.set(key, [...(this.grid.get(key) ?? []), thing]);
  }

  /** whether a place keeps the gaps of its kind from everything that stands, and keeps off the meadow where the dragon alights (`reach` is the box that must keep off it: a tree's crown) */
  free(kind: Kind, box: Box, reach: Box = box): boolean {
    if (kind !== "path" && onMeadow(reach)) return false;
    for (const key of this.cells(box, NEAR)) {
      for (const t of this.grid.get(key) ?? []) {
        if (gapBetween(box, t.box) < gapOf(kind, t.kind)) return false;
        if (kind === "tree" && t.kind === "tree" && !crownsApart(box, t.box)) return false;
      }
    }
    return true;
  }

  /** whether a place is at least `gap` from everything that stands, of whatever kind */
  clear(box: Box, gap: number): boolean {
    for (const key of this.cells(box, NEAR)) for (const t of this.grid.get(key) ?? []) if (gapBetween(box, t.box) < gap) return false;
    return true;
  }
}

/** the steps of the world's mountains, as the ground each covers; the site keeps off them */
const SLABS: readonly Box[] = mountains(WORLD_SEED).map((s) => ({ x0: s.x - s.w / 2, x1: s.x + s.w / 2, z0: s.z - s.d / 2, z1: s.z + s.d / 2 }));
const MOUNTAIN_GAP = 0.5;
const onMountain = (box: Box): boolean => SLABS.some((s) => gapBetween(box, s) < MOUNTAIN_GAP);

const inside = (box: Box, r: Box): boolean => box.x0 >= r.x0 && box.x1 <= r.x1 && box.z0 >= r.z0 && box.z1 <= r.z1;
/** whether a box lies on the lawn the site lays, or on the platform of the village */
const onGrass = (box: Box): boolean => LAWN.some((r) => inside(box, r)) || inside(box, { x0: -18.5, x1: 17.5, z0: -18.5, z1: 17.5 });
const inWood = (box: Box): boolean => inside(box, WOOD);

/** whether the castle with its moat, its annexes and the approach of its bridge is at a point of the world (the prototype's `blocked`), seen from the castle's own blocks */
export const castleAt = (x: number, z: number, r: number): boolean => castleBlocked(x - CASTLE_AT.x, z - CASTLE_AT.z, r);

/** a bench by the path at a fraction of its length: set off to the side far enough that it keeps its gap from the tiles, its seat toward the path, its back away from it */
function benchAt(fraction: number, side: -1 | 1, ground: Ground): Bench | null {
  const { at, along } = pathAt(fraction);
  // the bench lies along the way the path goes there (north or west); where the path goes aslant and that side has no place (the river, the meadow), it is tried the other way
  const first = Math.abs(along[1]) >= Math.abs(along[0]);
  return benchAlong(at, first, side, ground) ?? benchAlong(at, !first, side, ground);
}

function benchAlong(at: Vec2, alongZ: boolean, side: -1 | 1, ground: Ground): Bench | null {
  const facing: Vec2 = alongZ ? [-side, 0] : [0, -side];
  const [long, short] = [BENCH.length, BENCH.depth];
  for (let off = 1.5; off < 6; off += 0.25) {
    const centre: Vec2 = alongZ ? [Math.round((at[0] + side * off) * 4) / 4, at[1]] : [at[0], Math.round((at[1] + side * off) * 4) / 4];
    const half: Vec2 = alongZ ? [short / 2, long / 2] : [long / 2, short / 2];
    const box: Box = { x0: centre[0] - half[0], x1: centre[0] + half[0], z0: centre[1] - half[1], z1: centre[1] + half[1] };
    if (!ground.free("bench", box) || !onGrass(box)) continue;
    // the frame of the bench: u runs along its length, v runs the way the seat looks
    const put = (name: string, mat: "plank" | "log", u: number, v: number, du: number, dv: number, foot: number, high: number): BenchPiece => {
      const swap = Math.abs(facing[0]) === 1;
      const x = centre[0] + (swap ? v * facing[0] : u);
      const z = centre[1] + (swap ? u : v * facing[1]);
      return { name, mat, at: [x, foot, z], size: swap ? [dv, high, du] : [du, high, dv] };
    };
    const base = BENCH.seat - BENCH.thick;
    const pieces: BenchPiece[] = [
      put("seat", "plank", 0, 0, long, short, base, BENCH.thick),
      put("leg.a", "log", -(long / 2 - BENCH.leg / 2 - 0.1), 0, BENCH.leg, short - 0.1, 0, base),
      put("leg.b", "log", long / 2 - BENCH.leg / 2 - 0.1, 0, BENCH.leg, short - 0.1, 0, base),
      put("back", "plank", 0, -(short / 2 - 0.04), long, 0.08, BENCH.seat, BENCH.back),
    ];
    return { box, pieces, seat: { at: [centre[0], BENCH.seat, centre[1]], facing } };
  }
  return null;
}

/** the lanterns along the path, one each `LANTERN.every` blocks, on one side and then the other, keeping their gaps from the tiles and the benches */
function lanternsOf(ground: Ground): Lantern[] {
  const length = pathLength();
  const out: Lantern[] = [];
  let side: -1 | 1 = 1;
  for (let along = LANTERN.first * length; along < length * 0.96; along += LANTERN.every) {
    let put = false;
    // the side that is its turn first, and the other if that has no place there
    for (const s of [side, side === 1 ? -1 : 1] as const) {
      // (as far as seven blocks on along the path: the ground before the old stump's slit is kept free of lanterns, and the one whose turn falls there stands past it)
      for (let shift = 0; shift < 7 && !put; shift += 0.5) {
        const p = pathAt(Math.min(1, (along + shift) / length));
        // set off from the middle of the path as far as it takes to keep the gap from its tiles, which follow the cells
        for (let off = LANTERN.off; off < LANTERN.off + 2 && !put; off += 0.25) {
          const spot: Vec2 = [Math.round((p.at[0] + p.normal[0] * s * off) * 4) / 4, Math.round((p.at[1] + p.normal[1] * s * off) * 4) / 4];
          const box = boxAt(spot, REACH.lantern);
          if (!ground.free("lantern", box) || !onGrass(box)) continue;
          ground.add("lantern", box);
          out.push({ at: spot });
          put = true;
        }
      }
    }
    side = side === 1 ? -1 : 1;
  }
  return out;
}

/** the little wood: trees of the world's two heights, every third pink, then bushes, then flowers; each put where the ground is free */
function woodOf(ground: Ground, rng: () => number): { trees: Tree[]; bushes: Bush[]; blooms: Bloom[] } {
  const trees: Tree[] = [];
  const bushes: Bush[] = [];
  const blooms: Bloom[] = [];
  for (let n = 0; n < WOOD_TREES.tries && trees.length < WOOD_TREES.target; n++) {
    const at: Vec2 = [Math.round(between(rng, WOOD_SOWN.x0 + CROWN, WOOD_SOWN.x1 - CROWN)), Math.round(between(rng, WOOD_SOWN.z0 + CROWN, WOOD_SOWN.z1 - CROWN))];
    const box = boxAt(at, REACH.tree);
    const crown = boxAt(at, CROWN);
    const height = WOOD_TREES.heights[Math.floor(rng() * WOOD_TREES.heights.length)];
    if (!inWood(crown) || !ground.free("tree", box, crown)) continue;
    ground.add("tree", box);
    trees.push({ at, height, pink: trees.length % WOOD_TREES.pinkEvery === WOOD_TREES.pinkEvery - 1, ring: false });
  }
  for (let n = 0; n < WOOD_BUSHES.tries && bushes.length < WOOD_BUSHES.target; n++) {
    const at: Vec2 = [Math.round(between(rng, WOOD_SOWN.x0 + 1, WOOD_SOWN.x1 - 1)), Math.round(between(rng, WOOD_SOWN.z0 + 1, WOOD_SOWN.z1 - 1))];
    const box = boxAt(at, REACH.bush);
    const tall = rng() < WOOD_BUSHES.tallChance;
    if (!inWood(box) || !ground.free("bush", box) || trees.some((t) => Math.hypot(t.at[0] - at[0], t.at[1] - at[1]) < WOOD_BUSHES.reach)) continue;
    ground.add("bush", box);
    bushes.push({ at, tall, pink: bushes.length % WOOD_BUSHES.pinkEvery === WOOD_BUSHES.pinkEvery - 2 });
  }
  for (let n = 0; n < WOOD_BLOOMS.tries && blooms.length < WOOD_BLOOMS.target; n++) {
    const at: Vec2 = [between(rng, WOOD_SOWN.x0 + 0.5, WOOD_SOWN.x1 - 0.5), between(rng, WOOD_SOWN.z0 + 0.5, WOOD_SOWN.z1 - 0.5)];
    const box = boxAt(at, REACH.bloom);
    if (!inWood(box) || !ground.free("bloom", box)) continue;
    ground.add("bloom", box);
    blooms.push({ at, head: (blooms.length % 3) as 0 | 1 | 2, ring: false });
  }
  // the glade of the old stump took the places of some trees, and the chance above finds no other in the wood as it was (it is full by the gaps of a tree): the trees the wood lacks of
  // its least are put in its western strip (data.ts, WOOD and WOOD_SOWN), by looking over its whole places from the west, on the lawn, keeping every gap of a tree. they are put last and
  // no number is drawn for them, so all that was scattered above is where it was
  for (let x = Math.ceil(WOOD.x0 + CROWN); x <= WOOD_SOWN.x0 && trees.length < WOOD_TREES.least; x++) {
    for (let z = Math.ceil(WOOD.z0 + CROWN); z <= WOOD.z1 - CROWN && trees.length < WOOD_TREES.least; z++) {
      const at: Vec2 = [x, z];
      const box = boxAt(at, REACH.tree);
      const crown = boxAt(at, CROWN);
      if (!inWood(crown) || !onGrass(box) || onMountain(crown) || !ground.free("tree", box, crown)) continue;
      ground.add("tree", box);
      trees.push({ at, height: WOOD_TREES.heights[trees.length % WOOD_TREES.heights.length], pink: trees.length % WOOD_TREES.pinkEvery === WOOD_TREES.pinkEvery - 1, ring: false });
    }
  }
  return { trees, bushes, blooms };
}

/**
 * the prototype's fourteen trees on a ring round the castle, and ninety flowers over the ground round it. a tree is moved outward as the prototype moved it while the castle is in the way, and is not put at all
 * if it still has no place (in the little wood, off the lawn, on a mountain, in the path's gap): the wood has its own trees, and the village its own.
 */
function ringOf(ground: Ground, rng: () => number): { trees: Tree[]; blooms: Bloom[] } {
  const trees: Tree[] = [];
  const blooms: Bloom[] = [];
  for (let i = 0; i < RING.trees; i++) {
    const start = (i / RING.trees) * Math.PI * 2;
    const reach = RING.treeNear + rng() * RING.treeFar;
    const height = WOOD_TREES.heights[Math.floor(rng() * WOOD_TREES.heights.length)];
    // the prototype moves a tree outward while the castle is in the way; here a tree that has no place on its ray (a mountain, the edge of the lawn) is turned a little round the castle and tried again
    let placed = false;
    for (let k = 0; k < RING.turns && !placed; k++) {
      const a = start + (k % 2 === 0 ? 1 : -1) * Math.ceil(k / 2) * RING.turn;
      for (let n = 0, d = reach; n < RING.tries && !placed; n++, d += RING.step) {
        const local: Vec2 = [Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d * RING.flat) + RING.lift];
        const at: Vec2 = [CASTLE_AT.x + local[0], CASTLE_AT.z + local[1]];
        const box = boxAt(at, REACH.tree);
        const crown = boxAt(at, CROWN);
        if (castleAt(at[0], at[1], RING.radius) || crown.z1 > WOOD.z0) continue;
        if (!onGrass(crown) || onMountain(crown) || !ground.free("tree", box, crown)) continue;
        ground.add("tree", box);
        trees.push({ at, height, pink: i % WOOD_TREES.pinkEvery === 1, ring: true });
        placed = true;
      }
    }
  }
  for (let n = 0; n < RING.flowers * 4 && blooms.length < RING.flowers; n++) {
    const local: Vec2 = [(rng() * 2 - 1) * RING.spread, (rng() * 2 - 1) * RING.spread];
    const at: Vec2 = [CASTLE_AT.x + local[0], CASTLE_AT.z + local[1]];
    const box = boxAt(at, REACH.bloom);
    if (castleAt(at[0], at[1], RING.flowerRadius) || box.z1 > WOOD.z0 || !onGrass(box) || onMountain(box)) continue;
    if (!ground.free("bloom", box)) continue;
    ground.add("bloom", box);
    blooms.push({ at, head: (blooms.length % 3) as 0 | 1 | 2, ring: true });
  }
  return { trees, blooms };
}

/** the blades of grass on the lawn in front of the bridge: not on a tile, not under a thing; each leans a little and has its own shade (the prototype's) */
function bladesOf(ground: Ground, rng: () => number): Blade[] {
  const out: Blade[] = [];
  for (let n = 0; n < BLADES.count * 20 && out.length < BLADES.count; n++) {
    const x = BLADES.x0 + rng() * (BLADES.x1 - BLADES.x0);
    const z = BLADES.z0 + rng() * (BLADES.z1 - BLADES.z0);
    if (!ground.clear({ x0: x - 0.1, x1: x + 0.1, z0: z - 0.1, z1: z + 0.1 }, 0.05)) continue;
    const height = 0.22 + rng() * 0.5;
    out.push({ at: [x, 0, z], height, lean: [(rng() - 0.5) * 0.5, rng() * 3.14, (rng() - 0.5) * 0.5], shade: rng() });
  }
  return out;
}

/** the plan of the game's own seed once it was counted (an object kept, so that the file keeps no variable of its own) */
const kept: { plan: SitePlan | null } = { plan: null };
/**
 * the whole ground of the site for a seed: the path's tiles first, then the benches and lanterns, then the wood, then the ring round the castle, then the grass. the game's own is counted
 * once: the menu, the ground of the walk and the picture of the walk each ask for it (30.12.2026). nobody writes to it
 */
export function sitePlan(seed: number = SEEDS.wood): SitePlan {
  return seed === SEEDS.wood ? (kept.plan ??= scatter(seed)) : scatter(seed);
}
function scatter(seed: number): SitePlan {
  const ground = new Ground();
  // the river and its bridges are on the ground before anything is put: every kind keeps its gap from the water (its bank) and from a bridge
  const bridges = bridgesOf();
  for (const r of RIVER) ground.add("water", r);
  for (const b of bridges) ground.add("bridge", b.deck);
  ground.add("camp", CAMP_GROUND);
  const path = pathCells();
  for (const [x, z] of path) ground.add("path", { x0: x - 0.5, x1: x + 0.5, z0: z - 0.5, z1: z + 0.5 });
  // the old stump stands by the river before anything is scattered: the wood keeps a glade round its trunk, and nothing grows in its roots or on the trodden way from its slit
  const stump = stumpOf();
  ground.add("stump", stump.trunk);
  for (const box of stump.nook) ground.add("nook", box);
  ground.add("view", STUMP_VIEW);
  ground.add("mouth", STUMP_MOUTH);
  ground.add("stage", STUMP_STAGE);
  const cells = path.filter(([x, z]) => !bridges.some((b) => x > b.deck.x0 && x < b.deck.x1 && z > b.deck.z0 && z < b.deck.z1));
  const benches: Bench[] = [];
  for (const b of BENCHES) {
    // a bench whose place is taken (the strip before the old stump's slit is kept free) moves along the path, a little at a time, toward the village first: it does not go
    let bench: Bench | null = null;
    for (let step = 0; step <= 12 && !bench; step++) for (const way of step === 0 ? [0] : [-1, 1]) bench = bench ?? benchAt(Math.max(0, Math.min(1, b.at + way * step * 0.01)), b.side, ground);
    if (!bench) continue;
    ground.add("bench", bench.box);
    benches.push(bench);
  }
  const lanterns = lanternsOf(ground);
  const wood = woodOf(ground, makeRng(seed));
  const ring = ringOf(ground, makeRng(seed + SEEDS.ring));
  const blades = bladesOf(ground, makeRng(seed + SEEDS.ring + SEEDS.wood));
  return { cells, trees: [...wood.trees, ...ring.trees], bushes: wood.bushes, blooms: [...wood.blooms, ...ring.blooms], benches, lanterns, blades, bridges, things: ground.things };
}
