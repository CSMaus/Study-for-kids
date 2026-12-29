import type { Vec3 } from "../outer/castle/data";
import type { Pose } from "./frame";

/**
 * the camera of an editor, as numbers and rules with no page and no drawing in them (docs/story-pack-k2-cas-fix/96-PORTABILITY.md): it looks at a point of interest from a side, a height and a
 * distance, and is moved by four commands: turn round the point, shift the point across the picture, walk the point over the ground, come nearer or go farther. the limits keep it over the
 * ground, out of the blocks that stand, and near what there is to see. the same camera looks at the castle from outside and at a room; the view of the castle uses it now, and a mode in which
 * things are moved about is to use it later.
 *
 * the sides: `yaw` 0 looks from plus z (the south) toward minus z, a quarter of a turn looks from plus x (the east); `pitch` 0 is level with the point and a quarter of a turn is straight above.
 */

export type Orbit = { target: Vec3; yaw: number; pitch: number; distance: number };

export type OrbitLimits = {
  /** the nearest and the farthest the camera is from its point */
  distance: readonly [number, number];
  /** the lowest and the highest it looks from, in radians above the level */
  pitch: readonly [number, number];
  /** the box the point of interest stays in */
  low: Vec3;
  high: Vec3;
  /** the camera is never lower than this */
  floor: number;
  /** whether a point is inside something that stands: the camera does not go there */
  blocked?: (point: Vec3) => boolean;
};

/**
 * what moves the camera: a turn in radians, a shift in shares of the height of the picture, a walk in blocks, a change of the distance as a factor (with `to`, toward that point: it stays
 * where it is in the picture)
 */
export type CameraCommand = { kind: "turn"; yaw: number; pitch: number } | { kind: "shift"; right: number; up: number } | { kind: "walk"; right: number; forward: number } | { kind: "zoom"; by: number; to?: Vec3 };

const clamp = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));

/** where the camera of an orbit stands and what it looks at */
export function poseOfOrbit(o: Orbit): Pose {
  const flat = Math.cos(o.pitch) * o.distance;
  return { position: [o.target[0] + Math.sin(o.yaw) * flat, o.target[1] + Math.sin(o.pitch) * o.distance, o.target[2] + Math.cos(o.yaw) * flat], target: o.target };
}

/** the orbit a camera that stands and looks is on */
export function orbitOfPose(pose: Pose): Orbit {
  const d: Vec3 = [pose.position[0] - pose.target[0], pose.position[1] - pose.target[1], pose.position[2] - pose.target[2]];
  const distance = Math.hypot(d[0], d[1], d[2]) || 1;
  return { target: pose.target, yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(clamp(d[1] / distance, -1, 1)), distance };
}

/** an orbit brought within the limits: the distance, the height it looks from, the point in its box, the camera over the floor */
export function limited(o: Orbit, limits: OrbitLimits): Orbit {
  const distance = clamp(o.distance, limits.distance[0], limits.distance[1]);
  const target: Vec3 = [clamp(o.target[0], limits.low[0], limits.high[0]), clamp(o.target[1], limits.low[1], limits.high[1]), clamp(o.target[2], limits.low[2], limits.high[2])];
  // the camera is over the floor: it looks from as high as that asks, at the least
  const least = Math.asin(clamp((limits.floor - target[1]) / distance, -1, 1));
  const pitch = clamp(o.pitch, Math.max(limits.pitch[0], least), limits.pitch[1]);
  return { target, yaw: o.yaw, pitch, distance };
}

/** the height of the picture in blocks at the point of interest, for a field of view in degrees */
const FULL_TURN = 360;
const heightAt = (o: Orbit, fov: number): number => 2 * o.distance * Math.tan((fov * Math.PI) / FULL_TURN);

/** the orbit after a command, within the limits; `fov` is the field of view across the height of the picture, in degrees */
export function moved(o: Orbit, command: CameraCommand, limits: OrbitLimits, fov: number): Orbit {
  switch (command.kind) {
    case "turn":
      return limited({ ...o, yaw: o.yaw + command.yaw, pitch: o.pitch + command.pitch }, limits);
    case "zoom": {
      const near = limited({ ...o, distance: o.distance * command.by }, limits);
      const { to } = command;
      if (!to) return near;
      // (by as much as the camera did come nearer: at its nearest the point does not slide on)
      const share = near.distance / o.distance;
      return limited({ ...near, target: [to[0] + (o.target[0] - to[0]) * share, to[1] + (o.target[1] - to[1]) * share, to[2] + (o.target[2] - to[2]) * share] }, limits);
    }
    case "walk": {
      // forward is the way the camera looks, over the ground; right is to its right
      const fx = -Math.sin(o.yaw);
      const fz = -Math.cos(o.yaw);
      return limited({ ...o, target: [o.target[0] + fx * command.forward - fz * command.right, o.target[1], o.target[2] + fz * command.forward + fx * command.right] }, limits);
    }
    case "shift": {
      // across the picture: the right of the camera and its up
      const size = heightAt(o, fov);
      const right: Vec3 = [Math.cos(o.yaw), 0, -Math.sin(o.yaw)];
      const up: Vec3 = [-Math.sin(o.yaw) * Math.sin(o.pitch), Math.cos(o.pitch), -Math.cos(o.yaw) * Math.sin(o.pitch)];
      const dx = command.right * size;
      const dy = command.up * size;
      return limited({ ...o, target: [o.target[0] + right[0] * dx + up[0] * dy, o.target[1] + right[1] * dx + up[1] * dy, o.target[2] + right[2] * dx + up[2] * dy] }, limits);
    }
  }
}

/** whether the camera of an orbit stands where it may: not inside something that stands */
export function clear(o: Orbit, limits: OrbitLimits): boolean {
  return !limits.blocked?.(poseOfOrbit(o).position);
}

/**
 * the orbit after a command when the camera may stand there. a command that would put the camera inside a block is tried from farther off (the camera backs out of the block), and when no
 * place near is clear the camera stays as it was.
 */
const BACK_OUT = [1, 1.08, 1.18, 1.3, 1.45] as const;
export function step(o: Orbit, command: CameraCommand, limits: OrbitLimits, fov: number): Orbit {
  const next = moved(o, command, limits, fov);
  for (const far of BACK_OUT) {
    const tried = far === 1 ? next : limited({ ...next, distance: next.distance * far }, limits);
    if (clear(tried, limits)) return tried;
  }
  return o;
}

/** the pose a part of the way from one to another, eased at both ends */
const EASE = 3;
export function between(a: Pose, b: Pose, t: number): Pose {
  const s = t * t * (EASE - 2 * t);
  const mix = (p: Vec3, q: Vec3): Vec3 => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s];
  return { position: mix(a.position, b.position), target: mix(a.target, b.target) };
}
