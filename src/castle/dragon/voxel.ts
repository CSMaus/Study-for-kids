import * as THREE from "three";

/**
 * the dragon is made of blocks of 0.2 of a unit of the body, and only the faces that look outward are drawn, one mesh for each material and each part of the
 * body (the prototype's Grid and Grid.build). a grid holds the blocks of one part: a cell has a colour and a glow (0 none, 1 eye, 2 ember, 3 claw, 4 scale).
 */

/** the side of a block */
export const VS = 0.2;
export const G_NONE = 0;
export const G_EYE = 1;
export const G_EMBER = 2;
export const G_CLAW = 3;
export const G_SCALE = 4;

const KEY_STEP = 1024;
const KEY_SLAB = 1048576;
const KEY_SHIFT = 512;
const SHADE_LOW = 0.93;
const SHADE_SPAN = 0.12;
const GLOW_KINDS = 5;

export const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** the prototype's hash of three whole numbers, in [0, 1): the same cell is always the same shade */
export function hsh(a: number, b: number, c: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** the chequer of blocks two across: 0 or 1 */
export const chk = (i: number, j: number, k: number): number => ((i >> 1) + (j >> 1) + (k >> 1)) & 1;

export type Cell = readonly [number, number, number, number, number];
export type ColourFn = (x: number, y: number, z: number, i: number, j: number, k: number, t: number) => readonly [number, number];

/** what a grid is drawn with: the material of the coloured blocks, one for each kind of glow, and whether colours are written as they are (a room) or converted (the world) */
export type Look = { raw: boolean; vox: THREE.Material; glow: readonly (THREE.Material | null)[] };

const FACES: readonly (readonly [number, number, number, readonly (readonly [number, number, number])[]])[] = [
  [1, 0, 0, [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
  [-1, 0, 0, [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
  [0, 1, 0, [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]],
  [0, -1, 0, [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]]],
  [0, 0, 1, [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]],
  [0, 0, -1, [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
];
const UVQ: readonly (readonly [number, number])[] = [
  [0, 0],
  [0, 1],
  [1, 1],
  [1, 0],
];

export class Grid {
  readonly m = new Map<number, Cell>();

  key(i: number, j: number, k: number): number {
    return i + KEY_SHIFT + (j + KEY_SHIFT) * KEY_STEP + (k + KEY_SHIFT) * KEY_SLAB;
  }

  set(i: number, j: number, k: number, col: number, glow = 0, keep = false): void {
    const q = this.key(i, j, k);
    if (keep && this.m.has(q)) return;
    this.m.set(q, [i, j, k, col, glow]);
  }

  has(i: number, j: number, k: number): boolean {
    return this.m.has(this.key(i, j, k));
  }

  at(p: THREE.Vector3, col: number, glow = 0, keep = false): void {
    this.set(Math.floor(p.x / VS), Math.floor(p.y / VS), Math.floor(p.z / VS), col, glow, keep);
  }

  /** every cell of the box from `mn` to `mx` whose middle `inside` takes in, coloured by `colFn` */
  fill(mn: THREE.Vector3, mx: THREE.Vector3, inside: (x: number, y: number, z: number) => boolean, colFn: ColourFn, keep = false): void {
    const i0 = Math.floor(mn.x / VS);
    const i1 = Math.floor(mx.x / VS);
    const j0 = Math.floor(mn.y / VS);
    const j1 = Math.floor(mx.y / VS);
    const k0 = Math.floor(mn.z / VS);
    const k1 = Math.floor(mx.z / VS);
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++)
        for (let k = k0; k <= k1; k++) {
          const x = (i + 0.5) * VS;
          const y = (j + 0.5) * VS;
          const z = (k + 0.5) * VS;
          if (inside(x, y, z)) {
            const c = colFn(x, y, z, i, j, k, 0);
            this.set(i, j, k, c[0], c[1], keep);
          }
        }
  }

  /** an ellipsoid with the middle `c` and the half axes `r` */
  ell(c: THREE.Vector3, r: THREE.Vector3, colFn: ColourFn, keep = false): void {
    this.fill(
      V(c.x - r.x, c.y - r.y, c.z - r.z),
      V(c.x + r.x, c.y + r.y, c.z + r.z),
      (x, y, z) => {
        const a = (x - c.x) / r.x;
        const b = (y - c.y) / r.y;
        const d = (z - c.z) / r.z;
        return a * a + b * b + d * d <= 1;
      },
      colFn,
      keep,
    );
  }

  /** a capsule from `a` to `b` with the radius r1 at `a` and r2 at `b`; the colour is also given how far along it the cell is, from 0 to 1 */
  cap(a: THREE.Vector3, b: THREE.Vector3, r1: number, r2: number, colFn: ColourFn, keep = false): void {
    const R = Math.max(r1, r2);
    const ab = b.clone().sub(a);
    const L2 = ab.lengthSq() || 1e-6;
    const along = (x: number, y: number, z: number): number => {
      const t = ((x - a.x) * ab.x + (y - a.y) * ab.y + (z - a.z) * ab.z) / L2;
      return t < 0 ? 0 : t > 1 ? 1 : t;
    };
    this.fill(
      V(Math.min(a.x, b.x) - R, Math.min(a.y, b.y) - R, Math.min(a.z, b.z) - R),
      V(Math.max(a.x, b.x) + R, Math.max(a.y, b.y) + R, Math.max(a.z, b.z) + R),
      (x, y, z) => {
        const t = along(x, y, z);
        const dx = x - a.x - ab.x * t;
        const dy = y - a.y - ab.y * t;
        const dz = z - a.z - ab.z * t;
        const r = r1 + (r2 - r1) * t;
        return dx * dx + dy * dy + dz * dz <= r * r;
      },
      (x, y, z, i, j, k) => colFn(x, y, z, i, j, k, along(x, y, z)),
      keep,
    );
  }

  /** the faces that look outward, as geometry: one for each kind of glow (the first has the colours of the blocks), `null` where there are none */
  geometries(raw: boolean): (THREE.BufferGeometry | null)[] {
    const parts = Array.from({ length: GLOW_KINDS }, () => ({ p: [] as number[], n: [] as number[], c: [] as number[], u: [] as number[], i: [] as number[] }));
    const colour = new THREE.Color();
    const space = raw ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
    this.m.forEach((v) => {
      const b = parts[v[4]];
      const shade = SHADE_LOW + hsh(v[0], v[1], v[2]) * SHADE_SPAN;
      if (!v[4]) {
        colour.setHex(v[3], space);
        colour.multiplyScalar(shade);
      }
      for (const f of FACES) {
        if (this.has(v[0] + f[0], v[1] + f[1], v[2] + f[2])) continue;
        const o = b.p.length / 3;
        f[3].forEach((q, n) => {
          b.p.push((v[0] + q[0]) * VS, (v[1] + q[1]) * VS, (v[2] + q[2]) * VS);
          b.n.push(f[0], f[1], f[2]);
          b.u.push(UVQ[n][0], UVQ[n][1]);
          if (!v[4]) b.c.push(colour.r, colour.g, colour.b);
        });
        b.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
    });
    return parts.map((b, gi) => {
      if (!b.i.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(b.u, 2));
      if (!gi) g.setAttribute("color", new THREE.Float32BufferAttribute(b.c, 3));
      g.setIndex(b.i);
      return g;
    });
  }

  /** the meshes of the grid in `parent`, and the geometries that were made, for the owner to let go of */
  build(parent: THREE.Object3D, look: Look, made: THREE.BufferGeometry[]): THREE.Object3D {
    this.geometries(look.raw).forEach((g, gi) => {
      if (!g) return;
      const mat = gi ? look.glow[gi] : look.vox;
      if (!mat) return;
      made.push(g);
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      parent.add(mesh);
    });
    return parent;
  }
}

/** colour by the height of the block: the back above `yTop` (a little ragged), the sides below */
export function redCol(yTop: number, back: readonly [number, number], side: readonly [number, number]): ColourFn {
  return (_x, y, _z, i, j, k) => {
    const n = hsh(i, j, k);
    return [(y > yTop + (n - 0.5) * 0.6 ? back : side)[chk(i, j, k)], 0];
  };
}

/** one colour and one glow for every block */
export function flatCol(hex: number, glow = 0): ColourFn {
  return () => [hex, glow];
}
