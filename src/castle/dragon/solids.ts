import * as THREE from "three";
import type { Dragon } from "./dragon";
import { VS } from "./voxel";

/**
 * the bodies of the dragon as solids of blocks, for the tests that ask whether two parts of it enter each other (docs/story-pack-k2-cas/30-DRAGON.md, 9, points 5 and 6):
 * a body is the blocks of one part (the meshes that are children of one group, which share a frame); its cells are read off the faces that were drawn (a face looks
 * out of the cell on the side of its normal), and the cells between the lowest and the highest of a column are filled, since the parts are each convex or thin.
 * the depth of a point in a body is how far it is from the nearest side of the solid that is open.
 */

export type Solid = { name: string; cells: Set<number>; inverse: THREE.Matrix4; points: THREE.Vector3[]; box: THREE.Box3; local: THREE.Vector3[] };

const STEP = 1024;
const SLAB = 1048576;
const SHIFT = 512;
const key = (i: number, j: number, k: number): number => i + SHIFT + (j + SHIFT) * STEP + (k + SHIFT) * SLAB;

/** the meshes that are the direct children of a group and are drawn */
const meshesOf = (g: THREE.Object3D): THREE.Mesh[] => g.children.filter((c): c is THREE.Mesh => (c as THREE.Mesh).isMesh === true && c.visible);

export function solidOf(name: string, group: THREE.Object3D, skip: ReadonlySet<THREE.Object3D> = new Set()): Solid | null {
  const meshes = meshesOf(group).filter((m) => !skip.has(m));
  // a part is drawn only when every group above it is
  for (let up: THREE.Object3D | null = group; up; up = up.parent) if (!up.visible) return null;
  if (!meshes.length) return null;
  group.updateWorldMatrix(true, true);
  const inverse = group.matrixWorld.clone().invert();
  const cells = new Set<number>();
  const columns = new Map<number, number[]>();
  const local: THREE.Vector3[] = [];
  const points: THREE.Vector3[] = [];
  for (const m of meshes) {
    const pos = m.geometry.getAttribute("position");
    const nor = m.geometry.getAttribute("normal");
    // the meshes of one part lie in the frame of their group: the faces are four vertices each
    for (let f = 0; f + 3 < pos.count; f += 4) {
      let cx = 0;
      let cy = 0;
      let cz = 0;
      for (let q = 0; q < 4; q++) {
        cx += pos.getX(f + q) / 4;
        cy += pos.getY(f + q) / 4;
        cz += pos.getZ(f + q) / 4;
        const v = new THREE.Vector3(pos.getX(f + q), pos.getY(f + q), pos.getZ(f + q));
        local.push(v);
        points.push(v.clone().applyMatrix4(m.matrixWorld));
      }
      const i = Math.floor((cx - nor.getX(f) * VS * 0.5) / VS);
      const j = Math.floor((cy - nor.getY(f) * VS * 0.5) / VS);
      const k = Math.floor((cz - nor.getZ(f) * VS * 0.5) / VS);
      cells.add(key(i, j, k));
      const col = key(i, 0, k);
      const list = columns.get(col);
      if (list) list.push(j);
      else columns.set(col, [j]);
    }
  }
  for (const [col, list] of columns) {
    const lo = Math.min(...list);
    const hi = Math.max(...list);
    const k = Math.floor(col / SLAB) - SHIFT;
    const i = (col % SLAB) - SHIFT;
    for (let j = lo; j <= hi; j++) cells.add(key(i, j, k));
  }
  return { name, cells, inverse, points, box: new THREE.Box3().setFromPoints(points), local };
}

const probe = new THREE.Vector3();

/** how deep a point of the world is in a solid: 0 outside, else the distance to the nearest open side of the cell it is in (a cell all round with cells is the whole cell deep) */
export function depthIn(s: Solid, p: THREE.Vector3): number {
  probe.copy(p).applyMatrix4(s.inverse);
  const x = probe.x / VS;
  const y = probe.y / VS;
  const z = probe.z / VS;
  const i = Math.floor(x);
  const j = Math.floor(y);
  const k = Math.floor(z);
  if (!s.cells.has(key(i, j, k))) return 0;
  const fx = x - i;
  const fy = y - j;
  const fz = z - k;
  let d = 1;
  if (!s.cells.has(key(i - 1, j, k))) d = Math.min(d, fx);
  if (!s.cells.has(key(i + 1, j, k))) d = Math.min(d, 1 - fx);
  if (!s.cells.has(key(i, j - 1, k))) d = Math.min(d, fy);
  if (!s.cells.has(key(i, j + 1, k))) d = Math.min(d, 1 - fy);
  if (!s.cells.has(key(i, j, k - 1))) d = Math.min(d, fz);
  if (!s.cells.has(key(i, j, k + 1))) d = Math.min(d, 1 - fz);
  return d * VS;
}

/** the deepest a corner of a block of `a` is in `b`, in the units of the body (0 when the two do not meet) */
export function deepest(a: Solid, b: Solid): number {
  if (!a.box.intersectsBox(b.box)) return 0;
  let most = 0;
  for (const p of a.points) {
    if (!b.box.containsPoint(p)) continue;
    most = Math.max(most, depthIn(b, p));
  }
  return most;
}

/** the parts of the dragon that are limbs of their own: each bone of each leg, the open or folded wing (shoulder and hand), the head and the tip of the tail */
export function limbs(d: Dragon): Solid[] {
  const out: Solid[] = [];
  // the puffs of smoke and the lids are not blocks of the body
  const apart = new Set<THREE.Object3D>([...d.rig.smoke, ...d.rig.lids]);
  const add = (name: string, g: THREE.Object3D | undefined): void => {
    const s = g ? solidOf(name, g, apart) : null;
    if (s) out.push(s);
  };
  d.rig.legs.forEach((l, i) => l.j.forEach((j, k) => add(`${l.front ? "front" : "back"}${i >> 1 ? "R" : "L"}.${k}`, j.children[0])));
  d.rig.wings.forEach((w, i) => {
    add(`wing${i}.inner`, w.g);
    add(`wing${i}.hand`, w.hand);
    add(`wing${i}.folded`, w.f);
  });
  add("head", d.rig.head);
  add("tailTip", d.rig.tailTip);
  return out;
}

/** the pairs of limbs that are parts of one limb or are joined at a joint, which meet by their making and are not asked about */
export const joined = (a: string, b: string): boolean => {
  const [la, ka] = a.split(".");
  const [lb, kb] = b.split(".");
  if (la === lb) return true;
  // the shoulder of a front leg and the root of the wing on its side are both set into the chest, one over the other
  const wing = (n: string): number => (n.startsWith("wing") ? Number(n.slice(4)) : -1);
  const front = (n: string, k: string | undefined): number => (n.startsWith("front") && k === "0" ? (n.endsWith("L") ? 0 : 1) : -1);
  if (wing(la) >= 0 && front(lb, kb) === wing(la) && ka !== "hand") return true;
  if (wing(lb) >= 0 && front(la, ka) === wing(lb) && kb !== "hand") return true;
  // the inner skin of the wing runs back along the flank and lies over the haunch of the back leg on its side
  const back = (n: string, k: string | undefined): number => (n.startsWith("back") && k === "0" ? (n.endsWith("L") ? 0 : 1) : -1);
  if (wing(la) >= 0 && back(lb, kb) === wing(la) && ka === "inner") return true;
  if (wing(lb) >= 0 && back(la, ka) === wing(lb) && kb === "inner") return true;
  return false;
};
