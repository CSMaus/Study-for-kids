/**
 * the numbers of the walk (docs/story-pack-k2-cas/40-WALK.md, sections 2 to 4): the body of the child, how fast it goes, how it looks, how far it touches. nothing here moves.
 */

/**
 * the child's body: a vertical post of this radius; the eyes are a little under the top of its head, and half its height above the seat when sitting. the rooms that were accepted are not
 * scaled: beside a hero two blocks high a common doorway is twice its height, the seats (0.7 to 0.9) are at its thigh and the tops of the tables (about 1.4) at its chest.
 */
/**
 * the body that is stopped by things is a narrow post, 0.6 across (the body that is drawn is a little wider at the shoulders): the narrowest way of the castle is the doorway of 1.8 (and
 * 1.72 between the opened leaves of a door), so it has more than half a block to spare at each side; the lowest lintel is 3.9 above the floor, nearly a whole hero over its head (doors.test.ts holds both)
 */
export const RADIUS = 0.3;
/**
 * the owner's measure, which replaces the two thirds of a doorway: the hero is a little person two blocks high. `BODY_HEIGHT` is the one number of that height: the body that is drawn is
 * made to it (hero.json is scaled to it), and the eye and the camera are set from it below. the post that is stopped by things is a little lower, `STOP_HEIGHT`: it is the height the kit's
 * grid holds a walker to (kit/reach.ts, 1.8), so every way the rooms were checked for is a way of the hero, and a way two blocks high is gone through.
 */
export const BODY_HEIGHT = 2;
export const STOP_HEIGHT = 1.8;
export const EYE = BODY_HEIGHT - 0.2;
export const SEATED_EYE = BODY_HEIGHT / 2;
/** blocks a second on the flat, and on a stair: at a walk the way through the throne hall (some 30 blocks from the portal to the dais) takes six seconds; a run is twice a walk */
export const SPEED = 5;
export const STAIR_SPEED = 3.5;
export const RUN_FACTOR = 2;
/** on a phone the circle under the thumb runs when it is pushed this far from its middle (as a part of its radius) */
export const STICK_RUN = 0.9;
/**
 * the jump: the speed up at the start and the pull down, blocks a second and blocks a second a second: it rises 1.2 blocks and takes 0.58 of a second; while the key is held the hero jumps
 * again as it lands. a hero in the air goes over a thing whose top its feet are above, and stands on it: a thing no higher than `PERCH_MOST` above the floor, with room for the hero over it
 * (a crate, a bench, a low chest). what is over its head stops the rise.
 */
export const JUMP_SPEED = 8.4;
export const GRAVITY = 29;
export const PERCH_MOST = 1.15;
/** with a board of the hall's bridge on the shoulder the hero goes slower, by the length of the board in cells (1 to 4), and does not run; its jump is the usual one (from the bridge one comes back onto the near bank, a block up, by a jump, with a board too) */
export const CARRY_SPEED: readonly number[] = [4, 4, 3.5, 3];
export const CARRY_JUMP_SPEED = JUMP_SPEED;
/**
 * with a board on the shoulder the hero keeps to the edges (the owner, 28.12.2026: with a number taken one cannot fall): it does not step or jump off an edge into the water, nor down
 * onto a floor lower than a step. the one way down it has is onto wood laid over the water (a board of the bridge) no more than this under its feet: the near bank is a block over the bridge
 */
export const CARRY_DOWN = 1;
/**
 * the water of the river and of the moat (the owner's word of 23.12.2026): the hero goes into it from the bank, by a step or a jump, and out of it by a jump. in water that is shallower than
 * `SWIM_SINK` it wades on the bed; in deeper water it swims with its feet this far under the top of the water, so its head and shoulders are over it. it goes slower: wading by `WADE_FACTOR`,
 * swimming by `SWIM_FACTOR`. a jump out of the water lifts the feet `WATER_JUMP_HEIGHT` (the jump on the ground lifts them 1.2), so a bank a block over the water is jumped onto from the bed
 * and from swimming. nobody drowns, and nothing is lost in the water.
 */
export const SWIM_SINK = 1.3;
export const WADE_FACTOR = 0.6;
export const SWIM_FACTOR = 0.45;
export const WATER_JUMP_HEIGHT = 2.1;
export const WATER_JUMP_SPEED = Math.sqrt(2 * GRAVITY * WATER_JUMP_HEIGHT);
/** the drops of a splash (splash.ts): how many cubes, their size, how fast they go up and to the side (blocks a second), and how long the longest lives (seconds) */
export const SPLASH_DROPS = 14;
export const SPLASH_SIZE = 0.14;
export const SPLASH_UP = 5.5;
export const SPLASH_SIDE = 2.2;
export const SPLASH_LIFE = 0.9;
/** a step of the walk is said every this many blocks walked, and of the run every this many */
export const STRIDE_WALK = 1.6;
export const STRIDE_RUN = 2.6;
/** how fast the body turns to the way it goes, radians a second */
export const FACE_RATE = 12;
/**
 * the hero that is caught is brought back (I10): the last safe point is taken every this many seconds, where no taken cell is within this many blocks of the hero and no doorway is near; a
 * hero that is asked to walk for this many seconds and has not gone this far, in a pocket of fewer than this many cells of free ground, or that stands where it cannot stand (it fell out of
 * the world), is put back there
 */
export const SAFE_EVERY = 0.5;
export const SAFE_CLEAR = 0.6;
export const STUCK_SECONDS = 2.5;
export const STUCK_MOVE = 0.3;
export const POCKET_CELLS = 160;
/** a point pressed on the map of the world that cannot be stood on (water, a wall, a house) is landed at the nearest safe point within this many blocks of it */
export const LAND_REACH = 24;
/**
 * the camera behind the hero (the third person): it looks from behind and above the right shoulder. the point it turns about is this high above the feet and this far to the right; it
 * stands this far behind (the wheel and the pinch change it between the nearest and the farthest, by this much a notch); it keeps this far from every wall and thing; when the way behind the
 * hero is shorter than `CAMERA_FIRST_AT` the eye goes into the head (the first person) and the body is not drawn, and it comes out again when there is `CAMERA_THIRD_AT` of room. the camera
 * comes nearer at once and goes back at this rate a second. it is never lower than this above the ground, and never more than this many radians below the point it turns about.
 */
export const CAMERA_PIVOT = BODY_HEIGHT + 0.3;
/** the same point above the top of a seat when the hero sits */
export const CAMERA_PIVOT_SEATED = BODY_HEIGHT / 2 + 0.5;
export const CAMERA_SIDE = 0.3;
export const CAMERA_DISTANCE = 5;
export const CAMERA_NEAREST = 2.5;
export const CAMERA_FARTHEST = 9;
export const CAMERA_NOTCH = 0.75;
export const CAMERA_MARGIN = 0.25;
/** the least the camera is ever from a solid (its near plane reaches 0.12 round it) */
export const CAMERA_LEAST = 0.15;
export const CAMERA_FIRST_AT = 1.1;
export const CAMERA_THIRD_AT = 1.6;
export const CAMERA_RETURN = 4;
export const CAMERA_LOW = 0.3;
export const CAMERA_UNDER = 0.3;
/** a room whose walls are lower than this is open to the sky (the nest): the camera may rise over it; in any other room it stays this far under the top of the walls (the rooms have no ceiling) */
export const OPEN_BELOW = 4;
export const CAMERA_UNDER_TOP = 0.4;
/**
 * the camera of the third person comes round behind the hero's back while it goes: this many seconds after the look was last turned by hand (the finger, the mouse, the arrow keys), it
 * turns toward the way the body faces by this part a second of what is left, and never faster than this many radians a second. a hero that goes toward the camera (more than this many
 * radians from the look) is not come round to, and a hero that stands is not either.
 */
export const CAMERA_FOLLOW_DELAY = 0.8;
export const CAMERA_FOLLOW_RATE = 2.5;
export const CAMERA_FOLLOW_MOST = 1.2;
export const CAMERA_FOLLOW_WITHIN = 2;
/** the one switch of the camera of the third person: false leaves the first person only (the setting and the key are then hidden by `enabled` in src/game/settings.json and actions.json) */
export const THIRD_PERSON = true;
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
/** the seconds the cover of a long passage (the castle's entrance, the way to the dragon's tower) takes to come, and to go; the screen of the page fades in the same time (walk-pad.css) */
export const COVER_IN = 0.5;
export const COVER_OUT = 0.5;
/** how long the line "the door is sealed" stays */
export const SAID_SECONDS = 2.5;
