import type * as THREE from "three";
import type { Body } from "../../types";
import { EDGE, HALL, RIVER } from "./data";
import { groundBodies } from "./ground";
import { hallGlow } from "./glow";
import { pillarBodies, rootUpBody } from "./roots";
import { stoneBoxes } from "./stones";
import { bridgeBodies, farBodies } from "./things";
import { ROOT_SKIN, rootBodies } from "./tubes";
import { VEINS, type VeinWall } from "./veins";

/**
 * the picture of the whole hall the light of its stuffs reads (glow.ts), counted once when the hall is first built and kept while the page lives: a room of small cells, and in each
 * how much of it is filled (the earth outside the hall, the banks, the platform and the stair, the ledge, the roots, the post, the chest, the lantern) and how near a vein of crystal
 * is. the filling is made soft over the cells beside, so a face that is read a little out of itself is dark where another thing is near it (the corner of the floor and a wall, the
 * foot of a root, under the stair) and the dark goes off within a block. nothing here is drawn, and no pass over the screen is made.
 *
 * the boards of the bridge are not in it: they are carried about, and their shade is the shadow of the beam (life.ts).
 */

/** cells to a block, and how many blocks of earth round the hall the picture has */
const CELLS = 2;
const RIM = 1;
/** a root of a wall is thin: each corner and each middle of a face of its skin fills this much of its cell, and a cell is never more than `most` full of roots */
const ROOTS = { fill: 0.3, most: 0.75 } as const;
/** a stone of a wall (stones.ts): how much of the box round it it fills, and how far round it the box is taken (the wall round a stone is dark as far) */
const STONE = { fill: 0.8, round: 0.12 } as const;
/** the light of a vein of crystal: how far from it the wall has it, in blocks */
const VEIN_REACH = 1.7;
/** the most a byte holds */
const BYTE = 255;

type V = readonly [number, number, number];
const FROM: V = [EDGE.west - RIM, RIVER.bed - RIM, EDGE.north - RIM];
const SIZE: V = [HALL.w + RIM * 2, HALL.vault - RIVER.bed + RIM * 2, HALL.h + RIM * 2];
const COUNT: V = [SIZE[0] * CELLS, SIZE[1] * CELLS, SIZE[2] * CELLS];
const KEPT: { bytes?: Uint8Array } = {};

/** a place on a wall of a vein as a point of the hall */
const onWall = (wall: VeinWall, along: number, high: number): V => (wall === "n" ? [along, high, EDGE.north] : wall === "w" ? [EDGE.west, high, along] : [EDGE.east, high, along]);

/** how far a point is from the line between two */
function fromLine(p: V, a: V, b: V): number {
  const [ab, ap] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [p[0] - a[0], p[1] - a[1], p[2] - a[2]]];
  const long = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  const t = long > 0 ? Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / long)) : 0;
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}

function count(): Uint8Array {
  const [nx, ny, nz] = COUNT;
  const cell = 1 / CELLS;
  const at = (i: number, j: number, k: number): number => i + nx * (j + ny * k);
  const filled = new Float32Array(nx * ny * nz);
  // the earth round the hall: every cell that is not within its walls, under its vault and over the bed of its river
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const [x, y, z] = [FROM[0] + (i + 0.5) * cell, FROM[1] + (j + 0.5) * cell, FROM[2] + (k + 0.5) * cell];
        if (x < EDGE.west || x > EDGE.east || z < EDGE.north || z > EDGE.south || y < RIVER.bed || y > HALL.vault) filled[at(i, j, k)] = 1;
      }
  // every body that stands: each cell has the share of itself the body fills
  const bodies: Body[] = [...groundBodies(), ...pillarBodies(), rootUpBody(), ...rootBodies(), ...farBodies(), ...bridgeBodies()];
  // (a stone of a wall fills the box round it in part: it is cut, and the wall is dark in the joint round it. its box is taken on into the wall, where the earth is)
  const stones = stoneBoxes().map((s): { box: Body; full: number } => ({ box: { shape: "box", min: [s.min[0] - STONE.round, s.min[1] - STONE.round, s.min[2] - STONE.round], max: [s.max[0] + STONE.round, s.max[1] + STONE.round, s.max[2] + STONE.round] }, full: STONE.fill }));
  for (const { box: b, full } of [...bodies.map((box) => ({ box, full: 1 })), ...stones]) {
    if (b.shape !== "box") continue;
    const span = (axis: 0 | 1 | 2): [number, number] => [Math.max(0, Math.floor((b.min[axis] - FROM[axis]) * CELLS)), Math.min(COUNT[axis] - 1, Math.ceil((b.max[axis] - FROM[axis]) * CELLS) - 1)];
    const share = (axis: 0 | 1 | 2, n: number): number => {
      const low = FROM[axis] + n * cell;
      return Math.max(0, Math.min(b.max[axis], low + cell) - Math.max(b.min[axis], low)) * CELLS;
    };
    const [sx, sy, sz] = [span(0), span(1), span(2)];
    for (let k = sz[0]; k <= sz[1]; k++)
      for (let j = sy[0]; j <= sy[1]; j++)
        for (let i = sx[0]; i <= sx[1]; i++) filled[at(i, j, k)] = Math.min(1, filled[at(i, j, k)] + share(0, i) * share(1, j) * share(2, k) * full);
  }
  // the roots of the walls and the vault: the corners of their skin and the middle of each face of it
  const roots = new Float32Array(nx * ny * nz);
  const root = (x: number, y: number, z: number): void => {
    const [i, j, k] = [Math.floor((x - FROM[0]) * CELLS), Math.floor((y - FROM[1]) * CELLS), Math.floor((z - FROM[2]) * CELLS)];
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return;
    roots[at(i, j, k)] = Math.min(ROOTS.most, roots[at(i, j, k)] + ROOTS.fill);
  };
  const p = ROOT_SKIN.position;
  const THREE_CORNERS = 3;
  for (let n = 0; n < p.length; n += THREE_CORNERS) root(p[n], p[n + 1], p[n + 2]);
  for (let n = 0; n < ROOT_SKIN.index.length; n += THREE_CORNERS) {
    const [a, b, c] = [ROOT_SKIN.index[n] * THREE_CORNERS, ROOT_SKIN.index[n + 1] * THREE_CORNERS, ROOT_SKIN.index[n + 2] * THREE_CORNERS];
    root((p[a] + p[b] + p[c]) / THREE_CORNERS, (p[a + 1] + p[b + 1] + p[c + 1]) / THREE_CORNERS, (p[a + 2] + p[b + 2] + p[c + 2]) / THREE_CORNERS);
  }
  for (let n = 0; n < filled.length; n++) filled[n] = Math.min(1, filled[n] + roots[n]);
  // made soft: along each way in turn, a cell has half of itself and a quarter of each cell beside it
  const soft = new Float32Array(filled.length);
  const steps = [1, nx, nx * ny];
  const ends = [nx, ny, nz];
  for (let axis = 0; axis < steps.length; axis++) {
    const [from, to] = axis % 2 === 0 ? [filled, soft] : [soft, filled];
    for (let k = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const n = at(i, j, k);
          const own = [i, j, k][axis];
          const [low, high] = [own > 0 ? from[n - steps[axis]] : from[n], own < ends[axis] - 1 ? from[n + steps[axis]] : from[n]];
          to[n] = from[n] / 2 + (low + high) / 4;
        }
  }
  // (three ways: the last was written into `soft`)
  const links = VEINS.flatMap((v) => [...v.links, ...v.offshoots].map((l) => [onWall(v.wall, l.from[0], l.from[1]), onWall(v.wall, l.to[0], l.to[1])] as const));
  const CHANNELS = 2;
  const bytes = new Uint8Array(nx * ny * nz * CHANNELS);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const n = at(i, j, k);
        const here: V = [FROM[0] + (i + 0.5) * cell, FROM[1] + (j + 0.5) * cell, FROM[2] + (k + 0.5) * cell];
        let near = VEIN_REACH;
        // (a vein is on a wall: a cell far from every wall has none of its light, and is not measured)
        if (here[0] < EDGE.west + VEIN_REACH || here[0] > EDGE.east - VEIN_REACH || here[2] < EDGE.north + VEIN_REACH) for (const [a, b] of links) near = Math.min(near, fromLine(here, a, b));
        const light = 1 - near / VEIN_REACH;
        bytes[n * CHANNELS] = Math.round(soft[n] * BYTE);
        bytes[n * CHANNELS + 1] = Math.round(light * light * BYTE);
      }
  return bytes;
}

/** the picture, as the stuffs read it: made for this drawing of the hall and told to them (glow.ts); the one who made the hall lets go of it */
export function hallField(three: typeof THREE): THREE.Data3DTexture {
  const texture = new three.Data3DTexture((KEPT.bytes ??= count()), COUNT[0], COUNT[1], COUNT[2]);
  texture.format = three.RGFormat;
  texture.type = three.UnsignedByteType;
  texture.minFilter = texture.magFilter = three.LinearFilter;
  texture.wrapS = texture.wrapT = texture.wrapR = three.ClampToEdgeWrapping;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  hallGlow.field.value = texture;
  hallGlow.from.value = FROM;
  hallGlow.size.value = SIZE;
  return texture;
}
