import type { RoomData } from "../../types";

/**
 * the bedroom as numbers: the grid, the door, the chest, the seats, the finds, where the one who comes in stands, the cameras of the fly-round, the windows.
 * the grid is 16 by 12 with walls 8 high; the middle of the room is (0, 0) and a cell (gx, gy) is at (gx - 7.5, gy - 5.5), as the prototype's X and Z give it.
 */

const WIDTH = 16;
const DEPTH = 12;
const WALL = 8;

export const data: RoomData = {
  id: "bedroom",
  name: "room.bedroom",
  set: "set.bedroom",
  third: "view.bedroom",
  grid: { w: WIDTH, h: DEPTH, wallHeight: WALL },
  floor: (gx, gy) => gx >= 1 && gx <= WIDTH - 2 && gy >= 1 && gy <= DEPTH - 2,
  // the door of the prototype is in the south wall, in the cells 7 and 8, 4 high: it leads to the gallery of the vestibule
  doors: [{ id: "gallery-west", to: "vestibule", wall: "s", at: [0, 0, 5.5], size: [2, 4], sealed: false }],
  chests: [{ id: "chest", at: [-6, 0, 3.8], turn: 0, hard: false, set: "set.bedroom" }],
  seats: [
    { id: "desk-chair", at: [-0.5, 0, -3.4], height: 0.67, look: [-0.5, 1.1, -4.5], layer: "always" },
    { id: "window-seat", at: [2, 0, -4.5], height: 0.71, look: [2, 1.1, 0], layer: "set" },
    { id: "armchair", at: [6, 0, -1.3], height: 0.62, look: [0, 1.1, -1.3], layer: "set" },
  ],
  finds: [
    { id: "harp", at: [3, 0, 4], layer: "finds" },
    { id: "lantern", at: [-6.4, 0, 4.8], layer: "finds" },
  ],
  // the one who comes in from the gallery stands just inside the door, facing the room
  spawn: { "gallery-west": { at: [0, 0, 3.2], look: [0, 1.6, -2] } },
  views: {
    main: { position: [0, 13, 19], target: [0, 1.5, 0] },
    door: { position: [0, 3, 4.4], target: [-1, 2.2, -5] },
    near: { position: [-1.5, 3.6, 2], target: [-6, 1.4, -3.5] },
    top: { position: [0, 30, 0.1], target: [0, 0, 0] },
  },
  windows: [
    { id: "north", wall: "n", centre: 2, sill: 1.5, size: [2.6, 5], faces: "n", layer: "always" },
    { id: "west", wall: "w", centre: 1.8, sill: 1.5, size: [2.6, 5], faces: "w", layer: "always" },
  ],
};
