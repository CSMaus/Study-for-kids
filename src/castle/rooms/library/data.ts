import type { RoomData } from "../../types";

/**
 * the library as numbers: the grid, the shape of the floor, the door, the chest, the seats, the finds, where the one who comes in stands, the cameras of the
 * fly-round, the windows. the grid is 24 by 18 with walls 11 high; the middle of the room is (0, 0) and a cell (gx, gy) is at (gx - 11.5, gy - 8.5), as the
 * prototype's X and Z give it. the hall is 22 by 14 cells, and the reading bay of the north wall, 8 across and 2 deep, has the big window and the seat in it.
 */

const WIDTH = 24;
const DEPTH = 18;
const WALL = 11;

/** the floor: the hall, and the bay that goes out of its north wall (the first and the last cell of each, across and along) */
const HALL = { west: 1, east: 22, north: 3, south: 16 } as const;
const BAY = { west: 8, east: 15, north: 1, south: 2 } as const;

/** the west wall's doorway: the middle of its block, 2 across and 5 high, in the cells 8 and 9 along */
const DOOR_X = -11.5;
/** the east wall at the west end of the room, where the fireplace stands: the sofa and the chair look at it */
const FIREPLACE_X = -10.5;

/** the height of the seats: the velvet of a chair, of the seat in the window, of the sofa, of the armchair */
const CHAIR_SEAT = 1.02;
const BAY_SEAT = 0.77;
const SOFA_SEAT = 0.83;
const ARMCHAIR_SEAT = 0.8;

export const data: RoomData = {
  id: "library",
  name: "room.library",
  set: "set.library",
  third: "view.library",
  grid: { w: WIDTH, h: DEPTH, wallHeight: WALL },
  floor: (gx, gy) =>
    (gx >= HALL.west && gx <= HALL.east && gy >= HALL.north && gy <= HALL.south) || (gx >= BAY.west && gx <= BAY.east && gy >= BAY.north && gy <= BAY.south),
  // the doorway is in the west wall, in the middle: it leads to the niche of the east side of the vestibule, the door that is sealed there until the examples open it
  // (it is the one link of the pack: sealed as the link says; the seal is drawn in the vestibule, and from this side the doorway is open, as the prototype draws it)
  doors: [{ id: "niche-east", to: "vestibule", wall: "w", at: [DOOR_X, 0, 0], size: [2, 5], sealed: true, picture: "library-books" }],
  // the chest stands by the west wall, turned a quarter so that its lock looks into the room
  chests: [{ id: "chest", at: [-9.6, 0, -3.6], turn: 3, hard: false, set: "set.library" }],
  seats: [
    { id: "chair-north-west", at: [-1.3, 0, -1.25], height: CHAIR_SEAT, look: [-1.3, 1.6, 0.6], layer: "always" },
    { id: "chair-north-east", at: [1.3, 0, -1.25], height: CHAIR_SEAT, look: [1.3, 1.6, 0.6], layer: "always" },
    { id: "chair-south-west", at: [-1.3, 0, 2.45], height: CHAIR_SEAT, look: [-1.3, 1.6, 0.6], layer: "always" },
    { id: "chair-south-east", at: [1.3, 0, 2.45], height: CHAIR_SEAT, look: [1.3, 1.6, 0.6], layer: "always" },
    { id: "window-seat", at: [0.8, 0, -7.2], height: BAY_SEAT, look: [0.8, 2.2, 2], layer: "always" },
    { id: "sofa", at: [-5.7, 0, 4.6], height: SOFA_SEAT, look: [FIREPLACE_X, 1.4, 4.6], layer: "set" },
    { id: "armchair", at: [-8.2, 0, 6.9], height: ARMCHAIR_SEAT, look: [-8.2, 1.4, 3], layer: "set" },
  ],
  // the lit book on its lectern by the north-west shelf, the golden sphere on its stone in the south-east
  finds: [
    { id: "lectern", at: [-5.1, 0, -4.2], layer: "finds" },
    { id: "sphere", at: [8.4, 0, 6.9], layer: "finds" },
  ],
  // the one who comes in from the vestibule stands just inside the door, facing the room
  spawn: { "niche-east": { at: [-9.2, 0, 0], look: [4, 1.6, 0] } },
  views: {
    main: { position: [0, 18, 26], target: [0, 1.8, 0] },
    door: { position: [-9.4, 3.4, 0], target: [4, 2.8, 0.4] },
    near: { position: [-1.6, 3.4, 8], target: [-10, 2.2, 4.2] },
    top: { position: [0, 44, 0.1], target: [0, 0, 0] },
  },
  // two windows, as the prototype places them: the big one of the reading bay in the north, a narrower one in the south wall
  windows: [
    { id: "north", wall: "n", centre: 0, sill: 1.4, size: [3.2, 7.4], faces: "n", layer: "always" },
    { id: "south", wall: "s", centre: 3.5, sill: 1.4, size: [2.6, 7], faces: "s", layer: "always" },
  ],
};
