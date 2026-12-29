import * as THREE from "three";
import { paintedTexture } from "./faces";
import { Faces } from "./masonry";

/**
 * the rocks of the sea in the new look: stacks of big soft-edged blocks of stone, each block of its own tone, a dark wet block at the water, a cap of moss on some tops (the sample:
 * the ridge of the page of prototypes). a rock is drawn exactly as large as its body: its top is where one stands.
 */

type V = readonly [number, number, number];
type Rock = { x0: number; x1: number; z0: number; z1: number; top: number; ledge: boolean };

/** the grey of the drawing of the stone: a tone is divided by it, as the drawing is laid over the tone */
const DRAWN = new THREE.Color(0xc3c9d6);
export const tone = (hex: number): THREE.Color => {
  const c = new THREE.Color(hex);
  return c.setRGB(c.r / DRAWN.r, c.g / DRAWN.g, c.b / DRAWN.b);
};
const STONE = [tone(0xd3bda4), tone(0xa9b4cc), tone(0x9aa5bd), tone(0xc4b8b0), tone(0xb7c0d2)];
const WET = tone(0x5f6b88);
const MOSS = [tone(0x7cc860), tone(0x6bb95c)];

/** the bevel of a block, how high the wet part is over the ground, how high a block is, how thick the moss is and how far it hangs over, the share of the tops that have it */
const BEVEL = 0.09;
const WET_TOP = 0.16;
const COURSE = 1;
const CAP = { high: 0.16, over: 0.05, share: 0.55, tongue: 0.24, deep: [0.1, 0.34] } as const;
/** a drawing covers this many blocks */
const DRAWN_WIDE = 2;

const hash = (a: number, b: number, c = 0): number => {
  const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453;
  return s - Math.floor(s);
};

const ALL_OPEN = [true, true, true, true] as const;
/**
 * a block with soft edges: its faces, its bevels and its corners (its underside is never seen). `open` tells which of its sides (x0, x1, z0, z1) can be seen: of a closed side only the
 * bevel of the top is laid
 */
export function block(f: Faces, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: THREE.Color, bevel = BEVEL, open: readonly [boolean, boolean, boolean, boolean] = ALL_OPEN): void {
  const b = Math.min(bevel, (y1 - y0) / 2.5);
  const [mx, my, mz] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
  const [hx, hy, hz] = [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2];
  const p = (i: number, j: number, k: number, ix: number, iy: number, iz: number): V => [mx + i * (hx - ix * b), my + j * (hy - iy * b), mz + k * (hz - iz * b)];
  const wound = (a: V, c: V, d: V, e: V): void => {
    // (whichever way the corners were told, the face looks out of the block)
    const [ux, uy, uz] = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const [vx, vy, vz] = [e[0] - c[0], e[1] - c[1], e[2] - c[2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const out = n[0] * (a[0] + d[0] - 2 * mx) + n[1] * (a[1] + d[1] - 2 * my) + n[2] * (a[2] + d[2] - 2 * mz);
    if (out > 0) f.quad(a, c, d, e, colour);
    else f.quad(a, e, d, c, colour);
  };
  wound(p(-1, 1, -1, 1, 0, 1), p(1, 1, -1, 1, 0, 1), p(1, 1, 1, 1, 0, 1), p(-1, 1, 1, 1, 0, 1));
  for (const s of [-1, 1]) {
    const [openX, openZ] = [open[s < 0 ? 0 : 1], open[s < 0 ? 2 : 3]];
    if (openX) wound(p(s, -1, -1, 0, 1, 1), p(s, 1, -1, 0, 1, 1), p(s, 1, 1, 0, 1, 1), p(s, -1, 1, 0, 1, 1));
    if (openZ) wound(p(-1, -1, s, 1, 1, 0), p(-1, 1, s, 1, 1, 0), p(1, 1, s, 1, 1, 0), p(1, -1, s, 1, 1, 0));
    for (const t of [-1, 1]) {
      // the bevels: along x and z at the top and at the foot, and the upright ones
      if (openZ || t > 0) wound(p(-1, t, s, 1, 0, 1), p(1, t, s, 1, 0, 1), p(1, t, s, 1, 1, 0), p(-1, t, s, 1, 1, 0));
      if (openX || t > 0) wound(p(s, t, -1, 1, 0, 1), p(s, t, 1, 1, 0, 1), p(s, t, 1, 0, 1, 1), p(s, t, -1, 0, 1, 1));
      if (openX || open[t < 0 ? 2 : 3]) wound(p(s, -1, t, 0, 1, 1), p(s, 1, t, 0, 1, 1), p(s, 1, t, 1, 1, 0), p(s, -1, t, 1, 1, 0));
      wound(p(s, 1, t, 1, 0, 1), p(s, 1, t, 0, 1, 1), p(s, 1, t, 1, 1, 0), p(s, 1, t, 1, 0, 1));
      // (the corner at the foot: without it the light of the sky is seen through a wall of blocks as white dots)
      if (openX || open[t < 0 ? 2 : 3]) wound(p(s, -1, t, 1, 0, 1), p(s, -1, t, 0, 1, 1), p(s, -1, t, 1, 1, 0), p(s, -1, t, 1, 0, 1));
    }
  }
}

/** a block with no soft edges: its top and its four sides (for afar, where a bevel is less than a point of the screen) */
function plainBlock(f: Faces, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, colour: THREE.Color): void {
  f.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], colour);
  f.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], colour);
  f.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], colour);
  f.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], colour);
  f.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], colour);
}

/**
 * the rocks as one shape; `ground` is the height the tops are counted from, `foot` how far under it a rock goes. `plain` is the same for afar: no soft edges, and no tongues of moss.
 * `only` tells which of the rocks are laid (all are asked for who stands beside whom)
 */
export function ridgeGeometry(rocks: readonly Rock[], ground: number, foot: number, plain = false, only: (r: Rock) => boolean = () => true): THREE.BufferGeometry {
  const f = new Faces();
  const lay = plain ? plainBlock : block;
  const highAt = new Map(rocks.map((r) => [`${r.x0}:${r.z0}`, r.top]));
  for (const r of rocks) {
    if (!only(r)) continue;
    const [i, j] = [r.x0, r.z0];
    const mossy = !r.ledge && hash(i, j, 1) < CAP.share;
    const top = ground + r.top;
    const stoneTop = mossy ? top - CAP.high : top;
    lay(f, r.x0, r.x1, ground - foot, ground + WET_TOP, r.z0, r.z1, WET);
    // the courses over the water: a whole block or two halves that lie by turns along x and along z
    const from = ground + WET_TOP;
    const courses = Math.max(1, Math.round((stoneTop - from) / COURSE));
    for (let n = 0; n < courses; n++) {
      const [y0, y1] = [from + ((stoneTop - from) * n) / courses, from + ((stoneTop - from) * (n + 1)) / courses];
      const of = (k: number): THREE.Color => STONE[Math.floor(hash(i + k * 5, j - n * 3, 2 + n) * STONE.length)];
      const cut = hash(i, j, 7 + n);
      const [mx, mz] = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];
      if (cut < 0.34) lay(f, r.x0, r.x1, y0, y1, r.z0, r.z1, of(0));
      else if (cut < 0.67) {
        lay(f, r.x0, mx, y0, y1, r.z0, r.z1, of(1));
        lay(f, mx, r.x1, y0, y1, r.z0, r.z1, of(2));
      } else {
        lay(f, r.x0, r.x1, y0, y1, r.z0, mz, of(3));
        lay(f, r.x0, r.x1, y0, y1, mz, r.z1, of(4));
      }
    }
    if (!mossy) continue;
    const green = MOSS[Math.floor(hash(i, j, 3) * MOSS.length)];
    // the moss hangs over a side only where the rock beside is lower: nowhere does it go into a rock
    const [w, d] = [r.x1 - r.x0, r.z1 - r.z0];
    const open = (dx: number, dz: number): boolean => (highAt.get(`${r.x0 + dx * w}:${r.z0 + dz * d}`) ?? 0) < r.top - CAP.high - CAP.deep[1];
    const over = { w: open(-1, 0), e: open(1, 0), n: open(0, -1), s: open(0, 1) };
    const hang = (yes: boolean): number => (yes ? CAP.over : 0);
    lay(f, r.x0 - hang(over.w), r.x1 + hang(over.e), stoneTop, top, r.z0 - hang(over.n), r.z1 + hang(over.s), green, 0.06);
    if (plain) continue;
    const count = Math.round(w / CAP.tongue / 1.35);
    for (let k = 0; k < count; k++) {
      const mid = ((k + 0.5) / count) * w;
      const longOf = (side: number): number => CAP.deep[0] + (CAP.deep[1] - CAP.deep[0]) * hash(i + k * 3, j + k, 11 + side);
      const half = CAP.tongue / 2;
      if (over.w) block(f, r.x0 - CAP.over, r.x0, stoneTop - longOf(0), stoneTop, r.z0 + mid - half, r.z0 + mid + half, green, 0.02);
      if (over.e) block(f, r.x1, r.x1 + CAP.over, stoneTop - longOf(1), stoneTop, r.z0 + mid - half, r.z0 + mid + half, green, 0.02);
      if (over.n) block(f, r.x0 + mid - half, r.x0 + mid + half, stoneTop - longOf(2), stoneTop, r.z0 - CAP.over, r.z0, green, 0.02);
      if (over.s) block(f, r.x0 + mid - half, r.x0 + mid + half, stoneTop - longOf(3), stoneTop, r.z1, r.z1 + CAP.over, green, 0.02);
    }
  }
  return drawnOver(f.geometry());
}

/** lays the drawing of the stone over a shape by the measures of the world, on each face by the way it looks */
export function drawnOver(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const [position, normal, uv] = [g.attributes.position, g.attributes.normal, g.attributes.uv];
  for (let n = 0; n < position.count; n++) {
    const [ax, ay, az] = [Math.abs(normal.getX(n)), Math.abs(normal.getY(n)), Math.abs(normal.getZ(n))];
    const [x, y, z] = [position.getX(n), position.getY(n), position.getZ(n)];
    const [u, v] = ay >= ax && ay >= az ? [x, z] : ax >= az ? [z, y] : [x, y];
    uv.setXY(n, u / DRAWN_WIDE, v / DRAWN_WIDE);
  }
  return g;
}

export function ridgeMaterial(anisotropy = 4): THREE.MeshLambertMaterial {
  const map = paintedTexture("stone", anisotropy, true);
  return new THREE.MeshLambertMaterial({ map, vertexColors: true });
}

/** the map of the rocks for the foam round them: 1 where a rock stands, falling to 0 a block away from it */
export function rocksMap(rocks: readonly Rock[]): { texture: THREE.DataTexture; at: THREE.Vector4 } {
  const [POINTS, PAD, REACH] = [3, 2, 0.95];
  const x0 = Math.min(...rocks.map((r) => r.x0)) - PAD;
  const z0 = Math.min(...rocks.map((r) => r.z0)) - PAD;
  const [w, h] = [Math.round((Math.max(...rocks.map((r) => r.x1)) + PAD - x0) * POINTS), Math.round((Math.max(...rocks.map((r) => r.z1)) + PAD - z0) * POINTS)];
  const data = new Uint8Array(w * h * 4);
  for (const r of rocks) {
    const [i0, i1] = [Math.max(0, Math.floor((r.x0 - 1 - x0) * POINTS)), Math.min(w - 1, Math.ceil((r.x1 + 1 - x0) * POINTS))];
    const [j0, j1] = [Math.max(0, Math.floor((r.z0 - 1 - z0) * POINTS)), Math.min(h - 1, Math.ceil((r.z1 + 1 - z0) * POINTS))];
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const [x, z] = [x0 + (i + 0.5) / POINTS, z0 + (j + 0.5) / POINTS];
        const off = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
        const v = Math.round(255 * Math.max(0, 1 - off / REACH));
        const n = (j * w + i) * 4;
        if (v > data[n]) data.fill(v, n, n + 4);
      }
    }
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return { texture, at: new THREE.Vector4(x0, z0, w / POINTS, h / POINTS) };
}
