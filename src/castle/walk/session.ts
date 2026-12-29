import type { PictureId } from "../ids";
import { CELL, takenNear } from "../kit/reach";
import { COVERED } from "./access";
import { COVER_IN, COVER_OUT, EJECT_REACH, EYE, FOG_IN, FOG_OUT, LAND_REACH, POCKET_CELLS, SAFE_CLEAR, SAFE_EVERY, SAID_SECONDS, STUCK_MOVE, STUCK_SECONDS } from "./tuning";
import { canStand, cellOfNode, centreX, centreZ, floorAtPoint, reach, surfaces, type Stand } from "./grid";
import { inZone, type DoorSpot, type Place, type PlaceId, type Spawn } from "./place";
import { eject, inWater, putAt, sit, standsOn, stepWalker, walkerAt, type Intent, type WalkEvent, type Walker } from "./walker";
import type { Seat } from "../types";

/**
 * the walk as a whole, with nothing drawn (40-WALK.md, section 4): the place the child is in, the child, and what happens at a door. a child that walks into the doorway of an open door fogs the
 * screen in 0.3 of a second; the page brings the next place and says so (`arrive`); the child stands at the paired door, looking into the room, and the fog clears. a sealed door does not
 * open: the child is told so, and the picture over it is named, for the page to light. with less motion the fog is at once whole and at once gone.
 *
 * the hero is never left caught (I10): while it walks the last safe point is kept (open ground, clear of the doorways), and a hero that stands where it cannot stand, or that is asked to walk
 * and cannot leave a pocket of the ground, is put back there (`rescue`).
 */

export type Phase = "walk" | "in" | "wait" | "out";
export type Said = { id: string; picture: PictureId | null; left: number };

export type Session = {
  place: Place;
  walker: Walker;
  phase: Phase;
  /** how thick the fog of the door is, 0 to 1 */
  fog: number;
  /** the door the child went into: where it leads and by which door one comes out of there */
  going: { to: PlaceId; door: string } | null;
  /** the screen of the last passage is the cover of a long one (the castle's entrance, the way to the dragon's tower), not the fog of a door; it stays while that screen clears */
  cover: boolean;
  said: Said | null;
  /** the sealed door the child is in the doorway of now, so it is told once for each time it comes to it */
  at: string | null;
  /** where one came into the place: the hero is put back here when there is no safe point */
  home: Spawn;
  /** the last safe point of the place, or null when none was found yet */
  safe: Stand | null;
  /** the seconds since the safe point was last looked for */
  safeClock: number;
  /** how long the hero has been asked to walk without getting anywhere, and where that began */
  stuck: { t: number; x: number; z: number };
  /** how many times the hero was put back */
  rescued: number;
  /** what the walker did that others hear, until the page takes it */
  events: WalkEvent[];
};

export const SEALED_LINE = "walk.sealed";

/** how far from the edge of a doorway a safe point is, so a hero put back there does not go through the door */
const SAFE_FROM_DOOR = 0.5;

const spawnOf = (place: Place, by: string): Spawn => place.spawns[by] ?? place.spawns[Object.keys(place.spawns)[0]];

/** a session in a place, with the child at the place where one comes in by `by` (or the first the place has) */
export function createSession(place: Place, by: string): Session {
  const spawn = spawnOf(place, by);
  const s: Session = { place, walker: walkerAt(spawn), phase: "walk", fog: 0, going: null, cover: false, said: null, at: null, home: spawn, safe: null, safeClock: 0, stuck: { t: 0, x: spawn.x, z: spawn.z }, rescued: 0, events: [] };
  markSafe(s);
  return s;
}

/** the door whose doorway the walker's middle is in, on the floor of it */
export function doorAt(place: Place, w: Pick<Walker, "x" | "z" | "floor">): DoorSpot | null {
  return place.doors.find((d) => inZone(d.zone, w.x, w.z) && Math.abs(d.floor - w.floor) <= 1) ?? null;
}

const nearDoor = (place: Place, w: Stand): boolean =>
  place.doors.some((d) => Math.abs(d.floor - w.floor) <= 1 && w.x >= d.zone.x0 - SAFE_FROM_DOOR && w.x <= d.zone.x1 + SAFE_FROM_DOOR && w.z >= d.zone.z0 - SAFE_FROM_DOOR && w.z <= d.zone.z1 + SAFE_FROM_DOOR);

/** whether a hero may be put back at a point: it can stand there, nothing is within the clear radius of it, no doorway is near, and it is not in the water (one is put on the bank) */
export function isSafe(place: Place, at: Stand): boolean {
  return canStand(place.cells, at.x, at.z, at.floor) && takenNear(place.cells, [at.x, at.floor, at.z], SAFE_CLEAR) === 0 && !nearDoor(place, at) && !inWater(place, at);
}

/** the point the hero stands on is kept as the safe one, when it is safe */
function markSafe(s: Session): void {
  const w = s.walker;
  if (w.sitting || w.lift > 0 || w.perched) return;
  const here: Stand = { x: w.x, z: w.z, floor: w.floor };
  if (isSafe(s.place, here)) s.safe = here;
}

/** the hero is put back at the last safe point of the place, or where one came in when there is none; it keeps its look */
export function rescue(s: Session): void {
  const w = s.walker;
  const to: Stand = s.safe && canStand(s.place.cells, s.safe.x, s.safe.z, s.safe.floor) ? s.safe : s.home;
  if (w.sitting) w.sitting = null;
  w.x = to.x;
  w.z = to.z;
  w.floor = to.floor;
  w.eye = to.floor + EYE;
  w.lift = 0;
  w.rise = 0;
  w.perched = false;
  w.gait = "stand";
  s.stuck = { t: 0, x: w.x, z: w.z };
  s.rescued++;
}

/** whether the ground the hero can reach from where it stands is a pocket: a few cells with no open door in them */
export function inPocket(place: Place, at: Stand): boolean {
  const seen = reach(place.cells, at, POCKET_CELLS);
  if (seen.size > POCKET_CELLS) return false;
  for (const node of seen) {
    const n = cellOfNode(node);
    const x = centreX(place.cells, n);
    const z = centreZ(place.cells, n);
    if (place.doors.some((d) => d.state === "open" && inZone(d.zone, x, z))) return false;
  }
  return true;
}

/**
 * where the hero is set down for a point pressed on the map of the world: the point itself when it may be stood on safely (open ground, clear of walls and doorways, not a pocket), else
 * the nearest such point within `most` blocks (the bank by the water, the yard by a house); a point off the grid is taken to its edge first. null when there is none that near.
 */
export function landOn(place: Place, x: number, z: number, most: number = LAND_REACH): Stand | null {
  const c = place.cells;
  const half = CELL / 2;
  const px = Math.min(Math.max(x, c.x0 + half), c.x0 + c.w * CELL - half);
  const pz = Math.min(Math.max(z, c.z0 + half), c.z0 + c.h * CELL - half);
  const good = (at: Stand): boolean => isSafe(place, at) && !inPocket(place, at);
  const exact: Stand = { x: px, z: pz, floor: floorAtPoint(c, px, pz, 0) };
  if (good(exact)) return exact;
  const i0 = Math.floor((px - c.x0) / CELL);
  const j0 = Math.floor((pz - c.z0) / CELL);
  const span = Math.ceil(most / CELL);
  const near: { n: number; gap: number }[] = [];
  for (let a = Math.max(0, i0 - span); a <= Math.min(c.w - 1, i0 + span); a++) {
    for (let b = Math.max(0, j0 - span); b <= Math.min(c.h - 1, j0 + span); b++) {
      const n = b * c.w + a;
      const gap = Math.hypot(centreX(c, n) - px, centreZ(c, n) - pz);
      if (gap <= most && surfaces(c, n).length > 0) near.push({ n, gap });
    }
  }
  near.sort((p, q) => p.gap - q.gap || p.n - q.n);
  for (const { n } of near) {
    const cx = centreX(c, n);
    const cz = centreZ(c, n);
    const at: Stand = { x: cx, z: cz, floor: floorAtPoint(c, cx, cz, 0) };
    if (good(at)) return at;
  }
  // a point far from all ground that is walked (a corner of the grid behind the ridge of the sea, or behind a mountain): it is brought toward where one comes into the place, a
  // reach at a time, until ground is near it
  const home = Object.values(place.spawns)[0];
  const gap = home ? Math.hypot(home.x - px, home.z - pz) : 0;
  if (home && gap > most) return landOn(place, px + ((home.x - px) / gap) * most, pz + ((home.z - pz) / gap) * most, most);
  return null;
}

/** the watch over a hero that walks: the safe point is kept, and a hero that fell out of the ground or cannot leave a pocket is put back; true when it was */
function keepFree(s: Session, intent: Intent, dt: number): boolean {
  const w = s.walker;
  if (w.sitting) {
    s.stuck.t = 0;
    return false;
  }
  if (!standsOn(s.place, w)) {
    rescue(s);
    return true;
  }
  s.safeClock += dt;
  if (s.safeClock >= SAFE_EVERY) {
    s.safeClock = 0;
    markSafe(s);
  }
  const wants = intent.forward !== 0 || intent.right !== 0;
  // a hero on the top of a thing has the fall from it for a way out
  if (!wants || w.perched || Math.hypot(w.x - s.stuck.x, w.z - s.stuck.z) > STUCK_MOVE) {
    s.stuck = { t: 0, x: w.x, z: w.z };
    return false;
  }
  s.stuck.t += dt;
  if (s.stuck.t < STUCK_SECONDS) return false;
  s.stuck.t = 0;
  if (!inPocket(s.place, w)) return false;
  // a safe point that is in a pocket itself is no way out: the hero goes back to where one comes in
  if (s.safe && inPocket(s.place, s.safe)) s.safe = null;
  rescue(s);
  return true;
}

/**
 * one frame of the walk: the child is moved while it walks, a door that it is in is entered or said to be sealed, the fog thickens or clears, and what was said fades. the answer is whether
 * anything the picture shows changed (the child moved, the fog moved).
 */
export function advance(s: Session, intent: Intent, dt: number, still: boolean): boolean {
  if (s.said) {
    s.said.left -= dt;
    if (s.said.left <= 0) s.said = null;
  }
  if (s.phase === "in") {
    s.fog = still ? 1 : Math.min(1, s.fog + dt / (s.cover ? COVER_IN : FOG_IN));
    if (s.fog >= 1) s.phase = "wait";
    return true;
  }
  if (s.phase === "wait") return false;
  if (s.phase === "out") {
    s.fog = still ? 0 : Math.max(0, s.fog - dt / (s.cover ? COVER_OUT : FOG_OUT));
    if (s.fog <= 0) s.phase = "walk";
    return true;
  }
  let changed = stepWalker(s.place, s.walker, intent, dt, still, s.events);
  const found = s.walker.sitting ? null : doorAt(s.place, s.walker);
  // a door that is gone through with the key is no doorway to walk through: the hero stands in it and is told what the key does (WalkView.tsx, `actOf`)
  const door = found?.key && found.state === "open" ? null : found;
  // a hero in a doorway is the door's (it goes through, or is told the door is sealed); anywhere else it is watched over
  if (door === null) {
    s.at = null;
    if (keepFree(s, intent, dt)) changed = true;
  } else if (door.state === "open" && s.going === null) {
    begin(s, door.to, door.id, still);
    return true;
  } else if (door.state === "sealed" && s.at !== door.id) {
    s.at = door.id;
    s.said = { id: SEALED_LINE, picture: door.picture ?? null, left: SAID_SECONDS };
    changed = true;
  }
  return changed;
}

/** the passage begins: where it leads, by which link, and the screen it is gone with (the cover of a long passage, else the fog of a door) */
function begin(s: Session, to: PlaceId, door: string, still: boolean): void {
  s.going = { to, door };
  s.cover = (COVERED as readonly string[]).includes(door);
  s.phase = "in";
  s.fog = still ? 1 : s.fog;
}

/**
 * the child pressed the key of action at a door that is gone through with the key (the castle's entrance), or touched a sign that takes one by its link (the statuette of the dragon): it
 * goes by that door or link as if it had walked into a doorway; the answer is whether it went (the door is open, or the sign is there, and the child walks and is not on its way through
 * another)
 */
export function goBy(s: Session, door: string, still: boolean): boolean {
  const spot = s.place.doors.find((d) => d.id === door && d.state === "open") ?? s.place.signs?.find((x) => x.door === door);
  if (!spot || s.phase !== "walk" || s.going !== null || s.walker.sitting) return false;
  begin(s, spot.to, door, still);
  return true;
}

/**
 * the child pressed the key of action at a way that is no door of the grid (the open slit of the old stump, which leads down into the burrow: the stump itself knows when it is open and
 * whether the hero stands in its mouth): it goes to the place by the way of that name, as by a door; the answer is whether it went
 */
export function goTo(s: Session, to: PlaceId, by: string, still: boolean): boolean {
  if (s.phase !== "walk" || s.going !== null || s.walker.sitting) return false;
  begin(s, to, by, still);
  return true;
}

/** the next place is brought: the child is put at the door it comes out of there, and the fog clears (at once with less motion) */
export function arrive(s: Session, place: Place, by: string, still: boolean): void {
  s.place = place;
  const spawn = spawnOf(place, by);
  putAt(s.walker, spawn);
  s.going = null;
  s.at = null;
  s.phase = still ? "walk" : "out";
  s.fog = still ? 0 : 1;
  s.home = spawn;
  s.safe = null;
  s.safeClock = 0;
  s.stuck = { t: 0, x: spawn.x, z: spawn.z };
  markSafe(s);
}

/** a change in the place the child is in (a set came, a find was found, the dragon sat down): the place is replaced and the child, if it is in a taken cell, is moved the nearest way out */
export function retarget(s: Session, place: Place, home: string): boolean {
  s.place = place;
  const spawn = spawnOf(place, home);
  // the place where one came in may be taken now: the hero that has no safe point is put back where one comes in now
  if (!canStand(place.cells, s.home.x, s.home.z, s.home.floor)) s.home = spawn;
  if (s.safe && !isSafe(place, s.safe)) s.safe = null;
  return eject(place, s.walker, EJECT_REACH, spawn);
}

/** the child sits on a seat that is within its touch; the answer is whether it did */
export function sitOn(s: Session, seat: Seat): boolean {
  return s.phase === "walk" && sit(s.walker, seat);
}
