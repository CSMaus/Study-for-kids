/**
 * the numbers of the walk (docs/story-pack-k2-cas/40-WALK.md, sections 2 to 4): the body of the child, how fast it goes, how it looks, how far it touches. nothing here moves.
 */

/** the child's body: a vertical capsule of this radius and height; the eyes are this high above the floor, 1.1 above the seat when sitting */
export const RADIUS = 0.35;
export const BODY_HEIGHT = 1.8;
export const EYE = 1.6;
export const SEATED_EYE = 1.1;
/** blocks a second on the flat, and on a stair */
export const SPEED = 4;
export const STAIR_SPEED = 3;
/** the look up and down is held to this many degrees */
export const PITCH_DEGREES = 75;
export const PITCH_MOST = (PITCH_DEGREES * Math.PI) / 180;
/** the planes of the walk's camera and its angle: the near plane is nearer than the capsule's radius is wide, so the back of a wall is not seen */
export const NEAR = 0.08;
/** the far plane is beyond the shield of the sky of the view out of a window (surround/spots.ts: 420 out and 1500 to the side), which a glass wall is looked at along */
export const FAR = 2000;
export const FOV_WIDE = 70;
export const FOV_TALL = 80;
/** the longest step of one frame, in blocks: half a cell, so a thin wall is never jumped; a longer frame is cut in steps of this */
export const STEP_MOST_LENGTH = 0.125;
/** how fast the eye follows the floor (the floor changes by whole steps of the grid, the eye does not), and how fast it settles into a seat; per second */
export const EYE_FOLLOW = 12;
/** the eye is at its height when it is within this of it */
export const EYE_SNAP = 0.001;
export const SEAT_FOLLOW = 5;
/** the turn of the look: radians for a pixel of the finger or the mouse, and radians a second for the arrow keys */
export const LOOK_PER_PIXEL = 0.005;
export const LOOK_KEY_RATE = 1.8;
/** how far the child touches a thing: a chest, a seat, a door */
export const TOUCH = 3;
/** how far a seat is looked at from, and the radius a thing is picked within by the ray of a touch */
export const PICK_RADIUS = 0.9;
/** the ground one is put on when the cell one stands in is taken: how far the search goes, in blocks */
export const EJECT_REACH = 1;
/** the width of the way the checks hold (a walker that leaves a way of 0.9 has this radius) and the cell of the grid */
export const WIDE_RADIUS = 0.45;
/** the seconds a door takes to fog the screen, and to clear it */
export const FOG_IN = 0.3;
export const FOG_OUT = 0.3;
/** how long the line "the door is sealed" stays */
export const SAID_SECONDS = 2.5;
