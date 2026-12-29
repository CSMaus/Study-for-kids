import * as THREE from "three";

/**
 * a large shape taken apart by the ground it stands on, so what is behind the camera, or out of the reach of the shadow of the sun, is not drawn: each piece is the triangles whose middle
 * is over one square of the ground, with bounds of its own. the points are not copied: the pieces share them, and each has only its own list of triangles (so all are let go of together)
 */
export function piecesOf(whole: THREE.BufferGeometry, cell: number): THREE.BufferGeometry[] {
  const position = whole.attributes.position;
  const index = whole.index;
  const corners = index?.count ?? position.count;
  const point = (i: number): number => (index ? index.getX(i) : i);
  const cells = new Map<string, number[]>();
  for (let i = 0; i < corners; i += 3) {
    const [a, b, c] = [point(i), point(i + 1), point(i + 2)];
    const middle = (axis: (p: number) => number): number => Math.floor((axis(a) + axis(b) + axis(c)) / 3 / cell);
    const key = `${middle((p) => position.getX(p))}:${middle((p) => position.getZ(p))}`;
    const list = cells.get(key);
    if (list) list.push(a, b, c);
    else cells.set(key, [a, b, c]);
  }
  const at = new THREE.Vector3();
  return [...cells.values()].map((list) => {
    const piece = new THREE.BufferGeometry();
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
