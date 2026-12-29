import { rng, type Pt } from "./core";
import type { EntityPaint } from "./palette";
import { mix, px32, treeFor, type Sprite } from "./pix";
import { paintRock } from "./rock";
import type { AtlasRect, AtlasWild } from "./types";

/**
 * the land of a map as one picture in the pixel manner (the coordinator's word of 24.12.2026: "a real map illustration, ink outlines of uneven weight, hatched shade, trees of many kinds in groves
 * with edges, a river with strokes of waves and glints, fields, paths with pebbles, hills with level hatching, at the edges mountains, a wood, the sea"). it is drawn into a small canvas, a
 * cell for a part of a block, and laid under the page scaled with no smoothing, so the cells are seen; what is pressed and named (the castle, the houses, the bridges, the beacons, the
 * names) is drawn over it by the page in its paths.
 *
 * it is drawn in a free moment before the atlas is opened, in short steps (each a few milliseconds, so no step is a long task), and kept by its key; till it is there the page draws its
 * old flat land. the same rules of trees are used by the trees the page draws itself (those by the names, which leave from under the labels).
 */

export type LandSpec = {
  key: string;
  /** what the picture covers, in blocks, and its cells for a block */
  F: AtlasRect;
  ppb: number;
  seed: number;
  /** the water: boxes (the river and the moat of the whole map) and a winding river (the village's): its middle for an x, its half width */
  water: AtlasRect[];
  river?: { y: (x: number) => number; half: number };
  roads: AtlasRect[];
  /** a path of points, its width in blocks */
  path?: { pts: Pt[]; w: number };
  /** paved places (the square) */
  paved: AtlasRect[];
  /** places kept clear of trees, fields and hills (the castle, the houses, the sand, the camp), and round places kept clear */
  keep: AtlasRect[];
  keepAt: { at: Pt; r: number }[];
  /** trees given (the world's own wood), where they stand (the foot of each); `skip` those the page draws itself */
  trees: Pt[];
  skip?: (x: number, z: number) => boolean;
  /** more trees to grow in groves (where the land is wild or the given wood ends): the boxes they grow in */
  groves: AtlasRect[];
  /** the wild land past the world's own: mountains to the west of `inner`, the sea to the east */
  wild?: { inner: AtlasRect; open: AtlasRect };
  /** the world past the village as it is (the mountain of the dragons, the road to it, the sea): then no wild land is made up */
  beyond?: AtlasWild;
  /** how many fields and hills to try to lay in the open */
  fields: number;
  hills: number;
};

/* ---------------------------------------------------------------- noise */

const hash = (x: number, y: number, s: number): number => {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t: number) => t * t * (3 - 2 * t);
/** soft noise in [0, 1): a lattice of random values, eased between */
function noise(x: number, y: number, s: number): number {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    u = smooth(x - xi),
    v = smooth(y - yi);
  const a = hash(xi, yi, s),
    b = hash(xi + 1, yi, s),
    c = hash(xi, yi + 1, s),
    d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.5);

/* ---------------------------------------------------------------- the trees, shared with the page */

/** the tree that stands at a point (the same on the canvas and in the page's paths): by its place, and how deep in its wood it is */
export function treeAt(x: number, z: number, depth: number): Sprite {
  return treeFor(depth, hash(Math.round(x * 10), Math.round(z * 10), 7), hash(Math.round(x * 10), Math.round(z * 10), 11));
}
/** how deep in their wood the trees stand: by how many others are near each (a lone tree or one at the edge is small, one deep in the wood big) */
export function depths(trees: readonly Pt[], reach = 6): number[] {
  const cell = reach,
    buckets = new Map<string, number[]>();
  trees.forEach(([x, z], i) => {
    const k = `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
    const b = buckets.get(k);
    if (b) b.push(i);
    else buckets.set(k, [i]);
  });
  return trees.map(([x, z]) => {
    let n = 0;
    const cx = Math.floor(x / cell),
      cz = Math.floor(z / cell);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++)
        for (const j of buckets.get(`${cx + a},${cz + b}`) ?? []) {
          const [tx, tz] = trees[j];
          if ((tx - x) ** 2 + (tz - z) ** 2 < reach * reach) n++;
        }
    return Math.min(1, (n - 1) / 9);
  });
}
/** the paints of a tree's letters */
export const treePaints = (E: EntityPaint, s: Sprite): Record<string, string> => {
  const t = s.fir ? E.fir : E.tree;
  return { o: E.land.outline, a: t.a, b: t.b, d: t.d, t: t.t, w: E.land.birch };
};

/* ---------------------------------------------------------------- the pictures */

const MADE = new Map<string, string | null>();
let version = 0;
/** how many pictures of land are ready: a page built before one was keeps its old land, so the key of the cache of pages has this in it */
export const landVersion = (): number => version;
/** the picture of a land (an address of the browser), null while it is drawn or where it cannot be, undefined if it was never asked for */
export const landMade = (key: string): string | null | undefined => MADE.get(key);

/** asks for the picture of a land: it is drawn in free moments, a short step in each */
export function wantLand(spec: LandSpec, E: EntityPaint): void {
  if (MADE.has(spec.key)) return;
  if (typeof document === "undefined" || typeof window === "undefined") return;
  MADE.set(spec.key, null);
  let steps: Generator<void, string | null> | null = null;
  const idle = typeof window.requestIdleCallback === "function";
  const later = (go: (d?: IdleDeadline) => void) => (idle ? window.requestIdleCallback(go, { timeout: 2000 }) : window.setTimeout(go, 30));
  const step = (d?: IdleDeadline) => {
    try {
      if (!steps) steps = paint(spec, E);
      const t0 = performance.now();
      // as many short steps as the free moment holds (at most ~12 ms of them)
      for (;;) {
        if (steps.next().done) return;
        const spent = performance.now() - t0;
        if (spent > 12 || (d && d.timeRemaining() < 6)) break;
      }
      later(step);
    } catch {
      MADE.set(spec.key, null);
    }
  };
  later(step);
}

/** the painting itself, in steps; it ends by handing the picture to the cache (a blob, made off the main thread) */
function* paint(spec: LandSpec, E: EntityPaint): Generator<void, string | null> {
  const { F, ppb } = spec;
  const W = Math.max(2, Math.round((F.x1 - F.x0) * ppb)),
    H = Math.max(2, Math.round((F.z1 - F.z0) * ppb));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g || typeof canvas.toBlob !== "function") return null;
  const img = g.createImageData(W, H);
  const buf = new Uint32Array(img.data.buffer);
  const L = E.land;
  const P = {
    g0: px32(E.grass),
    g1: px32(L.dark),
    g2: px32(L.light),
    tuft: px32(L.tuft),
    fl1: px32(L.flower),
    fl2: px32(L.flower2),
    road: px32(E.road),
    roadEdge: px32(mix(E.road, L.outline, 0.42)),
    pebL: px32(mix(E.road, L.foam, 0.42)),
    pebD: px32(mix(E.road, L.outline, 0.25)),
    paved: px32(E.square),
    pavedD: px32(mix(E.square, L.outline, 0.18)),
    pavedEdge: px32(mix(E.square, L.outline, 0.55)),
    water: px32(E.water),
    deep: px32(mix(E.water, L.seaDeep, 0.5)),
    shallow: px32(mix(E.water, L.foam, 0.32)),
    bank: px32(mix(E.water, L.outline, 0.62)),
    wave: px32(mix(E.water, L.outline, 0.35)),
    foam: px32(L.foam),
    sea: px32(L.sea),
    seaDeep: px32(L.seaDeep),
    beach: px32(L.beach),
    field: px32(L.field),
    field2: px32(L.field2),
    hedge: px32(mix(E.tree.d, L.outline, 0.35)),
    hill: px32(L.hill),
    hillLight: px32(mix(L.hill, L.light, 0.6)),
    hatch: px32(mix(L.hill, L.outline, 0.5)),
    rock: px32(L.rock),
    rockL: px32(L.rockLight),
    rockD: px32(L.rockDark),
    snow: px32(L.snow),
    ink: px32(L.outline),
  };
  const shadeOf = px32(L.outline);
  const X = (x: number) => Math.round((x - F.x0) * ppb),
    Z = (z: number) => Math.round((z - F.z0) * ppb);
  /* the masks: 0 grass, 1 water, 2 road, 3 paved, 4 kept, 5 sea, 6 beach, 7 field, 8 hill or mountain (no trees) */
  const M = new Uint8Array(W * H);
  const fill = (q: AtlasRect, v: number, only = -1) => {
    const x0 = Math.max(0, X(q.x0)),
      x1 = Math.min(W, X(q.x1)),
      y0 = Math.max(0, Z(q.z0)),
      y1 = Math.min(H, Z(q.z1));
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        const i = y * W + x;
        if (only < 0 || M[i] === only) M[i] = v;
      }
  };
  const disc = (cx: number, cy: number, r: number, v: number, over: (m: number) => boolean) => {
    const r2 = r * r;
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 > r2) continue;
        const i = y * W + x;
        if (over(M[i])) M[i] = v;
      }
  };
  // the wild sea to the east, past the open land: its coast winds
  const wild = spec.wild;
  const coastX = wild ? (z: number) => X(wild.open.x1 + (F.x1 - wild.open.x1) * 0.18) + Math.round(3 * Math.sin(z / 5) + 2 * Math.sin(z / 2.3)) : null;
  if (coastX)
    for (let y = 0; y < H; y++) {
      const cx = coastX(y);
      for (let x = Math.max(0, cx - 2); x < W; x++) M[y * W + x] = x < cx ? 6 : 5;
    }
  // the sea as it lies in the world, with its beach; its line winds a little
  const beyond = spec.beyond;
  const shore = beyond ? new Uint16Array(W * H) : null;
  if (beyond && shore)
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const bx = F.x0 + (x + 0.5) / ppb,
          bz = F.z0 + (y + 0.5) / ppb;
        const wx = bx + Math.sin(bz / 5) * 0.9 + Math.sin(bz / 2.3) * 0.5,
          wz = bz + Math.sin(bx / 6) * 0.8;
        const wet = beyond.sea.find((q) => wx > q.x0 && wx < q.x1 && wz > q.z0 && wz < q.z1);
        const i = y * W + x;
        if (wet) {
          M[i] = 5;
          // how far out from the coast it is, in cells: an edge of the sea that another part of it goes on from is no coast
          const west = beyond.sea.some((q) => q !== wet && wet.x0 - 0.5 > q.x0 && wet.x0 - 0.5 < q.x1 && wz > q.z0 && wz < q.z1) ? Infinity : wx - wet.x0;
          const north = beyond.sea.some((q) => q !== wet && wet.z0 - 0.5 > q.z0 && wet.z0 - 0.5 < q.z1 && wx > q.x0 && wx < q.x1) ? Infinity : wz - wet.z0;
          shore[i] = Math.min(60000, Math.min(west, north) * ppb);
        } else if (beyond.beach.some((q) => wx > q.x0 && wx < q.x1 && wz > q.z0 && wz < q.z1)) M[i] = 6;
      }
  // the mountain of the dragons: painted apart, and laid over the land later
  const rock = beyond ? yield* paintRock(beyond.mountain, { F, ppb, W, H }, P, { hash, noise, bayer: BAYER }) : null;
  if (rock) for (let i = 0; i < rock.length; i++) if (rock[i] !== 0) M[i] = 8;
  for (const q of spec.keep) fill(q, 4, 0);
  for (const k of spec.keepAt) disc(X(k.at[0]), Z(k.at[1]), k.r * ppb, 4, (m) => m === 0);
  for (const q of spec.paved) fill(q, 3);
  for (const q of spec.roads) fill(q, 2);
  for (const path of [spec.path, beyond && { pts: beyond.road.points, w: beyond.road.wide }]) {
    if (!path) continue;
    const pts = path.pts,
      r = (path.w / 2) * ppb;
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1],
        [bx, bz] = pts[i];
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) * ppb);
      for (let k = 0; k <= n; k++) disc(X(ax + ((bx - ax) * k) / n), Z(az + ((bz - az) * k) / n), r, 2, (m) => m !== 1 && m !== 3);
    }
  }
  for (const q of spec.water) fill(q, 1);
  if (spec.river) {
    const rv = spec.river;
    for (let x = 0; x < W; x++) {
      const bx = F.x0 + (x + 0.5) / ppb,
        mid = Z(rv.y(bx)),
        h = rv.half * ppb;
      for (let y = Math.max(0, Math.round(mid - h)); y < Math.min(H, Math.round(mid + h)); y++) M[y * W + x] = 1;
    }
  }
  yield;

  /* the trees: the given wood and the groves grown in the wild, with how deep in their wood each stands */
  const given = spec.trees.filter(([x, z]) => !spec.skip?.(x, z));
  const grown: Pt[] = [];
  const free = (x: number, z: number, pad = 1) => {
    const cx = X(x),
      cy = Z(z);
    for (let y = cy - pad; y <= cy + pad; y++)
      for (let xx = cx - pad; xx <= cx + pad; xx++) {
        if (xx < 0 || y < 0 || xx >= W || y >= H) return false;
        if (M[y * W + xx] !== 0) return false;
      }
    return true;
  };
  const step = 2.6;
  for (const q of spec.groves)
    for (let z = q.z0 + step / 2; z < q.z1; z += step)
      for (let x = q.x0 + step / 2; x < q.x1; x += step) {
        const jx = x + (hash(Math.round(x * 7), Math.round(z * 7), 3) - 0.5) * step * 0.9,
          jz = z + (hash(Math.round(x * 7), Math.round(z * 7), 5) - 0.5) * step * 0.9;
        // groves: thick where the noise is high, gone where it is low, with a ragged edge between
        const n = noise(jx / 16, jz / 16, spec.seed) * 0.75 + noise(jx / 5, jz / 5, spec.seed + 1) * 0.25;
        if (n < 0.46 + (hash(Math.round(jx * 3), Math.round(jz * 3), 9) - 0.5) * 0.1) continue;
        if (!free(jx, jz, 2)) continue;
        grown.push([jx, jz]);
      }
  const all = [...given, ...grown];
  const deep = depths(all);
  yield;

  /* the fields and the hills: laid where the land is open (nothing on it, no tree near) */
  const near = new Uint8Array(W * H);
  for (const [x, z] of all) {
    const cx = X(x),
      cy = Z(z),
      r = Math.round(2.4 * ppb);
    for (let y = Math.max(0, cy - r); y < Math.min(H, cy + r); y++) for (let xx = Math.max(0, cx - r); xx < Math.min(W, cx + r); xx++) near[y * W + xx] = 1;
  }
  const open = (x0: number, y0: number, w: number, h: number) => {
    if (x0 < 2 || y0 < 2 || x0 + w > W - 2 || y0 + h > H - 2) return false;
    for (let y = y0 - 2; y < y0 + h + 2; y++) for (let x = x0 - 2; x < x0 + w + 2; x++) if (M[y * W + x] !== 0 || near[y * W + x]) return false;
    return true;
  };
  const r = rng(spec.seed);
  const fields: [number, number, number, number, boolean][] = [];
  for (let tries = 0; tries < 400 && fields.length < spec.fields; tries++) {
    const w = Math.round((9 + r() * 7) * ppb),
      h = Math.round((5 + r() * 4) * ppb);
    const x0 = Math.floor(r() * (W - w)),
      y0 = Math.floor(r() * (H - h));
    if (!open(x0, y0, w, h)) continue;
    // not in the wild (no one tills it)
    if (wild && (x0 < X(wild.inner.x0) || x0 + w > X(wild.inner.x1))) continue;
    fields.push([x0, y0, w, h, r() < 0.5]);
    for (let y = y0 - 1; y < y0 + h + 1; y++) for (let x = x0 - 1; x < x0 + w + 1; x++) M[y * W + x] = 7;
  }
  const hills: [number, number, number][] = [];
  const hillsTo = spec.hills;
  for (let tries = 0; tries < 300 && hills.length < hillsTo; tries++) {
    const w = Math.round((5 + r() * 4) * ppb),
      h = Math.round(w * 0.45);
    const x0 = Math.floor(r() * (W - w)),
      y0 = Math.floor(r() * (H - h));
    if (!open(x0, y0, w, h)) continue;
    hills.push([x0, y0, w]);
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) M[y * W + x] = 8;
  }
  yield;

  /* the ground: grass of three tones, dithered, with tufts and a few flowers */
  const s = spec.seed;
  for (let y0 = 0; y0 < H; y0 += 48) {
    for (let y = y0; y < Math.min(H, y0 + 48); y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const n = noise(x / 22, y / 22, s) * 0.7 + noise(x / 6, y / 6, s + 3) * 0.3 + BAYER[(y & 3) * 4 + (x & 3)] * 0.16;
        buf[i] = n < 0.36 ? P.g1 : n > 0.66 ? P.g2 : P.g0;
      }
    yield;
  }
  for (let y = 1; y < H - 2; y++)
    for (let x = 1; x < W - 2; x++) {
      const i = y * W + x;
      if (M[i] !== 0) continue;
      const h = hash(x, y, s + 5);
      if (h < 0.012) {
        // a tuft: a little v of darker grass
        buf[i] = P.tuft;
        buf[i - W - 1] = P.tuft;
        buf[i - W + 1] = P.tuft;
      } else if (h > 0.9975) buf[i] = h > 0.9988 ? P.fl1 : P.fl2;
    }
  yield;

  /* the fields: rows of crops in a hedge */
  for (const [x0, y0, w, h, across] of fields) {
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) {
        const k = across ? x - x0 : y - y0;
        buf[y * W + x] = k % 3 === 0 ? P.field2 : P.field;
      }
    for (let x = x0 - 1; x <= x0 + w; x++) {
      buf[(y0 - 1) * W + x] = P.hedge;
      buf[(y0 + h) * W + x] = P.hedge;
    }
    for (let y = y0 - 1; y <= y0 + h; y++) {
      buf[y * W + x0 - 1] = P.hedge;
      buf[y * W + x0 + w] = P.hedge;
    }
  }
  /* the hills: mounds lit from the left, with level hatching on their shaded side, as an old map draws them */
  const mound = (x0: number, y0: number, w: number) => {
    const h = Math.round(w * 0.45),
      cx = x0 + w / 2,
      base = y0 + h;
    for (let x = x0; x < x0 + w; x++) {
      const u = (x + 0.5 - cx) / (w / 2);
      const top = Math.round(base - h * Math.sqrt(Math.max(0, 1 - u * u)));
      for (let y = top; y < base; y++) {
        const i = y * W + x;
        if (y === top) buf[i] = P.ink;
        else if (u < -0.2) buf[i] = P.hillLight;
        else buf[i] = (base - y) % 2 === 0 && u > -0.05 ? P.hatch : P.hill;
      }
      // the sides of the mound, where it rises steeply, in ink
      const prev = Math.round(base - h * Math.sqrt(Math.max(0, 1 - ((x - 0.5 - cx) / (w / 2)) ** 2)));
      for (let y = Math.min(prev, top); y <= Math.max(prev, top); y++) if (y < base) buf[y * W + x] = P.ink;
    }
  };
  for (const [x0, y0, w] of hills) mound(x0, y0, w);
  yield;

  /* the roads and the paved square: dust with pebbles and an edge of ink; the paving in cobbles */
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x,
        m = M[i];
      if (m !== 2 && m !== 3) continue;
      const edge = (M[i - 1] !== 2 && M[i - 1] !== 3) || (M[i + 1] !== 2 && M[i + 1] !== 3) || (M[i - W] !== 2 && M[i - W] !== 3) || (M[i + W] !== 2 && M[i + W] !== 3);
      if (m === 2) {
        const h = hash(x, y, s + 7);
        buf[i] = edge ? (M[i - 1] === 1 || M[i + 1] === 1 || M[i - W] === 1 || M[i + W] === 1 ? P.bank : P.roadEdge) : h < 0.07 ? P.pebL : h > 0.94 ? P.pebD : P.road;
      } else buf[i] = edge ? P.pavedEdge : ((x >> 1) + (y >> 1)) % 2 === 0 && hash(x >> 1, y >> 1, s) < 0.6 ? P.pavedD : P.paved;
    }
  yield;

  /* the water: a bank of ink, a light shallow inside it, strokes of waves in rows and a few glints */
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      if (M[i] !== 1) continue;
      const wet = (j: number) => M[j] === 1 || M[j] === 5;
      if (!wet(i - 1) || !wet(i + 1) || !wet(i - W) || !wet(i + W)) buf[i] = P.bank;
      else if (!wet(i - 2) || !wet(i + 2) || !wet(i - 2 * W) || !wet(i + 2 * W)) buf[i] = P.shallow;
      else buf[i] = noise(x / 9, y / 9, s + 9) > 0.62 ? P.deep : P.water;
    }
  const waves = (inside: (i: number) => boolean, pal: number, glint: number, gap: number) => {
    for (let y = 3; y < H - 3; y += 3)
      for (let x = 3 + ((y * 5) % gap); x < W - 6; x += gap) {
        const i = y * W + x;
        if (!(inside(i) && inside(i + 3) && inside(i - W) && inside(i + W + 3) && inside(i - 2 * W) && inside(i + 2 * W + 3))) continue;
        if (hash(x, y, s + 11) < 0.35) continue;
        // a wave: a little arc of three cells
        buf[i - W] = pal;
        buf[i + 1] = pal;
        buf[i + 2] = pal;
        buf[i + 3 - W] = pal;
        if (hash(x, y, s + 13) < 0.16) buf[i - 2 * W + 2] = glint;
      }
  };
  waves((i) => M[i] === 1 && buf[i] !== P.bank && buf[i] !== P.shallow, P.wave, P.foam, 7);
  yield;

  /* the sea of the east: deeper away from its coast, a beach with a line of ink, rows of waves */
  if (coastX) {
    for (let y = 0; y < H; y++) {
      const cx = coastX(y);
      for (let x = Math.max(0, cx - 3); x < W; x++) {
        const i = y * W + x;
        if (M[i] === 1) continue;
        const d = x - cx;
        buf[i] = d < -1 ? P.beach : d < 0 ? P.ink : d < 2 ? P.shallow : d < 5 ? P.sea : noise(x / 14, y / 14, s + 15) * 0.6 + Math.min(1, d / 60) * 0.6 > 0.62 ? P.seaDeep : P.sea;
      }
    }
    waves((i) => M[i] === 5 && buf[i] !== P.shallow, P.wave, P.foam, 9);
  }
  yield;

  if (shore) {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (M[i] === 6) buf[i] = hash(x, y, s + 17) < 0.05 ? P.pebD : P.beach;
        if (M[i] !== 5) continue;
        const d = shore[i];
        buf[i] = d < 1 ? P.ink : d < 3 ? P.foam : d < 6 ? P.shallow : d < 14 ? P.sea : noise(x / 14, y / 14, s + 15) * 0.6 + Math.min(1, d / 90) * 0.6 > 0.62 ? P.seaDeep : P.sea;
      }
    waves((i) => M[i] === 5 && shore[i] > 6, P.wave, P.foam, 9);
  }
  if (rock) for (let i = 0; i < rock.length; i++) if (rock[i] !== 0 && M[i] === 8) buf[i] = rock[i];
  yield;

  /* the mountains of the west, past the open land: peaks from the back row to the front, lit from the left, hatched on the right, snow on the high ones */
  if (wild) {
    const end = X(wild.open.x0 - (wild.open.x0 - F.x0) * 0.2);
    const riverAt = spec.water.filter((q) => q.x0 <= F.x0 + 0.5).map((q) => [Z(q.z0), Z(q.z1)] as [number, number]);
    const peak = (cx: number, base: number, hw: number, h: number) => {
      const top = (x: number) => {
        const u = Math.abs(x - cx) / hw;
        return Math.round(base - h * (1 - u) - (u < 0.85 ? Math.round((hash(x, base, s) - 0.5) * 2) : 0));
      };
      let prev = top(cx - hw);
      for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
        if (x < 0 || x >= W) continue;
        const t = top(x);
        for (let y = Math.max(0, t); y < Math.min(H, base); y++) {
          const i = y * W + x;
          if (M[i] === 1) continue;
          const left = x < cx - (base - y) * 0.08;
          const high = y < base - h * 0.66;
          buf[i] = high ? (left ? P.snow : (x + y) % 3 === 0 ? P.rockL : P.snow) : left ? ((x - y) % 5 === 0 ? P.rock : P.rockL) : (x - y + 99) % 3 === 0 ? P.rockD : P.rock;
          M[i] = 8;
        }
        // the outline: the ridge and the steep sides in ink, of uneven weight
        for (let y = Math.min(prev, t); y <= Math.max(prev, t); y++) if (y >= 0 && y < base) buf[y * W + x] = P.ink;
        if (t >= 0 && t < H && hash(x, t, s + 1) < 0.5 && t + 1 < base) buf[(t + 1) * W + x] = P.ink;
        prev = t;
      }
      // the ridge line from the summit down, between the lit and the shaded face
      for (let y = Math.round(base - h); y < base - 1; y++) {
        const x = Math.round(cx - (base - y) * 0.08);
        if (x >= 0 && x < W && y >= 0 && y < H && hash(x, y, s + 2) < 0.7) buf[y * W + x] = P.rockD;
      }
    };
    const rows: [number, number, number, number][] = [];
    for (let base = 10; base < H + 8; base += 9)
      for (let cx = 4 + (base % 13); cx < end; cx += 14 + Math.round(hash(cx, base, s) * 10)) {
        const hw = 9 + hash(cx, base, s + 4) * 9,
          h = hw * (1 + hash(cx, base, s + 6) * 0.5);
        // the river keeps its gorge
        if (riverAt.some(([a, b]) => base > a - 4 && base - h * 0.4 < b + 6)) continue;
        if (cx + hw > end + 6) continue;
        rows.push([cx, base, hw, h]);
      }
    let n = 0;
    for (const [cx, base, hw, h] of rows) {
      peak(cx, base, hw, h);
      if (++n % 30 === 0) yield;
    }
  }
  yield;

  /* the trees, from the back row to the front: each with its shade on the ground to the lower right, then its body */
  const darken = (i: number, t: number) => {
    const c = buf[i];
    const rr = c & 255,
      gg = (c >> 8) & 255,
      bb = (c >> 16) & 255;
    const sr = shadeOf & 255,
      sg = (shadeOf >> 8) & 255,
      sb = (shadeOf >> 16) & 255;
    buf[i] = ((255 << 24) | (Math.round(bb + (sb - bb) * t) << 16) | (Math.round(gg + (sg - gg) * t) << 8) | Math.round(rr + (sr - rr) * t)) >>> 0;
  };
  const order = all.map((_, i) => i).sort((a, b) => all[a][1] - all[b][1]);
  const cache = new Map<Sprite, Record<string, number>>();
  let k = 0;
  for (const idx of order) {
    const [x, z] = all[idx];
    const t = treeAt(x, z, deep[idx]);
    let pal = cache.get(t);
    if (!pal) {
      const p = treePaints(E, t);
      pal = Object.fromEntries(Object.entries(p).map(([c, v]) => [c, px32(v)]));
      cache.set(t, pal);
    }
    const w = t.map[0].length,
      h = t.map.length;
    const x0 = X(x) - Math.floor(w / 2),
      y0 = Z(z) - h + 1;
    // the shade: an oval on the ground
    const sw = w * 0.5,
      cx = X(x) + w * 0.22,
      cy = Z(z);
    for (let yy = cy - 1; yy <= cy + 1; yy++)
      for (let xx = Math.round(cx - sw); xx <= Math.round(cx + sw); xx++) if (xx >= 0 && yy >= 0 && xx < W && yy < H && ((xx - cx) / sw) ** 2 + (yy - cy) ** 2 / 2.2 <= 1) darken(yy * W + xx, 0.3);
    for (let j = 0; j < h; j++) {
      const row = t.map[j],
        yy = y0 + j;
      if (yy < 0 || yy >= H) continue;
      for (let i = 0; i < w; i++) {
        const c = row.charCodeAt(i);
        if (c === 46) continue;
        const xx = x0 + i;
        if (xx < 0 || xx >= W) continue;
        const v = pal[row[i]];
        if (v !== undefined) buf[yy * W + xx] = v;
      }
    }
    if (++k % 400 === 0) yield;
  }
  yield;

  g.putImageData(img, 0, 0);
  canvas.toBlob((b) => {
    if (!b) return;
    MADE.set(spec.key, URL.createObjectURL(b));
    version++;
  }, "image/png");
  return "";
}
