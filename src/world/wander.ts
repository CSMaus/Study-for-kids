import { PLATFORM_HALF, TREE_REACH, inZone, type Plants } from "./layout";
import { between, makeRng } from "./rng";
import type { Footprint, Vec2 } from "./vocabulary";

/**
 * the animals that walk about: three rabbits and two cats. they stay out of the place of the lesson, off the trees
 * and bushes, and off any block of a building, because a step that would end in such a place is not taken. the state
 * of an animal is a plain value the picture holds and passes back with the time of the frame.
 */

export type AnimalKind = "bunny" | "cat";

export type Animal = {
  kind: AnimalKind;
  x: number;
  z: number;
  /** where it is going */
  tx: number;
  tz: number;
  /** seconds it still stands before it picks a new place */
  rest: number;
  /** the step cycle, in radians, for the hop */
  phase: number;
  /** the way it faces, in radians */
  heading: number;
};

/** whether the ground at a point is taken: by the lesson, a plant, a block */
export type Blocked = (x: number, z: number) => boolean;

export const KINDS: readonly AnimalKind[] = ["bunny", "bunny", "bunny", "cat", "cat"];
/** how fast each walks, in blocks a second, and how high a step lifts it */
export const SPEED: Record<AnimalKind, number> = { bunny: 1.6, cat: 1.1 };
export const HOP: Record<AnimalKind, number> = { bunny: 0.35, cat: 0.04 };
const CYCLE: Record<AnimalKind, number> = { bunny: 9, cat: 12 };
export const GROUND_LIFT = 0.5;

/** how far from the lesson the animals keep, and from a plant's middle */
const ZONE_PAD = 1.2;
const PLANT_PAD = 0.9;
const BUSH_PAD = 0.9;
const BOUND = 2.5;
const ARRIVED = 0.15;
const REST_MIN = 1;
const REST_MAX = 4;
const BUMP_REST = 0.2;
const PROBE = 0.5;
const TRIES = 40;
const DAWDLE = 3;

/** the ground an animal may not stand on, from the plants and any extra taken places (blocks of a building, say) */
export function blockedBy(plants: Plants, extra: Blocked = () => false): Blocked {
  return (x, z) =>
    Math.abs(x) > PLATFORM_HALF - BOUND ||
    Math.abs(z) > PLATFORM_HALF - BOUND ||
    inZone(x, z, ZONE_PAD) ||
    plants.trees.some((t) => Math.hypot(t.at[0] - x, t.at[1] - z) < TREE_REACH + PLANT_PAD) ||
    plants.bushes.some((b) => Math.hypot(b.at[0] - x, b.at[1] - z) < BUSH_PAD) ||
    extra(x, z);
}

/** whether the straight way from one point to another is free, looked at every half block */
export function clear(from: Vec2, to: Vec2, blocked: Blocked, probe = PROBE): boolean {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const steps = Math.ceil(length / probe);
  for (let i = 0; i <= steps; i++) {
    const s = steps === 0 ? 1 : i / steps;
    if (blocked(from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s)) return false;
  }
  return true;
}

function pickTarget(a: Animal, rng: () => number, blocked: Blocked): Vec2 {
  const reach = PLATFORM_HALF - BOUND;
  for (let n = 0; n < TRIES; n++) {
    const to: Vec2 = [between(rng, -reach, reach), between(rng, -reach, reach)];
    if (!blocked(to[0], to[1]) && clear([a.x, a.z], to, blocked)) return to;
  }
  return [a.x, a.z];
}

/** the animals of the world for a seed, each on free ground */
export function spawnAnimals(seed: number, blocked: Blocked): Animal[] {
  const rng = makeRng(seed);
  const reach = PLATFORM_HALF - BOUND;
  return KINDS.map((kind) => {
    let x = reach;
    let z = reach;
    for (let n = 0; n < TRIES; n++) {
      const tx = between(rng, -reach, reach);
      const tz = between(rng, -reach, reach);
      if (!blocked(tx, tz)) {
        x = tx;
        z = tz;
        break;
      }
    }
    return { kind, x, z, tx: x, tz: z, rest: rng() * DAWDLE, phase: rng() * Math.PI * 2, heading: 0 };
  });
}

/** the animal a frame later: it stands, or walks a step toward its place, or turns away from what would stop it */
export function stepAnimal(a: Animal, dt: number, rng: () => number, blocked: Blocked): Animal {
  const dx = a.tx - a.x;
  const dz = a.tz - a.z;
  const left = Math.hypot(dx, dz);
  if (left < ARRIVED) {
    const rest = a.rest - dt;
    if (rest > 0) return { ...a, rest };
    const [tx, tz] = pickTarget(a, rng, blocked);
    return { ...a, tx, tz, rest: between(rng, REST_MIN, REST_MAX) };
  }
  const reach = Math.min(left, SPEED[a.kind] * dt);
  const x = a.x + (dx / left) * reach;
  const z = a.z + (dz / left) * reach;
  if (blocked(x, z)) return { ...a, tx: a.x, tz: a.z, rest: BUMP_REST };
  return { ...a, x, z, heading: Math.atan2(dx, dz), phase: a.phase + dt * CYCLE[a.kind] };
}

/** the margin, in blocks, that animals keep from everything a picture names: the building, the garden, the fence, the path */
export const YARD_MARGIN = 1;
const EVICT_RINGS = 40;
const EVICT_ANGLES = 16;

/** half the side of a cell of the ground: the points that round to a cell are this far from its middle at the most */
const CELL_HALF = 0.5;

/**
 * of the cells of the ground things stand on (keys "x,z" of whole blocks, a point taken by the cell it rounds to), those a yard does not already hold whole: an animal keeps off a yard
 * anyway, so a cell inside one changes nothing of where it may stand, and the ways the animals walk need not be made again for it (a part of a house that grows inside its yard)
 */
export function cellsOutside(cells: Iterable<string>, yards: readonly Footprint[]): string[] {
  const out: string[] = [];
  for (const cell of cells) {
    const [x, z] = cell.split(",").map(Number);
    // the points of a cell are those that round to it: from half a block before its middle to half a block after it
    const held = yards.some((y) => x - CELL_HALF > y.x0 && x + CELL_HALF < y.x1 && z - CELL_HALF > y.z0 && z + CELL_HALF < y.z1);
    if (!held) out.push(cell);
  }
  return out;
}

/** the ground of a yard, with its margin already in it, as ground an animal may not stand on */
export function yardBlocked(yard: Footprint | null): Blocked {
  return (x, z) => yard !== null && x > yard.x0 && x < yard.x1 && z > yard.z0 && z < yard.z1;
}

/** an animal that stands on ground that has become taken (a building was named under it) put on the nearest free ground */
export function evict(a: Animal, blocked: Blocked): Animal {
  if (!blocked(a.x, a.z)) return a;
  for (let ring = 1; ring <= EVICT_RINGS; ring++) {
    for (let k = 0; k < EVICT_ANGLES; k++) {
      const turn = (k / EVICT_ANGLES) * Math.PI * 2;
      const x = a.x + Math.sin(turn) * ring;
      const z = a.z + Math.cos(turn) * ring;
      if (!blocked(x, z)) return { ...a, x, z, tx: x, tz: z, rest: 0 };
    }
  }
  return a;
}

/** how high a walking animal is lifted off the ground by its hop */
export function lift(a: Animal): number {
  const moving = Math.hypot(a.tx - a.x, a.tz - a.z) >= ARRIVED;
  return moving ? Math.abs(Math.sin(a.phase)) * HOP[a.kind] : 0;
}
