import * as THREE from "three";

/**
 * boxes of the new look: many boxes of one stuff as one shape, each with its edges cut a little, so the light catches them. the cut is the same on a large box and on a small one (and
 * never more than a share of its thinnest side), which one box drawn many times at different sizes cannot have. a picture lies on each face as it does on three.js's own box.
 */
export type BoxAt = { readonly at: readonly [number, number, number]; readonly size: readonly [number, number, number] };

const CUT = 0.035;
const CUT_SHARE = 0.16;
const SIGNS = [-1, 1] as const;

/** a corner of the shape: which corner of the box it is by its signs, and the face it lies on (its axis) */
type Corner = { s: readonly [number, number, number]; axis: number };
/** a flat piece: its corners, the way it looks, and the face whose picture it wears */
type Piece = { corners: Corner[]; normal: readonly [number, number, number]; face: number; side: number };

/** the pieces of a box with cut edges, the same for every box: six faces, twelve edges, eight corners */
const PIECES: readonly Piece[] = (() => {
  const out: Piece[] = [];
  const with3 = (put: readonly (readonly [number, number])[]): [number, number, number] => {
    const s: [number, number, number] = [0, 0, 0];
    for (const [axis, value] of put) s[axis] = value;
    return s;
  };
  const add = (corners: Corner[], normal: [number, number, number], face: number, side: number): void => {
    const long = Math.hypot(...normal);
    const n = normal.map((v) => v / long) as [number, number, number];
    // turned to look out: tried on a box whose cut is a quarter of its half
    const p = corners.slice(0, 3).map((c) => c.s.map((v, i) => v * (i === c.axis ? 1 : 0.75)));
    const [u, v] = [p[1].map((a, i) => a - p[0][i]), p[2].map((a, i) => a - p[0][i])];
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const out3 = cross[0] * n[0] + cross[1] * n[1] + cross[2] * n[2] > 0;
    out.push({ corners: out3 ? corners : [...corners].reverse(), normal: n, face, side });
  };
  for (let axis = 0; axis < 3; axis++) {
    const [i, k] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const x of SIGNS) {
      const at = (y: number, z: number): Corner => ({ s: with3([[axis, x], [i, y], [k, z]]), axis });
      add([at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], with3([[axis, x]]), axis, x);
      for (const y of SIGNS) {
        const edge = (z: number, on: number): Corner => ({ s: with3([[axis, x], [i, y], [k, z]]), axis: on });
        add([edge(-1, axis), edge(1, axis), edge(1, i), edge(-1, i)], with3([[axis, x], [i, y]]), axis, x);
      }
    }
  }
  for (const x of SIGNS) for (const y of SIGNS) for (const z of SIGNS) add([0, 1, 2].map((axis) => ({ s: [x, y, z], axis })), [x, y, z], 1, y);
  return out;
})();
const CORNERS = PIECES.reduce((n, p) => n + p.corners.length, 0);
const INDICES = PIECES.reduce((n, p) => n + (p.corners.length - 2) * 3, 0);

/** the boxes as one shape; `at` is the middle of the foot of a box, as the record of a room has it */
export function softBoxes(boxes: readonly BoxAt[]): THREE.BufferGeometry {
  const position = new Float32Array(boxes.length * CORNERS * 3);
  const normal = new Float32Array(boxes.length * CORNERS * 3);
  const uv = new Float32Array(boxes.length * CORNERS * 2);
  const index = new Uint32Array(boxes.length * INDICES);
  let [v, n] = [0, 0];
  const p = [0, 0, 0];
  for (const { at, size } of boxes) {
    const cut = Math.min(CUT, Math.min(Math.abs(size[0]), Math.abs(size[1]), Math.abs(size[2])) * CUT_SHARE);
    for (const piece of PIECES) {
      const first = v;
      for (const c of piece.corners) {
        for (let i = 0; i < 3; i++) p[i] = c.s[i] * (size[i] / 2 - (i === c.axis ? 0 : cut));
        position.set([at[0] + p[0], at[1] + size[1] / 2 + p[1], at[2] + p[2]], v * 3);
        normal.set(piece.normal, v * 3);
        const [x, y, z] = [p[0] / size[0], p[1] / size[1], p[2] / size[2]];
        if (piece.face === 0) uv.set([0.5 - piece.side * z, 0.5 + y], v * 2);
        else if (piece.face === 1) uv.set([0.5 + x, 0.5 - piece.side * z], v * 2);
        else uv.set([0.5 + piece.side * x, 0.5 + y], v * 2);
        v++;
      }
      for (let k = 2; k < piece.corners.length; k++) {
        index[n++] = first;
        index[n++] = first + k - 1;
        index[n++] = first + k;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}
