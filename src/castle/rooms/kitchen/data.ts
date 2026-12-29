import type { RoomData } from "../../types";

/**
 * the kitchen as numbers: the grid, the shape of the floor, the door, the chest, the seats, the finds, where the one who comes in stands, the cameras of the
 * fly-round, the windows. the grid is 24 by 18 with walls 10 high; the middle of the room is (0, 0) and a cell (gx, gy) is at (gx - 11.5, gy - 8.5), as the
 * prototype's X and Z give it. the floor is a hall of 22 by 14 cells with two niches in its north wall, 6 cells wide each: the one with the stove in the west,
 * the one with the sink under a window in the east.
 */

const WIDTH = 24;
const DEPTH = 18;
const WALL = 10;

/** the hall: from the west cell to the east cell and from the north cell to the south cell */
const HALL = { west: 1, east: 22, north: 3, south: 16 } as const;
/** the niches in the north wall: the two rows of cells, the cells of the stove niche, the cells of the sink niche */
const NICHE_ROWS = { north: 1, south: 2 } as const;
const STOVE_NICHE = { west: 3, east: 8 } as const;
const SINK_NICHE = { west: 14, east: 19 } as const;

export function onFloor(gx: number, gy: number): boolean {
  if (gx >= HALL.west && gx <= HALL.east && gy >= HALL.north && gy <= HALL.south) return true;
  if (gy < NICHE_ROWS.north || gy > NICHE_ROWS.south) return false;
  return (gx >= STOVE_NICHE.west && gx <= STOVE_NICHE.east) || (gx >= SINK_NICHE.west && gx <= SINK_NICHE.east);
}

/** the middle of the big table: its legs, its six chairs and its cloth are placed from it (the prototype's TX0 and TZ) */
export const TABLE = { x: -0.5, z: 1 } as const;
/** the chairs of the big table: three along each long side, and the height of their seats (the board and the wicker on it) */
export const CHAIR_ROWS: readonly (readonly [number, 1 | -1])[] = [
  [-1.95, -1],
  [1.95, 1],
];
export const CHAIR_STEPS: readonly number[] = [-2.2, 0, 2.2];
/**
 * the bunch of carrots the hero takes one from (walk/carrot.ts): a small board with four carrots on the south strip of the big table, beside the cloth of the set, between the middle
 * chair and the east one, so the hero comes up to it between the chairs. it is there always: the table always has carrots
 */
export const CARROTS = { x: TABLE.x + 1.1, z: TABLE.z + 0.95, top: 1.41 } as const;
/** the plate of small fish for the cats, on the same strip of the table, between the middle chair and the west one */
export const FISHES = { x: TABLE.x - 1.1, z: CARROTS.z, top: CARROTS.top } as const;
const CHAIR_SEAT = 0.92;
/** the bench under the south window, its middle and the height of its wicker */
export const BENCH = { x: 4, z: 7.18 } as const;
const BENCH_SEAT = 0.82;

/** the door stands in the east wall, at the middle of the wall cell, 2 across and 5 high */
const DOOR_X = 11.5;
const DOOR_SIZE: readonly [number, number] = [2, 5];
/** the one who comes in stands in the room, clear of the leaves of the open door */
const SPAWN_X = 8.8;

/** the height of the eyes of one who sits, and so of the point he looks at across the table */
const SIGHT = 1.6;

const chairSeats = CHAIR_ROWS.flatMap(([dz, back]) =>
  CHAIR_STEPS.map((dx, n) => ({
    id: `chair-${back < 0 ? "north" : "south"}-${n}`,
    at: [TABLE.x + dx, 0, TABLE.z + dz] as const,
    height: CHAIR_SEAT,
    look: [TABLE.x + dx, SIGHT, TABLE.z] as const,
    layer: "always" as const,
  })),
);

export const data: RoomData = {
  id: "kitchen",
  name: "room.kitchen",
  set: "set.kitchen",
  third: "view.kitchen",
  grid: { w: WIDTH, h: DEPTH, wallHeight: WALL },
  floor: onFloor,
  // the door of the prototype is in the east wall: it leads to the west niche of the vestibule by a short passage. the link says it begins sealed (ids.ts), and
  // the shared test of ids holds the room to it; from this side the room is only entered once the seal is off, so the room draws the open doorway with its fog
  doors: [{ id: "niche-west", to: "vestibule", wall: "e", at: [DOOR_X, 0, 0], size: DOOR_SIZE, sealed: true }],
  // the chest stands by the east wall, its lock to the room, away from every seat
  chests: [{ id: "chest", at: [9.6, 0, 5.2], turn: 1, hard: false, set: "set.kitchen" }],
  seats: [...chairSeats, { id: "bench", at: [BENCH.x, 0, BENCH.z], height: BENCH_SEAT, look: [BENCH.x, 1.6, 3], layer: "set" }],
  // the scales stand on a pedestal by the east wall; the pie on a small table by the south wall
  finds: [
    { id: "scales", at: [8.4, 0, -2.2], layer: "finds" },
    { id: "pie", at: [-2.6, 0, 7], layer: "finds" },
  ],
  spawn: { "niche-west": { at: [SPAWN_X, 0, 0], look: [0, 1.6, 0] } },
  views: {
    main: { position: [0, 18, 26], target: [0, 1.8, 0] },
    door: { position: [9.4, 3.4, 0], target: [-4, 2.8, 0.4] },
    near: { position: [-3, 3.8, 0], target: [-6.5, 2.4, -8] },
    top: { position: [0, 44, 0.1], target: [0, 0, 0] },
  },
  // three windows, as the prototype places them: over the sink in the north niche, in the south wall over the bench, in the west wall
  windows: [
    { id: "north", wall: "n", centre: 5, sill: 2.4, size: [3, 5.2], faces: "n", layer: "always" },
    { id: "south", wall: "s", centre: 4, sill: 1.4, size: [2.6, 6.2], faces: "s", layer: "always" },
    { id: "west", wall: "w", centre: 1.2, sill: 1.4, size: [2.6, 6.2], faces: "w", layer: "always" },
  ],
};
