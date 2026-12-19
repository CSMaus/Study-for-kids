import { makeRng, between } from "@/world/rng";
import { CELL, LOW, HIGH, takenNear, type Cells } from "@/castle/kit/reach";
import type { Solid } from "@/castle/types";
import { canStand, cellOf, cellOfNode, centreX, centreZ, nodeOf, reach, surfaceOfNode, touchedFrom, pocketsOf, slide, type Stand } from "@/castle/walk/grid";
import { inZone, type Place, type Zone } from "@/castle/walk/place";
import { TOUCH } from "@/castle/walk/tuning";

/**
 * the checks of the walk that need no browser (40-WALK.md, section 3), written once for every place and every state of it: where one comes in is free, every door, seat, chest and find can be
 * reached from it, there are no pockets, and a walker that goes at random for twenty thousand steps never stands in a taken cell and can always go back. they read the grid and,
 * to hold the grid against something that is not itself, the raw solids it was made from.
 */

/** how near to the place where one comes in nothing may be (beyond the walker's own radius) */
export const SPAWN_CLEAR = 0.6;

/** whether some node of a set is inside a zone on a surface near a height */
export function zoneReached(cells: Cells, seen: ReadonlySet<number>, zone: Zone, floor: number): boolean {
  for (const node of seen) {
    const n = cellOfNode(node);
    if (inZone(zone, centreX(cells, n), centreZ(cells, n)) && Math.abs(surfaceOfNode(cells, node) - floor) <= 1.2) return true;
  }
  return false;
}

export type Report = {
  /** by the name of each spawn: the taken cells near it, the nodes reached from it */
  spawns: { name: string; taken: number; reached: number }[];
  /** the spawns that are not in the component of the first */
  apart: string[];
  /** the doors (not absent), seats, chests and finds that cannot be touched from the first spawn */
  unreachable: string[];
  pockets: number;
  seen: Set<number>;
};

/** the report of a place; `skip` names things that are not meant to be reached on foot (and the test says why) */
export function reportOf(place: Place, skip: ReadonlySet<string> = new Set()): Report {
  const names = Object.keys(place.spawns);
  const report: Report = { spawns: [], apart: [], unreachable: [], pockets: 0, seen: new Set() };
  names.forEach((name, k) => {
    const s = place.spawns[name];
    const mine = reach(place.cells, s);
    if (k === 0) report.seen = mine;
    report.spawns.push({ name, taken: takenNear(place.cells, [s.x, s.floor, s.z], SPAWN_CLEAR), reached: mine.size });
    const n = cellOf(place.cells, s.x, s.z);
    if (k > 0 && !(n >= 0 && report.seen.has(nodeOf(place.cells, n, s.floor)))) report.apart.push(name);
  });
  const { cells } = place;
  for (const d of place.doors) if (d.state !== "absent" && !skip.has(`door ${d.id}`) && !zoneReached(cells, report.seen, d.zone, d.floor)) report.unreachable.push(`door ${d.id}`);
  for (const s of place.seats) if (!skip.has(`seat ${s.id}`) && !touchedFrom(cells, report.seen, s.at, TOUCH)) report.unreachable.push(`seat ${s.id}`);
  for (const c of place.chests) if (!touchedFrom(cells, report.seen, c.at, TOUCH)) report.unreachable.push(`chest ${c.id}`);
  for (const f of place.finds) if (!touchedFrom(cells, report.seen, f.at, TOUCH)) report.unreachable.push(`find ${f.id}`);
  report.pockets = pocketsOf(cells, report.seen);
  return report;
}

/** the solids by the block of the ground they touch, so a walker is held against the few that are near it and not against all */
export type Index = Map<string, Solid[]>;

export function indexOfSolids(solids: readonly Solid[]): Index {
  const out: Index = new Map();
  for (const s of solids) {
    const b = s.body;
    const [x0, x1, z0, z1] = b.shape === "box" ? [b.min[0], b.max[0], b.min[2], b.max[2]] : [b.at[0] - b.radius, b.at[0] + b.radius, b.at[2] - b.radius, b.at[2] + b.radius];
    for (let x = Math.floor(x0); x <= Math.floor(x1); x++) for (let z = Math.floor(z0); z <= Math.floor(z1); z++) out.set(`${x},${z}`, [...(out.get(`${x},${z}`) ?? []), s]);
  }
  return out;
}

/** whether the middle of a walker is in, or within `gap` of (less than a block), a solid that stops it on the floor it stands on (a step does not stop it) */
export function insideSolid(index: Index, at: Stand, gap: number): Solid | null {
  const near: Solid[] = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near.push(...(index.get(`${Math.floor(at.x) + a},${Math.floor(at.z) + b}`) ?? []));
  for (const s of near) {
    const b = s.body;
    if (b.shape === "box" && b.step) continue;
    const [lo, hi] = b.shape === "box" ? [b.min[1], b.max[1]] : [b.at[1], b.at[1] + b.height];
    if (!(hi > at.floor + LOW && lo < at.floor + HIGH)) continue;
    const d = b.shape === "box" ? Math.hypot(Math.max(b.min[0] - at.x, 0, at.x - b.max[0]), Math.max(b.min[2] - at.z, 0, at.z - b.max[2])) : Math.max(0, Math.hypot(at.x - b.at[0], at.z - b.at[2]) - b.radius);
    if (d < gap) return s;
  }
  return null;
}

export type Wandered = { taken: number; outside: number; hit: string[]; home: boolean; moved: number };

/** the nearest the middle of a walker may come to a solid: a tenth of a block, much less than the cell the grid keeps it by */
const CLOSEST = 0.1;

/**
 * a walker that goes at random from the first place where one comes in: a heading it keeps for a few steps and then chooses again, steps of a tenth to half a block, the walls pushed against.
 * it counts the times it stood in a taken cell or off the grid, the solids it came within a tenth of the middle of, and whether the place where one comes in is still reached from where it ends
 */
export function wander(place: Place, seed: number, steps: number, seen: ReadonlySet<number>, index: Index): Wandered {
  const rng = makeRng(seed);
  const first = place.spawns[Object.keys(place.spawns)[0]];
  const at: Stand = { x: first.x, z: first.z, floor: first.floor };
  const out: Wandered = { taken: 0, outside: 0, hit: [], home: false, moved: 0 };
  let heading = between(rng, 0, Math.PI * 2);
  for (let k = 0; k < steps; k++) {
    if (rng() < 0.15) heading = between(rng, 0, Math.PI * 2);
    const length = between(rng, 0.1, 0.5);
    out.moved += slide(place.cells, at, Math.cos(heading) * length, Math.sin(heading) * length);
    if (!canStand(place.cells, at.x, at.z, at.floor)) out.taken++;
    const hit = insideSolid(index, at, CLOSEST);
    if (hit) out.hit.push(hit.part);
  }
  const c = place.cells;
  if (at.x < c.x0 || at.z < c.z0 || at.x > c.x0 + c.w * CELL || at.z > c.z0 + c.h * CELL) out.outside++;
  // the end is reached from the first place when its node is in the set reached from there (a step goes back as it came)
  const n = cellOf(c, at.x, at.z);
  out.home = n >= 0 && seen.has(nodeOf(c, n, at.floor));
  return out;
}
