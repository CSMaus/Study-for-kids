import { LINKS, ROOM_STAGE, type AnnexId, type DoorId, type RoomId } from "../ids";
import type { PartId } from "../outer/castle/data";
import { ROOM_DATA } from "../rooms/registry";
import type { Door, RoomData, Vec3, View, Wall } from "../types";
import type { Item } from "./series";

/**
 * where the picture is turned for an item (12-BUILD.md, section 3: "on each item of the series the view puts the fly-round camera where the change happened"): the empty site for the
 * start, the castle seen from outside for a building and an annex, and for a seal, a chest and finds the room they are in, with the camera on the door, the chest or the finds. a room
 * that has no drawing yet is not an error of this file: the page falls back to the castle from outside (`outerOf`).
 */

/** what changes in the room: the layer of the set (the chest) or of the finds, or the seal of a door */
export type RoomEffect = { layer: "set" | "finds" } | { door: DoorId };

export type Look =
  | { kind: "site" }
  /** all of the castle that stands, from outside: what the view opens on, whatever was built last */
  | { kind: "whole" }
  /** the castle from outside, turned to these parts one after the other */
  | { kind: "outer"; parts: readonly PartId[] }
  /** a room with the camera at `view`; `adds` is whether the effect comes into the room (an item done) or goes out of it (an item taken back) */
  | { kind: "room"; room: RoomId; view: View; effect: RoomEffect; adds: boolean };

/** how far in front of a door the camera stands, how far above the middle of the door, and where on the door it looks (a part of its height) */
const DOOR_BACK = 14;
const DOOR_RISE = 1.6;
const DOOR_MIDDLE = 0.55;
/** how far from a chest or the finds the camera stands toward the middle of the room, how high it is, and how high above the floor it looks */
const SPOT_BACK = 10;
const SPOT_HEIGHT = 5.5;
const SPOT_LOOKS = 1;
/** the way into the room from each wall, as x and z */
const INWARD: Readonly<Record<Wall, readonly [number, number]>> = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] };

/** the camera on a door, from inside its room: in front of the door, a little above its middle, looking at it */
export function doorView(door: Door): View {
  const [x, , z] = door.at;
  const [, height] = door.size;
  const [ix, iz] = INWARD[door.wall];
  const middle = height * DOOR_MIDDLE;
  return { position: [x + ix * DOOR_BACK, middle + DOOR_RISE, z + iz * DOOR_BACK], target: [x, middle, z] };
}

/** the camera on a place of the floor (a chest, the finds): toward the middle of the room from it, high, looking down at it */
export function spotView(at: Vec3): View {
  const [x, , z] = at;
  const length = Math.hypot(x, z);
  // a place at the very middle is seen from the south
  const [dx, dz] = length > 1 ? [-x / length, -z / length] : [0, 1];
  return { position: [x + dx * SPOT_BACK, SPOT_HEIGHT, z + dz * SPOT_BACK], target: [x, SPOT_LOOKS, z] };
}

/** the middle of the places of the finds of a room, or of its chest when it has no finds */
function findsAt(data: RoomData): Vec3 {
  const spots = data.finds.length > 0 ? data.finds.map((f) => f.at) : data.chests.map((c) => c.at);
  const count = Math.max(spots.length, 1);
  return [spots.reduce((s, p) => s + p[0], 0) / count, 0, spots.reduce((s, p) => s + p[2], 0) / count];
}

/** the parts of the castle a room is seen from outside as: the annex for the two rooms of the annexes, the stage that makes the room for the others */
export function outerOf(room: RoomId): PartId[] {
  return room === "greenhouse" || room === "tower" ? [room as AnnexId] : [ROOM_STAGE[room]];
}

function inRoom(room: RoomId, effect: RoomEffect, adds: boolean, rooms: Readonly<Partial<Record<RoomId, RoomData>>>): Look {
  const data = rooms[room];
  if (!data) return { kind: "outer", parts: outerOf(room) };
  if ("door" in effect) {
    const door = data.doors.find((d) => d.id === effect.door);
    return door ? { kind: "room", room, view: doorView(door), effect, adds } : { kind: "outer", parts: outerOf(room) };
  }
  const at = effect.layer === "set" ? (data.chests[0]?.at ?? findsAt(data)) : findsAt(data);
  return { kind: "room", room, view: spotView(at), effect, adds };
}

/** where to look for an item: `adds` is false when the item is taken back, so the change goes out of the picture; no item is the empty site */
export function lookOf(item: Item | null, adds: boolean, rooms: Readonly<Partial<Record<RoomId, RoomData>>> = ROOM_DATA): Look {
  if (!item) return { kind: "site" };
  switch (item.kind) {
    case "step":
      return { kind: "outer", parts: item.stages };
    case "annex":
      return { kind: "outer", parts: [item.id] };
    case "door":
      return inRoom(LINKS[item.id].from as RoomId, { door: item.id }, adds, rooms);
    case "chest":
      return inRoom(item.room, { layer: "set" }, adds, rooms);
    case "finds":
      return inRoom(item.room, { layer: "finds" }, adds, rooms);
  }
}

/** a look as a text: two looks with the same text are the same look */
export function lookKey(look: Look): string {
  return JSON.stringify(look);
}
