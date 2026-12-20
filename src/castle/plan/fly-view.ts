import type { Driver, DriverFrame } from "@/world/guest";
import { GROUND_TOP } from "@/world/vocabulary";
import { CASTLE_AT } from "../outer/place";
import type { Focus } from "../outer/castle/focus";
import type { Vec3 } from "../outer/castle/data";
import { distanceOf, FIELD, placeOf, type Keep, type Pose } from "./frame";

/**
 * the camera of the view of the castle's building: a fly-round that stands where it is told and glides to where it is told next, in a second or so, taking in what is to be seen in the
 * frame whatever the shape of the screen (a tall screen stands farther off). it is a driver of the world (guest.ts): the world's own controls stand while it leads, it has its own near
 * and far planes, and with less motion it does not glide but is there at once. it has no clock of its own: the time is the world's tick.
 */

/**
 * what the camera is turned to: the point, how far round it everything is (a radius), and from which side it is seen (a direction, not as long as it is); and, for new parts of the castle,
 * what the camera keeps to (frame.ts): the side is the one it likes, and it goes round, up and back from it to a place where the new parts are whole in the frame and not hidden
 */
export type Aim = { at: Vec3; radius: number; dir: Vec3; keep?: Keep };

export type FlyDriver = Driver & {
  /** turn to something else; the camera glides there, or is there at once when `now` is true or it has not been anywhere yet */
  aim(next: Aim, now?: boolean): void;
  /** where it is turned now */
  aimed(): Aim;
  /** the camera was moved by other hands (the player's) and stands here now: the next glide begins from this place, and not from where the fly-round left it */
  stand(pose: Pose): void;
};

export { FIELD };
const NEAR = 0.5;
const FAR = 600;
const GLIDE_SECONDS = 1.3;

/** the camera stands on the side of `dir` far enough to take in a ball of `radius` at `at` across the narrower side of the screen; for an aim with something to keep to, where that is kept */
export function poseOf(aim: Aim, aspect: number): Pose {
  const kept = placeOf(aim, aspect);
  if (kept) return kept;
  const distance = distanceOf(aim.radius, aspect);
  const length = Math.hypot(...aim.dir) || 1;
  return { position: [aim.at[0] + (aim.dir[0] / length) * distance, aim.at[1] + (aim.dir[1] / length) * distance, aim.at[2] + (aim.dir[2] / length) * distance], target: aim.at };
}

const between = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const smooth = (t: number): number => t * t * (3 - 2 * t);

export function createFlyDriver(first: Aim): FlyDriver {
  let goal = first;
  let from: Pose | null = null;
  let pose: Pose | null = null;
  let flown = 1;
  // the place the goal asks for is looked for once for each shape of the picture, not in each frame
  let placed: { goal: Aim; aspect: number; pose: Pose } | null = null;
  const poseFor = (aspect: number): Pose => {
    if (!placed || placed.goal !== goal || placed.aspect !== aspect) placed = { goal, aspect, pose: poseOf(goal, aspect) };
    return placed.pose;
  };
  return {
    aim(next, now = false) {
      if (pose && !now) {
        from = pose;
        flown = 0;
      } else flown = 1;
      goal = next;
    },
    aimed: () => goal,
    stand(at) {
      pose = at;
    },
    frame(tick, aspect): DriverFrame {
      const to = poseFor(aspect);
      if (flown < 1 && from) {
        flown = tick.still ? 1 : Math.min(1, flown + tick.dt / GLIDE_SECONDS);
        const t = smooth(flown);
        pose = { position: between(from.position, to.position, t), target: between(from.target, to.target, t) };
      } else pose = to;
      return { position: pose.position, target: pose.target, near: NEAR, far: FAR, fov: FIELD, moving: flown < 1 };
    },
  };
}

/* ---------- where the camera is turned for each kind of look ---------- */

/** the side the castle is seen from: from the south and above, a little to the side of the part that is looked at, so that what is behind a wall shows over it */
const SIDE_LEAN = 0.6;
const SIDE_SMALL = 8;
const SEEN_FROM: Vec3 = [0.3, 0.5, 0.78];
/** the least the radius of what is looked at is taken to be: a small part is seen with the castle round it, not from a hand's breadth */
const RADIUS_LEAST = 18;

/** a point of the castle's own blocks (the middle of the terrace is 0) as a point of the world */
const castleAt = (x: number, y: number, z: number): Vec3 => [CASTLE_AT.x + x, GROUND_TOP + y, CASTLE_AT.z + z];

/** the empty site: the castle's place with its marks, from the village side */
export const SITE_AIM: Aim = { at: castleAt(0, 1, 6), radius: 30, dir: [0, 0.55, 0.84] };

/** the dragon on its tower, from the court side */
export const DRAGON_AIM: Aim = { at: castleAt(0, 30.5, -9), radius: 8, dir: [0.35, 0.25, 0.9] };

/** the box round all of these parts of the castle: the camera takes it in; none, and the site */
export function aimAtFoci(foci: readonly Focus[], keep?: Keep): Aim | null {
  if (foci.length === 0) return null;
  const low: [number, number, number] = [Infinity, Infinity, Infinity];
  const high: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const f of foci) {
    for (let k = 0; k < 3; k++) {
      low[k] = Math.min(low[k], f.low[k]);
      high[k] = Math.max(high[k], f.high[k]);
    }
  }
  const at: Vec3 = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2];
  const lean = Math.abs(at[0] - CASTLE_AT.x) > SIDE_SMALL ? Math.sign(at[0] - CASTLE_AT.x) * SIDE_LEAN : SEEN_FROM[0];
  return { at, radius: Math.max(RADIUS_LEAST, Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2), dir: [lean, SEEN_FROM[1], SEEN_FROM[2]], keep };
}
