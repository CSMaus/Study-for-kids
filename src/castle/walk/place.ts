import type { PictureId, RoomId } from "../ids";
import { recordRoom, solidsShown } from "../kit/builder";
import { onFloorOf } from "../kit/check";
import { cellsOf, takenNear, CELL, type Cells } from "../kit/reach";
import type { CastleState, ChestSpot, Door, FindSpot, Layer, Layers, RoomData, RoomModule, Seat, Solid, Vec3 } from "../types";
import { settingOf } from "../plan/setting";
import { doorState, type DoorState } from "./access";
import { cellOf, centreX, centreZ, settle, surfaceFrom, type Stand } from "./grid";
import { EJECT_REACH, RADIUS } from "./tuning";

/**
 * a place the child walks in: the grid of a room in a state of its layers, or of the world outside. it holds what the walk needs of it: where one comes in by each door, the doors as places
 * to walk into, the seats, the chests, the finds. the checks of the walk and the walk itself read this and nothing else, so what is checked is what is walked.
 */

export type PlaceId = RoomId | "world";

/** the ground a walker's middle must be in to go through a door */
export type Zone = { x0: number; x1: number; z0: number; z1: number };

export type Spawn = Stand & { yaw: number };

export type DoorSpot = {
  id: string;
  to: PlaceId;
  /** the middle of the doorway on the floor */
  at: Vec3;
  zone: Zone;
  /** the height of the floor the door is on */
  floor: number;
  state: DoorState;
  picture?: PictureId;
};

export type Place = {
  id: PlaceId;
  cells: Cells;
  radius: number;
  /** where one comes in, by the id of the door one comes by (the world also has `village`) */
  spawns: Readonly<Record<string, Spawn>>;
  doors: readonly DoorSpot[];
  seats: readonly Seat[];
  chests: readonly ChestSpot[];
  finds: readonly FindSpot[];
  /** what the grid was made from: the checks hold the walk against these, which are not the grid */
  solids: readonly Solid[];
};

/** how deep inside a doorway a walker's middle must be to go through it, how far the zone reaches into the wall, and how far from the edge of the doorway it may be */
const DOOR_DEPTH = 1.15;
const DOOR_WALL = 0.5;

/** the way a walker faces to look at a point from a place: 0 is toward +z, a quarter turn is toward +x */
export function yawTo(from: readonly [number, number, number], to: readonly [number, number, number]): number {
  return Math.atan2(to[0] - from[0], to[2] - from[2]);
}

/** the ground of a doorway in a wall of a room, from the middle of the doorway on the floor */
export function zoneOf(door: Pick<Door, "wall" | "at" | "size">): Zone {
  const [x, , z] = door.at;
  const half = door.size[0] / 2;
  switch (door.wall) {
    case "n":
      return { x0: x - half, x1: x + half, z0: z - DOOR_WALL, z1: z + DOOR_DEPTH };
    case "s":
      return { x0: x - half, x1: x + half, z0: z - DOOR_DEPTH, z1: z + DOOR_WALL };
    case "w":
      return { x0: x - DOOR_WALL, x1: x + DOOR_DEPTH, z0: z - half, z1: z + half };
    default:
      return { x0: x - DOOR_DEPTH, x1: x + DOOR_WALL, z0: z - half, z1: z + half };
  }
}

export const inZone = (zone: Zone, x: number, z: number): boolean => x >= zone.x0 && x <= zone.x1 && z >= zone.z0 && z <= zone.z1;

/** the layers shown for a state of the castle, as the list the kit's checks take */
export function layerList(layers: Layers): Layer[] {
  return (["always", "set", "finds"] as const).filter((l) => layers[l]);
}

/** a spawn that stands on the grid: the place the room names, or the nearest free one when the grid has made it taken */
export function spawnOn(cells: Cells, at: Vec3, look: Vec3): Spawn {
  const here: Stand = { x: at[0], z: at[2], floor: at[1] };
  const n = cellOf(cells, here.x, here.z);
  const free = n >= 0 && surfaceFrom(cells, n, here.floor) !== null;
  const put = free ? here : settle(cells, here.x, here.z, here.floor, EJECT_REACH) ?? here;
  return { ...put, yaw: yawTo(at, look) };
}

/** how clear of a doorway a place where one comes in is: a child put in a doorway goes through it at once, so it stands this far from the edge of every doorway */
const DOORWAY_MARGIN = 0.3;
const CLEAR_OF_DOOR = 6;
const SPAWN_CLEAR = 0.6;

const nearDoorway = (doors: readonly DoorSpot[], x: number, z: number, floor: number, margin: number): boolean =>
  doors.some((d) => Math.abs(d.floor - floor) <= 1 && x >= d.zone.x0 - margin && x <= d.zone.x1 + margin && z >= d.zone.z0 - margin && z <= d.zone.z1 + margin);

/**
 * the place where one comes in, moved out of the doorways of its place: the same place when it is clear of them, else the nearest free place that is, in the open (no taken cell within the
 * radius of the child) when there is one. the class this closes: a place of coming in that a state of the layers, a moved body or the world's own rule has put in a doorway
 */
export function outOfDoorways(cells: Cells, doors: readonly DoorSpot[], s: Spawn): Spawn {
  if (!nearDoorway(doors, s.x, s.z, s.floor, 0)) return s;
  let best: Spawn | null = null;
  let bestGap = Infinity;
  let bestOpen = false;
  const span = Math.ceil(CLEAR_OF_DOOR / CELL);
  const i0 = Math.floor((s.x - cells.x0) / CELL);
  const j0 = Math.floor((s.z - cells.z0) / CELL);
  for (let a = i0 - span; a <= i0 + span; a++) {
    for (let b = j0 - span; b <= j0 + span; b++) {
      if (a < 0 || b < 0 || a >= cells.w || b >= cells.h) continue;
      const m = b * cells.w + a;
      const x = centreX(cells, m);
      const z = centreZ(cells, m);
      const gap = Math.hypot(x - s.x, z - s.z);
      const floor = surfaceFrom(cells, m, s.floor);
      if (gap > CLEAR_OF_DOOR || floor === null || nearDoorway(doors, x, z, floor, DOORWAY_MARGIN)) continue;
      const open = takenNear(cells, [x, floor, z], SPAWN_CLEAR) === 0;
      if ((open === bestOpen && gap >= bestGap) || (!open && bestOpen)) continue;
      best = { x, z, floor, yaw: s.yaw };
      bestGap = gap;
      bestOpen = open;
    }
  }
  return best ?? s;
}

/** the walking place of a room: its grid with the layers that are shown, the doors with what each is for the state, the places one comes in */
export function roomPlace(module: RoomModule, layers: readonly Layer[], state: CastleState, radius: number = RADIUS): Place {
  const data: RoomData = module.data;
  const solids: Solid[] = solidsShown(recordRoom(module).items, layers);
  const cells = cellsOf([data.grid.w / 2, data.grid.h / 2], solids, radius, onFloorOf(data));
  const doors: DoorSpot[] = data.doors.map((d) => ({ id: d.id, to: d.to === "outside" ? "world" : d.to, at: d.at, zone: zoneOf(d), floor: d.at[1], state: doorState(d, state), ...(d.picture ? { picture: d.picture } : {}) }));
  return {
    id: data.id,
    cells,
    radius,
    spawns: Object.fromEntries(Object.entries(data.spawn).map(([door, s]) => [door, outOfDoorways(cells, doors, spawnOn(cells, s.at, s.look))])),
    doors,
    seats: data.seats.filter((s) => layers.includes(s.layer)),
    chests: data.chests,
    finds: data.finds.filter((f) => layers.includes(f.layer)),
    solids,
  };
}

/** the layers a room shows in a state of the castle's progress: what is there at once, what the chest gave, what was found */
export function layersFor(data: RoomData, state: CastleState): Layer[] {
  return layerList(settingOf(state, data).layers);
}
