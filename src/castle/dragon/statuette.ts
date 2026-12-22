import * as THREE from "three";
import type { Tick } from "@/world/guest";
import type { Live, Vec3 } from "../types";
import { createDragon } from "./dragon";
import { makeLook } from "./look";
import { warmRig } from "./model";
import { Atlas, atlasColour, G_EYE, G_NONE, GLOW_KINDS, Grid, VS } from "./voxel";

/**
 * the statuette of the red dragon (the vestibule's way to the nest): the dragon's own model, made as the dragon of the nest is made, put in its pose of rest on guard ("alert") once, and
 * then never moved again: it has no frame, so it neither breathes nor blinks nor turns its head, and it breathes no fire and no smoke.
 *
 * it is small (a metre and a half on its pedestal), so it is cast again in blocks STATUETTE_BLOCK times as large as the dragon's: every face of the dragon in its pose gives its colour and its
 * glow to the large block it lies in, the blocks inside the body are filled, and the outer faces of the large blocks are drawn as the dragon's are (rectangles, the colour of each block in a
 * picture of its own, the edge of each block). the dragon of a hundred and eighty thousand triangles is so a statuette of a few thousand, the same shape, colours, glows and pose.
 */

const SEED = 11;
/** the one moment of the dragon's own clock it is put in: the clock stands, so the dragon sits on guard with its pose put at once and nothing in the air */
const STILL: Tick = { time: 0, dt: 0, still: true, night: 0 };
/** how many of the dragon's blocks make one side of a block of the statuette */
export const STATUETTE_BLOCK = 3;
const CORNERS_PER_QUAD = 4;
const HALF = 0.5;
const BYTE = 255;
const RED_SHIFT = 16;
const GREEN_SHIFT = 8;
/** the keys of the large blocks: a block by its three places, each moved to be whole and positive */
const BIN_SHIFT = 512;
const BIN_STEP = 1024;

/** what fell into one large block: the colours of the faces of the body, added, and how many faces of each glow */
type Bin = { i: number; j: number; k: number; r: number; g: number; b: number; kinds: number[] };

/** how many rectangles of the dragon are cast into the large blocks in one step of the making ahead */
const QUADS_PER_STEP = 1500;

/** the dragon cast in large blocks, once for the page: the blocks, where its glows stand, and how bright its materials were in the pose */
type Cast = { grid: Grid; sprites: { at: THREE.Vector3; scale: THREE.Vector3 }[]; body: number; glows: number[]; halo: number };
let cast: Cast | null = null;

/** what the statuette is made of (the dragon's model, made once for the page, model.ts, and the dragon cast in large blocks), made ahead a part at each step: a room made ahead never makes it in one long step */
export function* warmStatuette(): Generator<void, void, void> {
  yield* warmRig(true);
  if (!cast) {
    const steps = castSteps();
    for (let step = steps.next(); ; step = steps.next()) {
      if (step.done) {
        cast ??= step.value;
        break;
      }
      yield;
    }
  }
}

/** the statuette with the middle of its foot at `at`, `length` long, turned by `yaw` about the vertical (0 has the head to +x, as the dragon's own model) */
export function makeStatuette(at: Vec3, length: number, yaw: number): Live {
  if (!cast) {
    const steps = castSteps();
    let step = steps.next();
    while (!step.done) step = steps.next();
    cast = step.value;
  }
  const { grid, sprites } = cast;
  const side = VS * STATUETTE_BLOCK;

  /* drawn with a look of its own (its own picture of colours), lit as the dragon was in its pose */
  const own = makeLook(true);
  const atlas = new Atlas();
  const geometries = grid.geometries(true, atlas);
  own.cells.value = atlas.texture();
  own.body.emissiveIntensity = cast.body;
  own.glows.forEach((m, n) => (m.emissiveIntensity = cast?.glows[n] ?? m.emissiveIntensity));
  own.haloMaterial.opacity = cast.halo;
  const made: THREE.BufferGeometry[] = [];
  const body = new THREE.Group();
  geometries.forEach((g, kind) => {
    const material = kind ? own.look.glow[kind] : own.look.vox;
    if (!g || !material) return;
    made.push(g);
    body.add(new THREE.Mesh(g, material));
  });
  // the glows stand where the dragon's stood, in the blocks of the statuette
  for (const s of sprites) {
    const glow = new THREE.Sprite(own.haloMaterial);
    glow.position.copy(s.at).multiplyScalar(1 / side);
    glow.scale.copy(s.scale).multiplyScalar(1 / side);
    body.add(glow);
  }

  /* the size and the place: the box of what is drawn, its longest side brought to `length`, its foot to 0, its middle over 0 */
  const box = new THREE.Box3();
  for (const g of made) {
    g.computeBoundingBox();
    if (g.boundingBox) box.union(g.boundingBox);
  }
  const extent = box.getSize(new THREE.Vector3());
  const middle = box.getCenter(new THREE.Vector3());
  const scale = length / Math.max(extent.x, extent.z);
  body.position.set(-middle.x * scale, -box.min.y * scale, -middle.z * scale);
  body.scale.setScalar(scale);
  const holder = new THREE.Group();
  holder.add(body);
  holder.position.set(at[0], at[1], at[2]);
  holder.rotation.y = yaw;
  return {
    object: holder,
    release() {
      made.forEach((g) => g.dispose());
      own.cells.value?.dispose();
      own.dispose();
      holder.removeFromParent();
    },
  };
}

/** the dragon in its pose cast in large blocks, a few of its rectangles at each step */
function* castSteps(): Generator<void, Cast, void> {
  const dragon = createDragon({ raw: true, seed: SEED });
  dragon.place(new THREE.Vector3(), 0, 1);
  dragon.advance(STILL);
  // the smoke of its nostrils and the fire are what the living dragon breathes: the statuette has none
  for (const s of dragon.rig.smoke) s.visible = false;
  dragon.flame.mesh.visible = false;
  dragon.flame.light.visible = false;
  dragon.root.updateMatrixWorld(true);
  const look = dragon.rig.look;
  const toDragon = dragon.root.matrixWorld.clone().invert();

  /* every face of a block that is drawn, at the middle of its block in the pose, into the large block it lies in */
  const side = VS * STATUETTE_BLOCK;
  const bins = new Map<number, Bin>();
  const colour = new THREE.Color();
  const p = new THREE.Vector3();
  const p0 = new THREE.Vector3();
  const along = new THREE.Vector3();
  const up = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const bone = new THREE.Matrix4();
  const sprites: THREE.Sprite[] = [];
  const drop = (kind: number, base: number | null): void => {
    const i = Math.floor(p.x / side);
    const j = Math.floor(p.y / side);
    const k = Math.floor(p.z / side);
    const key = i + BIN_SHIFT + (j + BIN_SHIFT) * BIN_STEP + (k + BIN_SHIFT) * BIN_STEP * BIN_STEP;
    let bin = bins.get(key);
    if (!bin) {
      bin = { i, j, k, r: 0, g: 0, b: 0, kinds: new Array<number>(GLOW_KINDS).fill(0) };
      bins.set(key, bin);
    }
    bin.kinds[kind]++;
    if (base === null) return;
    atlasColour(dragon.rig.atlas, base, colour);
    bin.r += colour.r;
    bin.g += colour.g;
    bin.b += colour.b;
  };
  const meshes: THREE.SkinnedMesh[] = [];
  dragon.root.traverseVisible((o) => {
    if ((o as THREE.Sprite).isSprite) sprites.push(o as THREE.Sprite);
    const mesh = o as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh && !Array.isArray(mesh.material)) meshes.push(mesh);
  });
  let quads = 0;
  for (const mesh of meshes) {
    const kind = mesh.material === look.body ? G_NONE : look.glows.indexOf(mesh.material as THREE.MeshLambertMaterial) + 1;
    if (kind < G_NONE) continue;
    const g = mesh.geometry;
    const pos = g.getAttribute("position");
    const nor = g.getAttribute("normal");
    const cells = g.getAttribute("cells");
    const bones = g.getAttribute("skinIndex");
    // each rectangle is four corners: the first, the one up its second way, the far one, the one along its first way (voxel.ts)
    for (let q = 0; q < pos.count; q += CORNERS_PER_QUAD) {
      // the corners are in whole blocks; the bone's inverse of rest scales them to the body (model.ts)
      const n = bones.getX(q);
      bone.multiplyMatrices(toDragon, mesh.skeleton.bones[n].matrixWorld).multiply(mesh.skeleton.boneInverses[n]);
      p0.fromBufferAttribute(pos, q);
      along.fromBufferAttribute(pos, q + CORNERS_PER_QUAD - 1).sub(p0);
      up.fromBufferAttribute(pos, q + 1).sub(p0);
      normal.fromBufferAttribute(nor, q);
      const w = Math.round(along.length());
      const h = Math.round(up.length());
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          p.copy(p0)
            .addScaledVector(along, (x + HALF) / w)
            .addScaledVector(up, (y + HALF) / h)
            .addScaledVector(normal, -HALF)
            .applyMatrix4(bone);
          drop(kind, cells ? cells.getX(q) + x + y * w : null);
        }
      if (++quads % QUADS_PER_STEP === 0) yield;
    }
  }
  yield;

  /* the large blocks: those the faces fell in, and those inside the body (not reached from outside the box round them) */
  const all = [...bins.values()];
  const lo = [Math.min(...all.map((b) => b.i)) - 1, Math.min(...all.map((b) => b.j)) - 1, Math.min(...all.map((b) => b.k)) - 1];
  const size = [Math.max(...all.map((b) => b.i)) + 2 - lo[0], Math.max(...all.map((b) => b.j)) + 2 - lo[1], Math.max(...all.map((b) => b.k)) + 2 - lo[2]];
  const at3 = (i: number, j: number, k: number): number => i + size[0] * (j + size[1] * k);
  const solid = new Uint8Array(size[0] * size[1] * size[2]);
  for (const b of all) solid[at3(b.i - lo[0], b.j - lo[1], b.k - lo[2])] = 1;
  const outside = new Uint8Array(solid.length);
  const queue = [0];
  outside[0] = 1;
  const STEPS: readonly (readonly [number, number, number])[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  while (queue.length > 0) {
    const n = queue.pop() as number;
    const i = n % size[0];
    const j = Math.floor(n / size[0]) % size[1];
    const k = Math.floor(n / (size[0] * size[1]));
    for (const s of STEPS) {
      const a = i + s[0];
      const b = j + s[1];
      const c = k + s[2];
      if (a < 0 || b < 0 || c < 0 || a >= size[0] || b >= size[1] || c >= size[2]) continue;
      const m = at3(a, b, c);
      if (outside[m] || solid[m]) continue;
      outside[m] = 1;
      queue.push(m);
    }
  }
  const grid = new Grid();
  for (const b of all) {
    // the eyes are kept whatever else fell with them; else the glow most faces had, the body when it ties
    let kind = b.kinds[G_EYE] > 0 ? G_EYE : G_NONE;
    if (kind === G_NONE) for (let n = 1; n < GLOW_KINDS; n++) if (b.kinds[n] > b.kinds[kind]) kind = n;
    const faces = b.kinds[G_NONE];
    const hex = faces > 0 ? (byte(b.r / faces) << RED_SHIFT) | (byte(b.g / faces) << GREEN_SHIFT) | byte(b.b / faces) : 0;
    grid.set(b.i, b.j, b.k, hex, kind);
  }
  for (let k = 0; k < size[2]; k++)
    for (let j = 0; j < size[1]; j++)
      for (let i = 0; i < size[0]; i++) if (!outside[at3(i, j, k)] && !solid[at3(i, j, k)]) grid.set(i + lo[0], j + lo[1], k + lo[2], 0, G_NONE);

  // where the glows stand in the dragon, and how bright its materials were in the pose
  const placed = sprites.map((s) => ({ at: s.getWorldPosition(new THREE.Vector3()).applyMatrix4(toDragon), scale: s.getWorldScale(new THREE.Vector3()) }));
  const made: Cast = { grid, sprites: placed, body: look.body.emissiveIntensity, glows: look.glows.map((m) => m.emissiveIntensity), halo: look.haloMaterial.opacity };
  dragon.dispose();
  return made;
}

/** a part of one as a byte */
const byte = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * BYTE);
