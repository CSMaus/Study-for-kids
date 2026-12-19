import type { Driver, DriverFrame } from "@/world/guest";
import { VIEWS, WALKS, VIEW_NAMES } from "./data";
import { inWorld } from "./focus";
import type { OuterCamera } from "./search";

/**
 * the camera of the viewer page: a camera of the prototype's fly-round (front, side, top, gate) seen with a field of 45 degrees as the prototype saw it, or a place on foot with the
 * eye 1.8 above what is stood on and a nearer plane. the camera stands where it is told: the viewer is for the sheets, and the fly-round that turns to the growing part is the build's.
 */

const ORBIT = { fov: 45, near: 0.5, far: 600 } as const;
const FOOT = { fov: 70, near: 0.2, far: 400 } as const;

/** the frame of a named camera, or null for the village's own */
export function frameOf(name: OuterCamera): DriverFrame | null {
  if (name === "village") return null;
  const orbit = (VIEW_NAMES as readonly string[]).includes(name);
  const place = orbit ? VIEWS[name as keyof typeof VIEWS] : WALKS[name as keyof typeof WALKS];
  const lens = orbit ? ORBIT : FOOT;
  return { position: inWorld(place.position), target: inWorld(place.target), near: lens.near, far: lens.far, fov: lens.fov, moving: false };
}

/** a driver that holds one camera still; null for the village's own camera */
export function driverFor(name: OuterCamera): Driver | null {
  const frame = frameOf(name);
  return frame ? { frame: () => frame } : null;
}
