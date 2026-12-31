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
  const xyz = plainPoints(position);
  const from = (whole.userData[ANCHOR] as Float32Array | undefined) ?? xyz;
  // the castle has hundreds of thousands of triangles, and a word and a list for each held the start of the walk (30.12.2026): the square of a triangle is told by one number, the triangles
  // are counted first, then each goes to its place in the list of its piece. the pieces come in the order in which their first triangles do
  const squares = new Map<number, number>();
  const names: string[] = [];
  const counts: number[] = [];
  const triangles = Math.ceil(corners / 3);
  const home = new Uint32Array(triangles);
  for (let t = 0; t < triangles; t++) {
    const [i, j, k] = [t * 3, t * 3 + 1, t * 3 + 2];
    const a = (index ? index.getX(i) : i) * 3;
    const b = (index ? index.getX(j) : j) * 3;
    const c = (index ? index.getX(k) : k) * 3;
    const x = Math.floor((from[a] + from[b] + from[c]) / 3 / cell);
    const z = Math.floor((from[a + 2] + from[b + 2] + from[c + 2]) / 3 / cell);
    const y = tall === undefined ? 0 : Math.floor((from[a + 1] + from[b + 1] + from[c + 1]) / 3 / tall);
    const key = ((x + SQUARES / 2) * SQUARES + (z + SQUARES / 2)) * SQUARES + (y + SQUARES / 2);
    let n = squares.get(key);
    if (n === undefined) {
      n = names.length;
      squares.set(key, n);
      names.push(tall === undefined ? `${x}:${z}` : `${x}:${z}:${y}`);
      counts.push(0);
    }
    home[t] = n;
    counts[n] += 3;
  }
  const lists = counts.map((n) => new Uint32Array(n));
  const filled = new Uint32Array(names.length);
  for (let t = 0; t < triangles; t++) {
    const n = home[t];
    for (let i = t * 3; i < t * 3 + 3; i++) lists[n][filled[n]++] = index ? index.getX(i) : i;
  }
  return lists.map((list, n) => {
    const piece = new THREE.BufferGeometry();
    // (the square it stands on)
    piece.name = names[n];
    for (const [name, attribute] of Object.entries(whole.attributes)) piece.setAttribute(name, attribute);
    piece.setIndex(new THREE.BufferAttribute(list, 1));
    // (counted from the points of the piece alone: what three.js counts itself goes over every point of the whole)
    const box = new THREE.Box3();
    const { min, max } = box;
    for (const p of list) {
      const [x, y, z] = [xyz[p * 3], xyz[p * 3 + 1], xyz[p * 3 + 2]];
      if (x < min.x) min.x = x;
      if (y < min.y) min.y = y;
      if (z < min.z) min.z = z;
      if (x > max.x) max.x = x;
      if (y > max.y) max.y = y;
      if (z > max.z) max.z = z;
    }
    piece.boundingBox = box;
    piece.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return piece;
  });
}
/** how many squares each way the number of a square has room for (three of them in one whole number a double holds exactly) */
const SQUARES = 2 ** 17;

/** the points of a shape as plain numbers, three for each: its own list where it is kept so, else read from it */
function plainPoints(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): ArrayLike<number> {
  if (position instanceof THREE.BufferAttribute && position.itemSize === 3 && !position.normalized) return position.array;
  const out = new Float64Array(position.count * 3);
  for (let p = 0; p < position.count; p++) for (let k = 0; k < 3; k++) out[p * 3 + k] = position.getComponent(p, k);
  return out;
}
