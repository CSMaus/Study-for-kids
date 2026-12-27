import { isBurrow } from "../burrow/ids";
import { DOOR_IDS, LINKS, type DoorId, type RoomId } from "../ids";
import { chestShut, doorPassable } from "../state/rules";
import type { CastleState } from "../types";
import type { GroundName, Place, PlaceId } from "./place";

/**
 * the small map of the walk, as numbers (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, section 4): a picture of the whole place seen from straight above is drawn once for each change of it (mapshot.ts), a
 * square of it round the hero is laid on a sheet, and between two layings only the sheet is moved under a round window, so the hero stays in the middle. here is what of it is counted: which
 * ground a sheet covers, when it is laid again, where the sheet lies for a place of the hero, the marks on it, and where the child is led. north is up: the north of a room and of the world
 * is -z, the east is +x.
 */

/** how far from the hero the round window shows, in a room and in the world outside */
export const MAP_RADIUS_ROOM = 8;
export const MAP_RADIUS_WORLD = 18;
/** the picture is a square this many radii from its middle to its side, so the hero can walk a while before it is taken again */
export const MAP_SPAN = 2;
/** the hero went this share of a radius from the middle of the picture: it is taken again (at a whole radius the window would reach the edge of the picture) */
export const MAP_SLACK = 0.6;
/** the hero went up or down by this much: the floor it sees from above is another */
export const MAP_FLOOR_STEP = 1.2;
/** the marks and the goal are counted again at least this often (a door was opened, a chest found) */
export const MAP_LATEST = 4;
/** a mark is shown for a thing that is no more than this much above or under the floor of the hero */
export const MAP_MARK_REACH = 2.5;
const HALF_TURN = 180;
const WHOLE = 100;

/** the ground a picture covers: its middle, the floor it was taken for, and the radius the window shows */
export type MapShot = { place: PlaceId; x: number; z: number; floor: number; radius: number };

export type MapMarkKind = "seat" | "chest" | "opened" | "door" | "sealed";
/** a thing one can do something with, on the sheet: across and down as shares of the sheet, 0 to 1 */
export type MapMark = { id: string; kind: MapMarkKind; x: number; y: number };

/** where the child is led: the room whose chest waits, and the point of this place to go to for it (the chest itself, or the door on the way) */
export type MapGoal = { room: RoomId; at: readonly [number, number] | null };

/** what the page is told each frame: where the sheet lies (in hundredths of its own side), how the arrow is turned and where the mark of the goal is on the rim (degrees, clockwise from north) */
export type MapFrame = {
  place: PlaceId;
  /** the picture is on the canvas */
  taken: boolean;
  x: number;
  y: number;
  turn: number;
  goal: number | null;
  /** the room of the goal, for the line under the map */
  room: RoomId | null;
  marks: readonly MapMark[];
  /** the ground of the world outside the hero stands on, when it has a name of its own (the village, the sandbox, the river); null for the ground of the castle and in a room */
  ground: GroundName | null;
};

/** the named ground of a place a point is on: the first of the place's grounds that holds it (an edge is inside), or null */
export function groundAt(place: Pick<Place, "grounds">, x: number, z: number): GroundName | null {
  return place.grounds?.find((g) => x >= g.zone.x0 && x <= g.zone.x1 && z >= g.zone.z0 && z <= g.zone.z1)?.name ?? null;
}

type Stood = { x: number; z: number; floor: number; yaw: number };

export const radiusOf = (place: PlaceId): number => (place === "world" ? MAP_RADIUS_WORLD : MAP_RADIUS_ROOM);

/** the picture that would be taken now */
export const shotAt = (place: PlaceId, w: Stood): MapShot => ({ place, x: w.x, z: w.z, floor: w.floor, radius: radiusOf(place) });

/** whether the picture no longer shows where the hero is: none was taken, the place is another, the hero walked to the side of it or went to another floor */
export function isStale(shot: MapShot | null, place: PlaceId, w: Stood): boolean {
  if (shot === null || shot.place !== place) return true;
  const most = shot.radius * (MAP_SPAN - 1) * MAP_SLACK;
  return Math.abs(w.x - shot.x) > most || Math.abs(w.z - shot.z) > most || Math.abs(w.floor - shot.floor) > MAP_FLOOR_STEP;
}

/** a point of the place as shares of the sheet */
export function onSheet(shot: MapShot, x: number, z: number): { x: number; y: number } {
  const half = shot.radius * MAP_SPAN;
  return { x: (x - shot.x + half) / (half * 2), y: (z - shot.z + half) / (half * 2) };
}

/** a degree of the compass for a way on the ground: 0 is north (-z), a quarter turn is east (+x) */
export const bearing = (dx: number, dz: number): number => (Math.atan2(dx, -dz) * HALF_TURN) / Math.PI;

/** where the sheet lies and how the marks of the hero are turned */
export function frameOf(shot: MapShot | null, place: PlaceId, w: Stood, goal: MapGoal | null, marks: readonly MapMark[], ground: GroundName | null = null): MapFrame {
  const held = shot ?? shotAt(place, w);
  const at = onSheet(held, w.x, w.z);
  const away = goal?.at ? Math.hypot(goal.at[0] - w.x, goal.at[1] - w.z) : 0;
  return {
    place,
    taken: shot !== null,
    // the sheet is MAP_SPAN windows wide: the point of the hero on it is brought under the middle of the window
    x: (1 / (MAP_SPAN * 2) - at.x) * WHOLE,
    y: (1 / (MAP_SPAN * 2) - at.y) * WHOLE,
    // the walker looks toward +z at 0 and toward +x at a quarter turn (place.ts, `yawTo`)
    turn: HALF_TURN - (w.yaw * HALF_TURN) / Math.PI,
    goal: goal?.at && away > 0 ? bearing(goal.at[0] - w.x, goal.at[1] - w.z) : null,
    room: goal?.room ?? null,
    marks,
    ground,
  };
}

/** the marks of a place on a picture: the seats, the chests (shut or open), the doors that are there (open or sealed), those on the floor of the hero and on the sheet */
export function marksOf(place: Place, shot: MapShot, opened: boolean): MapMark[] {
  const out: MapMark[] = [];
  const put = (id: string, kind: MapMarkKind, at: readonly [number, number, number]) => {
    if (Math.abs(at[1] - shot.floor) > MAP_MARK_REACH) return;
    const p = onSheet(shot, at[0], at[2]);
    if (p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) return;
    out.push({ id, kind, x: p.x, y: p.y });
  };
  for (const seat of place.seats) put(`seat-${seat.id}`, "seat", seat.at);
  for (const chest of place.chests) put(`chest-${chest.id}`, opened ? "opened" : "chest", chest.at);
  for (const door of place.doors) if (door.state !== "absent") put(`door-${door.id}`, door.state === "sealed" ? "sealed" : "door", door.at);
  // a sign that takes one through a door is a way on, as a door is
  for (const sign of place.signs ?? []) put(`sign-${sign.id}`, "door", sign.at);
  return out;
}

/**
 * where the child is led. the code of the castle keeps no goal of its own (the state is what is built, opened and found), so the simplest honest one is taken from that state: the nearest room
 * that can be walked to by open doors and whose chest is still shut; the room the child is in comes first. the point to go to is the chest when it is here, else the door of this place that
 * is first on the way. none when no such room is left.
 */
export function goalOf(state: CastleState, place: Place): MapGoal | null {
  type Node = RoomId | "outside";
  // under the ground the child is led nowhere: the burrow is no part of the castle's doors
  if (isBurrow(place.id)) return null;
  const here: Node = place.id === "world" ? "outside" : place.id;
  /** the first door on the way to each place found, null for the place the child is in */
  const first = new Map<Node, DoorId | null>([[here, null]]);
  const queue: Node[] = [here];
  for (let i = 0; i < queue.length; i++) {
    const node = queue[i];
    if (node !== "outside" && chestShut(state, node)) {
      const door = first.get(node) ?? null;
      const spot = door === null ? place.chests[0]?.at : place.doors.find((d) => d.id === door)?.at;
      return { room: node, at: spot ? [spot[0], spot[2]] : null };
    }
    for (const door of DOOR_IDS) {
      if (!doorPassable(state, door)) continue;
      const link = LINKS[door];
      const next: Node | null = link.from === node ? link.to : link.to === node ? link.from : null;
      if (next === null || first.has(next)) continue;
      first.set(next, first.get(node) ?? door);
      queue.push(next);
    }
  }
  return null;
}
