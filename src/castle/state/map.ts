import { LINKS, type DoorId, type RoomId } from "../ids";
import type { CastleState } from "../types";
import { doorPassable, hasChest, roomStaged } from "./rules";

/**
 * the small map of the castle, as data: where each room stands on the plan, which rooms are joined by a door, and what each shows for a state (50-UNLOCK.md, section 4). the plan is the scheme
 * of the rooms with the sides of the world as they are in the castle (the greenhouse in the west, the star tower in the east, the gate to the south), with no numbers. a room is a box, or its own
 * shape in the plan (the throne room a cross, the star tower an octagon, the nest a circle). nothing here draws and nothing here is a word: the page names the rooms from the approved files.
 */

export type MapForm = "box" | "cross" | "octagon" | "circle";

/** the plan is a grid: the width of each column in shares (the narrow ones carry the lines of the doors), and the number of rows */
export const MAP_COLUMNS: readonly number[] = [1.3, 0.35, 1.5, 0.35, 1.3];
export const MAP_ROWS = 3;

/** where a room stands: its first column, how many columns it takes, its row (all from 1) */
export type MapPlace = { room: RoomId; col: number; span: number; row: number; form: MapForm };

export const MAP_PLACES: readonly MapPlace[] = [
  { room: "greenhouse", col: 1, span: 1, row: 1, form: "box" },
  { room: "throne", col: 3, span: 1, row: 1, form: "cross" },
  { room: "tower", col: 5, span: 1, row: 1, form: "octagon" },
  { room: "kitchen", col: 1, span: 1, row: 2, form: "box" },
  { room: "vestibule", col: 3, span: 1, row: 2, form: "box" },
  { room: "library", col: 5, span: 1, row: 2, form: "box" },
  { room: "bedroom", col: 1, span: 2, row: 3, form: "box" },
  { room: "nest", col: 3, span: 1, row: 3, form: "circle" },
  { room: "music", col: 4, span: 2, row: 3, form: "box" },
];

/** a line of the plan: a door between two rooms (the way in from outside is not a line) */
export type MapLink = { door: DoorId; from: RoomId; to: RoomId };

export const MAP_LINKS: readonly MapLink[] = (Object.keys(LINKS) as DoorId[]).flatMap((door) => {
  const { from, to } = LINKS[door];
  return from === "outside" ? [] : [{ door, from, to }];
});

/** the middle of a room on the plan as shares of its width and height, 0 to 1 */
export function centreOf(place: MapPlace): { x: number; y: number } {
  const total = MAP_COLUMNS.reduce((sum, width) => sum + width, 0);
  const before = MAP_COLUMNS.slice(0, place.col - 1).reduce((sum, width) => sum + width, 0);
  const across = MAP_COLUMNS.slice(place.col - 1, place.col - 1 + place.span).reduce((sum, width) => sum + width, 0);
  return { x: (before + across / 2) / total, y: (place.row - 1 / 2) / MAP_ROWS };
}

/** what a shown room is: shut (its outline and a lock) or open (filled) */
export type MapStatus = "locked" | "open";
/** the chest of a room: none, shut and easy, shut and hard (the diamond is red), open */
export type MapChest = "none" | "shut" | "hard" | "done";

export type MapRoom = MapPlace & {
  status: MapStatus;
  chest: MapChest;
  /** the finds are found: a star */
  found: boolean;
  /** the room the child is in */
  here: boolean;
};

/**
 * the rooms the map shows for a state: only those whose stage is built. a room is open when the door into it can be walked through, else it is shut (a lock). the marks of the chest and the
 * finds are on open rooms only, for in a shut room there is nothing to do yet. `hard` says whether the chest of a room is a hard one.
 */
export function mapOf(state: CastleState, here: RoomId | null, hard: (room: RoomId) => boolean): MapRoom[] {
  return MAP_PLACES.filter((place) => roomStaged(state, place.room)).map((place) => {
    const link = (Object.keys(LINKS) as DoorId[]).find((door) => LINKS[door].to === place.room);
    const open = link !== undefined && doorPassable(state, link);
    const chest: MapChest = !open || !hasChest(place.room) ? "none" : state.chests.includes(place.room) ? "done" : hard(place.room) ? "hard" : "shut";
    return { ...place, status: open ? "open" : "locked", chest, found: open && hasChest(place.room) && state.finds.includes(place.room), here: here === place.room };
  });
}

/* ---------- going through the rooms one after another (the view of the castle from inside): the same rooms the map shows, in the order of the plan ---------- */

/** the rooms that can be gone into: the open ones */
export const openRooms = (rooms: readonly MapRoom[]): RoomId[] => rooms.filter((room) => room.status === "open").map((room) => room.room);

/** the room the inside opens on: the one asked for when it is open, else the first open one; null when none is open */
export function roomToEnter(rooms: readonly MapRoom[], wanted: RoomId | null): RoomId | null {
  const open = openRooms(rooms);
  return wanted !== null && open.includes(wanted) ? wanted : (open[0] ?? null);
}

/** the open room after (`by` 1) or before (`by` -1) a room, round the list; null when there is no other */
export function roomBeside(rooms: readonly MapRoom[], room: RoomId | null, by: 1 | -1): RoomId | null {
  const open = openRooms(rooms);
  if (open.length === 0) return null;
  const at = room === null ? -1 : open.indexOf(room);
  if (at < 0) return open[0];
  const next = open[(at + by + open.length) % open.length];
  return next === room ? null : next;
}

/** the lines that can be drawn: both rooms are shown */
export function linksOf(rooms: readonly MapRoom[]): MapLink[] {
  return MAP_LINKS.filter((link) => rooms.some((room) => room.room === link.from) && rooms.some((room) => room.room === link.to));
}
