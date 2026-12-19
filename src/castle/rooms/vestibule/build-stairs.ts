import * as THREE from "three";
import type { Builder } from "../../kit/builder";
import { Library } from "../../kit/library";
import { M } from "../../kit/materials";
import type { Body, Vec3 } from "../../types";
import { GALLERY } from "./data";

/**
 * the two stairs of the vestibule, as the prototype's `stairG` makes them: thirteen steps of 0.5, each a block turned a little more about the middle of a
 * curve, so the flight winds a quarter turn from the open floor in front of the gallery up to its front edge, with an ivory tread, a red runner and two
 * gold edges on each step, a post at each end of each step with a gold rail between the posts, a newel at the gallery, and a planter in the curve.
 * the blocks are turned, which the builder's boxes cannot be, so the blocks are drawn here, one batch for each part of a step. the walker climbs the stair by the
 * kit's steps (types.ts, Body.step): each cell of the grid the walk uses (0.25) that a block covers is a step whose top is the highest block over it, and the
 * climb from one cell to the next is 0.5 at most. the posts, the newel and the planter are boxes of the builder and name their own solids.
 */

const STEPS = 13;
const RISE = 0.5;
const FIRST_ANGLE = 3.5;
const TURN_ANGLE = 6.9;
const RADIUS = 3.6;
/** a block: its length across the flight, its depth along it; the tread over it, the runner on the tread, the gold edge, and where the edges lie */
const BLOCK = { length: 2.9, depth: 1.02 } as const;
const TREAD = { length: 3, height: 0.1, depth: 1.06 } as const;
const RUNNER = { length: 1.5, height: 0.04, rise: 0.12 } as const;
const EDGE = { thick: 0.06, height: 0.05, inner: 2.85, outer: 4.35 } as const;
/** the posts of the rail: how far from the middle of the curve the outer and the inner stand, how thick and high they are, how far above the step the rail runs */
const POST = { outer: 4.95, inner: 2.25, thick: 0.16, height: 1.15, foot: 0.095, rail: 1.25, bar: 0.1 } as const;
/** the end of the rail at the gallery: the line the rail ends on, and the newel and its cap */
const NEWEL = { rail: 7.65, back: 0.16, thick: 0.2, height: 1.2, cap: 0.3, capHeight: 0.12 } as const;
/** the middle of the curve of each stair: how far from the middle of the room, and the z of the front of the gallery */
export const CURVE = { x: 4.95, z: -8 } as const;
/** the guard of the nook: how far from the middle of the curve it begins and ends toward the wall, how deep it goes from the front of the gallery, how high it is */
const NOOK = { near: 0.3, far: 1.95, deep: 0.7, high: 1.8 } as const;
/** the cell of the grid the walk uses */
const CELL = 0.25;

type Step = { height: number; ux: number; uz: number; turn: number; sin: number; cos: number };

/** the steps of the stair that curves from the east of its middle (`sx` is 1 for the west stair, -1 for the east one), as the prototype turns them */
function stepsOf(sx: 1 | -1): Step[] {
  return Array.from({ length: STEPS }, (_, i) => {
    const th = ((FIRST_ANGLE + i * TURN_ANGLE) * Math.PI) / 180;
    const turn = sx > 0 ? -(Math.PI / 2 + th) : th - Math.PI / 2;
    return { height: (i + 1) * RISE, ux: -sx * Math.sin(th), uz: Math.cos(th), turn, sin: Math.sin(turn), cos: Math.cos(turn) };
  });
}

/** the x of the middle of the curve: the west stair is round -4.95, the east one round 4.95 */
const centreX = (sx: 1 | -1): number => -sx * CURVE.x;

/**
 * the solids of the flight: for each cell of the grid in front of the gallery (not under it), the top of the highest step block over the middle of the cell,
 * the cells of a row that have one top joined into one box. a cell is of the grid of the walk (0.25), so the floor the walk reads is the floor the eye sees,
 * to a cell
 */
export function stairBodies(sx: 1 | -1): Body[] {
  const steps = stepsOf(sx);
  const cx = centreX(sx);
  const reach = RADIUS + BLOCK.length / 2 + BLOCK.depth;
  const tops = new Map<string, number>();
  const first = Math.floor((cx - reach) / CELL);
  const last = Math.ceil((cx + reach) / CELL);
  const near = Math.floor(CURVE.z / CELL);
  const far = Math.ceil((CURVE.z + reach) / CELL);
  for (let i = first; i < last; i++) {
    for (let j = near; j < far; j++) {
      const x = (i + 0.5) * CELL;
      const z = (j + 0.5) * CELL;
      let top = 0;
      for (const s of steps) {
        const dx = x - (cx + s.ux * RADIUS);
        const dz = z - (CURVE.z + s.uz * RADIUS);
        const along = dx * s.cos - dz * s.sin;
        const across = dx * s.sin + dz * s.cos;
        if (Math.abs(along) <= BLOCK.length / 2 && Math.abs(across) <= BLOCK.depth / 2) top = Math.max(top, s.height);
      }
      if (top > 0) tops.set(`${i}|${j}`, top);
    }
  }
  const out: Body[] = [];
  for (let j = near; j < far; j++) {
    let i = first;
    while (i < last) {
      const top = tops.get(`${i}|${j}`);
      if (top === undefined) {
        i++;
        continue;
      }
      let end = i;
      while (tops.get(`${end + 1}|${j}`) === top) end++;
      out.push({ shape: "box", min: [i * CELL, 0, j * CELL], max: [(end + 1) * CELL, top, (j + 1) * CELL], step: true });
      i = end + 1;
    }
  }
  return out;
}

const lib = new Library(4);
const BOX = new THREE.BoxGeometry(1, 1, 1);

/** the blocks of a stair, drawn: one batch for each of the stone block, the ivory tread, the red runner and the gold edges */
function makeBlocks(sx: 1 | -1): THREE.Object3D {
  const steps = stepsOf(sx);
  const cx = centreX(sx);
  const group = new THREE.Group();
  const matrix = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const place = (mesh: THREE.InstancedMesh, k: number, x: number, y: number, z: number, turn: number, size: Vec3): void => {
    quat.setFromEuler(new THREE.Euler(0, turn, 0));
    matrix.compose(new THREE.Vector3(x, y, z), quat, new THREE.Vector3(size[0], size[1], size[2]));
    mesh.setMatrixAt(k, matrix);
  };
  const batch = (material: THREE.Material, count: number): THREE.InstancedMesh => {
    const mesh = new THREE.InstancedMesh(BOX, material, count);
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  };
  const stone = batch(lib.material(M.stone), STEPS);
  const tread = batch(lib.material(M.ivoryPlain), STEPS);
  const runner = batch(lib.material(M.redDark), STEPS);
  const edges = batch(lib.material(M.goldPlain), STEPS * 2);
  steps.forEach((s, i) => {
    const h = s.height;
    const x = cx + s.ux * RADIUS;
    const z = CURVE.z + s.uz * RADIUS;
    place(stone, i, x, h / 2, z, s.turn, [BLOCK.length, h, BLOCK.depth]);
    place(tread, i, x, h + TREAD.height / 2, z, s.turn, [TREAD.length, TREAD.height, TREAD.depth]);
    place(runner, i, x, h + RUNNER.rise, z, s.turn, [RUNNER.length, RUNNER.height, BLOCK.depth]);
    [EDGE.inner, EDGE.outer].forEach((r, k) => place(edges, i * 2 + k, cx + s.ux * r, h + RUNNER.rise, CURVE.z + s.uz * r, s.turn, [EDGE.thick, EDGE.height, BLOCK.depth]));
  });
  return group;
}

/** the stair of one side, with its rail, newel and planter. `sx` is 1 for the west stair and -1 for the east one */
export function buildStair(b: Builder, sx: 1 | -1): void {
  const name = sx > 0 ? "west" : "east";
  const cx = centreX(sx);
  const steps = stepsOf(sx);

  b.into("always").as(`stair.${name}`);
  b.custom(() => makeBlocks(sx), stairBodies(sx));

  /* ---------- the posts of the rail, one at each end of each step, and the gold rail from post to post ---------- */
  let from: { outer: Vec3; inner: Vec3 } | null = null;
  for (const s of steps) {
    const h = s.height;
    const outer: Vec3 = [cx + s.ux * POST.outer, h + POST.rail, CURVE.z + s.uz * POST.outer];
    const inner: Vec3 = [cx + s.ux * POST.inner, h + POST.rail, CURVE.z + s.uz * POST.inner];
    for (const p of [outer, inner]) b.box(M.ivoryPlain, p[0], h + POST.foot, p[2], POST.thick, POST.height, POST.thick);
    if (from) {
      b.bar(M.goldPlain, from.outer, outer, POST.bar);
      b.bar(M.goldPlain, from.inner, inner, POST.bar);
    }
    from = { outer, inner };
  }
  // the rail runs on to the front edge of the gallery, where the inner one ends on a newel with a gold cap
  const edge = CURVE.z - NEWEL.back;
  const last = from as { outer: Vec3; inner: Vec3 };
  b.bar(M.goldPlain, last.outer, [cx - sx * POST.outer, NEWEL.rail, edge], POST.bar);
  b.bar(M.goldPlain, last.inner, [cx - sx * POST.inner, NEWEL.rail, edge], POST.bar);

  /* ---------- the newel and its cap: part of the gallery's balustrade, which the newel stands in the end of ---------- */
  b.as("balustrade");
  b.box(M.ivoryPlain, cx - sx * POST.inner, GALLERY, edge, NEWEL.thick, NEWEL.height, NEWEL.thick);
  b.box(M.goldPlain, cx - sx * POST.inner, GALLERY + NEWEL.height, edge, NEWEL.cap, NEWEL.capHeight, NEWEL.cap);

  /* ---------- the planter in the curve: a vase, its leaves, a pink flower ---------- */
  b.as(`planter.${name}`);
  const px = cx - sx;
  b.box(M.ceramic, px, 0, CURVE.z + 1.2, 0.8, 0.9, 0.8);
  b.box(M.leaf, px, 0.9, CURVE.z + 1.2, 1, 0.7, 1);
  b.box(M.pink, cx - sx * 1.2, 1.55, CURVE.z + 1.4, 0.3, 0.3, 0.3);

  /* ---------- the nook between the gallery's column, the planter and the rail: its mouth is 0.6 across, which is less than a walker, so no one gets in; a guard says so ---------- */
  b.as(`stair-nook.${name}`);
  const [west, east] = [cx - sx * NOOK.far, cx - sx * NOOK.near].sort((p, q) => p - q);
  const nook: Body = { shape: "box", min: [west, 0, CURVE.z], max: [east, NOOK.high, CURVE.z + NOOK.deep] };
  b.custom((three) => new three.Group(), [nook]);
}
