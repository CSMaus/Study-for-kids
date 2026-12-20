import type { Vec3 } from "../types";
import type { Place } from "./place";
import { PICK_RADIUS, TOUCH } from "./tuning";
import { aheadOf, rightOf, type Walker } from "./walker";

/**
 * what the child touches (40-WALK.md, section 4): a seat or a chest within three blocks of it, under the point of the picture it presses. the ray is made from where the eye is, which way it
 * looks, the angle of the camera and the point pressed; a thing is picked when the ray passes within its radius of the middle of it, and of those the nearest along the ray is.
 */

export type Ray = { origin: Vec3; dir: Vec3 };
export type Target = { kind: "seat" | "chest" | "sign"; id: string; at: Vec3; radius: number };

/** how high above the floor under it the middle of a seat, and of a chest, is for the ray */
const SEAT_MIDDLE = 0.35;
const CHEST_MIDDLE = 0.55;
const CHEST_RADIUS = 1;
const DEGREES_TO_RADIANS = Math.PI / 180;
const FRAME_SHARE = 0.6;
/** a point this near the eye along the look, or nearer, is taken as behind it */
const BEHIND = 0.05;

/** the ray through a point of the picture: `nx` and `ny` run from -1 at the left and the bottom to 1 at the right and the top */
export function rayThrough(eye: Vec3, yaw: number, pitch: number, fov: number, aspect: number, nx: number, ny: number): Ray {
  const [ax, az] = aheadOf(yaw);
  const [rx, rz] = rightOf(yaw);
  const flat = Math.cos(pitch);
  const forward: Vec3 = [ax * flat, Math.sin(pitch), az * flat];
  const up: Vec3 = [-ax * Math.sin(pitch), flat, -az * Math.sin(pitch)];
  const half = Math.tan((fov * DEGREES_TO_RADIANS) / 2);
  const sx = nx * half * aspect;
  const sy = ny * half;
  const d: Vec3 = [forward[0] + rx * sx + up[0] * sy, forward[1] + up[1] * sy, forward[2] + rz * sx + up[2] * sy];
  const length = Math.hypot(d[0], d[1], d[2]);
  return { origin: eye, dir: [d[0] / length, d[1] / length, d[2] / length] };
}

/** where a point of the world falls on the picture (the inverse of `rayThrough`): `nx` and `ny` as there, and how far ahead it is; null when it is behind the eye */
export function screenOf(eye: Vec3, yaw: number, pitch: number, fov: number, aspect: number, at: Vec3): { nx: number; ny: number; depth: number } | null {
  const [ax, az] = aheadOf(yaw);
  const [rx, rz] = rightOf(yaw);
  const flat = Math.cos(pitch);
  const d: Vec3 = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]];
  const depth = d[0] * ax * flat + d[1] * Math.sin(pitch) + d[2] * az * flat;
  if (depth <= BEHIND) return null;
  const across = d[0] * rx + d[2] * rz;
  const high = d[0] * -ax * Math.sin(pitch) + d[1] * flat + d[2] * -az * Math.sin(pitch);
  const half = Math.tan((fov * DEGREES_TO_RADIANS) / 2);
  return { nx: across / depth / (half * aspect), ny: high / depth / half, depth };
}

/**
 * the light frame of "what can be touched" (40-WALK.md, section 4): the thing within the child's touch under the point of the picture, as the middle of its frame on the picture and half the
 * side of it, both as `nx` and `ny` are (the side is in the units of the picture's height); null when nothing is there
 */
export function markOf(place: Place, w: Pick<Walker, "x" | "z" | "floor">, view: { eye: Vec3; yaw: number; pitch: number; fov: number; aspect: number }, nx: number, ny: number): { id: string; kind: Target["kind"]; nx: number; ny: number; half: number } | null {
  const hit = pick(place, w, rayThrough(view.eye, view.yaw, view.pitch, view.fov, view.aspect, nx, ny));
  if (!hit) return null;
  const at = screenOf(view.eye, view.yaw, view.pitch, view.fov, view.aspect, hit.at);
  if (!at) return null;
  const half = Math.tan((view.fov * DEGREES_TO_RADIANS) / 2);
  // the ray is picked within a radius a little wider than the thing, so the frame is drawn at six tenths of it, round the thing
  return { id: hit.id, kind: hit.kind, nx: at.nx, ny: at.ny, half: Math.min(1, (FRAME_SHARE * hit.radius) / at.depth / half) };
}

/** the things of a place that can be touched */
export function targetsOf(place: Place): Target[] {
  return [
    ...place.seats.map((s): Target => ({ kind: "seat", id: s.id, at: [s.at[0], s.at[1] + SEAT_MIDDLE + s.height / 2, s.at[2]], radius: PICK_RADIUS })),
    ...place.chests.map((c): Target => ({ kind: "chest", id: c.id, at: [c.at[0], c.at[1] + CHEST_MIDDLE, c.at[2]], radius: CHEST_RADIUS })),
    // a sign hangs on a wall: its own middle is what the ray is held against
    ...(place.signs ?? []).map((s): Target => ({ kind: "sign", id: s.id, at: s.at, radius: PICK_RADIUS })),
  ];
}

/** the thing the ray picks among those within the child's touch, or null; `only` leaves out the kinds that are not asked for */
export function pick(place: Place, w: Pick<Walker, "x" | "z" | "floor">, ray: Ray): Target | null {
  let best: Target | null = null;
  let bestAlong = Infinity;
  for (const t of targetsOf(place)) {
    if (Math.hypot(t.at[0] - w.x, t.at[2] - w.z) > TOUCH || Math.abs(t.at[1] - w.floor) > TOUCH) continue;
    const to: Vec3 = [t.at[0] - ray.origin[0], t.at[1] - ray.origin[1], t.at[2] - ray.origin[2]];
    const along = to[0] * ray.dir[0] + to[1] * ray.dir[1] + to[2] * ray.dir[2];
    if (along <= 0) continue;
    const off = Math.hypot(to[0] - ray.dir[0] * along, to[1] - ray.dir[1] * along, to[2] - ray.dir[2] * along);
    if (off <= t.radius && along < bestAlong) {
      best = t;
      bestAlong = along;
    }
  }
  return best;
}
