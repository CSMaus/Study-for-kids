import { touchesRects } from "@/world/guest";
import { PLATFORM_HALF, plantFootprints, plants, treeBlocks, visiblePlants } from "@/world/layout";
import { boxesOf } from "@/world/solids";
import { GROUND_TOP, describe, yardOf, type Picture } from "@/world/vocabulary";
import { YARD_MARGIN } from "@/world/wander";
import { BURROW_WAY, CAVE_WAY } from "../burrow/ids";
import { MINE_STANDS } from "../outer/dragons/mine";
import { towerStrips } from "@/look/masonry";
import { lookMode } from "@/look/mode";
import { castleOf } from "../outer/castle/assemble";
import { ofTower } from "../outer/castle/plan";
import { TY, type PartId } from "../outer/castle/data";
import { BANK, BENCH, CAMP_GROUND, FOOTPRINT, LANTERN, RIVER, RIVER_BEYOND, WORLD_SEED } from "../outer/site/data";
import { RIDGE, SEA, inSea, ridgeOf } from "@/world/far";
import { DRAGONS, ROADSIDES,dragonBodies, dragonsHere } from "../outer/dragons/plan";
import { fenceLine, fenceOf, inWicket, insideLine, onShore, wicketBodies, woodLine } from "../outer/site/fence";
import { riverGround } from "../outer/site/river";
import { lifted, standing } from "../outer/site/marks";
import { sitePlan } from "../outer/site/scatter";
import { stumpOf } from "../outer/site/stump";
import { CASTLE_AT, WATER_DEPTH, WATER_DROP } from "../outer/place";
import { cellsSteps, drain, takenNear, CELL, type Cells, type Steps } from "../kit/reach";
import type { CastleState, Seat, Solid } from "../types";
import { roomOpen } from "./access";
import { BASKET, pilesOf } from "./food";
import { placeGates, type Gate } from "./gates";
import { cellOfNode, centreX, centreZ, reachSteps, settle, surfaceOfNode, type Stand } from "./grid";
import { closeLowSteps, heightsSteps, outOfDoorways, type DoorSpot, type Ground, type Place, type Zone } from "./place";
import { RADIUS, SWIM_SINK } from "./tuning";

/**
 * the walking place of the world outside (40-WALK.md, sections 3 and 4): the village, the little wood with the path, the site, and the castle's court, as one grid. what is on it is what the
 * world and the castle made: the items of the village's picture, the trees and bushes of the world that stand where the site leaves them, the trees, bushes, benches, lanterns and marks of
 * the site, and the blocks of the castle for the parts that are built. a block that is a floor (the terrace, the bridge, the platforms) is climbed, a low block on a floor is a step, any
 * other solid block stops the walker, and the water of the moat and of the river is gone into from the bank and jumped out of (`openWater`): the river is crossed dry by its bridges, whose decks are floors. the castle's bridge is a block higher than the ground and a block lower than the terrace, and the castle
 * draws a step of half a block at each end of it, so the way from the path to the terrace has no rise of more than a step.
 */

/** the ground the child may walk on: the south edge of the village's wood to the back of the castle's site, and the width of the site with the annexes and of the village with its wood */
export const BOUNDS: Zone = { x0: -60, x1: 42, z0: -86, z1: 62 };

/**
 * where the walk ends: at the wattle fence of the world's edge, which is seen (outer/site/fence.ts), and nowhere before it (the owner, 27.12.2026: no unseen wall). the ground walked is
 * all that is inside the line of the fence, less `FENCE_CLEAR` round the line (the wattle and the half of the hero that would stand in it). it is drawn once into a grid of the walk's
 * own cells: each row is filled between the crossings of the line, then the cells round each point of the line are taken out
 */
const FENCE_CLEAR = 0.5;
const EDGE_MARGIN = 1;
type Walked = { x0: number; z0: number; w: number; h: number; inside: Uint8Array };
function walkedOf(): Walked {
  // the edge of the walk: the fence where it stands, and along the shore of the sea, where the fence is left out, the ridge of rock that closes the lagoon (world/far.ts, RIDGE): the
  // hero is stopped there by the rocks, which are bodies, and the line runs through the middle of them. the fence goes north along the east side, so the ridge is taken from its
  // south end to its north one
  const whole = fenceLine();
  const after = whole.findIndex((p, i) => !onShore(p) && onShore(whole[(i + whole.length - 1) % whole.length]));
  const wattle = after < 0 ? whole : whole.map((_, k) => whole[(after + k) % whole.length]).filter((p) => !onShore(p));
  const village: (readonly [number, number])[] = after < 0 ? whole : [...wattle, ...[...RIDGE.line].reverse()];
  // behind the wicket gate of the village lies the ground of the road to the dragons with their mountain, inside a line of its own, which begins inside the village
  const wood = woodLine();
  const lines = wood ? [village, wood] : [village];
  const fences = [...wattle.filter((p) => !inWicket(p)), ...(wood ?? []).filter((p) => !insideLine(whole, p[0], p[1]))];
  const xs = lines.flat().map((p) => p[0]);
  const zs = lines.flat().map((p) => p[1]);
  const [x0, z0] = [Math.min(...xs) - EDGE_MARGIN, Math.min(...zs) - EDGE_MARGIN];
  const [w, h] = [Math.ceil((Math.max(...xs) + EDGE_MARGIN - x0) / CELL), Math.ceil((Math.max(...zs) + EDGE_MARGIN - z0) / CELL)];
  const inside = new Uint8Array(w * h);
  for (const line of lines) for (let j = 0; j < h; j++) {
    const z = z0 + (j + 1 / 2) * CELL;
    const cuts: number[] = [];
    for (let i = 0, k = line.length - 1; i < line.length; k = i++) {
      const [a, b] = [line[i], line[k]];
      if (a[1] > z !== b[1] > z) cuts.push(a[0] + ((z - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    cuts.sort((a, b) => a - b);
    for (let c = 0; c + 1 < cuts.length; c += 2) {
      const i0 = Math.max(0, Math.ceil((cuts[c] - x0) / CELL - 1 / 2));
      const i1 = Math.min(w - 1, Math.floor((cuts[c + 1] - x0) / CELL - 1 / 2));
      for (let i = i0; i <= i1; i++) inside[j * w + i] = 1;
    }
  }
  const span = Math.ceil(FENCE_CLEAR / CELL);
  for (const [px, pz] of fences) {
    const [pi, pj] = [Math.floor((px - x0) / CELL), Math.floor((pz - z0) / CELL)];
    for (let i = Math.max(0, pi - span); i <= Math.min(w - 1, pi + span); i++) {
      for (let j = Math.max(0, pj - span); j <= Math.min(h - 1, pj + span); j++) {
        if (Math.hypot(x0 + (i + 1 / 2) * CELL - px, z0 + (j + 1 / 2) * CELL - pz) < FENCE_CLEAR) inside[j * w + i] = 0;
      }
    }
  }
  return { x0, z0, w, h, inside };
}
/** (the line of the fence is the same for ever: its ground is drawn once, when the walk is loaded) */
const WALKED: Walked = walkedOf();
const walked = (): Walked => WALKED;
/** whether a point is on the ground that is walked: inside the fence */
export function insideFence(x: number, z: number): boolean {
  const g = walked();
  const [i, j] = [Math.floor((x - g.x0) / CELL), Math.floor((z - g.z0) / CELL)];
  return i >= 0 && j >= 0 && i < g.w && j < g.h && g.inside[j * g.w + i] === 1;
}

/** the point of the village the child begins at when the walk is entered, and the point of the court one comes out at when one leaves the vestibule (the castle's blocks) */
const VILLAGE_FROM = { x: -2, z: -9 } as const;
const COURT_FROM = { x: 0, z: 6.6 } as const;
/** how far from these a free place is looked for, how far from the court's point a clear place may be, and how much clear ground a place where one comes in has round it */
const SETTLE_REACH = 8;
/** how far before the slit of the old stump one stands when one comes up out of the burrow: a step out of its mouth, so the camera has room behind the hero and the slit is seen open behind it */
const BURROW_OUT = 2.6;
const COURT_REACH = 6;
const SPAWN_CLEAR = 0.6;

/** the least a block must rise above the floor it stands on to be a thing and not a mark, and the most it may rise to be climbed */
const STEP_BLOCK = 0.5;
const HALF_BLOCK = 0.5;
const FLOOR_TOP = TY;
const NEAR_FLOOR = 0.01;

/**
 * the doors the world has, in the castle's blocks: where they are and what the walker does to go through (the zone it must be in). there is one: the vestibule's. the greenhouse and the star
 * tower are entered from the throne hall (20-ROOMS.md, section 3) and have no way in from the court, so their outside doors are not entrances. the hero does not go in by walking into the
 * doorway: standing in it, it is told what the key of action does, and goes in with the key (the owner's word of 22.12.2026)
 */
const DOORS: readonly { id: string; to: "vestibule"; zone: Zone; floor: number }[] = [{ id: "entry", to: "vestibule", zone: { x0: -1.15, x1: 1.15, z0: 4, z1: 5.4 }, floor: TY }];

export type WorldInput = {
  /** the village as the page draws it */
  picture: Picture;
  /** the progress of the castle: which parts stand (and so which doors there are) */
  state: CastleState;
  /** the doors of the houses of the village (gates.ts), which the picture leaves out: shut but those named in `open` */
  gates?: readonly Gate[];
  open?: ReadonlySet<string>;
  /** the seats of the village (the benches of its square), besides the benches of the path */
  seats?: readonly Seat[];
};

const NONE_OPEN: ReadonlySet<string> = new Set();

const world = (x: number, z: number): readonly [number, number] => [CASTLE_AT.x + x, CASTLE_AT.z + z];
const moved = (z: Zone): Zone => ({ x0: CASTLE_AT.x + z.x0, x1: CASTLE_AT.x + z.x1, z0: CASTLE_AT.z + z.z0, z1: CASTLE_AT.z + z.z1 });

const solid = (min: readonly [number, number, number], max: readonly [number, number, number], part: string, step = false): Solid => ({
  body: step ? { shape: "box", min, max, step: true } : { shape: "box", min, max },
  layer: "always",
  part,
});

/** a box by its middle and size, from the ground (y is the height of its foot) */
const boxAt = (x: number, y: number, z: number, sx: number, sy: number, sz: number, part: string, step = false): Solid => solid([x - sx / 2, y, z - sz / 2], [x + sx / 2, y + sy, z + sz / 2], part, step);

/** the solids of the village: the items its picture names, the plants of the world that stand clear of the site, all in the blocks of the world, the ground at 0 */
function villageSolids(picture: Picture): Solid[] {
  const out: Solid[] = [];
  for (const item of describe(picture).items) {
    // the water of a fountain is waded through, as in a game of blocks: it is no solid (its rim is)
    if ("material" in item && item.material === "water") continue;
    // the small animals of the houses are no solids: the hero walks through a cat or a rabbit and does not push it (the owner's word of 22.12.2026)
    if (item.kind === "pet") continue;
    for (const b of boxesOf(item)) out.push(solid([b.min[0], b.min[1] - GROUND_TOP, b.min[2]], [b.max[0], b.max[1] - GROUND_TOP, b.max[2]], `village.${item.kind}`));
  }
  const set = visiblePlants(plants(WORLD_SEED), yardOf(picture, YARD_MARGIN));
  const ground = [FOOTPRINT, ...riverGround(), ...(dragonsHere() ? [DRAGONS, ...ROADSIDES] : [])];
  const clear = (feet: ReturnType<typeof plantFootprints>) => !feet.some((f) => touchesRects(ground, f));
  for (const t of set.trees.filter((p) => clear(plantFootprints(p)))) {
    for (const b of treeBlocks(t)) out.push(boxAt(b.at[0], b.at[1] - 1, b.at[2], 1, 1, 1, "plant.tree"));
  }
  // the bushes are no solids: the hero walks through a bush everywhere, in the village and in the castle (the owner's word of 23.12.2026)
  return out;
}

/** the solids of the site: the trees, benches, lanterns of the little wood and of the ring round the castle, and the marks that stand on the empty site; its bushes are walked through */
function siteSolids(built: readonly PartId[]): Solid[] {
  const plan = sitePlan();
  const out: Solid[] = [];
  for (const t of plan.trees) for (const b of treeBlocks(t)) out.push(boxAt(b.at[0], b.at[1] - 1, b.at[2], 1, 1, 1, "site.tree"));
  // the trees that stand before the fence are trees as the others are: their trunks stop the hero (the owner's rule of 27.12.2026: what is seen is a body)
  const fence = fenceOf(plan.trees);
  for (const t of fence.trees.inner) for (const b of treeBlocks(t)) out.push(boxAt(b.at[0], b.at[1] - 1, b.at[2], 1, 1, 1, "site.tree.edge"));
  // the wicket gate: its two posts, and its leaves as they stand open (they open before the hero comes to them)
  for (const b of wicketBodies(fence)) out.push(solid(b.min, b.max, "site.wicket"));
  for (const bench of plan.benches) for (const p of bench.pieces) out.push(boxAt(p.at[0], p.at[1], p.at[2], p.size[0], p.size[1], p.size[2], `site.bench`));
  for (const l of plan.lanterns) out.push(boxAt(l.at[0], 0, l.at[1], LANTERN.post[0], LANTERN.post[1], LANTERN.post[2], "site.lantern"));
  // a bridge over the river: its deck is a floor a step above the ground, from bank to bank, and its rails stop the walker over the water
  for (const b of plan.bridges) {
    out.push(solid([b.deck.x0, 0, b.deck.z0], [b.deck.x1, b.top, b.deck.z1], `site.bridge.${b.name}`, true));
    for (const r of b.rails) out.push(solid([r.box.x0, r.foot, r.box.z0], [r.box.x1, r.top, r.box.z1], `site.bridge.${b.name}.rail`));
  }
  // the old stump by the river: its trunk stops the hero (the slit is not gone into, the top is over a jump), the low steps of its roots are stood on
  for (const b of stumpOf().bodies) out.push(solid(b.min, b.max, `site.stump.${b.name}`, b.step));
  // the settlement of the dragons: its terraces and stairs are floors, its rocks, nests, caves and pillars stop the walker
  for (const b of dragonBodies()) out.push(solid(b.min, b.max, `dragons.${b.name}`, b.step));
  // the baskets of food (food.ts)
  for (const p of pilesOf(built)) out.push(boxAt(p.x, p.floor, p.z, BASKET.wide, BASKET.high, BASKET.wide, `food.${p.id}`));
  const lift = lifted(built) ? TY : 0;
  for (const m of standing(built)) {
    if (!m.body) continue;
    const [x, z] = world(m.at[0], m.at[2]);
    out.push(boxAt(x, m.at[1] + lift, z, m.size[0], m.size[1], m.size[2], `mark.${m.name}`));
  }
  return out;
}

/** the part the castle's entrance is in, and the stuff of its leaf */
const ENTRY_PART = "vestibule";
const ENTRY_LEAF = "door";

/** a block of the castle, as the walk meets it: a floor, a step, a thing, or the water */
type Kind = "floor" | "step" | "thing" | "water" | "none";

function kindOf(p: { mat: string; at: readonly [number, number, number]; size: readonly [number, number, number]; body: boolean }): Kind {
  if (p.mat === "water") return "water";
  if (!p.body) return "none";
  const top = p.at[1] + p.size[1];
  // a block that ends at the terrace's top or lower, and begins at the ground or the terrace: the terrace, its edge, a platform, a plank of the bridge
  if (top <= FLOOR_TOP + NEAR_FLOOR && p.size[1] >= STEP_BLOCK - NEAR_FLOOR) return "floor";
  // a low block that stands on the ground, the terrace or the bridge: a step of a porch, a plate
  const onFloor = [0, FLOOR_TOP, 1].some((f) => Math.abs(p.at[1] - f) < NEAR_FLOOR);
  return p.size[1] <= STEP_BLOCK + NEAR_FLOOR && onFloor ? "step" : "thing";
}

/** the name the court gives each of its flowers (outer/castle/build-court.ts, `plan.as`) */
const BLOOM_NAME = "bloom.";

/** the solids of the castle for the parts that stand, in the blocks of the world, and the rectangles of the moat's water */
function castleSolids(built: readonly PartId[]): { solids: Solid[]; water: Zone[] } {
  const solids: Solid[] = [];
  const water: Zone[] = [];
  // in the new look a round tower is round, and so is its body (src/look/masonry.ts)
  const round = lookMode() === "new" ? castleOf().plan.towers.filter((t) => built.includes(t.part)) : [];
  for (const t of round)
    for (const s of towerStrips(t)) {
      const [x, z] = world(s.x, s.z);
      solids.push(boxAt(x, t.y0, z, s.sx, t.high, s.sz, `castle.${t.name}`, true));
    }
  for (const p of castleOf().plan.pieces) {
    if (!built.includes(p.part)) continue;
    if (round.some((t) => ofTower(t, p))) continue;
    // a flower of the court stops no one (the owner, 26.12.2026: the court could not be walked for the bodies of everything in it): it is walked through as the grass is
    if (p.name.startsWith(BLOOM_NAME)) continue;
    const [x, z] = world(p.at[0], p.at[2]);
    // the leaf of the vestibule's door is a body for the walk only: the castle is gone into with the key at its door, so the walker stands before the leaf and does not walk through
    // it (owner, 22.12.2026). the plan keeps it a picture, so the view of the castle frames it as before
    const kind = kindOf(p.part === ENTRY_PART && p.mat === ENTRY_LEAF ? { ...p, body: true } : p);
    if (kind === "none") continue;
    if (kind === "water") {
      water.push({ x0: x - p.size[0] / 2, x1: x + p.size[0] / 2, z0: z - p.size[2] / 2, z1: z + p.size[2] / 2 });
      continue;
    }
    solids.push(boxAt(x, p.at[1], z, p.size[0], p.size[1], p.size[2], `castle.${p.name}`, kind !== "thing"));
  }
  return { solids, water };
}

/** the top of the water of the river and of the moat, and the floor of the one who is in it: the bed where the water is shallower than the hero swims in, else the depth it swims at */
const WATER_TOP = -WATER_DROP;
const WATER_FLOOR = Math.max(-WATER_DEPTH, WATER_TOP - SWIM_SINK);

/**
 * the water that has no floor over it (no bridge, no terrace) is gone into (the owner's word of 23.12.2026): each cell whose middle is in it has the floor of the water, a block or so under
 * the bank, so the hero walks or jumps off the bank into it and jumps out of it onto the bank. a bridge stays a floor over the water, and its rails stop the hero. the answer is the cells of
 * the water.
 */
function openWater(cells: Cells, water: readonly Zone[]): Uint8Array {
  const wet = new Uint8Array(cells.w * cells.h);
  for (const r of water) {
    const i0 = Math.max(0, Math.floor((r.x0 - cells.x0) / CELL));
    const i1 = Math.min(cells.w - 1, Math.ceil((r.x1 - cells.x0) / CELL));
    const j0 = Math.max(0, Math.floor((r.z0 - cells.z0) / CELL));
    const j1 = Math.min(cells.h - 1, Math.ceil((r.z1 - cells.z0) / CELL));
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const x = cells.x0 + (i + 1 / 2) * CELL;
        const z = cells.z0 + (j + 1 / 2) * CELL;
        const n = j * cells.w + i;
        if (x <= r.x0 || x >= r.x1 || z <= r.z0 || z >= r.z1 || wet[n] === 1 || cells.floor[n] !== 0 || cells.deck[n] !== 0) continue;
        wet[n] = 1;
        cells.floor[n] = WATER_FLOOR;
      }
    }
  }
  return wet;
}

/**
 * the sea of the east (world/far.ts) is gone into as the river is (the orchestrator's word of 29.12.2026): from the beach its bed goes down a quarter of a block every `SEA.shelf`
 * blocks out from the shore, so the hero walks into it, to the depth of the river's bed, where it goes on as it does in the river. the rocks of the ridge stand in it as bodies
 */
const SHELF_DROP = 0.25;
function seaWater(cells: Cells, wet: Uint8Array): void {
  for (let j = 0; j < cells.h; j++) {
    for (let i = 0; i < cells.w; i++) {
      const n = j * cells.w + i;
      if (wet[n] === 1 || cells.floor[n] !== 0 || cells.deck[n] !== 0) continue;
      const x = cells.x0 + (i + 1 / 2) * CELL;
      const z = cells.z0 + (j + 1 / 2) * CELL;
      if (!inSea(WORLD_SEED, x, z)) continue;
      const out = Math.min(x - SEA.west, z - SEA.north, x < SEA.head ? SEA.south - z : Infinity);
      wet[n] = 1;
      cells.floor[n] = Math.max(WATER_FLOOR, -SHELF_DROP * (Math.floor(out / SEA.shelf) + 1));
    }
  }
}

/** the rocks of the ridge as the walk meets them: each a body from the ground up to its top; a low one of a ledge is a step that is jumped onto out of the water and stood on */
function ridgeSolids(): Solid[] {
  return ridgeOf(WORLD_SEED).map((r) => solid([r.x0, 0, r.z0], [r.x1, r.top, r.z1], r.ledge ? "sea.ledge" : "sea.ridge", r.ledge));
}

/** the benches of the path as seats: the place under the seat, its height, and the point it looks at, the way the bench faces */
export function benchSeats(): Seat[] {
  return sitePlan().benches.map((b, n) => ({
    id: `bench.${n}`,
    at: [b.seat.at[0], 0, b.seat.at[2]],
    height: BENCH.seat,
    look: [b.seat.at[0] + b.seat.facing[0] * LANTERN.every, BENCH.seat + 1, b.seat.at[2] + b.seat.facing[1] * LANTERN.every],
    layer: "always",
  }));
}

/** the nearest place to a point, of those reached from the village, with no taken cell within the clear radius of it: where one comes out of a door is open ground and part of the way */
function clearSpot(cells: Cells, seen: Int32Array, x: number, z: number, level: number = TY, within: number = COURT_REACH): Stand | null {
  let best: Stand | null = null;
  let bestGap = Infinity;
  for (const node of seen) {
    const n = cellOfNode(node);
    const nx = centreX(cells, n);
    const nz = centreZ(cells, n);
    // a node farther than `within` along one side is farther in all: it is passed over before its distance is counted
    if (Math.abs(nx - x) > within || Math.abs(nz - z) > within) continue;
    const gap = Math.hypot(nx - x, nz - z);
    const floor = surfaceOfNode(cells, node);
    if (gap >= bestGap || gap > within || Math.abs(floor - level) > STEP_BLOCK || takenNear(cells, [nx, floor, nz], SPAWN_CLEAR) > 0) continue;
    best = { x: nx, z: nz, floor };
    bestGap = gap;
  }
  return best;
}

/** the platform of the village, in the blocks of the world: its blocks stand a half to the north-west of its middle */
const PLATFORM_ZONE: Zone = { x0: -PLATFORM_HALF - HALF_BLOCK, x1: PLATFORM_HALF - HALF_BLOCK, z0: -PLATFORM_HALF - HALF_BLOCK, z1: PLATFORM_HALF - HALF_BLOCK };
/** how far round its sand the yard of the sandbox is still the sandbox: its rim, its flowers and the cats that sit by it */
const SAND_ROUND = 2.5;
/** how far round its sites and its plots of sand the village reaches: its houses, its roads and the wood round it */
const VILLAGE_ROUND = 7;

/**
 * the grounds of the world that have a name on the small map: the training camp (its yard with the fence round it; first, so where it touches the river's bank inside the fence it is the camp that is named), the yard of
 * the sandbox (where the village's picture has sand), the river with its banks and bridges, the village's platform
 */
function groundsOf(picture: Picture): Ground[] {
  const out: Ground[] = [{ name: "camp", zone: CAMP_GROUND }];
  // (it begins some steps before the gate: who stands before it, as one does who comes by the atlas, is no longer by the castle)
  if (dragonsHere()) out.push({ name: "dragons", zone: { ...DRAGONS, x1: DRAGONS.x1 + 12 } });
  const items = describe(picture).items;
  /** the box round some things of the picture, with a margin */
  const round = (list: readonly { at: readonly number[]; size: readonly number[] }[], by: number): Zone => {
    const edge = (axis: 0 | 2, side: -1 | 1): number => side * Math.max(...list.map((b) => side * b.at[axis] + b.size[axis] / 2)) + side * by;
    return { x0: edge(0, -1), x1: edge(0, 1), z0: edge(2, -1), z1: edge(2, 1) };
  };
  const sand = items.flatMap((item) => (item.kind === "box" && item.material === "sand" ? [item] : []));
  if (sand.length > 0) out.push({ name: "sandbox", zone: round(sand, SAND_ROUND) });
  for (const r of RIVER) out.push({ name: "river", zone: { x0: r.x0 - BANK, x1: r.x1 + BANK, z0: r.z0 - BANK, z1: r.z1 + BANK } });
  out.push({ name: "village", zone: PLATFORM_ZONE });
  // the village reaches past the platform: round its sites (their rims and lawns), its plots of sand and the porches of its houses, with its roads and wood
  const marked = items.flatMap((item) => (item.kind === "kerb" || item.kind === "turf" || (item.kind === "box" && (item.material === "sand" || item.material === "porch")) ? [item] : []));
  if (marked.length > 0) out.push({ name: "village", zone: round(marked, VILLAGE_ROUND) });
  return out;
}

/** the walking place of the world for a village and the progress of the castle */
export function worldPlace(input: WorldInput, radius: number = RADIUS): Place {
  return drain(worldPlaceSteps(input, radius));
}

/**
 * `worldPlace` in pieces (kit/reach.ts, `Steps`): the walk makes the world's place a piece in each free moment of the page when it begins, so the picture does not stand while it is made
 * (in one step it held the page a fifth of a second). the place is the very same
 */
export function* worldPlaceSteps(input: WorldInput, radius: number = RADIUS): Steps<Place> {
  const built = [...input.state.built, ...input.state.annexes];
  const castle = castleSolids(built);
  const village = villageSolids(input.picture);
  yield;
  const solids = [...village, ...siteSolids(built), ...castle.solids, ...ridgeSolids()];
  yield;
  // the grid is the box round the fence, and its floor is what is inside the fence: the hero is stopped by the wattle that is seen, and by nothing before it
  const edge = walked();
  const half: readonly [number, number] = [(edge.w * CELL) / 2, (edge.h * CELL) / 2];
  const middle: readonly [number, number] = [edge.x0 + half[0], edge.z0 + half[1]];
  const inBounds = insideFence;
  const cells = yield* cellsSteps(half, solids, radius, inBounds, middle);
  yield* closeLowSteps(cells, solids, radius);
  // (the river runs on west under the arch of the fence: its water past the old edge is water as well)
  const wet = openWater(cells, [...castle.water, ...RIVER, ...RIVER_BEYOND]);
  seaWater(cells, wet);
  // the doors of the houses: the cells of each shut leaf are taken (and freed again when it is opened)
  const gates = placeGates(cells, input.gates ?? [], radius, input.open ?? NONE_OPEN);
  const doors: DoorSpot[] = DOORS.map((d) => {
    const [x, z] = world((d.zone.x0 + d.zone.x1) / 2, (d.zone.z0 + d.zone.z1) / 2);
    return { id: d.id, to: d.to, at: [x, d.floor, z], zone: moved(d.zone), floor: d.floor, state: roomOpen(d.to, input.state) ? "open" : "absent", key: true };
  });
  yield;
  const near = settle(cells, VILLAGE_FROM.x, VILLAGE_FROM.z, 0, SETTLE_REACH) ?? { x: VILLAGE_FROM.x, z: VILLAGE_FROM.z, floor: 0 };
  const home = clearSpot(cells, yield* reachSteps(cells, near), VILLAGE_FROM.x, VILLAGE_FROM.z, 0, SETTLE_REACH) ?? near;
  yield;
  const [cx, cz] = world(COURT_FROM.x, COURT_FROM.z);
  // one comes out of the vestibule's door on the ground in front of it, which is the village's ground when the court is open (and, as the outside is made once the yard is built, a place of its own)
  const front = settle(cells, cx, cz, TY, SETTLE_REACH) ?? { x: cx, z: cz, floor: TY };
  const court = clearSpot(cells, yield* reachSteps(cells, front), cx, cz) ?? front;
  yield;
  const heights = yield* heightsSteps(cells, solids, radius, inBounds);
  yield;
  // one comes up out of the burrow before the slit of the old stump, looking the way the slit looks (east, to the path)
  const slit = stumpOf().slit;
  const [ux, uz] = [slit.at[0] + slit.facing[0] * BURROW_OUT, slit.at[1] + slit.facing[1] * BURROW_OUT];
  const up = settle(cells, ux, uz, 0, SETTLE_REACH) ?? { x: ux, z: uz, floor: 0 };
  // and out of the cave before the mouth of the mine, looking away from it (the mine is there in the new look only)
  const { out: mine, floor: yard } = MINE_STANDS;
  const outOfCave = dragonsHere() ? (settle(cells, mine.x, mine.z, yard, SETTLE_REACH) ?? { x: mine.x, z: mine.z, floor: yard }) : null;
  return {
    id: "world",
    cells,
    radius,
    shell: { inside: inBounds, top: Infinity },
    heights,
    // one comes in from the village (facing north, to the path) or out of the vestibule (facing south, away from the door)
    spawns: { village: outOfDoorways(cells, doors, { ...home, yaw: Math.PI }), entry: outOfDoorways(cells, doors, { ...court, yaw: 0 }), [BURROW_WAY]: { ...up, yaw: Math.atan2(slit.facing[0], slit.facing[1]) }, ...(outOfCave ? { [CAVE_WAY]: { ...outOfCave, yaw: 0 } } : {}) },
    doors,
    seats: [...benchSeats(), ...(input.seats ?? [])],
    chests: [],
    finds: [],
    solids,
    grounds: groundsOf(input.picture),
    gates,
    water: { cells: wet, top: WATER_TOP },
  };
}
