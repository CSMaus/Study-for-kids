import type { PictureId } from "../ids";
import { EJECT_REACH, FOG_IN, FOG_OUT, SAID_SECONDS } from "./tuning";
import { inZone, type DoorSpot, type Place, type PlaceId } from "./place";
import { eject, putAt, sit, stepWalker, walkerAt, type Intent, type Walker } from "./walker";
import type { Seat } from "../types";

/**
 * the walk as a whole, with nothing drawn (40-WALK.md, section 4): the place the child is in, the child, and what happens at a door. a child that walks into the doorway of an open door fogs the
 * screen in 0.3 of a second; the page brings the next place and says so (`arrive`); the child stands at the paired door, looking into the room, and the fog clears. a sealed door does not
 * open: the child is told so, and the picture over it is named, for the page to light. with less motion the fog is at once whole and at once gone.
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
  said: Said | null;
  /** the sealed door the child is in the doorway of now, so it is told once for each time it comes to it */
  at: string | null;
};

export const SEALED_LINE = "walk.sealed";

/** a session in a place, with the child at the place where one comes in by `by` (or the first the place has) */
export function createSession(place: Place, by: string): Session {
  const spawn = place.spawns[by] ?? place.spawns[Object.keys(place.spawns)[0]];
  return { place, walker: walkerAt(spawn), phase: "walk", fog: 0, going: null, said: null, at: null };
}

/** the door whose doorway the walker's middle is in, on the floor of it */
export function doorAt(place: Place, w: Pick<Walker, "x" | "z" | "floor">): DoorSpot | null {
  return place.doors.find((d) => inZone(d.zone, w.x, w.z) && Math.abs(d.floor - w.floor) <= 1) ?? null;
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
    s.fog = still ? 1 : Math.min(1, s.fog + dt / FOG_IN);
    if (s.fog >= 1) s.phase = "wait";
    return true;
  }
  if (s.phase === "wait") return false;
  if (s.phase === "out") {
    s.fog = still ? 0 : Math.max(0, s.fog - dt / FOG_OUT);
    if (s.fog <= 0) s.phase = "walk";
    return true;
  }
  let changed = stepWalker(s.place, s.walker, intent, dt, still);
  const door = s.walker.sitting ? null : doorAt(s.place, s.walker);
  if (door === null) s.at = null;
  else if (door.state === "open" && s.going === null) {
    s.going = { to: door.to, door: door.id };
    s.phase = "in";
    s.fog = still ? 1 : s.fog;
    return true;
  } else if (door.state === "sealed" && s.at !== door.id) {
    s.at = door.id;
    s.said = { id: SEALED_LINE, picture: door.picture ?? null, left: SAID_SECONDS };
    changed = true;
  }
  return changed;
}

/** the next place is brought: the child is put at the door it comes out of there, and the fog clears (at once with less motion) */
export function arrive(s: Session, place: Place, by: string, still: boolean): void {
  s.place = place;
  const spawn = place.spawns[by] ?? place.spawns[Object.keys(place.spawns)[0]];
  putAt(s.walker, spawn);
  s.going = null;
  s.at = null;
  s.phase = still ? "walk" : "out";
  s.fog = still ? 0 : 1;
}

/** a change in the place the child is in (a set came, a find was found, the dragon sat down): the place is replaced and the child, if it is in a taken cell, is moved the nearest way out */
export function retarget(s: Session, place: Place, home: string): boolean {
  s.place = place;
  return eject(place, s.walker, EJECT_REACH, place.spawns[home] ?? place.spawns[Object.keys(place.spawns)[0]]);
}

/** the child sits on a seat that is within its touch; the answer is whether it did */
export function sitOn(s: Session, seat: Seat): boolean {
  return s.phase === "walk" && sit(s.walker, seat);
}
