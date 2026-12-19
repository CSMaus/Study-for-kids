import { GROUND_TOP } from "@/world/vocabulary";
import type { Driver, DriverFrame } from "@/world/guest";
import { frameOf as castleFrame } from "../castle/driver";
import { CASTLE_AT } from "../place";
import { pathAt, pathLength } from "./route";
import type { SiteCamera, SiteViewName } from "./search";
import type { Vec3 } from "./data";

/**
 * the cameras of the viewer page of the site. the village's own is the world's. the castle's fly-round and walks are the castle's (outer/castle/driver.ts). the site's own: from above on the
 * wood and the path, on foot on the path in the wood (the eye 1.8 above the ground, looking along the path toward the bridge), at the gate's two posts, at the sign, and over the whole site.
 * the camera stands where it is told: the viewer is for the sheets.
 */

const ORBIT = { fov: 45, near: 0.5, far: 600 } as const;
const FOOT = { fov: 70, near: 0.2, far: 400 } as const;
const EYE = 1.8;
const ON_PATH = 0.2;
const LOOK_AHEAD = 12;

/** a point of the castle's own blocks (the middle of the terrace at 0, the ground at 0) as a point of the world */
const castleAt = (x: number, y: number, z: number): Vec3 => [CASTLE_AT.x + x, GROUND_TOP + y, CASTLE_AT.z + z];

/** the place, the point looked at, and which lens, of each camera of the site */
function place(name: SiteViewName): { position: Vec3; target: Vec3; lens: typeof ORBIT | typeof FOOT } {
  switch (name) {
    case "wood-top":
      return { position: [-14, 64, -8], target: [-14, GROUND_TOP, -22], lens: ORBIT };
    case "site-top":
      return { position: castleAt(0, 112, 34), target: castleAt(0, 0, 4), lens: ORBIT };
    case "path": {
      const { at, along } = pathAt(ON_PATH);
      const ahead = pathAt(ON_PATH + LOOK_AHEAD / pathLength());
      return { position: [at[0] - along[0] * 2, GROUND_TOP + EYE, at[1] - along[1] * 2], target: [ahead.at[0], GROUND_TOP + EYE, ahead.at[1]], lens: FOOT };
    }
    case "posts":
      return { position: castleAt(0, EYE, 22), target: castleAt(0, 3.5, 12), lens: FOOT };
    case "sign":
      return { position: castleAt(0, EYE, 3), target: castleAt(0, 5, -5.5), lens: FOOT };
  }
}

const NAMES: readonly string[] = ["wood-top", "path", "posts", "sign", "site-top"];

/** the frame of a named camera, or null for the village's own */
export function frameOf(name: SiteCamera): DriverFrame | null {
  if (name === "village") return null;
  if (!NAMES.includes(name)) return castleFrame(name as Exclude<SiteCamera, SiteViewName | "village">);
  const p = place(name as SiteViewName);
  return { position: p.position, target: p.target, near: p.lens.near, far: p.lens.far, fov: p.lens.fov, moving: false };
}

/** a driver that holds one camera still; null for the village's own camera */
export function driverFor(name: SiteCamera): Driver | null {
  const frame = frameOf(name);
  return frame ? { frame: () => frame } : null;
}
