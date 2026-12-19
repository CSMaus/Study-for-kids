import { STEP_MOST } from "../kit/reach";
import type { Seat, Vec3 } from "../types";
import { cellOf, floorAtPoint, nearestFree, slide, surfaces, type Stand } from "./grid";
import type { Place, Spawn } from "./place";
import { EYE, EYE_FOLLOW, EYE_SNAP, LOOK_KEY_RATE, LOOK_PER_PIXEL, PITCH_MOST, SEATED_EYE, SEAT_FOLLOW, SPEED, STAIR_SPEED, TOUCH } from "./tuning";

/**
 * the child on foot (40-WALK.md, sections 2 and 4): where it stands, which way it looks, whether it sits, and the one function that moves it. it moves on the grid of a place and nowhere
 * else, so what it is stopped by is what the checks tested. it has no body that draws and no clock: the time is told it.
 */

export type Sitting = { seat: Seat; /** where one stood when one sat: one stands up there */ from: Stand; /** how far one has sat, 0 to 1 */ t: number };

export type Walker = Stand & {
  yaw: number;
  pitch: number;
  /** the height of the eye above the world's zero, which follows the floor and the seat */
  eye: number;
  sitting: Sitting | null;
};

/** what the one who walks asks for in a frame: each from -1 to 1, and the look moved by the finger or the mouse in pixels */
export type Intent = {
  forward: number;
  right: number;
  /** the arrow keys turn: -1 to 1 */
  turn: number;
  /** pixels the look was dragged since the last frame */
  lookX: number;
  lookY: number;
  /** the child asks to stand up */
  stand: boolean;
};

export const NO_INTENT: Intent = { forward: 0, right: 0, turn: 0, lookX: 0, lookY: 0, stand: false };

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
/** a seat is reached from a floor no more than this above or below its cushion (a throne on its dais is reached from the dais) */
const SEAT_HIGH = 2.5;
const SMOOTH = 3;
const ease = (a: number): number => a * a * (SMOOTH - 2 * a);
/** the height one is carried to by a seat: the eye is this much above its surface */
const seatEye = (s: Seat): number => s.at[1] + s.height + SEATED_EYE;

/** a walker put at a place where one comes in */
export function walkerAt(spawn: Spawn): Walker {
  return { x: spawn.x, z: spawn.z, floor: spawn.floor, yaw: spawn.yaw, pitch: 0, eye: spawn.floor + EYE, sitting: null };
}

/** the walker put at a new place, as it comes through a door: standing, looking where the place says */
export function putAt(w: Walker, spawn: Spawn): void {
  w.x = spawn.x;
  w.z = spawn.z;
  w.floor = spawn.floor;
  w.yaw = spawn.yaw;
  w.pitch = 0;
  w.eye = spawn.floor + EYE;
  w.sitting = null;
}

/** the unit vector of the way the walker faces on the ground, and the one to its right */
export const aheadOf = (yaw: number): readonly [number, number] => [Math.sin(yaw), Math.cos(yaw)];
export const rightOf = (yaw: number): readonly [number, number] => [-Math.cos(yaw), Math.sin(yaw)];

/** how far a seat is from a walker on the ground, and whether it is within the child's touch */
export const seatNear = (w: Stand, s: Seat): boolean => Math.hypot(s.at[0] - w.x, s.at[2] - w.z) <= TOUCH && Math.abs(s.at[1] + s.height - w.floor) <= SEAT_HIGH;

/** the walker sits on a seat: it is carried there and turned to look where the seat looks; false when the seat is too far */
export function sit(w: Walker, s: Seat): boolean {
  if (w.sitting || !seatNear(w, s)) return false;
  w.sitting = { seat: s, from: { x: w.x, z: w.z, floor: w.floor }, t: 0 };
  w.yaw = Math.atan2(s.look[0] - s.at[0], s.look[2] - s.at[2]);
  w.pitch = clamp(Math.atan2(s.look[1] - seatEye(s), Math.hypot(s.look[0] - s.at[0], s.look[2] - s.at[2])), -PITCH_MOST, PITCH_MOST);
  return true;
}

/** the walker stands up where it stood before it sat; the eye comes down on its own */
export function standUp(w: Walker): void {
  if (!w.sitting) return;
  w.x = w.sitting.from.x;
  w.z = w.sitting.from.z;
  w.floor = w.sitting.from.floor;
  w.sitting = null;
}

/** the speed on a stair: the floor ahead is not the floor here */
function speedAt(place: Place, w: Walker): number {
  const [ax, az] = aheadOf(w.yaw);
  const probe = floorAtPoint(place.cells, w.x + ax * place.radius, w.z + az * place.radius, w.floor);
  return Math.abs(probe - w.floor) > 0 ? STAIR_SPEED : SPEED;
}

/**
 * one frame of the walker: the look is turned, the walker is moved by the intent along the grid (a step is cut so no wall is jumped, and a wall is slid along), a walker that is sitting
 * turns round and stands up when it is asked to or when it moves, and the eye follows the floor. with less motion (`still`) the eye is where it should be at once. the answer is whether
 * anything the picture shows changed.
 */
export function stepWalker(place: Place, w: Walker, intent: Intent, dt: number, still: boolean): boolean {
  const before = { x: w.x, z: w.z, yaw: w.yaw, pitch: w.pitch, eye: w.eye };
  w.yaw -= intent.lookX * LOOK_PER_PIXEL + intent.turn * LOOK_KEY_RATE * dt;
  w.pitch = clamp(w.pitch - intent.lookY * LOOK_PER_PIXEL, -PITCH_MOST, PITCH_MOST);
  const wants = intent.forward !== 0 || intent.right !== 0;
  if (w.sitting && (intent.stand || wants)) standUp(w);
  if (w.sitting) {
    const to = w.sitting;
    to.t = still ? 1 : Math.min(1, to.t + dt * SEAT_FOLLOW);
    w.eye = settleEye(w.eye, seatEye(to.seat), dt, still);
  } else {
    if (wants) {
      const [ax, az] = aheadOf(w.yaw);
      const [rx, rz] = rightOf(w.yaw);
      let dx = ax * intent.forward + rx * intent.right;
      let dz = az * intent.forward + rz * intent.right;
      const length = Math.hypot(dx, dz);
      // a diagonal is no faster than a straight line
      if (length > 1) {
        dx /= length;
        dz /= length;
      }
      const pace = speedAt(place, w) * dt;
      slide(place.cells, w, dx * pace, dz * pace);
    }
    w.eye = settleEye(w.eye, w.floor + EYE, dt, still);
  }
  const sitting = w.sitting !== null && w.sitting.t < 1;
  return before.x !== w.x || before.z !== w.z || before.yaw !== w.yaw || before.pitch !== w.pitch || before.eye !== w.eye || sitting;
}

/** the eye comes to its height by a curve that slows as it comes, and is there when it is within a hair of it; at once with less motion */
function settleEye(eye: number, target: number, dt: number, still: boolean): number {
  if (still || Math.abs(target - eye) < EYE_SNAP) return target;
  return eye + (target - eye) * (1 - Math.exp(-dt * EYE_FOLLOW));
}

/** where the eye is, in the room's own coordinates: on the walker, or on the way to the seat */
export function eyeOf(w: Walker): Vec3 {
  if (!w.sitting) return [w.x, w.eye, w.z];
  const { seat, from, t } = w.sitting;
  const a = ease(t);
  return [from.x + (seat.at[0] - from.x) * a, w.eye, from.z + (seat.at[2] - from.z) * a];
}

/** the point the eye looks at: a little way along the look */
export function lookOf(w: Walker, reach: number): Vec3 {
  const eye = eyeOf(w);
  const [ax, az] = aheadOf(w.yaw);
  const flat = Math.cos(w.pitch);
  return [eye[0] + ax * flat * reach, eye[1] + Math.sin(w.pitch) * reach, eye[2] + az * flat * reach];
}

/** the walker, if its cell is taken (a seat that went, a body that came), moved to the nearest free place within `reach`, or put where one comes in; true when it was moved */
export function eject(place: Place, w: Walker, reach: number, home: Spawn): boolean {
  if (w.sitting) return false;
  const here = cellOf(place.cells, w.x, w.z);
  if (here >= 0 && surfaces(place.cells, here).some((s) => Math.abs(s - w.floor) <= STEP_MOST)) return false;
  const free = nearestFree(place.cells, w, reach);
  if (free) {
    w.x = free.x;
    w.z = free.z;
    w.floor = free.floor;
  } else putAt(w, home);
  return true;
}
