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
