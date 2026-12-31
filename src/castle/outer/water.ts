import * as THREE from "three";
import { fringeGeometry, fringeMaterial } from "@/look/fringe";
import { NO_SHADE } from "@/look/light";
import { lookMode } from "@/look/mode";
import { bedStuff, fountainStuff, riverStuff, streamStuff, type RiverStuff } from "@/look/water";
import { SEA } from "@/world/far";
import type { Rect, Tick } from "@/world/guest";
import { makeRng } from "@/world/rng";
import { WATER_FRAMES, WATER_TILE, waterFrame, waterFrameAt } from "@/world/water";
import * as P from "./palette";
import { WATER_DEPTH, WATER_DROP } from "./place";

/**
 * the water of the world outside, one look for all of it (the river of the site, the moat of the castle, the fountain): whole blocks of water as a game of blocks has them. the water lies in
 * a channel cut one block into the ground, its top a little under the ground (fourteen sixteenths of a block), blue and seen through to the bed; it is painted in points, sixteen to a block,
 * never smoothed when near, and it shimmers: a few pictures of the same waves follow one another slowly. the pictures are painted here once; which of them is shown is counted from the time
 * of the world's loop (a guest's `Tick`), so the water has no clock of its own, and it stands at its first picture when less motion is asked.
 *
 * a channel is three drawings: the bed with its banks, the water, and a cover of the ground's height that only the depth of the picture knows of. the world lays its plain a little under
 * the ground everywhere (src/world/view.ts) and no guest can cut it; so the bed and the water are drawn first, and then the cover, which is not seen, takes the place of the ground over the
 * channel in the depth of the picture: the plain, drawn after it, is not drawn there. the water is laid over the bed as glass is, but in the turn of the solid things, before the cover.
 */

// the pictures of the water and their shimmer are the world's own (src/world/water.ts): the river, the moat, the fountains of the castle and the fountain of the village's square are one water
export { WATER_FRAMES, WATER_RATE, WATER_TILE, waterFrame, waterFrameAt, waterShade } from "@/world/water";
const BYTES = 4;
const BYTE = 255;
/** the bed: how many of its points are a speck of darker sand, and how many a little stone; the banks are this much of the bed's light */
const BED_SPECKS = 0.2;
const BED_STONES = 0.05;
const BED_SEED = 31;
/** the order in which the channel is drawn before everything else of the scene: the bed, the water, the cover */
const ORDER = { bed: -30, water: -20, fringe: -15, cover: -10 } as const;
/** a block of water that stands above the ground (the fountain) is glass: this much of it is seen */
const BLOCK_OPACITY = 0.8;
const BLOCK_REPEAT = 2;

const channelsOf = (hex: number): readonly [number, number, number] => [(hex >> 16) & BYTE, (hex >> 8) & BYTE, hex & BYTE];

/** the sand of the bed, with its specks and its little stones */
function bedPixels(): Uint8Array {
  const rng = makeRng(BED_SEED);
  const out = new Uint8Array(WATER_TILE * WATER_TILE * BYTES);
  for (let n = 0; n < WATER_TILE * WATER_TILE; n++) {
    const roll = rng();
    const [r, g, b] = channelsOf(roll < BED_STONES ? P.WATER_BED.stone : roll < BED_STONES + BED_SPECKS ? P.WATER_BED.speck : P.WATER_BED.base);
    out.set([r, g, b, BYTE], n * BYTES);
  }
  return out;
}

function pixelTexture(pixels: Uint8Array): THREE.DataTexture {
  const texture = new THREE.DataTexture(pixels, WATER_TILE, WATER_TILE, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/* ---------- the shape of a channel, as numbers ---------- */

/** a wall of a channel: a stretch of the edge of the water where the ground begins, from (x0, z0) to (x1, z1), and the way it looks (into the water) */
export type Bank = { x0: number; z0: number; x1: number; z1: number; facing: readonly [number, number] };

/** a stretch from a to b with the stretches of `cuts` taken out of it */
function without(a: number, b: number, cuts: readonly (readonly [number, number])[]): [number, number][] {
  let left: [number, number][] = [[a, b]];
  for (const [c0, c1] of cuts) left = left.flatMap(([p, q]): [number, number][] => (c1 <= p || c0 >= q ? [[p, q]] : [[p, Math.min(q, c0)], [Math.max(p, c1), q]]).filter(([s, e]) => e - s > 0) as [number, number][]);
  return left;
}

/**
 * the banks of a water made of rectangles that lie side by side and do not cover one another: every stretch of an edge of a rectangle that no other rectangle touches. where two
 * rectangles meet there is no wall, so the water of a bend is one water
 */
export function banksOf(rects: readonly Rect[]): Bank[] {
  const out: Bank[] = [];
  rects.forEach((r, i) => {
    const others = rects.filter((_, k) => k !== i);
    const alongX = (z: number, facing: 1 | -1) => {
      const cuts = others.filter((o) => (facing === 1 ? o.z1 === z : o.z0 === z)).map((o) => [o.x0, o.x1] as const);
      for (const [a, b] of without(r.x0, r.x1, cuts)) out.push({ x0: a, z0: z, x1: b, z1: z, facing: [0, facing] });
    };
    const alongZ = (x: number, facing: 1 | -1) => {
      const cuts = others.filter((o) => (facing === 1 ? o.x1 === x : o.x0 === x)).map((o) => [o.z0, o.z1] as const);
      for (const [a, b] of without(r.z0, r.z1, cuts)) out.push({ x0: x, z0: a, x1: x, z1: b, facing: [facing, 0] });
    };
    alongX(r.z0, 1);
    alongX(r.z1, -1);
    alongZ(r.x0, 1);
    alongZ(r.x1, -1);
  });
  return out;
}

/** how far behind a bank its ground is asked about, and the length of the pieces it is asked by */
const BEHIND = 0.5;
/** the pieces of a bank, a block long or less, whose ground is lawn */
function lawnOf(b: Bank, lawn: (x: number, z: number) => boolean): Bank[] {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x1 - b.x0, b.z1 - b.z0)));
  const at = (k: number): readonly [number, number] => [b.x0 + ((b.x1 - b.x0) * k) / n, b.z0 + ((b.z1 - b.z0) * k) / n];
  return Array.from({ length: n }, (_, k) => ({ from: at(k), to: at(k + 1), mid: at(k + 1 / 2) }))
    .filter(({ mid }) => lawn(mid[0] - b.facing[0] * BEHIND, mid[1] - b.facing[1] * BEHIND))
    .map(({ from, to }) => ({ x0: from[0], z0: from[1], x1: to[0], z1: to[1], facing: b.facing }));
}

type Corner = readonly [number, number, number];

/** flat four-cornered pieces gathered into one shape: each has its own points, the way it looks, its place on the picture of a block, and its light */
class Quads {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];

  /** the corners go round; the piece is turned to look the way of `normal` whichever way they were given */
  add(corners: readonly [Corner, Corner, Corner, Corner], normal: Corner, uvs: readonly (readonly [number, number])[], light = 1): void {
    const first = this.position.length / 3;
    corners.forEach((c, k) => {
      this.position.push(...c);
      this.normal.push(...normal);
      this.uv.push(...uvs[k]);
      this.color.push(light, light, light);
    });
    const [a, b, c] = corners;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const same = cross[0] * normal[0] + cross[1] * normal[1] + cross[2] * normal[2] > 0;
    this.index.push(...(same ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => first + k));
  }

  get triangles(): number {
    return this.index.length / 3;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    g.setIndex(this.index);
    return g;
  }
}

const UP: Corner = [0, 1, 0];

/** a level piece over a rectangle at a height; the picture of a block lies on each whole block of it */
function level(quads: Quads, r: Rect, y: number): void {
  const at = (x: number, z: number): readonly [number, number] => [x, -z];
  quads.add([[r.x0, y, r.z0], [r.x0, y, r.z1], [r.x1, y, r.z1], [r.x1, y, r.z0]], UP, [at(r.x0, r.z0), at(r.x0, r.z1), at(r.x1, r.z1), at(r.x1, r.z0)]);
}

/** how much darker than the bed a bank is: the earth of a cut */
const bankLight = (() => {
  const [bank, bed] = [channelsOf(P.WATER_BANK), channelsOf(P.WATER_BED.base)];
  return (bank[0] + bank[1] + bank[2]) / (bed[0] + bed[1] + bed[2]);
})();

/* ---------- the water as it is drawn ---------- */

/** the grass over the banks: it stands by pieces this long; its forms, each from how far and how many times wider its teeth are */
const FRINGE = { piece: 20, forms: [[0, 1], [36, 3], [80, 8]], hold: 0.05 } as const;

export type Channel = {
  /** the bed with its banks, the water and the cover, in the blocks of whoever asked: the ground is at height 0 */
  object: THREE.Group;
  /** the calls to the screen it asks for, and its triangles */
  draws: number;
  triangles: number;
  dispose(): void;
};

export type Water = {
  /** the water of these rectangles (they lie side by side and do not cover one another), in a channel cut a block into the ground; `lawn` tells whether grass grows on the ground at a point */
  channel(rects: readonly Rect[], lawn?: (x: number, z: number) => boolean): Channel;
  /** the material of a block of water that stands above the ground, in a basin */
  block: THREE.MeshLambertMaterial;
  /** the material of the streams that fall from the bowl of a fountain of the new look */
  stream: THREE.MeshLambertMaterial;
  /** the picture of the shimmer that is shown now */
  frame(): number;
  /** told each frame of the world's loop; true when the water was painted anew, so the frame is drawn */
  advance(tick: Tick): boolean;
  dispose(): void;
};

export function createWater(): Water {
  const frames = Array.from({ length: WATER_FRAMES }, (_, n) => waterFrame(n));
  const surface = pixelTexture(new Uint8Array(frames[0]));
  const standing = pixelTexture(new Uint8Array(frames[0]));
  standing.repeat.set(BLOCK_REPEAT, BLOCK_REPEAT);
  const bed = pixelTexture(bedPixels());
  // the water is laid over the bed as glass, but in the turn of the solid things: the cover that follows it must find it drawn
  const waterMaterial = new THREE.MeshLambertMaterial({ map: surface, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false });
  const fresh = lookMode() === "new";
  const bedMaterial = fresh ? bedStuff(SEA.west - SEA.beach) : new THREE.MeshLambertMaterial({ map: bed, vertexColors: true });
  const coverMaterial = new THREE.MeshBasicMaterial({ colorWrite: false });
  const block = new THREE.MeshLambertMaterial({ map: standing, transparent: true, opacity: BLOCK_OPACITY });
  const fringe = fringeMaterial();
  const owned: { dispose(): void }[] = [surface, standing, bed, waterMaterial, bedMaterial, coverMaterial, block, fringe];
  const looks: Pick<RiverStuff, "uniforms" | "dispose">[] = fresh ? [{ uniforms: fountainStuff(block), dispose: () => {} }] : [];
  const streams = fresh ? streamStuff() : null;
  if (streams) looks.push({ uniforms: streams.uniforms, dispose: () => streams.material.dispose() });
  let shown = 0;

  return {
    block,
    stream: streams?.material ?? block,
    frame: () => shown,
    channel(rects, lawn) {
      const [beds, waters, covers] = [new Quads(), new Quads(), new Quads()];
      for (const r of rects) {
        level(beds, r, -WATER_DEPTH);
        level(waters, r, -WATER_DROP);
        level(covers, r, 0);
      }
      for (const b of banksOf(rects)) {
        const along = (x: number, z: number): number => (b.facing[0] === 0 ? x : z);
        const corners: [Corner, Corner, Corner, Corner] = [[b.x0, -WATER_DEPTH, b.z0], [b.x1, -WATER_DEPTH, b.z1], [b.x1, 0, b.z1], [b.x0, 0, b.z0]];
        beds.add(corners, [b.facing[0], 0, b.facing[1]], [[along(b.x0, b.z0), 0], [along(b.x1, b.z1), 0], [along(b.x1, b.z1), WATER_DEPTH], [along(b.x0, b.z0), WATER_DEPTH]], bankLight);
      }
      const object = new THREE.Group();
      const made: THREE.BufferGeometry[] = [];
      const mesh = (quads: Quads, material: THREE.Material, order: number, name: string): void => {
        const geometry = quads.geometry();
        made.push(geometry);
        const m = new THREE.Mesh(geometry, material);
        m.name = name;
        m.renderOrder = order;
        object.add(m);
      };
      // (in the new look the water of a channel is its own: it knows how far each point is from the bank)
      const look = fresh ? riverStuff(rects) : null;
      if (look) looks.push(look);
      mesh(beds, bedMaterial, ORDER.bed, "water.bed");
      mesh(waters, look?.material ?? waterMaterial, ORDER.water, "water.top");
      mesh(covers, coverMaterial, ORDER.cover, "water.cover");
      // (in the new look the grass hangs over the banks that are lawn: drawn before the cover, which would hide what is under the ground)
      const lawns = fresh && lawn ? banksOf(rects).flatMap((b) => lawnOf(b, lawn)) : [];
      // (by pieces of the bank: a piece out of the picture is not drawn, and one far off has wider teeth)
      const pieces = new Map<string, Bank[]>();
      for (const b of lawns) {
        const key = `${Math.floor((b.x0 + b.x1) / 2 / FRINGE.piece)}:${Math.floor((b.z0 + b.z1) / 2 / FRINGE.piece)}`;
        pieces.set(key, [...(pieces.get(key) ?? []), b]);
      }
      for (const banks of pieces.values()) {
        const lod = new THREE.LOD();
        const box = new THREE.Box3();
        for (const b of banks) box.expandByPoint(new THREE.Vector3(b.x0, 0, b.z0)).expandByPoint(new THREE.Vector3(b.x1, 0, b.z1));
        box.getCenter(lod.position);
        for (const [from, coarse] of FRINGE.forms) {
          const geometry = fringeGeometry(banks, coarse).translate(-lod.position.x, 0, -lod.position.z);
          const grass = new THREE.Mesh(geometry, fringe);
          made.push(geometry);
          grass.name = "water.fringe";
          grass.userData[NO_SHADE] = true;
          grass.renderOrder = ORDER.fringe;
          lod.addLevel(grass, from, FRINGE.hold);
        }
        object.add(lod);
      }
      return {
        object,
        draws: object.children.length,
        triangles: beds.triangles + waters.triangles + covers.triangles,
        dispose() {
          object.removeFromParent();
          made.forEach((g) => g.dispose());
        },
      };
    },
    advance(tick) {
      for (const look of looks) {
        look.uniforms.lwTime.value = tick.still ? 0 : tick.time;
        look.uniforms.lwNight.value = tick.night;
      }
      const next = waterFrameAt(tick.time, tick.still);
      if (next === shown) return false;
      shown = next;
      for (const texture of [surface, standing]) {
        (texture.image.data as Uint8Array).set(frames[next]);
        texture.needsUpdate = true;
      }
      return true;
    },
    dispose() {
      owned.forEach((o) => o.dispose());
      looks.forEach((o) => o.dispose());
    },
  };
}
