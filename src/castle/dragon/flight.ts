import type { PoseName } from "./spine";
import type { Wings } from "./states";

/**
 * the flights of the dragon as functions of the time since the flight began, in units of the body (the prototype's tick). a frame says the pose, how far the
 * body is ahead (fx), up (fy) and pitched (fp), whether it beats its wings (flying), glides on them open, how long a beat is and how deep, how the wings are held,
 * and whether the flight is over.
 *
 * leaving: stands, crouches, throws the wings up, pushes off with the legs as the wings come down, climbs with quick beats, then goes level and glides down.
 * arriving: glides in, raises the body before the landing, brakes with quick beats and a lowered tail, the back legs reach the ground first, crouches, stands.
 * hopping: the same take-off, a straight way to the target, the same landing at the new height. a circle before the arriving is a half circle at one height.
 */

export type End = null | "gone" | "alert" | "arrive";
export type FlightFrame = { pose: PoseName; fx: number; fy: number; fz: number; fp: number; flying: boolean; glide: boolean; per: number; amp: number; wOver: Wings | null; end: End };

const smo = (x: number): number => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};

const blank = (pose: PoseName): FlightFrame => ({ pose, fx: 0, fy: 0, fz: 0, fp: 0, flying: false, glide: false, per: 0.95, amp: 1, wOver: null, end: null });

/** the start of every flight up: stands 0.9 s, crouches 0.6 s, the push 0.4 s, the climb 1.9 s; `null` after 3.8 s */
export function takeOff(tau: number): FlightFrame | null {
  const o = blank("up");
  if (tau < 0.9) o.pose = "stand";
  else if (tau < 1.5) {
    o.pose = "crouch";
    o.wOver = [0.75, 0, 0.3];
  } else if (tau < 1.9) {
    const q = smo((tau - 1.5) / 0.4);
    o.pose = "fly";
    o.fy = 4.5 * q;
    o.fx = 2 * q;
    o.fp = 0.45 * q;
    o.wOver = [-0.55, 0, 0];
  } else if (tau < 3.8) {
    const q = (tau - 1.9) / 1.9;
    o.flying = true;
    o.per = 0.72;
    o.amp = 1.15;
    o.pose = "fly";
    o.fy = 4.5 + 9 * smo(q);
    o.fx = 2 + 11 * q;
    o.fp = 0.45 - 0.2 * q;
  } else return null;
  return o;
}

/** the end of every flight, `t2` seconds after the braking began: braking 1.4 s, the touch 0.7 s, stands 1 s, sits 1.1 s; `D` ahead and `H` up where it lands */
export function landing(t2: number, D: number, H: number): FlightFrame {
  const o = blank("up");
  if (t2 < 1.4) {
    const q = smo(t2 / 1.4);
    o.flying = true;
    o.per = 0.5;
    o.amp = 1.2;
    o.pose = "flare";
    o.fx = D - 16 + 15 * q;
    o.fy = H + 13 - 10.2 * q;
    o.fp = 0.5 * Math.sin((Math.min(1, q * 1.3) * Math.PI) / 2);
  } else if (t2 < 2.1) {
    const q = smo((t2 - 1.4) / 0.7);
    o.pose = "crouch";
    o.fx = D - 1 + q;
    o.fy = H + 2.8 * (1 - q);
    o.fp = 0.5 * (1 - q);
    o.wOver = [0.3, 0, 0.2];
  } else if (t2 < 3.1) {
    o.pose = "stand";
    o.fx = D;
    o.fy = H;
    o.wOver = [0.15, 0, 0.5];
  } else if (t2 < 4.2) {
    o.pose = "up";
    o.fx = D;
    o.fy = H;
  } else o.end = "alert";
  return o;
}

/** leaving by the edge: out and down past the parapet, gone after 9.2 s */
export function leaveFrame(tau: number): FlightFrame {
  const up = takeOff(tau);
  if (up) return up;
  const o = blank("fly");
  const u = (tau - 3.8) / 5.4;
  o.flying = true;
  o.fx = 13 + 110 * u * u + 6 * u;
  o.fy = 13.5 - 58 * smo(u);
  o.fp = 0.25 - 0.55 * smo(u * 2);
  o.glide = u > 0.55;
  if (u >= 1) o.end = "gone";
  return o;
}

/** the straight way in from behind: 118 behind and 34 above the place, landing there after 8.4 s */
export function arriveFrame(tau: number): FlightFrame {
  if (tau < 4.2) {
    const u = tau / 4.2;
    const e2 = 1 - (1 - u) * (1 - u);
    const o = blank("fly");
    o.flying = true;
    o.glide = u < 0.5;
    o.fx = -118 + 102 * e2;
    o.fy = 34 - 21 * e2;
    o.fp = -0.14 * (1 - u);
    return o;
  }
  // the landing is the one after a hop, on the place itself
  return landing(tau - 4.2, 0, 0);
}

/**
 * the half circle before the arriving: at one height (34 above the place), the nose turning at one rate round a centre that lies `side` (1 or -1) of the line
 * of the landing, from heading away along it to heading along it at the point 118 behind the place, where `arriveFrame` begins. `yaw` is the turn of the body
 * from the line of the landing; `end` is "arrive" when the half circle is done. `radius` is in units of the body; the speed is that of the glide in.
 */
export const CIRCLE_SPEED = 48.6;
export type CircleFrame = FlightFrame & { yaw: number };
export function circleFrame(tau: number, radius: number, side: 1 | -1): CircleFrame {
  const o: CircleFrame = { ...blank("fly"), yaw: 0 };
  const span = (Math.PI * radius) / CIRCLE_SPEED;
  const u = Math.min(1, tau / span);
  const psi = -Math.PI * (1 - u);
  o.flying = u < 0.85;
  o.glide = !o.flying;
  o.fx = -118 + radius * Math.sin(psi);
  o.fy = 34;
  o.fz = side * radius * (1 - Math.cos(psi));
  o.yaw = -side * psi;
  if (tau >= span) o.end = "arrive";
  return o;
}

/** the way between two places: the take-off, a straight way `D` ahead and `H` up, the landing; `Tc` seconds on the way */
export function hopFrame(tau: number, D: number, H: number, Tc: number): FlightFrame {
  const up = takeOff(tau);
  if (up) return up;
  const t2 = tau - 3.8 - Tc;
  if (t2 < 0) {
    const u = (tau - 3.8) / Tc;
    const o = blank("fly");
    o.flying = true;
    o.fx = 13 + (D - 29) * u;
    o.fy = 13.5 + (H - 0.5) * smo(u);
    o.fp = (H < 0 ? -0.3 : 0.2) * Math.sin(Math.PI * u);
    o.glide = H < -6 && u > 0.25 && u < 0.9;
    return o;
  }
  return landing(t2, D, H);
}

/** how long the way takes between two places `D` ahead and `H` up: the straight part of it, in seconds */
export const wayTime = (D: number): number => Math.max(1.6, (D - 29) / 24);
/** the shortest way: the body flies this far at least */
export const SHORTEST = 34;
