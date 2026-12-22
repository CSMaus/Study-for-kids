import { LINKS, ROOM_STAGE, STAGE_IDS, type AnnexId, type DoorId, type RoomId } from "../ids";
import type { CastleState, Door, RoomData, SignSpot } from "../types";

/**
 * what is open of the castle for a state of its progress (40-WALK.md, section 4): which rooms can be entered, and what a door is for the one who comes to it. a room can be entered once
 * the stage that makes it is built, and the rooms of the two annexes also once their annex is. a door of a room leads on when the room it leads to is open and its seal is off;
 * a sealed door is shown and does not open; a door whose room is not built is not there (a wall). nothing here reads a store: the state is given.
 */

/** the three things a door can be for the one who comes to it */
export type DoorState = "open" | "sealed" | "absent";

/** whether a room of the castle is open in a state of its progress */
export function roomOpen(room: RoomId, state: CastleState): boolean {
  if (!state.built.includes(ROOM_STAGE[room])) return false;
  return room === "greenhouse" ? state.annexes.includes("greenhouse") : room === "tower" ? state.annexes.includes("tower") : true;
}

/** whether a link's seal is still on: it began sealed and has not been taken off */
export function sealedIn(id: DoorId, state: CastleState): boolean {
  return LINKS[id].sealed && !state.unsealed.includes(id);
}

/**
 * what a door of a room is for a state: not there when the room it leads to is not open, sealed while its seal is on, open otherwise. the door to the outside is open when its room is.
 */
export function doorState(door: Door, state: CastleState): DoorState {
  if (door.to !== "outside" && !roomOpen(door.to, state)) return "absent";
  return sealedIn(door.id, state) ? "sealed" : "open";
}

/**
 * whether the seal of a door is what is drawn and stood against in a state (the parts `seal.<door>` of its room, and not the parts `open.<door>`): a door that begins sealed while its seal
 * is on (`sealed` is what the setting of the room says of it), and a door that begins open while the room it leads to is not there: a hole in the wall that has a plug of wall blocks
 * is shut by it until then. the class this closes: a doorway that leads on drawn as a wall, and a wall drawn as a doorway
 */
export function sealDrawn(door: Door, state: CastleState, sealed: boolean | undefined): boolean {
  return door.sealed ? (sealed ?? true) : doorState(door, state) === "absent";
}

/**
 * the links that are gone by with the cover of a long passage (the dusk of the loading screen with its words) and not with the quick fog of a door: the castle's entrance, both ways, and the
 * way between the statuette of the dragon in the vestibule and the top of the dragon's tower, both ways
 */
export const COVERED: readonly DoorId[] = ["entry", "gallery-nest"];

/** the room at the other end of the link of a sign, from the room that has the sign */
export function signLeadsTo(sign: SignSpot, from: RoomId): RoomId | "outside" {
  const link = LINKS[sign.door];
  return link.from === from ? link.to : link.from;
}

/** whether a sign of a room is there in a state: the room its link leads to is open (before that, what is drawn with it is not there) */
export function signOpen(sign: SignSpot, from: RoomId, state: CastleState): boolean {
  const to = signLeadsTo(sign, from);
  return to !== "outside" && roomOpen(to, state);
}

/**
 * what the picture of a room is told of each way of it in a state, as the parts `seal.<id>` and `open.<id>` show it: each door by `sealDrawn`, and each link of a sign (which has no doorway,
 * only the things drawn with the sign) shut while the room it leads to is not open. `sealed` is what the setting of the room says of its sealed doors
 */
export function shutWays(data: RoomData, state: CastleState, sealed: Readonly<Record<string, boolean>>): [DoorId, boolean][] {
  const out: [DoorId, boolean][] = data.doors.map((door) => [door.id, sealDrawn(door, state, sealed[door.id])]);
  for (const sign of data.signs ?? []) if (!data.doors.some((d) => d.id === sign.door)) out.push([sign.door, !signOpen(sign, data.id, state)]);
  return out;
}

/**
 * a state with the first `stages` stages built, the annexes that are given, and (when `done`) every seal off and every chest and find done: the castle at a point of its building,
 * for the checks that hold for every point of it
 */
export function stateAt(stages: number, annexes: readonly AnnexId[], done: boolean): CastleState {
  const everything = Object.keys(ROOM_STAGE) as RoomId[];
  return {
    version: 1,
    built: STAGE_IDS.slice(0, stages),
    annexes: [...annexes],
    unsealed: done ? (Object.keys(LINKS) as DoorId[]) : [],
    chests: done ? everything : [],
    finds: done ? everything : [],
    dragonAt: "nest",
  };
}
