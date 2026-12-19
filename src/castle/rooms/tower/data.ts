import type { RoomData } from "../../types";

/**
 * the star tower as numbers: the grid, the shape of the floor, the door, the chest, the seats, the finds, where the one who comes in stands, the cameras of the
 * fly-round, the windows. the grid is 20 by 20 with walls 12 high; the middle of the room is (0, 0) and a cell (gx, gy) is at (gx - 9.5, gy - 9.5), as the
 * prototype's X and Z give it. the floor is an octagon: the cells of the square 1 to 18 whose distance from the middle, by blocks across and along, is at most 12.
 * the tower is the east annex of the castle (the one the throne room's east hall leads to), and its door is in the west wall.
 */

const WIDTH = 20;
const DEPTH = 20;
const WALL = 12;

/** the floor: the first and last cell of the square, the middle of the grid, and how far the octagon reaches (blocks across and along added) */
const FIRST = 1;
const LAST = 18;
const MIDDLE = 9.5;
const REACH = 12;

/** the doorway is in the west wall, in the cells 9 and 10 along, 2 across and 5 high; the one who comes in stands just inside it */
const DOOR_X = -9.5;
const SPAWN_X = -7.4;

/** the height of the sitting surface of the observer's stool, the armchair's cushion, the chair's cushion */
const STOOL_SEAT = 1.38;
const ARMCHAIR_SEAT = 0.8;
const CHAIR_SEAT = 0.98;

export const data: RoomData = {
  id: "tower",
  name: "room.tower",
  set: "set.tower",
  third: "view.tower",
  grid: { w: WIDTH, h: DEPTH, wallHeight: WALL },
  floor: (gx, gy) => gx >= FIRST && gx <= LAST && gy >= FIRST && gy <= LAST && Math.abs(gx - MIDDLE) + Math.abs(gy - MIDDLE) <= REACH,
  // the door leads to the east side hall of the throne room; the link says it begins sealed (ids.ts), as the greenhouse's does
  doors: [{ id: "hall-east", to: "throne", wall: "w", at: [DOOR_X, 0, 0], size: [2, 5], sealed: true }],
  // the chest stands in the west, by the wall, turned so that its lock looks to the middle of the room
  chests: [{ id: "chest", at: [-7.7, 0, 3.1], turn: 3, hard: false, set: "set.tower" }],
  seats: [
    { id: "stool", at: [1.5, 0, -6.3], height: STOOL_SEAT, look: [0, 5.4, -9], layer: "always" },
    { id: "armchair", at: [0, 0, 6.7], height: ARMCHAIR_SEAT, look: [0, 5.4, 9], layer: "always" },
    { id: "chair", at: [4.3, 0, 0.2], height: CHAIR_SEAT, look: [5.6, 1.5, 0.2], layer: "always" },
  ],
  // the fallen star on its pedestal in the north-west, the astrolabe on its pedestal in the south-east
  finds: [
    { id: "fallen-star", at: [-5.6, 0, -4.3], layer: "finds" },
    { id: "astrolabe", at: [4.6, 0, 5.4], layer: "finds" },
  ],
  spawn: { "hall-east": { at: [SPAWN_X, 0, 0], look: [0, 2.6, 0] } },
  views: {
    main: { position: [0, 19, 27], target: [0, 2, 0] },
    door: { position: [-7.8, 3.3, 0], target: [3, 3, 0] },
    near: { position: [3.2, 3.8, -2.4], target: [-0.4, 3.4, -8] },
    top: { position: [0, 48, 0.1], target: [0, 0, 0] },
  },
  // two windows, facing each other: the north one with the telescope under it, the south one with the armchair before it (the one that looks to the village)
  windows: [
    { id: "north", wall: "n", centre: 0, sill: 1.6, size: [3.2, 7.6], faces: "n", layer: "always" },
    { id: "south", wall: "s", centre: 0, sill: 1.6, size: [3.2, 7.6], faces: "s", layer: "always" },
  ],
};
