import type * as THREE from "three";
import { Library, dataTexture, raw } from "../../kit/library";
import { Raster } from "../../kit/raster";
import { WHITE } from "../../palette";
import type { FlatShape, Live, Wall } from "../../types";
import { data } from "./data";
import * as C from "./palette";
import { MURAL_SIZE, paintMural } from "./pictures";

/**
 * the walls of the tower that the builder's boxes cannot make: which wall a cell of the ring belongs to (the prototype's `side`), and the sky painted round the
 * wall. the painting is one picture 1024 across that goes once round the room; each wall of the four carries the part of it that is its own, as quads laid just
 * in front of the blue blocks, so a wall hides with its own part of the sky. the quads are named as flat faces, for the check of the planes that lie together.
 */

const inside = data.floor;
const { w: GW, h: GH } = data.grid;

/** the side of the room a wall cell is on, from the floor cells round it: n, s, w, e, or none for a cell that is no wall */
export function sideOf(gx: number, gy: number): Wall | null {
  if (inside(gx, gy)) return null;
  if (inside(gx, gy + 1)) return "n";
  if (inside(gx, gy - 1)) return "s";
  if (inside(gx + 1, gy)) return "w";
  if (inside(gx - 1, gy)) return "e";
  if (inside(gx + 1, gy + 1) || inside(gx - 1, gy + 1)) return "n";
  if (inside(gx + 1, gy - 1) || inside(gx - 1, gy - 1)) return "s";
  return null;
}

/** the painting covers the wall from this height to the line under the top block; over the doorway it begins higher, over the lintel */
export const MURAL_FOOT = 4;
export const MURAL_HEAD = 11;
const MURAL_OVER_DOOR = 5.42;
/** how far in front of the face of the blue block the painting lies: the prototype's 0.008 would be a plane 0.008 from the block's face, the pack's rule asks for 0.01 */
export const MURAL_OFF = 0.512;
const HALF_CELL = 0.5;
/** the cells of the west wall that the doorway cuts */
const DOOR_ROWS: readonly number[] = [9, 10];

/** a quad of the painting: its two bottom corners, how it faces, and the heights it covers */
export type Quad = { ax: number; az: number; bx: number; bz: number; foot: number; head: number; nx: number; nz: number };

/** the quads of the painting that belong to a wall: one for each cell of the wall and each floor cell beside it, laid just in front of the cell's face */
export function muralQuads(side: Wall): Quad[] {
  const out: Quad[] = [];
  const X = (gx: number) => gx - (GW - 1) / 2;
  const Z = (gy: number) => gy - (GH - 1) / 2;
  const around: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let gx = 0; gx < GW; gx++) {
    for (let gy = 0; gy < GH; gy++) {
      if (sideOf(gx, gy) !== side) continue;
      for (const [nx, nz] of around) {
        if (!inside(gx + nx, gy + nz)) continue;
        const cx = X(gx) + nx * MURAL_OFF;
        const cz = Z(gy) + nz * MURAL_OFF;
        const tx = -nz * HALF_CELL;
        const tz = nx * HALF_CELL;
        const door = gx === 0 && DOOR_ROWS.includes(gy);
        out.push({ ax: cx - tx, az: cz - tz, bx: cx + tx, bz: cz + tz, foot: door ? MURAL_OVER_DOOR : MURAL_FOOT, head: MURAL_HEAD, nx, nz });
      }
    }
  }
  return out;
}

/** the quads as the flat faces the check of the planes reads: each is seen from the room only */
export function muralFlats(side: Wall): FlatShape[] {
  return muralQuads(side).map((q): FlatShape => {
    const alongX = q.nx !== 0;
    const lo = alongX ? Math.min(q.az, q.bz) : Math.min(q.ax, q.bx);
    const hi = alongX ? Math.max(q.az, q.bz) : Math.max(q.ax, q.bx);
    return alongX
      ? { shape: "rect", axis: "x", facing: [q.nx > 0 ? 1 : -1], at: q.ax, a: [q.foot, q.head], b: [lo, hi] }
      : { shape: "rect", axis: "z", facing: [q.nz > 0 ? 1 : -1], at: q.az, a: [lo, hi], b: [q.foot, q.head] };
  });
}

/** the painting is made once, by the numbers of the prototype, and each wall makes its own texture from it */
let painted: Raster | null = null;
const muralRaster = (): Raster => {
  if (!painted) {
    painted = new Raster(MURAL_SIZE[0], MURAL_SIZE[1]);
    paintMural(painted);
  }
  return painted;
};

const turns = (x: number, z: number): number => Math.atan2(z, x) / (Math.PI * 2) + 0.5;

/** the part of the painted sky on a wall: quads that go once round the room, a sky that lights itself a little, seen from both sides */
export function makeMural(T: typeof THREE, side: Wall): Live {
  const lib = new Library();
  const r = muralRaster();
  const map = lib.keep(dataTexture(r.data, r.width, r.height, { mipmaps: false }));
  map.wrapT = T.ClampToEdgeWrapping;
  map.needsUpdate = true;
  const material = lib.keep(
    new T.MeshPhongMaterial({ map, emissive: raw(WHITE), emissiveMap: map, emissiveIntensity: 0.34, shininess: 3, specular: raw(C.MURAL.specular), side: T.DoubleSide }),
  );
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  let n = 0;
  for (const q of muralQuads(side)) {
    let u0 = turns(q.ax, q.az);
    let u1 = turns(q.bx, q.bz);
    // a quad that crosses the seam of the painting goes on past 1
    if (Math.abs(u1 - u0) > 0.5) {
      if (u0 < u1) u0 += 1;
      else u1 += 1;
    }
    const v0 = (q.foot - MURAL_FOOT) / (MURAL_HEAD - MURAL_FOOT);
    position.push(q.ax, q.foot, q.az, q.bx, q.foot, q.bz, q.bx, q.head, q.bz, q.ax, q.head, q.az);
    uv.push(u0, v0, u1, v0, u1, 1, u0, 1);
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    n += 4;
  }
  const geometry = lib.keep(new T.BufferGeometry());
  geometry.setAttribute("position", new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { object: mesh, release: () => lib.dispose() };
}
