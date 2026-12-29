import * as THREE from "three";

/**
 * the dragon is made of blocks of 0.2 of a unit of the body, and only the faces that look outward are drawn (the prototype's Grid and Grid.build). a grid holds the blocks of one part: a cell
 * has a colour and a glow (0 none, 1 eye, 2 ember, 3 claw, 4 scale).
 *
 * the faces are drawn few and large: the faces of one side that lie in one plane and touch are one rectangle (a greedy meshing), whatever their colours. the colour of each block's face is
 * not on the corners of the rectangle but in a picture of its own, one point for each face of a block (`Atlas`): the material reads the point of the block a pixel is in, so every block keeps
 * its own colour and shade, and the edge of a block is still drawn on each (its picture repeats once for each block). a part of some ten thousand faces is so some two thousand rectangles.
 * the corners are kept in whole blocks (small whole numbers): whoever draws the geometry scales it by VS.
 */

/** the side of a block */
export const VS = 0.2;
export const G_NONE = 0;
export const G_EYE = 1;
export const G_EMBER = 2;
export const G_CLAW = 3;
export const G_SCALE = 4;
export const GLOW_KINDS = 5;

const KEY_STEP = 1024;
const KEY_SLAB = 1048576;
const KEY_SHIFT = 512;
const SHADE_LOW = 0.93;
const SHADE_SPAN = 0.12;
/** the most a block's shade lifts its colour: the colours are kept in the picture divided by it, so none is cut at white, and the material multiplies them back */
export const CELL_GAIN = SHADE_LOW + SHADE_SPAN;
/** how many blocks are turned into faces between two pauses of a model made a part at a time */
const CELLS_PER_STEP = 1500;
/** how many rectangles are made between two pauses */
const QUADS_PER_STEP = 1500;
/** the width of the picture of the colours of the faces, in points */
export const ATLAS_WIDTH = 512;
const ATLAS_FIRST = 16384;
const BYTE = 255;
const RGBA = 4;
/** the planes of one side of a grid, by the number of their slice, and a face in a plane by its place along the two sides of the plane */
const PLANE_SHIFT = 4096;
const FACE_STEP = 8192;
const FACE_SHIFT = 4096;
/** a normal is kept in a signed byte read as a part of one: its whole length is this */
const NORMAL_ONE = 127;

export const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

/** the prototype's hash of three whole numbers, in [0, 1): the same cell is always the same shade */
export function hsh(a: number, b: number, c: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(c, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** the shade of a cell: its colour is lifted or dimmed a little by it */
export const shadeOf = (i: number, j: number, k: number): number => SHADE_LOW + hsh(i, j, k) * SHADE_SPAN;

/** the chequer of blocks two across: 0 or 1 */
export const chk = (i: number, j: number, k: number): number => ((i >> 1) + (j >> 1) + (k >> 1)) & 1;

export type Cell = readonly [number, number, number, number, number];
export type ColourFn = (x: number, y: number, z: number, i: number, j: number, k: number, t: number) => readonly [number, number];

/** what a grid is drawn with: the material of the coloured blocks, one for each kind of glow, and whether colours are written as they are (a room) or converted (the world) */
export type Look = { raw: boolean; vox: THREE.Material; glow: readonly (THREE.Material | null)[] };

/** a side of a block: its normal, the corner its face begins at, the two ways along the face (the edge's picture lies along them) */
type Side = { n: readonly [number, number, number]; c0: readonly [number, number, number]; u: readonly [number, number, number]; v: readonly [number, number, number] };

/** the corners of each face as the prototype wrote them: the first, the one up the second way, the far one, the one along the first way */
const FACES: readonly (readonly [number, number, number, readonly (readonly [number, number, number])[]])[] = [
  [1, 0, 0, [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]],
  [-1, 0, 0, [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]]],
  [0, 1, 0, [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]],
  [0, -1, 0, [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]]],
  [0, 0, 1, [[1, 0, 1], [1, 1, 1], [0, 1, 1], [0, 0, 1]]],
  [0, 0, -1, [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]]],
];
const sub = (a: readonly number[], b: readonly number[]): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const SIDES: readonly Side[] = FACES.map((f) => ({ n: [f[0], f[1], f[2]], c0: f[3][0], u: sub(f[3][3], f[3][0]), v: sub(f[3][1], f[3][0]) }));
const dot = (a: readonly number[], i: number, j: number, k: number): number => a[0] * i + a[1] * j + a[2] * k;
/** the axis a way runs along (0, 1, 2) */
const axisOf = (a: readonly number[]): number => (a[0] !== 0 ? 0 : a[1] !== 0 ? 1 : 2);

/**
 * the colours of the faces of the blocks of a model: one point for each face that is drawn, in runs (a rectangle's faces row after row), kept in sRGB so the shades of a dark red keep their
 * steps. the material finds the point of a pixel by the first point of its rectangle, the rectangle's width and the block the pixel is in.
 */
export class Atlas {
  private data = new Uint8Array(ATLAS_FIRST * RGBA);
  private size = 0;
  private readonly scratch = new THREE.Color();

  /** how many points are taken */
  get count(): number {
    return this.size;
  }

  /** a run of `n` points; the index of the first */
  take(n: number): number {
    const at = this.size;
    this.size += n;
    if (this.size * RGBA > this.data.length) {
      const grown = new Uint8Array(Math.max(this.data.length * 2, this.size * RGBA));
      grown.set(this.data);
      this.data = grown;
    }
    return at;
  }

  /** the colour of a point, as the material is to show it (in the colours the renderer works in) */
  put(at: number, colour: THREE.Color): void {
    const c = this.scratch.copy(colour).multiplyScalar(1 / CELL_GAIN).convertLinearToSRGB();
    const o = at * RGBA;
    this.data[o] = Math.round(Math.min(1, Math.max(0, c.r)) * BYTE);
    this.data[o + 1] = Math.round(Math.min(1, Math.max(0, c.g)) * BYTE);
    this.data[o + 2] = Math.round(Math.min(1, Math.max(0, c.b)) * BYTE);
    this.data[o + 3] = BYTE;
  }

  /** the picture, read point by point (no filtering, no smaller copies) */
  texture(): THREE.DataTexture {
    const rows = Math.max(1, Math.ceil(this.size / ATLAS_WIDTH));
    const data = new Uint8Array(ATLAS_WIDTH * rows * RGBA);
    data.set(this.data.subarray(0, Math.min(this.data.length, data.length)));
    const t = new THREE.DataTexture(data, ATLAS_WIDTH, rows, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.colorSpace = THREE.SRGBColorSpace;
    t.magFilter = THREE.NearestFilter;
    t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  }
}

/** the colour of a point of a picture of colours made by an `Atlas`, in the colours the renderer works in */
export function atlasColour(texture: THREE.DataTexture, at: number, into: THREE.Color): THREE.Color {
  const data = texture.image.data as Uint8Array;
  const o = at * RGBA;
  return into.setRGB(data[o] / BYTE, data[o + 1] / BYTE, data[o + 2] / BYTE, THREE.SRGBColorSpace).multiplyScalar(CELL_GAIN);
}

/** the lists a geometry is made of, grown as rectangles are added */
type Lists = { p: number[]; n: number[]; u: number[]; c: number[]; i: number[] };

/** a rectangle of faces: four corners from `o`, `w` blocks along the first way and `h` along the second; with the colours of its faces from the point `base` of the picture. `large`: the side of a block, in whole blocks */
function addQuad(b: Lists, side: Side, o: readonly [number, number, number], w: number, h: number, base: number | null, large: number): void {
  const at = b.p.length / 3;
  const { u, v, n } = side;
  const corners: readonly (readonly [number, number])[] = [
    [0, 0],
    [0, h],
    [w, h],
    [w, 0],
  ];
  for (const [a, c] of corners) {
    b.p.push((o[0] + u[0] * a + v[0] * c) * large, (o[1] + u[1] * a + v[1] * c) * large, (o[2] + u[2] * a + v[2] * c) * large);
    b.n.push(n[0] * NORMAL_ONE, n[1] * NORMAL_ONE, n[2] * NORMAL_ONE);
    if (base !== null) {
      b.u.push(a, c);
      b.c.push(base, w, h);
    }
  }
  b.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
}

export class Grid {
  readonly m = new Map<number, Cell>();

  /** `side`: how many whole blocks a side of a block of this grid is (more than one in a grid seen from afar) */
  constructor(readonly side = 1) {}

  /**
   * the same part in blocks `times` larger, for afar: a large block stands where the small ones fill enough of it (a skin one block thick does), and has the colour most of its blocks that
   * are seen have
   */
  *coarser(times: number): Generator<void, Grid, void> {
    const out = new Grid(this.side * times);
    const cells = new Map<number, { at: readonly [number, number, number]; many: number; hues: Map<number, { many: number; cell: Cell }> }>();
    let done = 0;
    for (const v of this.m.values()) {
      if (++done % CELLS_PER_STEP === 0) yield;
      const at = [Math.floor(v[0] / times), Math.floor(v[1] / times), Math.floor(v[2] / times)] as const;
      const key = out.key(...at);
      let cell = cells.get(key);
      if (!cell) cells.set(key, (cell = { at, many: 0, hues: new Map() }));
      cell.many++;
      if (!SIDES.some(({ n }) => !this.has(v[0] + n[0], v[1] + n[1], v[2] + n[2]))) continue;
      const hue = v[3] * GLOW_KINDS + v[4];
      const same = cell.hues.get(hue);
      if (same) same.many++;
      else cell.hues.set(hue, { many: 1, cell: v });
    }
    for (const { at, many, hues } of cells.values()) {
      if (many < (times * times) / 2) continue;
      let most: { many: number; cell: Cell } | null = null;
      for (const h of hues.values()) if (!most || h.many > most.many) most = h;
      // (a block with none that is seen lies inside: its colour is never drawn)
      out.set(...at, most?.cell[3] ?? 0, most?.cell[4] ?? G_NONE);
    }
    return out;
  }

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

  /** the faces that look outward, as geometry: one for each kind of glow (the first has the colours of the blocks, in `atlas`), `null` where there are none */
  geometries(raw: boolean, atlas: Atlas): (THREE.BufferGeometry | null)[] {
    const steps = this.geometrySteps(raw, atlas);
    let step = steps.next();
    while (!step.done) step = steps.next();
    return step.value;
  }

  /**
   * the same, a pause after every CELLS_PER_STEP blocks and QUADS_PER_STEP rectangles (a model made ahead a part at a time, model.ts). the faces of a side are gathered by their plane and
   * their glow; in a plane, a face not yet taken begins a rectangle, which is widened along the first way while the next face is there and not taken, then raised along the second while the
   * whole next row is
   */
  *geometrySteps(raw: boolean, atlas: Atlas): Generator<void, (THREE.BufferGeometry | null)[], void> {
    /** the faces by plane: the key of the plane (glow, side, slice), then the face by its place in the plane */
    const planes = new Map<number, Map<number, Cell>>();
    let done = 0;
    for (const v of this.m.values()) {
      if (++done % CELLS_PER_STEP === 0) yield;
      for (let s = 0; s < SIDES.length; s++) {
        const side = SIDES[s];
        if (this.has(v[0] + side.n[0], v[1] + side.n[1], v[2] + side.n[2])) continue;
        const slice = v[axisOf(side.n)];
        const plane = (v[4] * SIDES.length + s) * PLANE_SHIFT * 2 + slice + PLANE_SHIFT;
        let faces = planes.get(plane);
        if (!faces) {
          faces = new Map();
          planes.set(plane, faces);
        }
        const a = dot(side.u, v[0], v[1], v[2]);
        const b = dot(side.v, v[0], v[1], v[2]);
        faces.set((b + FACE_SHIFT) * FACE_STEP + a + FACE_SHIFT, v);
      }
    }
    const parts: Lists[] = Array.from({ length: GLOW_KINDS }, () => ({ p: [], n: [], u: [], c: [], i: [] }));
    const colour = new THREE.Color();
    const space = raw ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
    let quads = 0;
    for (const [plane, faces] of planes) {
      const glow = Math.floor(plane / (PLANE_SHIFT * 2 * SIDES.length));
      const s = Math.floor(plane / (PLANE_SHIFT * 2)) % SIDES.length;
      const side = SIDES[s];
      const keys = [...faces.keys()].sort((p, q) => p - q);
      const taken = new Set<number>();
      const open = (key: number): boolean => faces.has(key) && !taken.has(key);
      for (const key of keys) {
        if (taken.has(key)) continue;
        let w = 1;
        while (open(key + w)) w++;
        let h = 1;
        for (;;) {
          let row = true;
          for (let x = 0; x < w && row; x++) row = open(key + h * FACE_STEP + x);
          if (!row) break;
          h++;
        }
        let base: number | null = null;
        if (glow === G_NONE) base = atlas.take(w * h);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const at = key + y * FACE_STEP + x;
            taken.add(at);
            if (base === null) continue;
            const c = faces.get(at) as Cell;
            colour.setHex(c[3], space).multiplyScalar(shadeOf(c[0], c[1], c[2]));
            atlas.put(base + x + y * w, colour);
          }
        // the first corner of the rectangle: that of the first face's block, whose place in the plane is the least along both ways
        const first = faces.get(key) as Cell;
        const o: [number, number, number] = [first[0] + side.c0[0], first[1] + side.c0[1], first[2] + side.c0[2]];
        addQuad(parts[glow], side, o, w, h, base, this.side);
        if (++quads % QUADS_PER_STEP === 0) yield;
      }
    }
    // the lists are made into the arrays of the geometry with a pause after each (those of a large part are long)
    const out: (THREE.BufferGeometry | null)[] = [];
    for (let gi = 0; gi < parts.length; gi++) {
      const b = parts[gi];
      if (!b.i.length) {
        out.push(null);
        continue;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Int16BufferAttribute(b.p, 3));
      g.setAttribute("normal", new THREE.Int8BufferAttribute(b.n, 3, true));
      if (gi === G_NONE) {
        g.setAttribute("uv", new THREE.Int16BufferAttribute(b.u, 2));
        g.setAttribute("cells", new THREE.Float32BufferAttribute(b.c, 3));
      }
      g.setIndex(b.i);
      out.push(g);
      yield;
    }
    return out;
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
