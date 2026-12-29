import * as THREE from "three";
import { paintedTexture } from "./faces";

/**
 * the wood of the new look: every board and every post is a box with its edges cut, the grain runs along its length, and each has a tone of its own. all the wood of a place is one shape
 * with one picture, so it is one call to the screen
 */
export type Board = { at: readonly [number, number, number]; size: readonly [number, number, number]; dark: boolean };

const EDGE = 0.04;
const EDGE_SHARE = 0.18;
/** the picture is a board cut in two along its grain: a board of the world wears one half, never the cut */
const HALF_BOARD = 0.44;
const OFF_CUT = 0.03;
const LIGHT = [1.06, 1, 0.92] as const;
const DARK = [0.62, 0.53, 0.46] as const;
const SIGNS = [-1, 1] as const;

const hash = (a: number, b: number, c: number): number => {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

export function timberGeometry(boards: readonly Board[]): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const colour: number[] = [];
  const [a, b, c, n, u, v] = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3());
  for (const board of boards) {
    const { at, size } = board;
    const cut = Math.min(EDGE, Math.min(...size) * EDGE_SHARE);
    const half = size.map((s) => s / 2);
    const long = size.indexOf(Math.max(...size));
    const salt = hash(at[0], at[1], at[2]);
    const tone = 0.9 + salt * 0.2;
    const paint = (board.dark ? DARK : LIGHT).map((k) => k * tone);
    const side = salt < 0.5 ? OFF_CUT : 0.5 + OFF_CUT;
    /** the corner of the box at these signs, as the face across `axis` has it */
    const corner = (s: readonly number[], axis: number): THREE.Vector3 => new THREE.Vector3(...s.map((k, i) => k * (half[i] - (i === axis ? 0 : cut))));
    const triangle = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3): void => {
      a.copy(p);
      n.crossVectors(u.subVectors(q, p), v.subVectors(r, p)).normalize();
      // (the box is about its own middle: what looks inward is turned round)
      const out = n.dot(a) > 0;
      if (!out) n.negate();
      b.copy(out ? q : r);
      c.copy(out ? r : q);
      const flat = [0, 1, 2].reduce((m, i) => (Math.abs(n.getComponent(i)) > Math.abs(n.getComponent(m)) ? i : m), 0);
      const along = flat === long ? (long + 1) % 3 : long;
      const across = 3 - flat - along;
      for (const w of [a, b, c]) {
        position.push(at[0] + w.x, at[1] + w.y, at[2] + w.z);
        normal.push(n.x, n.y, n.z);
        uv.push(w.getComponent(along) + salt * 7, side + (w.getComponent(across) / size[across] + 0.5) * Math.min(HALF_BOARD, size[across]));
        colour.push(paint[0], paint[1], paint[2]);
      }
    };
    const quad = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, s: THREE.Vector3): void => {
      triangle(p, q, r);
      triangle(p, r, s);
    };
    for (let axis = 0; axis < 3; axis++) {
      const [i, k] = [(axis + 1) % 3, (axis + 2) % 3];
      const signs = (x: number, y: number, z: number): number[] => {
        const s = [0, 0, 0];
        s[axis] = x;
        s[i] = y;
        s[k] = z;
        return s;
      };
      for (const x of SIGNS) {
        quad(corner(signs(x, -1, -1), axis), corner(signs(x, 1, -1), axis), corner(signs(x, 1, 1), axis), corner(signs(x, -1, 1), axis));
        // the cut edge between this face and the next one round, along the third way
        for (const y of SIGNS) quad(corner(signs(x, y, -1), axis), corner(signs(x, y, 1), axis), corner(signs(x, y, 1), i), corner(signs(x, y, -1), i));
      }
    }
    for (const x of SIGNS) for (const y of SIGNS) for (const z of SIGNS) triangle(corner([x, y, z], 0), corner([x, y, z], 1), corner([x, y, z], 2));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  g.computeBoundingSphere();
  return g;
}

/** the stuff of the wood; whoever asks for it lets go of it and of its picture */
export function timberMaterial(): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ map: paintedTexture("castle.plank", 8, true), vertexColors: true });
}
