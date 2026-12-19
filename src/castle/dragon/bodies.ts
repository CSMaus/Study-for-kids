import * as THREE from "three";
import type { Dragon } from "./dragon";
import { NSEG, bodyRad, linkAt } from "./spine";

/**
 * the bodies of the dragon for the one who walks: a rough capsule along the line of the back in the pose it has now, a capsule for the head, and one for each bone of
 * each leg. the walker does not go through the dragon, and when the dragon changes its pose or sits down on the place where the walker stands, the walker is moved to
 * the nearest free place. all in the world, in blocks. the wings and the tail's tip are no bodies (they are high or thin).
 */

export type Capsule = { a: readonly [number, number, number]; b: readonly [number, number, number]; radius: number; part: string };

/** the links of the trunk and tail are taken in groups of this many, a capsule for each */
const LINKS_A_CAPSULE = 3;
const HEAD_RADIUS = 1.9;
/** the radius of each bone of a leg, from the hip or shoulder down, in the units of the body */
const FRONT_BONES: readonly number[] = [1.5, 1.05, 0.9];
const BACK_BONES: readonly number[] = [1.7, 1.1, 0.7, 0.8];

const tuple = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];

export function dragonCapsules(d: Dragon): Capsule[] {
  const out: Capsule[] = [];
  const scale = d.root.scale.x;
  d.root.updateMatrixWorld(true);
  const at = (o: THREE.Object3D): THREE.Vector3 => o.getWorldPosition(new THREE.Vector3());
  const links = d.rig.links;
  for (let k = 0; k < NSEG; k += LINKS_A_CAPSULE) {
    const to = Math.min(NSEG - 1, k + LINKS_A_CAPSULE);
    const t = linkAt(Math.min(NSEG - 1, k + 1));
    out.push({ a: tuple(at(links[k])), b: tuple(at(links[to])), radius: bodyRad(t)[0] * scale, part: "back" });
  }
  const head = at(d.rig.head);
  const neck = at(d.rig.headComp);
  out.push({ a: tuple(neck), b: tuple(head), radius: HEAD_RADIUS * scale, part: "head" });
  for (const leg of d.rig.legs) {
    const bones = leg.front ? FRONT_BONES : BACK_BONES;
    const joints = leg.j.map(at);
    // the last joint is the paw: the bone before it ends at the paw's own joint, which is the paw's pivot
    for (let i = 0; i < joints.length - 1; i++) out.push({ a: tuple(joints[i]), b: tuple(joints[i + 1]), radius: bones[i] * scale, part: leg.front ? "front-leg" : "back-leg" });
    const paw = joints[joints.length - 1];
    out.push({ a: tuple(paw), b: tuple(paw.clone().add(new THREE.Vector3(1.2 * scale, -0.3 * scale, 0))), radius: bones[bones.length - 1] * scale, part: "paw" });
  }
  return out;
}

/** how high a walker is: only what is lower than this can stop him */
const WALKER_HEIGHT = 1.7;

/** the closest the segment of a capsule comes to a point, in the ground plane, and the point of it */
function nearest(c: Capsule, x: number, z: number): { d: number; px: number; pz: number } {
  const ax = c.a[0];
  const az = c.a[2];
  const bx = c.b[0] - ax;
  const bz = c.b[2] - az;
  const len = bx * bx + bz * bz;
  const t = len > 0 ? Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / len)) : 0;
  const px = ax + bx * t;
  const pz = az + bz * t;
  return { d: Math.hypot(x - px, z - pz), px, pz };
}

/** whether the capsule is in the way of someone standing on the ground at all: whether any part of it is lower than the walker is high */
const stands = (c: Capsule): boolean => Math.min(c.a[1], c.b[1]) - c.radius < WALKER_HEIGHT && Math.max(c.a[1], c.b[1]) + c.radius > 0;

/** whether a walker of this radius at (x, z) is in a body of the dragon */
export function inBody(capsules: readonly Capsule[], x: number, z: number, radius: number): boolean {
  return capsules.some((c) => stands(c) && nearest(c, x, z).d < c.radius + radius - 1e-6);
}

/** the walker at (x, z), moved out of the dragon's bodies to the nearest free place (the place itself when it is free) */
export function pushOut(capsules: readonly Capsule[], x: number, z: number, radius: number): { x: number; z: number } {
  let px = x;
  let pz = z;
  for (let pass = 0; pass < 12; pass++) {
    let moved = false;
    for (const c of capsules) {
      if (!stands(c)) continue;
      const n = nearest(c, px, pz);
      const need = c.radius + radius;
      if (n.d >= need) continue;
      // away from the nearest point of the bone; from the very middle of it, away along the ground in any one direction
      const dx = n.d > 1e-6 ? (px - n.px) / n.d : 1;
      const dz = n.d > 1e-6 ? (pz - n.pz) / n.d : 0;
      px = n.px + dx * (need + 1e-3);
      pz = n.pz + dz * (need + 1e-3);
      moved = true;
    }
    if (!moved) break;
  }
  if (!inBody(capsules, px, pz, radius)) return { x: px, z: pz };
  // between two bodies the pushes chase one another: look outward from where the walker stood, ring by ring, for the nearest free place
  for (let r = RING_STEP; r <= RING_MOST; r += RING_STEP)
    for (let k = 0; k < RING_POINTS; k++) {
      const a = (k / RING_POINTS) * Math.PI * 2;
      const qx = x + Math.cos(a) * r;
      const qz = z + Math.sin(a) * r;
      if (!inBody(capsules, qx, qz, radius)) return { x: qx, z: qz };
    }
  return { x, z };
}

const RING_STEP = 0.1;
const RING_MOST = 20;
const RING_POINTS = 32;
