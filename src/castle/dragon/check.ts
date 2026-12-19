import * as THREE from "three";
import type { Dragon } from "./dragon";
import { SOLE_BACK, SOLE_FRONT, type LegRig, type WingRig } from "./model";
import { V } from "./voxel";

/**
 * what the tests read off a posed dragon, with no screen: the soles of the feet (a heel and a toe of each, where the paw lies flat on the ground), every point of
 * a part of the body, the boxes of the wings. a point is in the world; the dragon's own units are those of its root's scale.
 */

/** the soles of a leg in the world: the heel and the toe of the paw, where it is meant to rest on the ground */
export function soles(leg: LegRig): THREE.Vector3[] {
  const paw = leg.j[leg.j.length - 1];
  const spots = leg.front ? SOLE_FRONT : SOLE_BACK;
  return spots.map((s) => paw.localToWorld(V(s[0], s[1], s[2])));
}

export function poseNow(d: Dragon): void {
  d.root.updateMatrixWorld(true);
}

/** every point of the meshes under an object, in the world, as a flat list of vectors; hidden things are left out */
export function pointsOf(root: THREE.Object3D, skip?: THREE.Object3D): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  root.updateMatrixWorld(true);
  const walk = (o: THREE.Object3D): void => {
    if (!o.visible || o === skip) return;
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      const pos = m.geometry.getAttribute("position");
      if (pos) for (let i = 0; i < pos.count; i++) out.push(V(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(m.matrixWorld));
    }
    o.children.forEach(walk);
  };
  walk(root);
  return out;
}

export type Box = { min: THREE.Vector3; max: THREE.Vector3 };

export function boxOf(points: readonly THREE.Vector3[]): Box {
  const b = new THREE.Box3().setFromPoints(points as THREE.Vector3[]);
  return { min: b.min, max: b.max };
}

/** the wing as the boxes of its parts, in the world: the shoulder with the inner skin (the part that stays), and the hand with its three fingers */
export function wingBoxes(w: WingRig): { inner: Box; hand: Box } {
  return { inner: boxOf(pointsOf(w.g, w.hand)), hand: boxOf(pointsOf(w.hand)) };
}

export const overlaps = (a: Box, b: Box, slack = 0): boolean => a.min.x < b.max.x - slack && a.max.x > b.min.x + slack && a.min.y < b.max.y - slack && a.max.y > b.min.y + slack && a.min.z < b.max.z - slack && a.max.z > b.min.z + slack;
