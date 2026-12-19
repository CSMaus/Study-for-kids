import * as THREE from "three";
import { V } from "./voxel";

/**
 * the line of the dragon's back and the poses of the body. the body is 28 stiff links from the tip of the tail to the base of the head; a pose is a line of 11
 * points, and each link goes to its place on the line with the turn the line gives it. the links of the trunk (from 0.3 to 0.68 of the length) turn only about
 * the vertical, so the legs they carry never sink into the ground (docs/story-pack-k2-cas/LESSONS.md, 25). every number is in units of the body.
 */

export const UP = V(0, 1, 0);
export const NSEG = 28;
const FRONT_LEG_AT = 0.6;
const BACK_LEG_AT = 0.42;
const TRUNK_FROM = 0.3;
const TRUNK_TO = 0.68;
const HEAD_REACH = 0.7;
const FLAT_MIN = 0.08;

/** the link that carries the front legs and the wings, and the link that carries the back legs */
export const FRONT_LINK = Math.floor(FRONT_LEG_AT * NSEG);
export const BACK_LINK = Math.floor(BACK_LEG_AT * NSEG);

export const SPINE_POINTS: readonly THREE.Vector3[] = [
  V(-15, 0.6, 6.5),
  V(-14.3, 0.8, 2),
  V(-11.5, 1.1, -1.4),
  V(-7.5, 1.6, -1.6),
  V(-3.6, 2.6, 0),
  V(0, 3.1, 0),
  V(3.4, 3.5, 0),
  V(5.6, 4.8, 0),
  V(6.6, 7.2, 0.2),
  V(7.3, 9.6, 0.6),
  V(8.6, 11, 1),
];
export const spine = new THREE.CatmullRomCurve3(SPINE_POINTS.map((p) => p.clone()));

/** the radius of the body along the line, by the keys, and the half height of it */
const RADIUS_KEYS = [0.2, 0.5, 0.9, 1.45, 2.5, 2.9, 2.8, 1.9, 1.4, 1.25, 1.2];

export function lerpKeys(keys: readonly number[], t: number): number {
  const x = t * (keys.length - 1);
  const i = Math.min(keys.length - 2, Math.floor(x));
  let f = x - i;
  f = f * f * (3 - 2 * f);
  return keys[i] + (keys[i + 1] - keys[i]) * f;
}

export function bodyRad(t: number): [number, number] {
  const r = lerpKeys(RADIUS_KEYS, t);
  return [r, r * 0.9];
}

export type Frame = { p: THREE.Vector3; T: THREE.Vector3; D: THREE.Vector3; L: THREE.Vector3 };

/** the point of the line at t, the way it goes, the way down-to-up across it and the way sideways; `prev` is kept when the line stands upright */
export function frameOf(curve: THREE.CatmullRomCurve3, t: number, prev: Frame | null = null): Frame {
  const p = curve.getPoint(t);
  const Tn = curve.getTangent(t).normalize();
  const D = UP.clone().sub(Tn.clone().multiplyScalar(UP.dot(Tn)));
  if (D.length() < FLAT_MIN && prev) D.copy(prev.D);
  D.normalize();
  const L = new THREE.Vector3().crossVectors(Tn, D).normalize();
  return { p, T: Tn, D, L };
}

export type Pose = { p: THREE.Vector3[]; q: THREE.Quaternion[]; hp: THREE.Vector3; hq: THREE.Quaternion };

/** the middle of link k along the line */
export const linkAt = (k: number): number => (k + 0.5) / NSEG;

/** a pose from the points of a line (the base line when none), `flat`: the links of the trunk keep their height of the base line */
export function mkPose(pts: readonly THREE.Vector3[] | null, flat = false): Pose {
  const c = pts ? new THREE.CatmullRomCurve3(pts.map((p) => p.clone())) : spine;
  const o: Pose = { p: [], q: [], hp: new THREE.Vector3(), hq: new THREE.Quaternion() };
  for (let k = 0; k < NSEG; k++) {
    const t = linkAt(k);
    const a = frameOf(spine, t);
    const b = frameOf(c, t);
    const Ma = new THREE.Matrix4().makeBasis(a.T, a.D, a.L);
    const Mb = new THREE.Matrix4().makeBasis(b.T, b.D, b.L);
    if (t > TRUNK_FROM && t < TRUNK_TO) {
      const pp = b.p.clone();
      if (flat) pp.y = a.p.y;
      o.p.push(pp);
      o.q.push(new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-b.T.z, b.T.x) - Math.atan2(-a.T.z, a.T.x)));
    } else {
      o.p.push(b.p.clone());
      o.q.push(new THREE.Quaternion().setFromRotationMatrix(Mb.multiply(Ma.transpose())));
    }
  }
  const fe = frameOf(c, 1);
  const f0 = frameOf(spine, 1);
  o.hp.copy(fe.p).addScaledVector(fe.T, HEAD_REACH);
  o.hq.setFromAxisAngle(UP, pts ? Math.atan2(-fe.T.z, fe.T.x) - Math.atan2(-f0.T.z, f0.T.x) : 0);
  return o;
}

const SP = SPINE_POINTS;

export type PoseName = "up" | "lie" | "curl" | "stand" | "crouch" | "fly" | "flare";

/** sitting with the neck raised; lying with the head on the ground; curled; standing on four legs; crouched before the push; in flight; braking before the landing */
export const POSE: Readonly<Record<PoseName, Pose>> = {
  up: mkPose(null),
  // the head lies 2.4 nearer than the prototype's (the end of the line was at 12.5), so that it does not enter the logs of the rim at the east end of the nest
  lie: mkPose([SP[0], SP[1], SP[2], SP[3], SP[4], SP[5], SP[6], V(5.5, 3.9, 0), V(7.4, 3.2, 0.1), V(8.9, 2.3, 0.2), V(10.1, 1.9, 0.2)], true),
  curl: mkPose([V(-6.8, 0.6, 9.2), V(-10.4, 0.8, 6.4), V(-10.8, 1.1, 2.2), V(-7.5, 1.6, -0.6), V(-3.6, 2.6, 0.5), V(0, 3.1, -0.3), V(3.4, 3.5, 0.4), V(5.5, 3.9, 1.9), V(6.5, 3.4, 4.3), V(5.7, 2.5, 6.7), V(4, 1.9, 7.8)], true),
  stand: mkPose([V(-15, 1.4, 5.5), V(-14.3, 1.8, 2), V(-11.5, 2.6, -1), V(-7.5, 3.9, -1.2), V(-3.6, 5.2, 0), V(0, 5.6, 0), V(3.4, 5.8, 0), V(5.6, 7.1, 0), V(6.6, 9.5, 0.2), V(7.3, 11.9, 0.6), V(8.6, 13.3, 1)]),
  crouch: mkPose([V(-15, 0.7, 4), V(-14.3, 0.9, 1.4), V(-11.5, 1.4, -0.6), V(-7.5, 2.4, -0.6), V(-3.6, 3.6, 0), V(0, 3.8, 0), V(3.4, 3.9, 0), V(5.9, 4.6, 0), V(8.2, 5.6, 0), V(10.3, 6.9, 0), V(12, 7.6, 0)]),
  fly: mkPose([V(-17, 3.2, 0), V(-14, 3.1, 0), V(-11, 3, 0), V(-7.5, 2.8, 0), V(-3.6, 2.6, 0), V(0, 3.1, 0), V(3.4, 3.5, 0), V(6, 4, 0), V(8.6, 4.7, 0), V(11, 5.3, 0), V(13, 5.6, 0)]),
  flare: mkPose([V(-15.5, -1.6, 0), V(-13.5, -0.2, 0), V(-11, 1.3, 0), V(-7.5, 2.4, 0), V(-3.6, 2.6, 0), V(0, 3.1, 0), V(3.4, 3.5, 0), V(5.6, 4.9, 0), V(7, 7, 0), V(8.6, 8.8, 0), V(10.6, 9.6, 0)]),
};
