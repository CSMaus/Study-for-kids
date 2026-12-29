import { CHEST_ROOMS, DOOR_IDS, LINKS, ROOM_IDS, ROOM_STAGE, type DoorId, type RoomId } from "../ids";
import type { CastleState, Layers } from "../types";
import { keep, rampOf, unramped, type Bridge } from "../burrow/hall/bridge";
import { BURROW_CHEST_VERSION, BURROW_VERSION, RAMP_VERSION, RUNES_VERSION, burrowOf, riddleOf } from "./shape";

/**
 * what the state of the castle says, and the three openings that a child makes in rooms: a seal taken off a door, a chest opened, the finds found (50-UNLOCK.md, sections 2 and 3). the state is a
 * set, so an opening is made of one more member, in any order, any number of times, and each is of its own: a door does not open a chest, and the finds do not need the chest.
 */

/** the room a door leads to: every room has one link that leads into it */
export const doorInto = (room: RoomId): DoorId => DOOR_IDS.find((id) => LINKS[id].to === room) ?? DOOR_IDS[0];

/** whether the stage that makes a room is built: the room is there, to be seen from the plan and to be walked in once its door lets */
export const roomStaged = (state: CastleState, room: RoomId): boolean => state.built.includes(ROOM_STAGE[room]);

/** whether a room can be entered: its stage is built, and for the two rooms of the annexes the annex is too */
export function roomBuilt(state: CastleState, room: RoomId): boolean {
  if (!roomStaged(state, room)) return false;
  return room === "greenhouse" || room === "tower" ? state.annexes.includes(room) : true;
}

/** whether the seal is still on a door: it began sealed and has not been taken off */
export const doorSealed = (state: CastleState, door: DoorId): boolean => LINKS[door].sealed && !state.unsealed.includes(door);

/** a door can be walked through when both its sides are built and it is not sealed, or its seal is off; the outside is always built */
export function doorPassable(state: CastleState, door: DoorId): boolean {
  const { from, to } = LINKS[door];
  return (from === "outside" || roomBuilt(state, from)) && roomBuilt(state, to) && !doorSealed(state, door);
}

/** whether a room has a chest, a set and finds; the vestibule and the nest have all of theirs at once */
export const hasChest = (room: RoomId): boolean => CHEST_ROOMS.includes(room);

/** which layers of a room are shown: what is there at once always, the set when the chest is open, the finds when they are found; a room with no chest shows all */
export function layersOf(state: CastleState, room: RoomId): Layers {
  const chest = hasChest(room);
  return { always: true, set: !chest || state.chests.includes(room), finds: !chest || state.finds.includes(room) };
}

/** whether the diamond is over the chest of a room: it has a chest and the chest is shut */
export const chestShut = (state: CastleState, room: RoomId): boolean => hasChest(room) && !state.chests.includes(room);

/** the doors that begin sealed */
export const SEALED_DOORS: readonly DoorId[] = DOOR_IDS.filter((id) => LINKS[id].sealed);

const added = <T extends string>(all: readonly T[], list: readonly T[], one: T): T[] => all.filter((id) => id === one || list.includes(id));

/** the state with the seal off a door (a door that was never sealed is left as it is) */
export const unsealDoor = (state: CastleState, door: DoorId): CastleState => (LINKS[door].sealed ? { ...state, unsealed: added(DOOR_IDS, state.unsealed, door) } : state);

/** the state with the chest of a room open (a room with no chest is left as it is) */
export const openChest = (state: CastleState, room: RoomId): CastleState => (hasChest(room) ? { ...state, chests: added(CHEST_ROOMS, state.chests, room) } : state);

/** the riddle of the burrow's bridge as a state holds it: the fresh one when the state has none */
export const bridgeOf = (state: CastleState): Bridge => riddleOf(state.burrow);

/** the state with the riddle of the burrow's bridge as it is now (the riddle as one finds it is not written); the very state when it holds that riddle already */
export function withBridge(state: CastleState, bridge: Bridge): CastleState {
  // (the ramp to the ledge is written as a part of its own, beside the text of the bridge)
  const burrow = burrowOf({ version: BURROW_VERSION, bridge: keep(unramped(bridge)), ramp: { version: RAMP_VERSION, laid: rampOf(bridge) }, chest: state.burrow?.chest });
  const { burrow: was, ...rest } = state;
  if (was?.bridge === burrow?.bridge && JSON.stringify(was?.ramp) === JSON.stringify(burrow?.ramp)) return state;
  return burrow ? { ...rest, burrow } : rest;
}

/** whether the chest on the ledge of the burrow's hall is open */
export const burrowChestOpen = (state: CastleState): boolean => state.burrow?.chest?.open === true;

/** the state with the chest on the ledge of the burrow's hall open; the very state when it is open already */
export function openBurrowChest(state: CastleState): CastleState {
  if (burrowChestOpen(state)) return state;
  const burrow = burrowOf({ version: BURROW_VERSION, bridge: keep(unramped(bridgeOf(state))), ...state.burrow, chest: { version: BURROW_CHEST_VERSION, open: true } });
  return burrow ? { ...state, burrow } : state;
}

/** how many riddles of the rune gate are solved, and the state with one more */
export const runesSolved = (state: CastleState): number => state.runes?.solved ?? 0;
export const solveRune = (state: CastleState): CastleState => ({ ...state, runes: { version: RUNES_VERSION, solved: runesSolved(state) + 1 } });

/** the state with the finds of a room found (a room with no finds is left as it is) */
export const findIn = (state: CastleState, room: RoomId): CastleState => (hasChest(room) ? { ...state, finds: added(CHEST_ROOMS, state.finds, room) } : state);

/** every opening of the castle that a child can make, as a function of the state: the four sealed doors, the seven chests, the seven finds */
export type Opening = { kind: "door"; door: DoorId } | { kind: "chest"; room: RoomId } | { kind: "finds"; room: RoomId };

export const OPENINGS: readonly Opening[] = [
  ...SEALED_DOORS.map((door): Opening => ({ kind: "door", door })),
  ...CHEST_ROOMS.map((room): Opening => ({ kind: "chest", room })),
  ...CHEST_ROOMS.map((room): Opening => ({ kind: "finds", room })),
];

export function open(state: CastleState, opening: Opening): CastleState {
  switch (opening.kind) {
    case "door":
      return unsealDoor(state, opening.door);
    case "chest":
      return openChest(state, opening.room);
    case "finds":
      return findIn(state, opening.room);
  }
}

/** whether an opening is made in a state */
export function isOpen(state: CastleState, opening: Opening): boolean {
  switch (opening.kind) {
    case "door":
      return !doorSealed(state, opening.door);
    case "chest":
      return state.chests.includes(opening.room);
    case "finds":
      return state.finds.includes(opening.room);
  }
}

/** the rooms that a state shows, in the order of the castle's list */
export const roomsStaged = (state: CastleState): RoomId[] => ROOM_IDS.filter((room) => roomStaged(state, room));
