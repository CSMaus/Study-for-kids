import * as THREE from "three";
import { isEye, wear } from "./again";

/** a shape may tell, for every point of it (x, y, z), the place by which its triangles go to a piece, where that is not their own middle: things that must not be parted name one place */
export const ANCHOR = "anchor";

/** the squares of a shape that is drawn in two ways, from near and from afar: a mesh for each, that takes the way by how far the camera is from its bounds */
export function piecesNearAndFar(whole: THREE.BufferGeometry, farIndex: THREE.BufferAttribute, cell: number, stuff: THREE.Material, from: { far: number; near: number }, tall?: number): THREE.Mesh[] {
  const afar = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(whole.attributes)) afar.setAttribute(name, attribute);
  afar.setIndex(farIndex);
  afar.userData[ANCHOR] = whole.userData[ANCHOR];
  const light = new Map(piecesOf(afar, cell, tall).map((g) => [g.name, g]));
  return piecesOf(whole, cell, tall).map((near) => {
    const mesh = new THREE.Mesh(near, stuff);
    const far = light.get(near.name);
    if (!far) return mesh;
    const box = new THREE.Box3();
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      if (!isEye(camera)) return;
      const away = box.copy(near.boundingBox as THREE.Box3).applyMatrix4(mesh.matrixWorld).distanceToPoint(camera.position);
      if (mesh.geometry === near ? away > from.far : away < from.near) wear(mesh, mesh.geometry === near ? far : near);
    };
    // (the shape that is not drawn now is let go of with the one that is, whichever it is)
    let gone = false;
    const letGo = (): void => {
      if (gone) return;
      gone = true;
      near.dispose();
      far.dispose();
    };
    near.addEventListener("dispose", letGo);
    far.addEventListener("dispose", letGo);
    return mesh;
  });
}

/**
 * a large shape taken apart by the ground it stands on, so what is behind the camera, or out of the reach of the shadow of the sun, is not drawn: each piece is the triangles whose middle
 * is over one square of the ground, with bounds of its own. the points are not copied: the pieces share them, and each has only its own list of triangles (so all are let go of together).
 * `tall`: the pieces are cut by height as well, each this high, so the top of a tower is as far as it is and not as near as its foot
 */
export function piecesOf(whole: THREE.BufferGeometry, cell: number, tall?: number): THREE.BufferGeometry[] {
  const position = whole.attributes.position;
  const index = whole.index;
  const corners = index?.count ?? position.count;
  const point = (i: number): number => (index ? index.getX(i) : i);
  const anchor = whole.userData[ANCHOR] as Float32Array | undefined;
  const cells = new Map<string, number[]>();
  for (let i = 0; i < corners; i += 3) {
    const [a, b, c] = [point(i), point(i + 1), point(i + 2)];
    const middle = (axis: (p: number) => number, side: number = cell): number => Math.floor((axis(a) + axis(b) + axis(c)) / 3 / side);
    const along = (k: 0 | 1 | 2) => (p: number): number => (anchor ? anchor[p * 3 + k] : position.getComponent(p, k));
    const key = `${middle(along(0))}:${middle(along(2))}${tall === undefined ? "" : `:${middle(along(1), tall)}`}`;
    const list = cells.get(key);
    if (list) list.push(a, b, c);
    else cells.set(key, [a, b, c]);
  }
  const at = new THREE.Vector3();
  return [...cells].map(([key, list]) => {
    const piece = new THREE.BufferGeometry();
    // (the square it stands on)
    piece.name = key;
    for (const [name, attribute] of Object.entries(whole.attributes)) piece.setAttribute(name, attribute);
    piece.setIndex(new THREE.BufferAttribute(new Uint32Array(list), 1));
    // (counted from the points of the piece alone: what three.js counts itself goes over every point of the whole)
    const box = new THREE.Box3();
    for (const p of list) box.expandByPoint(at.fromBufferAttribute(position, p));
    piece.boundingBox = box;
    piece.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return piece;
  });
}
