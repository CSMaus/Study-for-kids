import type { RoomData } from "../../types";

/**
 * the nest as numbers: an open round floor on the top of the tower, 56 by 56 cells with the middle of the floor at the middle of the grid (a cell (gx, gy) is at
 * (gx - 27.5, gy - 27.5), as the prototype's X and Z give it), a parapet round it with a gap in the east, the oval of logs where the dragon lies, and a little tower
 * with a stair in the north-west whose door leads to the gallery of the vestibule. there is no chest, no seat and no find: everything is there at once.
 */

const SIDE = 56;
const WALL = 3;
const MID = 27.5;
const SOUTH_CUT = 55;
/** the radius of the floor and the half axes of the oval of the rim, in blocks */
export const RADIUS = 26.6;
export const RIM = { x: -2, rx: 20, rz: 17 };
/** the door of the little tower: the middle of the tower and the depth of the doorway */
export const TOWER = { x: -13.5, z: -18 };

export const data: RoomData = {
  id: "nest",
  name: "room.nest",
  set: null,
  third: "view.nest",
  grid: { w: SIDE, h: SIDE, wallHeight: WALL },
  floor: (gx, gy) => Math.hypot(gx - MID, gy - MID) <= RADIUS,
  doors: [{ id: "gallery-nest", to: "vestibule", wall: "n", at: [TOWER.x, 0, TOWER.z + 1.2], size: [2, 4.6], sealed: false }],
  chests: [],
  seats: [],
  finds: [],
  // the one who comes in from the gallery stands in front of the doorway, facing the middle of the floor
  spawn: { "gallery-nest": { at: [TOWER.x, 0, TOWER.z + 2.5], look: [0, 1.6, 0] } },
  views: {
    main: { position: [36, 25, 45], target: [0, 5, 0] },
    door: { position: [TOWER.x, 3.6, -14.4], target: [4, 8, 0] },
    near: { position: [25, 4.5, 2.6], target: [8, 9.5, 0] },
    top: { position: [0, 86, 0.1], target: [0, 0, 0] },
  },
  windows: [],
  // the bales at the south edge go when the camera of the fly-round is far to the south of the nest (the views of the prototype are all nearer than this)
  cuts: { s: SOUTH_CUT },
};
