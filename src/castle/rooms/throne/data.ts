import type { RoomData } from "../../types";

/**
 * the throne room as numbers: the grid, the shape of the floor, the three doors, the chest, the seats, the finds, where the one who comes in stands, the
 * cameras of the fly-round, the windows. the grid is 40 by 38 with walls 13 high; the middle of the room is (0, 0) and a cell (gx, gy) is at
 * (gx - 19.5, gy - 18.5), as the prototype's X and Z give it. the room is no rectangle: a narrow part with the throne at the north, a cross hall with the two
 * side halls, and a nave to the south with the door.
 */

const WIDTH = 40;
const DEPTH = 38;
const WALL = 13;

/** the floor as blocks of cells, from the prototype's inH: west cell, east cell, north cell, south cell of each block, counted in the grid */
export const FLOOR_BLOCKS: readonly (readonly [number, number, number, number])[] = [
  [13, 26, 1, 8],
  [2, 37, 9, 19],
  [9, 30, 20, 25],
];

/** where the side doors stand: along z, and the wall cell of the west one and of the east one (the middle of the wall block, in blocks from the middle of the room) */
const SIDE_DOOR_Z = -4.5;
const WEST_DOOR_X = -18.5;
const EAST_DOOR_X = 18.5;
const SOUTH_DOOR_Z = 7.5;

/** the height of the seats: the throne's cushion, the cushion of a side chair, the cushion of a bench */
const THRONE_SEAT = 2.29;
const CHAIR_SEAT = 1.64;
const BENCH_SEAT = 0.76;

export const data: RoomData = {
  id: "throne",
  name: "room.throne",
  set: "set.throne",
  third: "view.throne",
  grid: { w: WIDTH, h: DEPTH, wallHeight: WALL },
  floor: (gx, gy) => FLOOR_BLOCKS.some(([west, east, north, south]) => gx >= west && gx <= east && gy >= north && gy <= south),
  doors: [
    // the portal from the vestibule: open, in the south wall, 2 across and 7 high
    { id: "portal", to: "vestibule", wall: "s", at: [0, 0, SOUTH_DOOR_Z], size: [2, 7], sealed: false },
    // the side halls have a sealed door each, with a picture over it: the greenhouse in the west, the tower in the east
    { id: "hall-west", to: "greenhouse", wall: "w", at: [WEST_DOOR_X, 0, SIDE_DOOR_Z], size: [2, 4], sealed: true, picture: "greenhouse-dusk" },
    { id: "hall-east", to: "tower", wall: "e", at: [EAST_DOOR_X, 0, SIDE_DOOR_Z], size: [2, 4], sealed: true, picture: "tower-stars" },
  ],
  // the chest stands in the cross hall near its north wall, turned so that its lock looks into the room
  chests: [{ id: "chest", at: [9.5, 0, -8.6], turn: 2, hard: false, set: "set.throne" }],
  seats: [
    { id: "throne", at: [0, 0, -17.36], height: THRONE_SEAT, look: [0, 3.4, 7.5], layer: "always" },
    { id: "chair-west", at: [-4.5, 0, -16.45], height: CHAIR_SEAT, look: [0, 2.2, -4], layer: "set" },
    { id: "chair-east", at: [4.5, 0, -16.45], height: CHAIR_SEAT, look: [0, 2.2, -4], layer: "set" },
    { id: "bench-south-west", at: [-10.46, 0, 4], height: BENCH_SEAT, look: [0, 1.1, 4], layer: "set" },
    { id: "bench-south-east", at: [10.46, 0, 4], height: BENCH_SEAT, look: [0, 1.1, 4], layer: "set" },
    { id: "bench-west-north", at: [-17.46, 0, -8], height: BENCH_SEAT, look: [0, 1.1, -8], layer: "set" },
    { id: "bench-west-south", at: [-17.46, 0, -1], height: BENCH_SEAT, look: [0, 1.1, -1], layer: "set" },
    { id: "bench-east-north", at: [17.46, 0, -8], height: BENCH_SEAT, look: [0, 1.1, -8], layer: "set" },
    { id: "bench-east-south", at: [17.46, 0, -1], height: BENCH_SEAT, look: [0, 1.1, -1], layer: "set" },
  ],
  // the finds stand on pedestals, one in each side hall
  finds: [
    { id: "rabbit", at: [-12.5, 0, SIDE_DOOR_Z], layer: "finds" },
    { id: "crystals", at: [12.5, 0, SIDE_DOOR_Z], layer: "finds" },
  ],
  // the one who comes in stands just inside the door, facing the room; the side doors are paired with the doors of the greenhouse and of the tower
  spawn: {
    portal: { at: [0, 0, 5], look: [0, 2.5, -8] },
    "hall-west": { at: [-16, 0, SIDE_DOOR_Z], look: [0, 2.5, SIDE_DOOR_Z] },
    "hall-east": { at: [16, 0, SIDE_DOOR_Z], look: [0, 2.5, SIDE_DOOR_Z] },
  },
  views: {
    main: { position: [0, 36, 40], target: [0, 2, -5] },
    door: { position: [0, 3.6, 6], target: [0, 4.6, -16] },
    near: { position: [6, 5.6, -9.5], target: [0, 4, -17.5] },
    top: { position: [0, 80, -5.4], target: [0, 0, -5.5] },
  },
  // eight windows, as the prototype places them: two by the throne, two in the north walls of the cross hall, two in the south walls of the side halls, one in each wall of the narrow part
  windows: [
    { id: "back-west", wall: "n", centre: -4.9, sill: 1.5, size: [2.2, 9], faces: "n", layer: "always" },
    { id: "back-east", wall: "n", centre: 4.9, sill: 1.5, size: [2.2, 9], faces: "n", layer: "always" },
    { id: "transept-north-west", wall: "n", centre: -12.5, sill: 1, size: [2.4, 9.5], faces: "n", layer: "always" },
    { id: "transept-north-east", wall: "n", centre: 12.5, sill: 1, size: [2.4, 9.5], faces: "n", layer: "always" },
    { id: "hall-south-west", wall: "s", centre: -14.5, sill: 1, size: [2.4, 9.5], faces: "s", layer: "always" },
    { id: "hall-south-east", wall: "s", centre: 14.5, sill: 1, size: [2.4, 9.5], faces: "s", layer: "always" },
    { id: "nave-west", wall: "w", centre: -14, sill: 1, size: [2.2, 9.5], faces: "w", layer: "always" },
    { id: "nave-east", wall: "e", centre: -14, sill: 1, size: [2.2, 9.5], faces: "e", layer: "always" },
  ],
  // the prototype hides the south wall once the camera is past z = 7
  cuts: { s: 7 },
};
