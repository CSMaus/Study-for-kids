import type { RoomData } from "../../types";

/**
 * the greenhouse as numbers: the grid, the shape of the floor, the door, the chest, the seats, the finds, where the one who comes in stands, the cameras of
 * the fly-round. the grid is 26 by 16 with walls 10 high; the middle of the room is (0, 0) and a cell (gx, gy) is at (gx - 12.5, gy - 7.5), as the
 * prototype's X and Z give it. the floor is a rectangle with the two corners of the west end cut off in steps. the north, south and west walls are glass
 * above a low base; the east wall is stone with the door.
 */

const WIDTH = 26;
const DEPTH = 16;
const WALL = 10;

/** the cells that have floor: from the west cell to the east cell and from the north cell to the south cell, less the corners at the west end */
const SPAN = { west: 1, east: 24, north: 1, south: 14, corner: 4 } as const;

/** where the pool stands: its middle is on the line of the room, a little west of the middle */
export const POOL = { x: -1.5, z: 0 } as const;

/** the door stands in the east wall, in the cells 7 and 8 across, 5 high: the middle of the doorway is the middle of the wall cell */
const DOOR_X = 12.5;
const DOOR_SIZE: readonly [number, number] = [2, 5];
/** the one who comes in stands in the aisle between the beds, a little way from the leaves of the open door */
const SPAWN_X = 10;

/** the height of the seats: the board of a bench, the cushion of a wicker chair */
const BENCH_SEAT = 0.72;
const CHAIR_SEAT = 0.7;
/** the benches stand on the ring path, north and south of the pool; the chairs of the tea table stand west of it */
export const BENCH_Z = 3.45;
export const TEA_X = -10.3;
export const TEA_Z = 1.5;

export function onFloor(gx: number, gy: number): boolean {
  if (gx < SPAN.west || gx > SPAN.east || gy < SPAN.north || gy > SPAN.south) return false;
  return !(gx - SPAN.west + (gy - SPAN.north) < SPAN.corner || gx - SPAN.west + (SPAN.south - gy) < SPAN.corner);
}

export const data: RoomData = {
  id: "greenhouse",
  name: "room.greenhouse",
  set: "set.greenhouse",
  third: "view.greenhouse",
  grid: { w: WIDTH, h: DEPTH, wallHeight: WALL },
  floor: onFloor,
  // the door of the prototype is in the east wall: it leads to the west side hall of the throne room. the link says it begins sealed (ids.ts), and the
  // shared test of ids holds the room to it; from this side the room is only entered once the seal is off, so the room draws the open doorway with its fog
  doors: [{ id: "hall-west", to: "throne", wall: "e", at: [DOOR_X, 0, 0], size: DOOR_SIZE, sealed: true }],
  // the chest stands by the east wall on the paved ground, its lock to the room, and not in front of a seat
  chests: [{ id: "chest", at: [10.9, 0, -3.9], turn: 1, hard: false, set: "set.greenhouse" }],
  seats: [
    { id: "bench-north", at: [POOL.x, 0, -BENCH_Z], height: BENCH_SEAT, look: [POOL.x, 1.1, POOL.z], layer: "always" },
    { id: "bench-south", at: [POOL.x, 0, BENCH_Z], height: BENCH_SEAT, look: [POOL.x, 1.1, POOL.z], layer: "always" },
    { id: "chair-north", at: [TEA_X, 0, -TEA_Z], height: CHAIR_SEAT, look: [TEA_X, 1, 0], layer: "set" },
    { id: "chair-south", at: [TEA_X, 0, TEA_Z], height: CHAIR_SEAT, look: [TEA_X, 1, 0], layer: "set" },
  ],
  // the flower under its glass bell is on the east side of the ring path, the sundial on the west side
  finds: [
    { id: "flower", at: [4.9, 0, -3.2], layer: "finds" },
    { id: "sundial", at: [-7.9, 0, 3.2], layer: "finds" },
  ],
  spawn: { "hall-west": { at: [SPAWN_X, 0, 0], look: [0, 1.6, 0] } },
  views: {
    main: { position: [0, 17, 24], target: [0, 1.5, 0] },
    door: { position: [10.6, 3.2, 0], target: [-4, 2.4, 0] },
    near: { position: [3.6, 2.6, 3], target: [-1.5, 1.3, 0] },
    top: { position: [0, 42, 0.1], target: [0, 0, 0] },
  },
  // the glass walls are no windows of the kit (its window is the pointed one): the room draws their view itself, so the list is empty
  windows: [],
};
