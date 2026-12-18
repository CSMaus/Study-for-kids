import { bushShape } from "./bush";
import { CAMERA_NAMES, cameraFor } from "./cameras";
import { between, makeRng } from "./rng";
import type { Vec2 } from "./vocabulary";

/**
 * where things stand in the world: the platform, the place of the lesson, the trees and bushes at the edges. the
 * trees are put where no camera looks through them at the lesson, so none can hide it; the animals walk where the
 * places in this file say they may (wander.ts).
 */

/** the platform: this many blocks across each way, centred on the middle; beyond it the same grass runs flat to the horizon */
export const PLATFORM = 36;
export const PLATFORM_HALF = PLATFORM / 2;

export type Box2 = { x0: number; x1: number; z0: number; z1: number };

/** the place of the lesson: frames, piles, chests, a house with its garden and fence. nothing grows or walks in it */
export const ACTION_ZONE: Box2 = { x0: -8, x1: 8, z0: -4, z1: 8 };

/** the height of what may stand in the place of the lesson: from the ground to the top of a roof with a chimney */
const ZONE_HEIGHT: readonly [number, number] = [0.5, 9];

/** the aspects the corridors are made for: a tall phone picture and a wide screen */
const ASPECTS = [0.45, 1.8];

/** how close to the corridor between a camera and the lesson a tree's middle may stand, and a bush's */
export const TREE_CLEARANCE = 3;
export const BUSH_CLEARANCE = 1.8;
/** a tree's reach on the ground, from its middle, and the room between two trees' middles */
export const TREE_REACH = 1.5;
export const TREE_APART = 4.5;
export const BUSH_APART = 2.2;
export const TREE_TARGET = 14;
export const BUSH_TARGET = 14;
const TRIES = 600;
export const TREE_HEIGHTS = [3, 4] as const;
const BUSH_TALL_CHANCE = 0.4;
const EDGE = 1.5;

/** every third tree, from the third, blossoms pink; of the bushes, every fourth from the third */
export const TREE_PINK_EVERY = 3;
export const BUSH_PINK_EVERY = 4;
export type Tree = { at: Vec2; height: number; pink: boolean };
export type Bush = { at: Vec2; tall: boolean; pink: boolean };
export type Plants = { trees: Tree[]; bushes: Bush[] };

/** the small wild flowers of the lawn: where, and which of the three kinds */
export type Wildflower = { at: Vec2; variety: 0 | 1 | 2 };
export const WILD_TARGET = 70;
const WILD_PAD = 1;
const WILD_VARIETIES = [0, 1, 2] as const;

type Pt = readonly [number, number];

const turn = (o: Pt, a: Pt, b: Pt): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** the convex hull of some points, counter-clockwise */
export function hullOf(points: readonly Pt[]): Pt[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: readonly Pt[]): Pt[] => {
    const out: Pt[] = [];
    for (const p of list) {
      while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

function distanceToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const along = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p[0] - (a[0] + along * dx), p[1] - (a[1] + along * dz));
}

/** how far a point is outside a convex hull; 0 when it is inside */
export function distanceOutside(p: Pt, hull: readonly Pt[]): number {
  let inside = true;
  let nearest = Infinity;
  hull.forEach((a, i) => {
    const b = hull[(i + 1) % hull.length];
    if (turn(a, b, p) < 0) inside = false;
    nearest = Math.min(nearest, distanceToSegment(p, a, b));
  });
  return inside ? 0 : nearest;
}

/** the ground that lies between the cameras and the lesson: the hull of the lesson's corners and every camera's place, at both aspects */
export function corridor(): Pt[] {
  const points: Pt[] = [
    [ACTION_ZONE.x0, ACTION_ZONE.z0],
    [ACTION_ZONE.x1, ACTION_ZONE.z0],
    [ACTION_ZONE.x0, ACTION_ZONE.z1],
    [ACTION_ZONE.x1, ACTION_ZONE.z1],
  ];
  for (const name of CAMERA_NAMES) {
    for (const aspect of ASPECTS) {
      const pose = cameraFor(name, aspect);
      points.push([pose.position[0], pose.position[2]]);
      // the house and the village cameras hold only what the picture names, so with the whole place named they stand where this one does
      const whole = cameraFor(name, aspect, { x: [ACTION_ZONE.x0, ACTION_ZONE.x1], y: ZONE_HEIGHT, z: [ACTION_ZONE.z0, ACTION_ZONE.z1] });
      points.push([whole.position[0], whole.position[2]]);
    }
  }
  return hullOf(points);
}

const CORRIDOR = corridor();

export function inZone(x: number, z: number, pad = 0): boolean {
  return x > ACTION_ZONE.x0 - pad && x < ACTION_ZONE.x1 + pad && z > ACTION_ZONE.z0 - pad && z < ACTION_ZONE.z1 + pad;
}

/** whether a tree or a bush of the given clearance may stand at a point */
function clearOfCorridor(x: number, z: number, clearance: number): boolean {
  return distanceOutside([x, z], CORRIDOR) >= clearance;
}

const apart = (a: Vec2, b: Vec2, gap: number): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) >= gap;

/** the trees and bushes of the world for a seed: at the edges, out of the corridors, not on top of one another */
export function plants(seed: number): Plants {
  const rng = makeRng(seed);
  const trees: Tree[] = [];
  const bushes: Bush[] = [];
  const reach = PLATFORM_HALF - EDGE;
  for (let n = 0; n < TRIES && trees.length < TREE_TARGET; n++) {
    const at: Vec2 = [between(rng, -reach, reach), between(rng, -reach, reach)];
    if (inZone(at[0], at[1], TREE_REACH) || !clearOfCorridor(at[0], at[1], TREE_CLEARANCE)) continue;
    if (trees.some((t) => !apart(t.at, at, TREE_APART))) continue;
    trees.push({ at, height: TREE_HEIGHTS[Math.floor(rng() * TREE_HEIGHTS.length)], pink: trees.length % TREE_PINK_EVERY === TREE_PINK_EVERY - 1 });
  }
  for (let n = 0; n < TRIES && bushes.length < BUSH_TARGET; n++) {
    const at: Vec2 = [Math.round(between(rng, -reach, reach)), Math.round(between(rng, -reach, reach))];
    if (inZone(at[0], at[1], 1) || !clearOfCorridor(at[0], at[1], BUSH_CLEARANCE)) continue;
    if (bushes.some((b) => !apart(b.at, at, BUSH_APART)) || trees.some((t) => !apart(t.at, at, TREE_REACH + 1))) continue;
    bushes.push({ at, tall: rng() < BUSH_TALL_CHANCE, pink: bushes.length % BUSH_PINK_EVERY === BUSH_PINK_EVERY - 2 });
  }
  return { trees, bushes };
}

/** the blocks of a tree: a trunk of logs, two layers of crown (the lower a full square, the upper a plus) and a block on top */
const CROWN_LAYERS = 2;
const CROWN_TOP = 3;
const BLOCK_HALF = 0.5;
export type PlantBlock = { key: string; material: "log" | "leaves" | "blossom"; at: readonly [number, number, number] };

export function treeBlocks(t: Tree): PlantBlock[] {
  const blocks: PlantBlock[] = [];
  for (let y = 1; y <= t.height; y++) blocks.push({ key: `t${t.at.join(",")}:${y}`, material: "log", at: [t.at[0], y, t.at[1]] });
  // every third tree blossoms pink
  const leaf = t.pink ? "blossom" : "leaves";
  for (let y = t.height + 1; y <= t.height + CROWN_LAYERS; y++) {
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) if (y === t.height + 1 || Math.abs(a) + Math.abs(b) < 2) blocks.push({ key: `l${t.at.join(",")}:${y}:${a}:${b}`, material: leaf, at: [t.at[0] + a, y, t.at[1] + b] });
    }
  }
  blocks.push({ key: `l${t.at.join(",")}:top`, material: leaf, at: [t.at[0], t.height + CROWN_TOP, t.at[1]] });
  return blocks;
}

/** the boxes a tree or a bush is drawn as, in the world: [x0, x1, z0, z1] of each piece */
export function plantFootprints(plant: Tree | Bush): Box2[] {
  if ("height" in plant) return treeBlocks(plant).map((b) => ({ x0: b.at[0] - BLOCK_HALF, x1: b.at[0] + BLOCK_HALF, z0: b.at[2] - BLOCK_HALF, z1: b.at[2] + BLOCK_HALF }));
  const shape = bushShape(plant.at, plant.tall);
  const lumps = shape.leaves.map((l) => ({ x0: plant.at[0] + l.at[0] - l.size[0] / 2, x1: plant.at[0] + l.at[0] + l.size[0] / 2, z0: plant.at[1] + l.at[2] - l.size[2] / 2, z1: plant.at[1] + l.at[2] + l.size[2] / 2 }));
  const dots = shape.dots.map((d) => ({ x0: plant.at[0] + d.at[0] - d.size / 2, x1: plant.at[0] + d.at[0] + d.size / 2, z0: plant.at[1] + d.at[2] - d.size / 2, z1: plant.at[1] + d.at[2] + d.size / 2 }));
  return [...lumps, ...dots];
}

const overlaps = (a: Box2, b: Box2): boolean => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;

/** the plants of a world that stand clear of the ground a picture names (a house with its yard, a plot, a lawn): any plant with a block inside it is not there, so no leaf lies in a roof */
export function visiblePlants(set: Plants, named: Box2 | null): Plants {
  if (!named) return set;
  const free = (plant: Tree | Bush): boolean => !plantFootprints(plant).some((f) => overlaps(f, named));
  return { trees: set.trees.filter(free), bushes: set.bushes.filter(free) };
}

/** the wild flowers of the lawn for a seed: rare, small, of three kinds, never in the place of the lesson and never under a tree or a bush */
export function wildflowers(seed: number, set: Plants): Wildflower[] {
  const rng = makeRng(seed + WILD_TARGET);
  const reach = PLATFORM_HALF - EDGE;
  const list: Wildflower[] = [];
  for (let n = 0; n < TRIES && list.length < WILD_TARGET; n++) {
    const at: Vec2 = [between(rng, -reach, reach), between(rng, -reach, reach)];
    if (inZone(at[0], at[1], WILD_PAD)) continue;
    if (set.trees.some((t) => !apart(t.at, at, TREE_REACH + 1)) || set.bushes.some((b) => !apart(b.at, at, BUSH_CLEARANCE))) continue;
    list.push({ at, variety: WILD_VARIETIES[list.length % WILD_VARIETIES.length] });
  }
  return list;
}
