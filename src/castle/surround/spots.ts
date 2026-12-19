import type { RoomId } from "../ids";
import type { Wall } from "../types";

/**
 * where each room stands in the castle (the castle's own blocks, as outer/castle/data.ts has them: the middle of the terrace at 0, x to the east, z to the south, the gate looking south), and how far its
 * outer face is from its middle on each side. what the window of a room looks out on depends on the wall it is in and on this place (40-WALK.md, section 5; lesson 34: the sides of the world
 * are the same inside and outside). `floor` is the height of the room's floor above the ground, so the ground lies that far below the window of a tower and the village far below the nest.
 */

export type Spot = {
  x: number;
  z: number;
  floor: number;
  /** how far the outer face of the room is from its middle, by side */
  out: Readonly<Record<Wall, number>>;
  /** how many of the room's blocks go to one block of the castle, for a room that is drawn larger than the castle it stands on (the nest: its floor is 26 blocks wide on a tower that is 6 across); 1 when it is absent */
  scale?: number;
};

export const SPOTS: Readonly<Record<RoomId, Spot>> = {
  throne: { x: 0, z: -6, floor: 2, out: { n: 6, s: 6, w: 9, e: 9 } },
  vestibule: { x: 0, z: 3, floor: 2, out: { n: 2.5, s: 2.5, w: 5.5, e: 5.5 } },
  bedroom: { x: -8, z: -1, floor: 14, out: { n: 2, s: 2, w: 2, e: 2 } },
  music: { x: 8, z: -1, floor: 14, out: { n: 2, s: 2, w: 2, e: 2 } },
  kitchen: { x: -13.5, z: -10, floor: 3, out: { n: 1.5, s: 1.5, w: 3, e: 3 } },
  library: { x: 13.5, z: -10, floor: 3, out: { n: 1.5, s: 1.5, w: 3, e: 3 } },
  greenhouse: { x: -26, z: -6, floor: 2, out: { n: 5, s: 5, w: 5, e: 5 } },
  tower: { x: 32, z: -6, floor: 26, out: { n: 2.6, s: 2.6, w: 2.6, e: 2.6 } },
  nest: { x: 0, z: -9, floor: 30, out: { n: 4, s: 4, w: 4, e: 4 }, scale: 2 },
};

/** the nearest a thing may be to a wall to be shown, beyond it: nothing is drawn in the room itself */
export const NEAREST = 1.5;
/**
 * the sky stands this far beyond the wall, and the width of the shields of the sky and the ground. the width is large because a glass wall 20 blocks long is looked along from the room's other end:
 * a ray through its far end goes nearly along the wall and meets the shield of the sky far to the side (at 420 beyond the wall, 1500 to the side is a ray 16 degrees from the wall, and 1560
 * from the eye: the far plane of the walk (tuning.ts) is beyond that)
 */
export const SKY_AT = 420;
export const SKY_WIDTH = 3000;
/** the edge of what is seen sideways: a thing is shown when it is within this slope of the way the window looks, plus a little */
export const CONE = 2;
export const CONE_PLUS = 40;
