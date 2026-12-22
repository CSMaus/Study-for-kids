import { bushShape } from "@/world/bush";
import { touchesRects } from "@/world/guest";
import { PLATFORM_HALF, plantFootprints, plants, treeBlocks, visiblePlants } from "@/world/layout";
import { boxesOf } from "@/world/solids";
import { GROUND_TOP, describe, yardOf, type Picture } from "@/world/vocabulary";
import { YARD_MARGIN } from "@/world/wander";
import { castleOf } from "../outer/castle/assemble";
import { TY, type PartId } from "../outer/castle/data";
import { BANK, BENCH, CAMP_GROUND, FOOTPRINT, LANTERN, RIVER, WORLD_SEED } from "../outer/site/data";
import { riverGround } from "../outer/site/river";
import { lifted, standing } from "../outer/site/marks";
import { sitePlan } from "../outer/site/scatter";
import { CASTLE_AT } from "../outer/place";
import { cellsOf, takenNear, CELL, type Cells } from "../kit/reach";
import type { CastleState, Seat, Solid } from "../types";
import { roomOpen } from "./access";
import { placeGates, type Gate } from "./gates";
import { cellOfNode, centreX, centreZ, reach, settle, surfaceOfNode, type Stand } from "./grid";
import { closeLow, heightsOf, outOfDoorways, type DoorSpot, type Ground, type Place, type Zone } from "./place";
import { RADIUS } from "./tuning";

/**
 * the walking place of the world outside (40-WALK.md, sections 3 and 4): the village, the little wood with the path, the site, and the castle's court, as one grid. what is on it is what the
 * world and the castle made: the items of the village's picture, the trees and bushes of the world that stand where the site leaves them, the trees, bushes, benches, lanterns and marks of
 * the site, and the blocks of the castle for the parts that are built. a block that is a floor (the terrace, the bridge, the platforms) is climbed, a low block on a floor is a step, any
 * other solid block stops the walker, and the water of the moat and of the river is no ground: the river is crossed by its bridges, whose decks are floors. the castle's bridge is a block higher than the ground and a block lower than the terrace, and the castle
 * draws a step of half a block at each end of it, so the way from the path to the terrace has no rise of more than a step.
 */

/** the ground the child may walk on: the south edge of the village's wood to the back of the castle's site, and the width of the site with the annexes and of the village with its wood */
export const BOUNDS: Zone = { x0: -52, x1: 36, z0: -86, z1: 53 };

/** the point of the village the child begins at when the walk is entered, and the point of the court one comes out at when one leaves the vestibule (the castle's blocks) */
const VILLAGE_FROM = { x: -2, z: -9 } as const;
const COURT_FROM = { x: 0, z: 6.6 } as const;
/** how far from these a free place is looked for, how far from the court's point a clear place may be, and how much clear ground a place where one comes in has round it */
const SETTLE_REACH = 8;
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
    for (const b of boxesOf(item)) out.push(solid([b.min[0], b.min[1] - GROUND_TOP, b.min[2]], [b.max[0], b.max[1] - GROUND_TOP, b.max[2]], `village.${item.kind}`));
    // a small animal of a house is a model, not a box of the picture: the walker keeps off the ground it sits on
    if (item.kind === "pet") out.push(boxAt(item.at[0], item.at[1] - GROUND_TOP, item.at[2], PET_BODY, PET_BODY, PET_BODY, "village.pet"));
  }
  const set = visiblePlants(plants(WORLD_SEED), yardOf(picture, YARD_MARGIN));
  const ground = [FOOTPRINT, ...riverGround()];
  const clear = (feet: ReturnType<typeof plantFootprints>) => !feet.some((f) => touchesRects(ground, f));
  for (const t of set.trees.filter((p) => clear(plantFootprints(p)))) {
    for (const b of treeBlocks(t)) out.push(boxAt(b.at[0], b.at[1] - 1, b.at[2], 1, 1, 1, "plant.tree"));
  }
  for (const bush of set.bushes.filter((p) => clear(plantFootprints(p)))) {
    for (const l of bushShape(bush.at, bush.tall).leaves) out.push(boxAt(bush.at[0] + l.at[0], l.at[1] - l.size[1] / 2, bush.at[1] + l.at[2], l.size[0], l.size[1], l.size[2], "plant.bush"));
  }
  return out;
}

/** the solids of the site: the trees, bushes, benches, lanterns of the little wood and of the ring round the castle, and the marks that stand on the empty site */
function siteSolids(built: readonly PartId[]): Solid[] {
  const plan = sitePlan();
  const out: Solid[] = [];
  for (const t of plan.trees) for (const b of treeBlocks(t)) out.push(boxAt(b.at[0], b.at[1] - 1, b.at[2], 1, 1, 1, "site.tree"));
  for (const bush of plan.bushes) {
    for (const l of bushShape(bush.at, bush.tall).leaves) out.push(boxAt(bush.at[0] + l.at[0], l.at[1] - l.size[1] / 2, bush.at[1] + l.at[2], l.size[0], l.size[1], l.size[2], "site.bush"));
  }
  for (const bench of plan.benches) for (const p of bench.pieces) out.push(boxAt(p.at[0], p.at[1], p.at[2], p.size[0], p.size[1], p.size[2], `site.bench`));
  for (const l of plan.lanterns) out.push(boxAt(l.at[0], 0, l.at[1], LANTERN.post[0], LANTERN.post[1], LANTERN.post[2], "site.lantern"));
  // a bridge over the river: its deck is a floor a step above the ground, from bank to bank, and its rails stop the walker over the water
  for (const b of plan.bridges) {
    out.push(solid([b.deck.x0, 0, b.deck.z0], [b.deck.x1, b.top, b.deck.z1], `site.bridge.${b.name}`, true));
    for (const r of b.rails) out.push(solid([r.box.x0, r.foot, r.box.z0], [r.box.x1, r.top, r.box.z1], `site.bridge.${b.name}.rail`));
  }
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

/** the solids of the castle for the parts that stand, in the blocks of the world, and the rectangles of the moat's water */
function castleSolids(built: readonly PartId[]): { solids: Solid[]; water: Zone[] } {
  const solids: Solid[] = [];
  const water: Zone[] = [];
  for (const p of castleOf().plan.pieces) {
    if (!built.includes(p.part)) continue;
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

/** the cells of the water that have no floor over them are not ground: they are taken, with the walker's radius round them */
function closeWater(cells: Cells, water: readonly Zone[], radius: number): void {
  for (const r of water) {
    const i0 = Math.max(0, Math.floor((r.x0 - radius - cells.x0) / CELL));
    const i1 = Math.min(cells.w - 1, Math.ceil((r.x1 + radius - cells.x0) / CELL));
    const j0 = Math.max(0, Math.floor((r.z0 - radius - cells.z0) / CELL));
    const j1 = Math.min(cells.h - 1, Math.ceil((r.z1 + radius - cells.z0) / CELL));
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const x = cells.x0 + (i + 1 / 2) * CELL;
        const z = cells.z0 + (j + 1 / 2) * CELL;
        const gap = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
        if (gap < radius && cells.floor[j * cells.w + i] === 0) cells.taken[j * cells.w + i] = 1;
      }
    }
  }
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
function clearSpot(cells: Cells, seen: ReadonlySet<number>, x: number, z: number, level: number = TY, within: number = COURT_REACH): Stand | null {
  let best: Stand | null = null;
  let bestGap = Infinity;
  for (const node of seen) {
    const n = cellOfNode(node);
    const nx = centreX(cells, n);
    const nz = centreZ(cells, n);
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
/** the ground a small animal of a house takes, each way: the walker keeps off it */
const PET_BODY = 0.8;

/**
 * the grounds of the world that have a name on the small map: the training camp (its yard with the fence round it; first, so where it touches the river's bank inside the fence it is the camp that is named), the yard of
 * the sandbox (where the village's picture has sand), the river with its banks and bridges, the village's platform
 */
function groundsOf(picture: Picture): Ground[] {
  const out: Ground[] = [{ name: "camp", zone: CAMP_GROUND }];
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
  // the village reaches past the platform: round its sites (their rims and lawns) and its plots of sand, with its houses, roads and wood
  const marked = items.flatMap((item) => (item.kind === "kerb" || item.kind === "turf" || (item.kind === "box" && item.material === "sand") ? [item] : []));
  if (marked.length > 0) out.push({ name: "village", zone: round(marked, VILLAGE_ROUND) });
  return out;
}

/** the walking place of the world for a village and the progress of the castle */
export function worldPlace(input: WorldInput, radius: number = RADIUS): Place {
  const built = [...input.state.built, ...input.state.annexes];
  const castle = castleSolids(built);
  const solids = [...villageSolids(input.picture), ...siteSolids(built), ...castle.solids];
  const half: readonly [number, number] = [(BOUNDS.x1 - BOUNDS.x0) / 2, (BOUNDS.z1 - BOUNDS.z0) / 2];
  const middle: readonly [number, number] = [(BOUNDS.x1 + BOUNDS.x0) / 2, (BOUNDS.z1 + BOUNDS.z0) / 2];
  const inBounds = (x: number, z: number): boolean => x > BOUNDS.x0 && x < BOUNDS.x1 && z > BOUNDS.z0 && z < BOUNDS.z1;
  const cells = cellsOf(half, solids, radius, inBounds, middle);
  closeLow(cells, solids, radius);
  closeWater(cells, [...castle.water, ...RIVER], radius);
  // the doors of the houses: the cells of each shut leaf are taken (and freed again when it is opened)
  const gates = placeGates(cells, input.gates ?? [], radius, input.open ?? NONE_OPEN);
  const doors: DoorSpot[] = DOORS.map((d) => {
    const [x, z] = world((d.zone.x0 + d.zone.x1) / 2, (d.zone.z0 + d.zone.z1) / 2);
    return { id: d.id, to: d.to, at: [x, d.floor, z], zone: moved(d.zone), floor: d.floor, state: roomOpen(d.to, input.state) ? "open" : "absent", key: true };
  });
  const near = settle(cells, VILLAGE_FROM.x, VILLAGE_FROM.z, 0, SETTLE_REACH) ?? { x: VILLAGE_FROM.x, z: VILLAGE_FROM.z, floor: 0 };
  const village = clearSpot(cells, reach(cells, near), VILLAGE_FROM.x, VILLAGE_FROM.z, 0, SETTLE_REACH) ?? near;
  const [cx, cz] = world(COURT_FROM.x, COURT_FROM.z);
  // one comes out of the vestibule's door on the ground in front of it, which is the village's ground when the court is open (and, as the outside is made once the yard is built, a place of its own)
  const front = settle(cells, cx, cz, TY, SETTLE_REACH) ?? { x: cx, z: cz, floor: TY };
  const court = clearSpot(cells, reach(cells, front), cx, cz) ?? front;
  return {
    id: "world",
    cells,
    radius,
    shell: { inside: inBounds, top: Infinity },
    heights: heightsOf(cells, solids, radius, inBounds),
    // one comes in from the village (facing north, to the path) or out of the vestibule (facing south, away from the door)
    spawns: { village: outOfDoorways(cells, doors, { ...village, yaw: Math.PI }), entry: outOfDoorways(cells, doors, { ...court, yaw: 0 }) },
    doors,
    seats: benchSeats(),
    chests: [],
    finds: [],
    solids,
    grounds: groundsOf(input.picture),
    gates,
  };
}
