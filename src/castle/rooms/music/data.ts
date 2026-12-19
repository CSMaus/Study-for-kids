import type { RoomData } from "../../types";

/**
 * the music room as numbers: the grid, the shape of the floor, the door, the chest, the seats, the finds, where the one who comes in stands, the cameras of
 * the fly-round, the windows. the grid is 20 by 16 with walls 10 high; the middle of the room is (0, 0) and a cell (gx, gy) is at (gx - 9.5, gy - 7.5), as the
 * prototype's X and Z give it. the east end is cut off at its two corners (three cells deep on each), which makes the bay with its three windows.
 */

const WIDTH = 20;
const DEPTH = 16;
const WALL = 10;

/** the floor cells run from FIRST to LAST_X across and LAST_Y along; a corner of the east end is cut when its cells are fewer than CUT from the corner */
const FIRST = 1;
const LAST_X = 18;
const LAST_Y = 14;
const CUT = 3;

/** the west wall's doorway: the middle of its block, 2 across and 5 high */
const DOOR_X = -9.5;

/** the height of the seats: the velvet of the piano bench, of the harp stool, the sofa's cushion, the armchair's cushion */
const BENCH_SEAT = 0.89;
const STOOL_SEAT = 0.76;
const SOFA_SEAT = 0.83;
const ARMCHAIR_SEAT = 0.8;

export const data: RoomData = {
  id: "music",
  name: "room.music",
  set: "set.music",
  third: "view.music",
  grid: { w: WIDTH, h: DEPTH, wallHeight: WALL },
  floor: (gx, gy) => gx >= FIRST && gx <= LAST_X && gy >= FIRST && gy <= LAST_Y && LAST_X - gx + (gy - FIRST) >= CUT && LAST_X - gx + (LAST_Y - gy) >= CUT,
  // the doorway is in the west wall, in the cells 7 and 8 across, 5 high: it leads to the gallery of the vestibule, east side
  doors: [{ id: "gallery-east", to: "vestibule", wall: "w", at: [DOOR_X, 0, 0], size: [2, 5], sealed: false }],
  // the chest stands by the north wall, turned so that its lock looks into the room
  chests: [{ id: "chest", at: [-0.4, 0, -5.7], turn: 2, hard: false, set: "set.music" }],
  seats: [
    { id: "piano-bench", at: [-4.5, 0, -0.65], height: BENCH_SEAT, look: [-4.5, 1.5, -2.5], layer: "always" },
    { id: "harp-stool", at: [4.6, 0, -1.3], height: STOOL_SEAT, look: [5.8, 2, -2.6], layer: "always" },
    { id: "sofa", at: [-4.3, 0, 5.7], height: SOFA_SEAT, look: [-4.3, 1.5, 0], layer: "always" },
    { id: "armchair", at: [-0.9, 0, 5.6], height: ARMCHAIR_SEAT, look: [-0.9, 1.5, 0], layer: "set" },
  ],
  // the music box on its stone in the east, the shelf of bells on the west wall
  finds: [
    { id: "music-box", at: [7, 0, -4.3], layer: "finds" },
    { id: "bells", at: [-8.2, 0, -4.2], layer: "finds" },
  ],
  // the one who comes in from the gallery stands just inside the door, facing the room
  spawn: { "gallery-east": { at: [-7.4, 0, 0], look: [0, 1.6, 0] } },
  views: {
    main: { position: [0, 15, 22], target: [0, 1.5, 0] },
    door: { position: [-7, 3.2, 0], target: [4, 2.6, -0.6] },
    near: { position: [-1.2, 3.4, 1.6], target: [-5, 1.6, -4] },
    top: { position: [0, 36, 0.1], target: [0, 0, 0] },
  },
  // three windows: one in the north wall, one in the south wall, one in the east wall, 2.6 across and 6.3 high on a sill of 1.3
  windows: [
    { id: "north", wall: "n", centre: 3, sill: 1.3, size: [2.6, 6.3], faces: "n", layer: "always" },
    { id: "south", wall: "s", centre: 3, sill: 1.3, size: [2.6, 6.3], faces: "s", layer: "always" },
    { id: "east", wall: "e", centre: 0, sill: 1.3, size: [2.6, 6.3], faces: "e", layer: "always" },
  ],
};
