import * as THREE from "three";
import { workNow } from "../frames";
import type { HeroBody } from "./voxels";

/**
 * the place as the real blocks of the world (owner's word, 25.12.2026: "делай настоящие блоки мира с лепестками и светом"): what the scene shown is made of, read from its own shapes and
 * not from a picture of the screen. the world lays its boxes into shapes (merge.ts, `mergeBoxes`) and batches (instanced boxes); a box face is a rectangle of two triangles that lies along
 * the axes, so every such rectangle the camera can see is cut into cubes of the size of a block of the world (smaller on a small thing: a flower, a lantern, a beard), each a cube behind its
 * face, with the material of that face: its texture (16 by 16, one layer of an array of textures), its colour, the light of the scene. a shape that is not of boxes (a model) is read a
 * triangle at a time into small cubes of its colour.
 *
 * the work is done a little at a time (`step`, at most a few milliseconds a call), so no frame of the passage is long; the rectangles of a shape are found once and kept for that shape.
 * nothing here reads the pixels of the card.
 */

/** the side of a layer of the array of textures, and how many layers there may be */
export const LAYER = 16;
export const LAYERS_MOST = 160;
/** the flags of a block: its texture is in sRGB (decoded in the shader), it is not lit (a material that shows its colour as it is), it is the hero's */
export const FLAG_SRGB = 1;
export const FLAG_UNLIT = 2;
export const FLAG_HERO = 4;
/** what a block is, for its flight: a block, a leaf or petal (light, first to go), a stone (heavy), a light (keeps its glow) */
export const KIND_BLOCK = 0;
export const KIND_LEAF = 1;
export const KIND_STONE = 2;
export const KIND_LIGHT = 3;

/** the textures of a passage, as layers of 16 by 16: layer 0 is plain white (a colour with no texture), the others are the textures of the materials met, each once */
export type Layers = { data: Uint8Array; count: number; mean: Float32Array; srgb: Uint8Array; byKey: Map<string, number>; version: number };

export function createLayers(): Layers {
  const data = new Uint8Array(LAYER * LAYER * 4 * LAYERS_MOST);
  const l: Layers = { data, count: 0, mean: new Float32Array(LAYERS_MOST * 3), srgb: new Uint8Array(LAYERS_MOST), byKey: new Map(), version: 0 };
  clearLayers(l);
  return l;
}

/** the layers of a passage begin again: only the plain one is kept */
export function clearLayers(l: Layers): void {
  l.byKey.clear();
  // the plain layer: white with a faint grain, so a coloured cube still has a surface
  for (let i = 0; i < LAYER * LAYER; i++) {
    const v = 255 - (((i * 7919) % 13) % 4) * 4;
    l.data[i * 4] = v;
    l.data[i * 4 + 1] = v;
    l.data[i * 4 + 2] = v;
    l.data[i * 4 + 3] = 255;
  }
  l.mean[0] = l.mean[1] = l.mean[2] = 1;
  l.srgb[0] = 0;
  l.count = 1;
  l.version++;
}

/** the 2D canvas the pictures that are not bytes are read through (a canvas or a picture of a texture): its own small canvas, never the card */
let reader: CanvasRenderingContext2D | null = null;
const readerOf = (): CanvasRenderingContext2D | null => {
  if (reader) return reader;
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = LAYER;
  c.height = LAYER;
  reader = c.getContext("2d", { willReadFrequently: true });
  return reader;
};

/** the layer of a texture: made the first time it is met (its pixels taken to 16 by 16), the plain layer when it cannot be read or there is no room */
export function layerOf(l: Layers, tex: THREE.Texture | null | undefined, cut = false): number {
  if (!tex) return 0;
  const known = l.byKey.get(tex.uuid);
  if (known !== undefined) return known;
  if (l.count >= LAYERS_MOST) return 0;
  const img = tex.image as { data?: ArrayLike<number>; width?: number; height?: number } | CanvasImageSource | undefined;
  const at = l.count * LAYER * LAYER * 4;
  let ok = false;
  const raw = img as { data?: ArrayLike<number>; width?: number; height?: number } | undefined;
  if (raw && raw.data && raw.width && raw.height && raw.data.length >= raw.width * raw.height * 4) {
    const w = raw.width;
    const h = raw.height;
    const d = raw.data;
    // the bytes are as the card has them (the first row is the bottom one), and so is the layer; a larger picture is taken down by the mean of the pixels under each of the layer's
    // (at most 8 by 8 of them), so a sign's letters are a soft mark and not a scatter of single pixels
    const fx = Math.max(1, Math.floor(w / LAYER));
    const fy = Math.max(1, Math.floor(h / LAYER));
    const kx = Math.min(8, fx);
    const ky = Math.min(8, fy);
    for (let y = 0; y < LAYER; y++) {
      for (let x = 0; x < LAYER; x++) {
        let r = 0;
        let g = 0;
        let b = 0;
        let a = 0;
        let seen = 0;
        for (let j = 0; j < ky; j++) {
          const sy = Math.min(h - 1, Math.floor((y * h) / LAYER) + Math.floor(((j + 0.5) * fy) / ky));
          for (let i = 0; i < kx; i++) {
            const sx = Math.min(w - 1, Math.floor((x * w) / LAYER) + Math.floor(((i + 0.5) * fx) / kx));
            const from = (sy * w + sx) * 4;
            a += d[from + 3];
            if (cut && d[from + 3] < 128) continue;
            r += d[from];
            g += d[from + 1];
            b += d[from + 2];
            seen++;
          }
        }
        const to = at + (y * LAYER + x) * 4;
        const s = Math.max(1, seen);
        l.data[to] = Math.round(r / s);
        l.data[to + 1] = Math.round(g / s);
        l.data[to + 2] = Math.round(b / s);
        l.data[to + 3] = cut ? Math.round(a / (kx * ky)) : 255;
      }
    }
    ok = true;
  } else if (img && typeof (img as { width?: number }).width === "number") {
    const ctx = readerOf();
    if (ctx) {
      try {
        ctx.clearRect(0, 0, LAYER, LAYER);
        ctx.drawImage(img as CanvasImageSource, 0, 0, LAYER, LAYER);
        const d = ctx.getImageData(0, 0, LAYER, LAYER).data;
        // a picture of a page has its first row at the top: the layer has it at the bottom, as a texture that is not turned (flipY) would be seen
        for (let y = 0; y < LAYER; y++) {
          const sy = tex.flipY ? LAYER - 1 - y : y;
          for (let x = 0; x < LAYER; x++) {
            const from = (sy * LAYER + x) * 4;
            const to = at + (y * LAYER + x) * 4;
            l.data[to] = d[from];
            l.data[to + 1] = d[from + 1];
            l.data[to + 2] = d[from + 2];
            l.data[to + 3] = cut ? d[from + 3] : 255;
          }
        }
        ok = true;
      } catch {
        ok = false;
      }
    }
  }
  if (!ok) {
    l.byKey.set(tex.uuid, 0);
    return 0;
  }
  const srgb = tex.colorSpace === THREE.SRGBColorSpace;
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  // the mean colour of what is seen of it (a cut-out picture's clear pixels are not)
  for (let i = 0; i < LAYER * LAYER; i++) {
    if (l.data[at + i * 4 + 3] < 128) continue;
    r += decode(l.data[at + i * 4] / 255, srgb);
    g += decode(l.data[at + i * 4 + 1] / 255, srgb);
    b += decode(l.data[at + i * 4 + 2] / 255, srgb);
    n++;
  }
  n = Math.max(1, n);
  const k = l.count;
  l.mean[k * 3] = r / n;
  l.mean[k * 3 + 1] = g / n;
  l.mean[k * 3 + 2] = b / n;
  l.srgb[k] = srgb ? 1 : 0;
  l.byKey.set(tex.uuid, k);
  l.count++;
  l.version++;
  return k;
}

const decode = (c: number, srgb: boolean): number => (!srgb ? c : c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

/** the light of the scene a set was read in, for the blocks to be lit as the world was: the ambient, the sky and ground of a hemisphere, two suns, the fog, the colour behind */
export type SceneLight = {
  amb: [number, number, number];
  sky: [number, number, number];
  ground: [number, number, number];
  /** the way to each sun (from the ground to it) and its colour */
  dir: [number, number, number, number, number, number, number, number, number, number, number, number];
  /** the fog's colour as the screen shows it, its near and far as the scene has them (0 and 0 when it has none) */
  fog: [number, number, number];
  fogNear: number;
  fogFar: number;
  /** the colour behind the scene (its background), as the screen shows it */
  back: [number, number, number];
  /** the scene is shown with its colours as they are written (a room made the old way): no curve of sRGB on the way out */
  raw: boolean;
  /** the lamps nearest the eye (at most POINTS_MOST): where each is, its colour times its strength, how far it reaches (0: no end) and how it falls off, 8 numbers each */
  pts: number[];
};
export const POINTS_MOST = 4;

export const noLight = (): SceneLight => ({ amb: [1, 1, 1], sky: [0, 0, 0], ground: [0, 0, 0], dir: [0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0], fog: [0, 0, 0], fogNear: 0, fogFar: 0, back: [0.5, 0.6, 0.8], raw: false, pts: [] });

const out = new THREE.Color();
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();

/** the light of a scene now (its lights as three.js counts them for a material that takes light from them) */
export function lightOf(scene: THREE.Scene, raw: boolean, eye?: THREE.Vector3): SceneLight {
  const l = noLight();
  l.amb = [0, 0, 0];
  l.raw = raw;
  const suns: { d: THREE.Vector3; c: THREE.Color; i: number }[] = [];
  const lamps: { p: THREE.Vector3; light: THREE.PointLight }[] = [];
  scene.traverseVisible((o) => {
    const light = o as THREE.Light;
    if (!light.isLight) return;
    const c = light.color;
    const i = light.intensity;
    if ((light as THREE.AmbientLight).isAmbientLight) {
      l.amb[0] += c.r * i;
      l.amb[1] += c.g * i;
      l.amb[2] += c.b * i;
    } else if ((light as THREE.HemisphereLight).isHemisphereLight) {
      const h = light as THREE.HemisphereLight;
      l.sky = [l.sky[0] + c.r * i, l.sky[1] + c.g * i, l.sky[2] + c.b * i];
      l.ground = [l.ground[0] + h.groundColor.r * i, l.ground[1] + h.groundColor.g * i, l.ground[2] + h.groundColor.b * i];
    } else if ((light as THREE.DirectionalLight).isDirectionalLight && i > 0) {
      const d = light as THREE.DirectionalLight;
      d.updateMatrixWorld();
      d.target.updateMatrixWorld();
      v1.setFromMatrixPosition(d.matrixWorld);
      v2.setFromMatrixPosition(d.target.matrixWorld);
      suns.push({ d: v1.clone().sub(v2).normalize(), c: c.clone(), i });
    } else if ((light as THREE.PointLight).isPointLight && i > 0) {
      light.updateMatrixWorld();
      lamps.push({ p: new THREE.Vector3().setFromMatrixPosition(light.matrixWorld), light: light as THREE.PointLight });
    }
  });
  if (eye) lamps.sort((a, b) => a.p.distanceTo(eye) - b.p.distanceTo(eye));
  for (const { p, light } of lamps.slice(0, POINTS_MOST)) l.pts.push(p.x, p.y, p.z, light.color.r * light.intensity, light.color.g * light.intensity, light.color.b * light.intensity, light.distance, light.decay);
  suns.sort((a, b) => b.i * (b.c.r + b.c.g + b.c.b) - a.i * (a.c.r + a.c.g + a.c.b));
  for (let k = 0; k < 2; k++) {
    const s = suns[k];
    if (!s) continue;
    l.dir.splice(k * 6, 6, s.d.x, s.d.y, s.d.z, s.c.r * s.i, s.c.g * s.i, s.c.b * s.i);
  }
  const space = raw ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
  const fog = scene.fog as THREE.Fog | null;
  if (fog && (fog as THREE.Fog).isFog) {
    fog.color.getRGB(out, space);
    l.fog = [out.r, out.g, out.b];
    l.fogNear = fog.near;
    l.fogFar = fog.far;
  }
  const bg = scene.background as THREE.Color | null;
  if (bg && (bg as THREE.Color).isColor) {
    bg.getRGB(out, space);
    l.back = [out.r, out.g, out.b];
  } else if (fog && (fog as THREE.Fog).isFog) l.back = [...l.fog];
  return l;
}

/** the blocks of a set, read: the middle and size, the colour (linear), the layers of the top, the sides and the bottom, the kind, the flags */
export type Gathered = {
  cap: number;
  count: number;
  full: boolean;
  x: Float32Array;
  y: Float32Array;
  z: Float32Array;
  s: Float32Array;
  /** how long the block is along each axis, as a share of its size (a board is thin along one) */
  sx: Float32Array;
  sy: Float32Array;
  sz: Float32Array;
  r: Float32Array;
  g: Float32Array;
  b: Float32Array;
  top: Uint16Array;
  side: Uint16Array;
  bottom: Uint16Array;
  kind: Uint8Array;
  flags: Uint8Array;
  hero: Uint8Array;
};

export function createGathered(cap: number): Gathered {
  return {
    cap,
    count: 0,
    full: false,
    x: new Float32Array(cap),
    y: new Float32Array(cap),
    z: new Float32Array(cap),
    s: new Float32Array(cap),
    sx: new Float32Array(cap),
    sy: new Float32Array(cap),
    sz: new Float32Array(cap),
    r: new Float32Array(cap),
    g: new Float32Array(cap),
    b: new Float32Array(cap),
    top: new Uint16Array(cap),
    side: new Uint16Array(cap),
    bottom: new Uint16Array(cap),
    kind: new Uint8Array(cap),
    flags: new Uint8Array(cap),
    hero: new Uint8Array(cap),
  };
}

/* ---------- the rectangles of a shape, found once ---------- */

/**
 * a shape read: its rectangles along its own axes (middle, half of each side, the way out, the group, how thick the shape is behind it: 14 numbers each) and its other triangles (three
 * corners and their mean texture point, 12 numbers)
 */
type Parsed = { version: number; quads: Float32Array; nQuads: number; tris: Float32Array; nTris: number };
const QUAD = 14;
/** a shape of at most this many rectangles is measured against all its rectangles for how thick it is behind each (a board, a sign, a box of a batch); a larger one through the planes less than a block behind */
const THICK_MOST = 96;
/** a rectangle of a large shape is matched against at most this many others behind it */
const THICK_LOOK = 256;

/** how thick a small shape is behind each of its rectangles: the nearest rectangle facing the other way on the same axis, over it, behind it (a thin board gives thin cubes, not blocks) */
function thicknessOf(q: number[]): void {
  const n = q.length / QUAD;
  // the rectangles by the way they face and the plane they lie on (to a sixteenth of a block): only those less than a block behind are looked at
  const planes = new Map<number, number[]>();
  const keyOf = (axis: number, out: number, at: number) => (axis * 2 + (out > 0 ? 1 : 0)) * 1e6 + at;
  const cut = (v: number) => Math.round(v * 16);
  if (n > THICK_MOST) {
    for (let j = 0; j < n; j++) {
      const b = j * QUAD;
      const axis = q[b + 9] !== 0 ? 0 : q[b + 10] !== 0 ? 1 : 2;
      const k = keyOf(axis, q[b + 9 + axis], cut(q[b + axis]));
      const list = planes.get(k);
      if (list) list.push(j);
      else planes.set(k, [j]);
    }
  }
  const all = Array.from({ length: n }, (_, j) => j);
  for (let i = 0; i < n; i++) {
    const a = i * QUAD;
    const axis = q[a + 9] !== 0 ? 0 : q[a + 10] !== 0 ? 1 : 2;
    const out = q[a + 9 + axis];
    let best = Infinity;
    let near: number[] = all;
    if (n > THICK_MOST) {
      near = [];
      const at = cut(q[a + axis]);
      // from the plane itself on: a back nearer than a sixteenth (a picture 0.04 thick) falls on the same sixteenth as the face
      for (let s = 0; s <= 16; s++) {
        const list = planes.get(keyOf(axis, -out, at - s * out));
        if (list) for (const j of list) if (near.length < THICK_LOOK) near.push(j);
      }
    }
    for (const j of near) {
      const b = j * QUAD;
      if (q[b + 9 + axis] !== -out) continue;
      const depth = (q[a + axis] - q[b + axis]) * out;
      if (depth <= FLAT || depth >= best) continue;
      // the two rectangles overlap on the other two axes
      let over = true;
      for (let k = 0; k < 3 && over; k++) {
        if (k === axis) continue;
        const ha = Math.abs(q[a + 3 + k]) + Math.abs(q[a + 6 + k]);
        const hb = Math.abs(q[b + 3 + k]) + Math.abs(q[b + 6 + k]);
        if (Math.abs(q[a + k] - q[b + k]) >= ha + hb - FLAT) over = false;
      }
      if (over) best = depth;
    }
    q[a + 13] = best;
  }
}
/** a triangle: its three corners, its group, the texture points of its three corners */
const TRI = 16;
const parsedOf = new WeakMap<THREE.BufferGeometry, Parsed>();
const FLAT = 1e-4;

function groupAt(geometry: THREE.BufferGeometry, first: number): number {
  for (const g of geometry.groups) if (first >= g.start && first < g.start + g.count) return g.materialIndex ?? 0;
  return 0;
}

/** the rectangles and triangles of a shape (kept for the shape while its corners are the same) */
function parse(geometry: THREE.BufferGeometry): Parsed | null {
  const pos = geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
  if (!pos) return null;
  const was = parsedOf.get(geometry);
  if (was && was.version === pos.version) return was;
  const index = geometry.getIndex();
  const n = index ? index.count : pos.count;
  const at = (k: number): number => (index ? index.getX(k) : k);
  const uv = geometry.getAttribute("uv") as THREE.BufferAttribute | undefined;
  const quads: number[] = [];
  const tris: number[] = [];
  const P = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const ids = [0, 0, 0, 0];
  let t = 0;
  while (t + 2 < n) {
    let paired = false;
    if (t + 5 < n) {
      // two triangles of four corners that lie on a plane along the axes, each corner a corner of their rectangle: a face of a box
      let count = 0;
      for (let k = 0; k < 6 && count <= 4; k++) {
        const v = at(t + k);
        let seen = false;
        for (let m = 0; m < count; m++) if (ids[m] === v) seen = true;
        if (!seen) {
          if (count < 4) ids[count] = v;
          count++;
        }
      }
      if (count === 4) {
        let lo0 = Infinity;
        let lo1 = Infinity;
        let lo2 = Infinity;
        let hi0 = -Infinity;
        let hi1 = -Infinity;
        let hi2 = -Infinity;
        for (let m = 0; m < 4; m++) {
          P[m * 3] = pos.getX(ids[m]);
          P[m * 3 + 1] = pos.getY(ids[m]);
          P[m * 3 + 2] = pos.getZ(ids[m]);
          lo0 = Math.min(lo0, P[m * 3]);
          hi0 = Math.max(hi0, P[m * 3]);
          lo1 = Math.min(lo1, P[m * 3 + 1]);
          hi1 = Math.max(hi1, P[m * 3 + 1]);
          lo2 = Math.min(lo2, P[m * 3 + 2]);
          hi2 = Math.max(hi2, P[m * 3 + 2]);
        }
        const e = [hi0 - lo0, hi1 - lo1, hi2 - lo2];
        const flat = e[0] < FLAT ? 0 : e[1] < FLAT ? 1 : e[2] < FLAT ? 2 : -1;
        if (flat >= 0 && e[(flat + 1) % 3] >= FLAT && e[(flat + 2) % 3] >= FLAT) {
          let corners = true;
          for (let m = 0; m < 4 && corners; m++) {
            for (let a = 0; a < 3; a++) {
              if (a === flat) continue;
              const c = P[m * 3 + a];
              const lo = a === 0 ? lo0 : a === 1 ? lo1 : lo2;
              const hi = a === 0 ? hi0 : a === 1 ? hi1 : hi2;
              if (Math.abs(c - lo) > FLAT && Math.abs(c - hi) > FLAT) corners = false;
            }
          }
          if (corners) {
            // the way out: the side the first triangle's corners turn to
            const a0 = at(t);
            const a1 = at(t + 1);
            const a2 = at(t + 2);
            const ux = pos.getX(a1) - pos.getX(a0);
            const uy = pos.getY(a1) - pos.getY(a0);
            const uz = pos.getZ(a1) - pos.getZ(a0);
            const wx = pos.getX(a2) - pos.getX(a0);
            const wy = pos.getY(a2) - pos.getY(a0);
            const wz = pos.getZ(a2) - pos.getZ(a0);
            const nx = uy * wz - uz * wy;
            const ny = uz * wx - ux * wz;
            const nz = ux * wy - uy * wx;
            const nOut = [nx, ny, nz][flat] >= 0 ? 1 : -1;
            const u = (flat + 1) % 3;
            const w = (flat + 2) % 3;
            const mid = [(lo0 + hi0) / 2, (lo1 + hi1) / 2, (lo2 + hi2) / 2];
            const hu = [0, 0, 0];
            const hw = [0, 0, 0];
            const no = [0, 0, 0];
            hu[u] = e[u] / 2;
            hw[w] = e[w] / 2;
            no[flat] = nOut;
            quads.push(mid[0], mid[1], mid[2], hu[0], hu[1], hu[2], hw[0], hw[1], hw[2], no[0], no[1], no[2], groupAt(geometry, t), Infinity);
            paired = true;
            t += 6;
          }
        }
      }
    }
    if (paired) continue;
    const a0 = at(t);
    const a1 = at(t + 1);
    const a2 = at(t + 2);
    tris.push(pos.getX(a0), pos.getY(a0), pos.getZ(a0), pos.getX(a1), pos.getY(a1), pos.getZ(a1), pos.getX(a2), pos.getY(a2), pos.getZ(a2), groupAt(geometry, t));
    if (uv) tris.push(uv.getX(a0), uv.getY(a0), uv.getX(a1), uv.getY(a1), uv.getX(a2), uv.getY(a2));
    else tris.push(0.5, 0.5, 0.5, 0.5, 0.5, 0.5);
    t += 3;
  }
  thicknessOf(quads);
  const p: Parsed = { version: pos.version, quads: Float32Array.from(quads), nQuads: quads.length / QUAD, tris: Float32Array.from(tris), nTris: tris.length / TRI };
  parsedOf.set(geometry, p);
  return p;
}

/* ---------- the reading of a scene, a little at a time ---------- */

/** what one reading asks: the camera it is seen with, the radius, the hero's body, what is left out, the layers to put textures in, the most milliseconds a step may take */
export type GatherAsk = { scene: THREE.Scene; camera: THREE.Camera; reach: number; hero: HeroBody | null; hide: readonly THREE.Object3D[]; layers: Layers; into: Gathered; budget: number };

/** the far things of a scene that stay drawn behind the blocks (the sky, the sun and the moon, the clouds, the far hills): they are not made into blocks */
export function isFar(o: THREE.Object3D, camera: THREE.Vector3, reach: number): boolean {
  const mesh = o as THREE.Mesh;
  const m = mesh.material as THREE.Material | THREE.Material[] | undefined;
  const first = Array.isArray(m) ? m[0] : m;
  if (!first) return false;
  if (first.side === THREE.BackSide) return true;
  if ((first as THREE.MeshBasicMaterial).fog === false && !(first as THREE.ShaderMaterial).isShaderMaterial && !first.transparent) return true;
  const g = mesh.geometry;
  if (!g) return false;
  if (!g.boundingSphere) g.computeBoundingSphere();
  const bs = g.boundingSphere;
  if (!bs) return false;
  v1.copy(bs.center).applyMatrix4(mesh.matrixWorld);
  return v1.distanceTo(camera) > reach * FAR_CENTRE;
}
/** a thing whose middle is this many radii away is far, whatever its size (the range of hills, which is wide) */
const FAR_CENTRE = 1.6;

/** a cube is this much larger than the cell of its face when it is this far, in blocks: the far place is read in larger blocks */
const LOD = [
  [22, 1],
  [40, 2],
  [Infinity, 4],
] as const;
/** a face this narrow is of a small thing: its cubes are its own width, at least this, at most a block */
const SMALL_LEAST = 0.125;
/** a cube of a triangle that is not of a box is about this size */
const TRI_CELL = 0.25;
/** the cells are told apart to an eighth of a block */
const GRAIN = 8;

type Reading = {
  ask: GatherAsk;
  objects: { o: THREE.Mesh; p: Parsed | null; skinned: boolean }[];
  next: number;
  /** the instance of the object read now, and its rectangle or triangle */
  inst: number;
  item: number;
  cells: Map<number, number>;
  /** the height of the top face each block shows (the highest of those that fell in its cell) */
  tops: Map<number, number>;
  frustum: THREE.Frustum;
  eye: THREE.Vector3;
  done: boolean;
};

export type Gathering = { step(): boolean; done(): boolean; far: THREE.Object3D[] };

const M = new THREE.Matrix4();
const IM = new THREE.Matrix4();
const NM = new THREE.Matrix3();
const C = new THREE.Vector3();
const U = new THREE.Vector3();
const W = new THREE.Vector3();
const N = new THREE.Vector3();
const Q = new THREE.Vector3();
const S = new THREE.Sphere();
const COL = new THREE.Color();
const PROJ = new THREE.Matrix4();

/**
 * begins the reading of a scene: what is to be read is listed now (what the camera sees within the radius, the far things apart), and each `step` reads on for at most `budget` ms; true
 * when the reading is whole
 */
export function gather(ask: GatherAsk): Gathering {
  const { scene, camera, reach } = ask;
  scene.updateMatrixWorld();
  camera.updateMatrixWorld();
  const eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld);
  PROJ.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(PROJ);
  const into = ask.into;
  into.count = 0;
  into.full = false;
  const hidden = new Set<THREE.Object3D>(ask.hide);
  const objects: Reading["objects"] = [];
  const far: THREE.Object3D[] = [];
  const visit = (o: THREE.Object3D) => {
    if (!o.visible || hidden.has(o)) return;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      const m = mesh.material as THREE.Material | THREE.Material[];
      const first = Array.isArray(m) ? m[0] : m;
      if (isFar(o, eye, reach)) far.push(o);
      else if (first && !(first as THREE.ShaderMaterial).isShaderMaterial && first.visible !== false && !(first.transparent && first.opacity < 0.5) && !(first.blending === THREE.AdditiveBlending)) {
        // the bounds: a thing the camera does not see within the radius is not read
        const g = mesh.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        const inst = mesh as THREE.InstancedMesh;
        let seen = true;
        if (g.boundingSphere && !inst.isInstancedMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh) {
          S.copy(g.boundingSphere).applyMatrix4(mesh.matrixWorld);
          seen = frustum.intersectsSphere(S) && S.center.distanceTo(eye) - S.radius <= reach;
        }
        if (seen) objects.push({ o: mesh, p: null, skinned: (mesh as THREE.SkinnedMesh).isSkinnedMesh === true });
      }
    } else if ((o as THREE.Points).isPoints) {
      const pm = (o as THREE.Points).material as THREE.Material;
      if ((pm as THREE.PointsMaterial).fog === false) far.push(o);
    }
    for (const c of o.children) visit(c);
  };
  visit(scene);
  // the nearest things first: a set that is full has the near place whole
  objects.sort((a, b) => distOf(a.o, eye) - distOf(b.o, eye));
  const r: Reading = { ask, objects, next: 0, inst: 0, item: 0, cells: new Map(), tops: new Map(), frustum, eye, done: objects.length === 0 };
  return {
    far,
    done: () => r.done,
    step: () => {
      if (r.done) return true;
      const began = workNow();
      let tick = 0;
      while (r.next < r.objects.length) {
        const ob = r.objects[r.next];
        if (!readSome(r, ob)) {
          r.next++;
          r.inst = 0;
          r.item = 0;
        }
        if (into.full) {
          r.next = r.objects.length;
          break;
        }
        if ((++tick & 3) === 0 && workNow() - began > ask.budget) return false;
      }
      r.done = true;
      return true;
    },
  };
}

const distOf = (o: THREE.Object3D, eye: THREE.Vector3): number => {
  const g = (o as THREE.Mesh).geometry;
  if (!g?.boundingSphere) return 0;
  S.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
  return Math.max(0, S.center.distanceTo(eye) - S.radius);
};

/** the material of a group of a shape */
const materialOf = (o: THREE.Mesh, group: number): THREE.Material => {
  const m = o.material as THREE.Material | THREE.Material[];
  return Array.isArray(m) ? (m[group] ?? m[0]) : m;
};

/** reads a part of one object (some of its rectangles or triangles, for one instance); false when the object is read whole */
function readSome(r: Reading, ob: Reading["objects"][number]): boolean {
  const o = ob.o;
  if (!ob.p && !ob.skinned) ob.p = parse(o.geometry);
  const inst = o as THREE.InstancedMesh;
  const count = inst.isInstancedMesh ? inst.count : 1;
  if (r.inst >= count) return false;
  if (inst.isInstancedMesh) {
    inst.getMatrixAt(r.inst, IM);
    M.multiplyMatrices(o.matrixWorld, IM);
    // an instance made nothing (a part of the castle not yet grown in) is not read
    if (Math.abs(IM.determinant()) < 1e-9) {
      r.inst++;
      return true;
    }
    if (o.geometry.boundingSphere) {
      S.copy(o.geometry.boundingSphere).applyMatrix4(M);
      if (!r.frustum.intersectsSphere(S) || S.center.distanceTo(r.eye) - S.radius > r.ask.reach) {
        r.inst++;
        return true;
      }
    }
  } else M.copy(o.matrixWorld);
  NM.getNormalMatrix(M);
  const tint = tintOf(o, r.inst);
  if (ob.skinned) {
    readSkinned(r, o as THREE.SkinnedMesh, tint);
    r.inst = count;
    return false;
  }
  const p = ob.p;
  if (!p) {
    r.inst = count;
    return false;
  }
  // a whole instance at a time when it is small (a block of a batch); a large shape a hundred rectangles at a time
  const most = 96;
  let did = 0;
  while (r.item < p.nQuads + p.nTris && did < most) {
    if (r.item < p.nQuads) readQuad(r, o, p, r.item, tint);
    else readTri(r, o, p, r.item - p.nQuads, tint);
    r.item++;
    did++;
    if (r.ask.into.full) return false;
  }
  if (r.item >= p.nQuads + p.nTris) {
    r.item = 0;
    r.inst++;
  }
  return r.inst < count || r.item > 0;
}

/** the colour a thing gives its blocks: its material's own colour times its instance's (linear) */
function tintOf(o: THREE.Mesh, i: number): [number, number, number] {
  const inst = o as THREE.InstancedMesh;
  if (inst.isInstancedMesh && inst.instanceColor) {
    inst.getColorAt(i, COL);
    return [COL.r, COL.g, COL.b];
  }
  return [1, 1, 1];
}

/** where the hero is: a block whose middle is in its body is the hero's */
const inHero = (h: HeroBody | null, x: number, y: number, z: number): boolean => h !== null && y >= h.y0 && y <= h.y1 && Math.hypot(x - h.x, z - h.z) <= h.r;

/** one cell of a face put in (or, when its place has a block already, its face given to that block); false when the set is full */
function put(r: Reading, x: number, y: number, z: number, s: number, face: "top" | "side" | "bottom", material: THREE.Material, tint: readonly [number, number, number], vertexTint: readonly [number, number, number] | null, dims: readonly number[] = CUBE_DIMS): void {
  const g = r.ask.into;
  if (Math.hypot(x - r.eye.x, y - r.eye.y, z - r.eye.z) > r.ask.reach) return;
  S.center.set(x, y, z);
  S.radius = s;
  if (!r.frustum.intersectsSphere(S)) return;
  const key = ((Math.round(x * GRAIN) + 4096) * 8192 + (Math.round(y * GRAIN) + 4096)) * 8192 + (Math.round(z * GRAIN) + 4096) + Math.round(s * GRAIN) * 2 ** 39;
  const layers = r.ask.layers;
  const mat = material as THREE.MeshLambertMaterial;
  // a cut-out picture (a flower, a sign's letters) keeps its clear pixels: its blocks are cut out as it is
  const layer = layerOf(layers, mat.map, mat.alphaTest > 0 || mat.transparent);
  const known = r.cells.get(key);
  if (known !== undefined) {
    if (face === "top") {
      // two tops in one cell (a carpet laid on the floor): the higher is the one seen, with its colour
      const was = r.tops.get(known) ?? -Infinity;
      if (y < was) return;
      r.tops.set(known, y);
      g.top[known] = layer;
      if (y > was + 1e-4 && was > -Infinity) {
        const mc = mat.color ?? COL.setRGB(1, 1, 1);
        const vt = vertexTint ?? ONE;
        g.r[known] = mc.r * tint[0] * vt[0];
        g.g[known] = mc.g * tint[1] * vt[1];
        g.b[known] = mc.b * tint[2] * vt[2];
      }
    } else if (face === "bottom") g.bottom[known] = layer;
    else g.side[known] = layer;
    return;
  }
  if (g.count >= g.cap) {
    g.full = true;
    return;
  }
  const i = g.count++;
  r.cells.set(key, i);
  g.x[i] = x;
  g.y[i] = y;
  g.z[i] = z;
  g.s[i] = s;
  g.sx[i] = dims[0];
  g.sy[i] = dims[1];
  g.sz[i] = dims[2];
  const mc = mat.color ?? COL.setRGB(1, 1, 1);
  const vt = vertexTint ?? ONE;
  g.r[i] = mc.r * tint[0] * vt[0];
  g.g[i] = mc.g * tint[1] * vt[1];
  g.b[i] = mc.b * tint[2] * vt[2];
  g.top[i] = layer;
  if (face === "top") r.tops.set(i, y);
  g.side[i] = layer;
  g.bottom[i] = layer;
  const unlit = (mat as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial === true;
  const hero = inHero(r.ask.hero, x, y, z);
  g.flags[i] = (layers.srgb[layer] ? FLAG_SRGB : 0) | (unlit ? FLAG_UNLIT : 0) | (hero ? FLAG_HERO : 0);
  g.hero[i] = hero ? 1 : 0;
  // what it is, by the mean colour of its face and whether it gives light
  const lr = layers.mean[layer * 3] * g.r[i];
  const lg = layers.mean[layer * 3 + 1] * g.g[i];
  const lb = layers.mean[layer * 3 + 2] * g.b[i];
  const emissive = (mat as THREE.MeshLambertMaterial).emissive;
  const glows = emissive !== undefined && (mat as THREE.MeshLambertMaterial).emissiveIntensity > 0 && emissive.r + emissive.g + emissive.b > 0;
  g.kind[i] = kindOf(lr, lg, lb, glows || unlit);
}
const ONE = [1, 1, 1] as const;

/** a leaf (green or the pink of blossom, light: it goes first and flutters), a stone (grey, heavy), a light (it glows), or a block */
export function kindOf(r: number, g: number, b: number, glows: boolean): number {
  if (glows) return KIND_LIGHT;
  const hi = Math.max(r, g, b);
  const lo = Math.min(r, g, b);
  if (g > r * 1.15 && g > b * 1.15 && g > 0.02) return KIND_LEAF;
  if (r > g * 1.25 && b > g * 1.05 && r > 0.25) return KIND_LEAF;
  if (hi - lo < 0.06 * Math.max(hi, 0.2) + 0.015) return KIND_STONE;
  return KIND_BLOCK;
}

/** a rectangle of a shape cut into cubes behind it, of the size of a block (or of the small thing), larger when it is far */
function readQuad(r: Reading, o: THREE.Mesh, p: Parsed, q: number, tint: readonly [number, number, number]): void {
  const k = q * QUAD;
  const d = p.quads;
  C.set(d[k], d[k + 1], d[k + 2]).applyMatrix4(M);
  // the sides of the rectangle are carried by the matrix itself (a normal matrix would not keep their length)
  side(d[k + 3], d[k + 4], d[k + 5], U);
  side(d[k + 6], d[k + 7], d[k + 8], W);
  N.set(d[k + 9], d[k + 10], d[k + 11]).applyMatrix3(NM).normalize();
  const lu = U.length() * 2;
  const lw = W.length() * 2;
  if (lu < 1e-4 || lw < 1e-4) return;
  // the nearest point of the rectangle to the eye: how far it is, for the size of its blocks
  Q.copy(r.eye).sub(C);
  const pu = Q.dot(U) / (lu / 2) / (lu / 2);
  const pw = Q.dot(W) / (lw / 2) / (lw / 2);
  const cu = Math.max(-1, Math.min(1, pu));
  const cw = Math.max(-1, Math.min(1, pw));
  const nearX = C.x + U.x * cu + W.x * cw;
  const nearY = C.y + U.y * cu + W.y * cw;
  const nearZ = C.z + U.z * cu + W.z * cw;
  const far = Math.hypot(nearX - r.eye.x, nearY - r.eye.y, nearZ - r.eye.z);
  if (far > r.ask.reach) return;
  let lod = 1;
  for (const [until, l] of LOD) {
    if (far <= until) {
      lod = l;
      break;
    }
  }
  const narrow = Math.min(lu, lw);
  // a thin shape (a board, a sign, a plate) is cut only along its long sides: its blocks keep its thickness and do not stick out behind it. a lone face of a small shape (a sign's
  // picture, a tile of the ground) is a thin plate; a lone face of a large shape of whole blocks (its hidden faces left out) is a block
  side(d[k + 9], d[k + 10], d[k + 11], Q);
  const open = !Number.isFinite(d[k + 13]);
  const thick = open ? (p.nQuads <= THICK_MOST ? PLATE : Infinity) : d[k + 13] * Q.length();
  // the narrow edge of a thin board (its rim, as thin as the board): the blocks of the board's faces already fill it, as thick as the board; cut into cubes of its own it is a noisy frame
  if (narrow < EDGE_MOST && Number.isFinite(thick) && thick > narrow * 2.5) return;
  // a small face (a board, a sign's picture, the face of one block) is one block with its whole picture, as the real face has it; a large one is cut into blocks
  const whole = Math.max(lu, lw) <= WHOLE_MOST * lod;
  const base = narrow >= 0.9 ? 1 : Math.max(SMALL_LEAST, narrow);
  const cell = base * lod;
  const nu = whole ? 1 : Math.max(1, Math.round(lu / cell));
  const nw = whole ? 1 : Math.max(1, Math.round(lw / cell));
  const su = lu / nu;
  const sw = lw / nw;
  const size = whole ? Math.min(su, sw) : Math.min(su, sw, cell);
  const depth = Math.min(size, thick);
  const axis = axisOf(N);
  // only the cells within the radius of the eye are walked (the plain under the world is wide)
  const reachU = r.ask.reach / su;
  const reachW = r.ask.reach / sw;
  const iu0 = Math.max(0, Math.floor(((pu + 1) / 2) * nu - reachU));
  const iu1 = Math.min(nu - 1, Math.ceil(((pu + 1) / 2) * nu + reachU));
  const iw0 = Math.max(0, Math.floor(((pw + 1) / 2) * nw - reachW));
  const iw1 = Math.min(nw - 1, Math.ceil(((pw + 1) / 2) * nw + reachW));
  const face = N.y > 0.7 ? "top" : N.y < -0.7 ? "bottom" : "side";
  const material = materialOf(o, d[k + 12]);
  const ux = U.x / (lu / 2);
  const uy = U.y / (lu / 2);
  const uz = U.z / (lu / 2);
  const wx = W.x / (lw / 2);
  const wy = W.y / (lw / 2);
  const wz = W.z / (lw / 2);
  // the block of a cell: as long as the cell along the face, as deep as the shape behind it, along the axes of the world it lies on
  const big = Math.max(su, sw, depth);
  DIMS[0] = DIMS[1] = DIMS[2] = 1;
  DIMS[axisOf(U)] = su / big;
  DIMS[axisOf(W)] = sw / big;
  DIMS[axis] = depth / big;
  for (let iu = iu0; iu <= iu1; iu++) {
    const au = -lu / 2 + (iu + 0.5) * su;
    for (let iw = iw0; iw <= iw1; iw++) {
      const aw = -lw / 2 + (iw + 0.5) * sw;
      put(r, C.x + ux * au + wx * aw - N.x * depth * 0.5, C.y + uy * au + wy * aw - N.y * depth * 0.5, C.z + uz * au + wz * aw - N.z * depth * 0.5, big, face, material, tint, null, DIMS);
      if (r.ask.into.full) return;
    }
  }
}
/** the axis of the world a direction mostly lies along */
const axisOf = (v: THREE.Vector3): number => (Math.abs(v.x) >= Math.abs(v.y) && Math.abs(v.x) >= Math.abs(v.z) ? 0 : Math.abs(v.y) >= Math.abs(v.z) ? 1 : 2);
/** the share of its size a block of the cell read now has along each axis */
const DIMS = [1, 1, 1];
const CUBE_DIMS = [1, 1, 1] as const;
/** a lone face of a small shape is a plate this thick */
const PLATE = 0.08;
/** a face no longer than this (world units, at the nearest) is one block; an edge narrower than this and much narrower than the shape behind it is left to the faces beside it */
const WHOLE_MOST = 1.6;
const EDGE_MOST = 0.3;
/** a side of a shape as it lies in the world (its matrix turns and scales it, and does not move it) */
const side = (x: number, y: number, z: number, into: THREE.Vector3): void => {
  const e = M.elements;
  into.set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z);
};

const T0 = new THREE.Vector3();
const T1 = new THREE.Vector3();
const T2 = new THREE.Vector3();

/** a triangle of a shape that is not of boxes: small cubes over it, of its colour (its texture's colour where it is) */
function readTri(r: Reading, o: THREE.Mesh, p: Parsed, t: number, tint: readonly [number, number, number]): void {
  const k = t * TRI;
  const d = p.tris;
  T0.set(d[k], d[k + 1], d[k + 2]).applyMatrix4(M);
  T1.set(d[k + 3], d[k + 4], d[k + 5]).applyMatrix4(M);
  T2.set(d[k + 6], d[k + 7], d[k + 8]).applyMatrix4(M);
  for (let m = 0; m < 6; m++) UVT[m] = d[k + 10 + m];
  triCubes(r, o, T0, T1, T2, d[k + 9], tint);
}
/** the texture points of the three corners of the triangle read now */
const UVT = [0, 0, 0, 0, 0, 0];

function triCubes(r: Reading, o: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, group: number, tint: readonly [number, number, number]): void {
  const ab = a.distanceTo(b);
  const bc = b.distanceTo(c);
  const ca = c.distanceTo(a);
  const longest = Math.max(ab, bc, ca);
  if (longest < 1e-4) return;
  const cell = Math.min(TRI_CELL, Math.max(SMALL_LEAST, longest / 2));
  const steps = Math.min(8, Math.max(1, Math.ceil(longest / cell)));
  N.copy(b).sub(a).cross(W.copy(c).sub(a)).normalize();
  const face = N.y > 0.7 ? "top" : N.y < -0.7 ? "bottom" : "side";
  const material = materialOf(o, group);
  const cut = material.alphaTest > 0 || material.transparent;
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps - i; j++) {
      const wa = (i + 1 / 3) / (steps + 1);
      const wb = (j + 1 / 3) / (steps + 1);
      const wc = 1 - wa - wb;
      if (wc < 0) continue;
      // the colour of the texture where this cube is; none where a cut-out picture is clear
      const colour = textureColour(material, UVT[0] * wa + UVT[2] * wb + UVT[4] * wc, UVT[1] * wa + UVT[3] * wb + UVT[5] * wc, cut);
      if (!colour) continue;
      const x = a.x * wa + b.x * wb + c.x * wc - N.x * cell * 0.5;
      const y = a.y * wa + b.y * wb + c.y * wc - N.y * cell * 0.5;
      const z = a.z * wa + b.z * wb + c.z * wc - N.z * cell * 0.5;
      // the triangle's cubes have no texture of their own: the plain layer, in the colour of the texture where they are
      put(r, Math.round(x / cell) * cell, Math.round(y / cell) * cell, Math.round(z / cell) * cell, cell, face, PLAIN_OF(material), tint, colour);
      if (r.ask.into.full) return;
    }
  }
}

/** a material with no texture, of the colour of the one given (cubes of a model take their colour from the texture point they are at) */
const plainCache = new WeakMap<THREE.Material, THREE.MeshLambertMaterial | THREE.MeshBasicMaterial>();
function PLAIN_OF(m: THREE.Material): THREE.Material {
  let p = plainCache.get(m);
  if (p) return p;
  const basic = (m as THREE.MeshBasicMaterial).isMeshBasicMaterial === true;
  p = basic ? new THREE.MeshBasicMaterial() : new THREE.MeshLambertMaterial();
  const c = (m as THREE.MeshLambertMaterial).color;
  if (c) p.color.copy(c);
  const e = (m as THREE.MeshLambertMaterial).emissive;
  if (e && !basic) {
    (p as THREE.MeshLambertMaterial).emissive.copy(e);
    (p as THREE.MeshLambertMaterial).emissiveIntensity = (m as THREE.MeshLambertMaterial).emissiveIntensity;
  }
  plainCache.set(m, p);
  return p;
}

/** the colour of a material's texture at a point of it (linear), white when it has none that can be read */
function textureColour(m: THREE.Material, u0: number, v0: number, cut: boolean): [number, number, number] | null {
  const tex = (m as THREE.MeshLambertMaterial).map;
  const img = tex?.image as { data?: ArrayLike<number>; width?: number; height?: number } | undefined;
  if (!tex || !img?.data || !img.width || !img.height) return [1, 1, 1];
  const u = u0 * tex.repeat.x + tex.offset.x;
  const v = v0 * tex.repeat.y + tex.offset.y;
  const x = Math.min(img.width - 1, Math.max(0, Math.floor((((u % 1) + 1) % 1) * img.width)));
  const y = Math.min(img.height - 1, Math.max(0, Math.floor((((v % 1) + 1) % 1) * img.height)));
  const i = (y * img.width + x) * 4;
  if (cut && img.data[i + 3] < 128) return null;
  const srgb = tex.colorSpace === THREE.SRGBColorSpace;
  return [decode(img.data[i] / 255, srgb), decode(img.data[i + 1] / 255, srgb), decode(img.data[i + 2] / 255, srgb)];
}

const SV = new THREE.Vector3();
/** a mesh bent by joints is read as it stands now (its corners moved by its bones), a triangle at a time */
function readSkinned(r: Reading, o: THREE.SkinnedMesh, tint: readonly [number, number, number]): void {
  const g = o.geometry;
  const pos = g.getAttribute("position");
  if (!pos) return;
  const index = g.getIndex();
  const n = index ? index.count : pos.count;
  const at = (k: number): number => (index ? index.getX(k) : k);
  const uv = g.getAttribute("uv");
  const stride = Math.max(1, Math.floor(n / 3 / 1500)) * 3;
  for (let t = 0; t + 2 < n; t += stride) {
    const i0 = at(t);
    const i1 = at(t + 1);
    const i2 = at(t + 2);
    o.getVertexPosition(i0, SV);
    T0.copy(SV).applyMatrix4(o.matrixWorld);
    o.getVertexPosition(i1, SV);
    T1.copy(SV).applyMatrix4(o.matrixWorld);
    o.getVertexPosition(i2, SV);
    T2.copy(SV).applyMatrix4(o.matrixWorld);
    const corners = [i0, i1, i2];
    for (let m = 0; m < 3; m++) {
      UVT[m * 2] = uv ? uv.getX(corners[m]) : 0.5;
      UVT[m * 2 + 1] = uv ? uv.getY(corners[m]) : 0.5;
    }
    triCubes(r, o, T0, T1, T2, groupAt(g, t), tint);
    if (r.ask.into.full) return;
  }
}
