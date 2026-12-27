import * as W from "@/world/palette";
import { makeRng } from "@/world/rng";
import { ch, type Rgb } from "../../kit/color";
import { hs } from "../../kit/hash";
import type { Texel, TextureSpec } from "../../types";
import { BANK, EDGE, HALL, PLATFORM, RIVER, RIVER_ZONE, SLIT } from "./data";
import * as P from "./palette";
import { VEINS, type Vein, type VeinLink, type VeinWall } from "./veins";

/**
 * the painted sheets of the hall of the burrow: each wall, the vault and each bank is one sheet painted by code and laid whole over its face, 16 pixels to a block (as the walls of the
 * castle's rooms are painted textures on whole blocks, and the bark of the old stump is one sheet, outer/site/stumpBark.ts). the earth is dark and of four tones; roots a quarter of a
 * block to a whole block thick run over it and weave, each with a lit under side (the water lights the hall from below) and a shaded upper one; three veins of crystal cross the walls
 * aslant; a green bloom lies on the foot of the walls and thick on the banks' sides by the water. the same seed always paints the same pixels; nothing here draws.
 */

/** pixels of a sheet to a block */
export const PX = 16;

const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const fade = (t: number): number => t * t * (3 - 2 * t);
/** a smooth noise of two numbers, 0 to 1, from the kit's hash of whole numbers */
function noise(x: number, y: number, seed: number): number {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [fade(x - ix), fade(y - iy)];
  const [a, b, c, d] = [hs(ix + seed, iy), hs(ix + 1 + seed, iy), hs(ix + seed, iy + 1), hs(ix + 1 + seed, iy + 1)];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** a sheet being painted: a colour and a relief to each pixel; row 0 is its top */
class Sheet {
  readonly colour: Float32Array;
  readonly relief: Float32Array;
  /** how much a pixel shines, 0 to 1: dry earth and moss are dull, a stone and what is wet shine */
  readonly gloss: Float32Array;
  constructor(
    readonly w: number,
    readonly h: number,
    /** the sheet repeats: what is painted past an edge comes in at the other */
    readonly wraps = false,
  ) {
    this.colour = new Float32Array(w * h * 3);
    this.relief = new Float32Array(w * h).fill(0.3);
    this.gloss = new Float32Array(w * h).fill(GLOSS.earth);
  }

  private near: [Float32Array, Int32Array] | null = null;
  /** for the painting of a root: to each pixel how far the nearest knot of its way is (none: infinitely), and which knot it is. whoever uses it leaves it as it was */
  nearest(): [Float32Array, Int32Array] {
    this.near ??= [new Float32Array(this.w * this.h).fill(Infinity), new Int32Array(this.w * this.h)];
    return this.near;
  }

  at(x: number, y: number): number {
    let [px, py] = [Math.round(x), Math.round(y)];
    if (this.wraps) [px, py] = [((px % this.w) + this.w) % this.w, ((py % this.h) + this.h) % this.h];
    return px < 0 || py < 0 || px >= this.w || py >= this.h ? -1 : py * this.w + px;
  }

  put(x: number, y: number, c: Rgb, alpha = 1, relief?: number, gloss?: number): void {
    const i = this.at(x, y);
    if (i < 0) return;
    for (let k = 0; k < 3; k++) this.colour[i * 3 + k] = this.colour[i * 3 + k] * (1 - alpha) + c[k] * alpha;
    if (relief !== undefined) this.relief[i] = relief;
    if (gloss !== undefined) this.gloss[i] = gloss;
  }

  /** an oval blot: `paint` is given each pixel of it, how far it is from the middle across and down (-1 to 1), and its distance from the middle (0 to 1) */
  blot(cx: number, cy: number, rx: number, ry: number, paint: (x: number, y: number, u: number, v: number, d: number) => void): void {
    for (let y = Math.floor(-ry); y <= Math.ceil(ry); y++) {
      for (let x = Math.floor(-rx); x <= Math.ceil(rx); x++) {
        const d = Math.hypot(x / rx, y / ry);
        if (d <= 1) paint(Math.round(cx) + x, Math.round(cy) + y, x / rx, y / ry, d);
      }
    }
  }
}

/** how much each stuff shines (the map of gloss of a sheet), and how wide the wet strip at the water is, in pixels (a block and a half) */
const GLOSS = { earth: 0.05, moss: 0.02, bark: 0.12, ridge: 0.3, worn: 0.36, stone: 0.8, wet: 0.9, side: 0.6, crystal: 1 } as const;
const WET_WIDE = 1.5 * PX;
/**
 * the light painted into a sheet from its relief (the light of the hall is dim and comes from no one side, so the shape of a pixel is painted as well as lit): the upper rim of what
 * stands out is lighter by `lit` at the most, what lies under a higher pixel or in a crack is darker by `dark` at the most, the under side of what stands out darker by `lee`
 */
const BAKED = { lit: 0.24, dark: 0.4, lee: 0.14, rim: [2.4, 0.8], under: [2, 0.5], pit: 3.5, glow: [20, 17, 15] } as const;

/** the painted light: each pixel is made lighter or darker by the relief about it, and a crack does not shine */
function shade(s: Sheet): void {
  const { w, h, relief: r } = s;
  const at = (x: number, y: number): number => {
    const [px, py] = s.wraps ? [(x + w) % w, (y + h) % h] : [Math.max(0, Math.min(w - 1, x)), Math.max(0, Math.min(h - 1, y))];
    return r[py * w + px];
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const [here, up, down, left, right] = [r[i], at(x, y - 1), at(x, y + 1), at(x - 1, y), at(x + 1, y)];
      const rim = clamp((here - up) * BAKED.rim[0] + (here - left) * BAKED.rim[1]);
      const under = clamp((up - here) * BAKED.under[0] + (left - here) * BAKED.under[1]);
      const pit = clamp(((up + down + left + right) / 4 - here) * BAKED.pit);
      const k = (1 + BAKED.lit * rim) * (1 - BAKED.dark * Math.max(under, pit)) * (1 - BAKED.lee * clamp(here - down));
      // (dark earth is too dark for a share of it to be seen: its lit rim has a little light of its own too)
      for (let c = 0; c < 3; c++) s.colour[i * 3 + c] = s.colour[i * 3 + c] * k + BAKED.glow[c] * rim;
      s.gloss[i] *= 1 - pit;
    }
  }
}

/** a sheet of the hall: its colour and relief as the kit takes a texture, and the map of how much it shines (grey, as a texture too) */
export type HallSheet = TextureSpec & { gloss: TextureSpec };

/** a sheet as the kit takes a texture: it is painted when its first pixel is asked for, and let go of when the last pixel of its colour and of its gloss was given */
function spec(id: string, w: number, h: number, paint: (s: Sheet) => void, o: { strength?: number; wraps?: boolean } = {}): HallSheet {
  let sheet: Sheet | null = null;
  let given = 0;
  const painted = (): Sheet => {
    if (!sheet) {
      sheet = new Sheet(w, h, o.wraps);
      paint(sheet);
      shade(sheet);
    }
    return sheet;
  };
  const last = (x: number, y: number): void => {
    if (x !== w - 1 || y !== h - 1) return;
    given++;
    if (given % 2 === 0) sheet = null;
  };
  const texel = (x: number, y: number): Texel => {
    const s = painted();
    const i = y * w + x;
    const out: Texel = [s.colour[i * 3], s.colour[i * 3 + 1], s.colour[i * 3 + 2], s.relief[i]];
    last(x, y);
    return out;
  };
  const gloss = (x: number, y: number): Texel => {
    const v = painted().gloss[y * w + x] * 255;
    last(x, y);
    return [v, v, v, 0];
  };
  return { id, width: w, height: h, texel, strength: o.strength ?? 3, noise: 2, gloss: { id: `${id}.gloss`, width: w, height: h, texel: gloss, flat: true, noise: 0 } };
}

type Tones = { deep: number; dark: number; body: number; light: number; crumb: number; crack: number };

/** the layers of the earth of a wall: how many, the tone of each (a share of the painted colour) and how far each stands out; the seam between two waves by so many pixels */
const LAYERS = { tone: [0.9, 1.45, 1.1, 1.8], out: [0, 0.12, 0.04, 0.16], wave: 9 } as const;

/**
 * the earth: four tones in soft blots of two sizes, crumbs and little holes. on a wall (`strata` "wall") it lies in four layers of their own tone, each a step out of the one over it,
 * with a dark seam between two, and thin darker layers across it; on the vault ("rings") the layers are the rings of a torn ceiling
 */
function earth(s: Sheet, tones: Tones, seed: number, strata: "wall" | "rings" | null): void {
  const tone = [tones.deep, tones.dark, tones.body, tones.light].map(ch);
  const [crumb, crack] = [ch(tones.crumb), ch(tones.crack)];
  const count = LAYERS.tone.length;
  /** the layer a pixel is in, and whether it is the seam under a layer */
  const layerAt = (x: number, y: number): number => {
    if (strata === "wall") return Math.max(0, Math.min(count - 1, Math.floor(((y + LAYERS.wave * (noise(x / 37, 0.5, seed + 3) - 0.5) * 2) / s.h) * count)));
    if (strata === "rings") return Math.min(count - 1, Math.floor(noise(x / 45, y / 45, seed + 21) * count * 1.3)) % count;
    return -1;
  };
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const n = 0.56 * noise(x / 27, y / 27, seed) + 0.36 * noise(x / 9, y / 9, seed + 7) + 0.08 * noise(x / 3.3, y / 3.3, seed + 13);
      let k = n < 0.4 ? 0 : n < 0.5 ? 1 : n < 0.6 ? 2 : 3;
      let relief = 0.24 + n * 0.14;
      const layer = layerAt(x, y);
      const shareOf = layer < 0 ? 1 : LAYERS.tone[layer];
      if (layer >= 0) relief += LAYERS.out[layer];
      // the seam of two layers: a dark crack, broken here and there
      const seam = layer >= 0 && (layerAt(x, y + 1) !== layer || (strata === "rings" && layerAt(x + 1, y) !== layer)) && hs(x + seed, y * 3) < 0.88;
      if (strata === "wall" && (y + 6 * noise(x / 31, 0.5, seed + 3)) % 43 < 1.3 && hs(x + seed, y) < 0.85) {
        k = Math.max(0, k - 1);
        relief -= 0.1;
      }
      const speck = hs(x * 3 + seed, y * 5);
      const lit = (c: Rgb): Rgb => [c[0] * shareOf, c[1] * shareOf, c[2] * shareOf];
      if (seam) s.put(x, y, crack, 1, 0);
      else if (speck < 0.006) s.put(x, y, lit(crumb), 1, relief + 0.2);
      else if (speck < 0.014) s.put(x, y, crack, 1, relief - 0.2);
      else s.put(x, y, lit(tone[k]), 1, relief);
    }
  }
}

/**
 * a stone in the earth, or a pebble: a dome with a bevelled rim (light at its upper left, dark at its foot) that sits in a dark crack, deepest under it; it shines. the map of normals
 * and the painted light are made from this relief
 */
function stone(s: Sheet, cx: number, cy: number, rx: number, ry: number): void {
  const [dark, body, light, under] = [ch(P.STONE.dark), ch(P.STONE.body), ch(P.STONE.light), ch(P.EARTH.crack)];
  // (a pebble has the crack under it only, a thin one: a dark ring round a small stone would be a blot)
  const ring = rx < 2.6 ? 0.5 : 1;
  s.blot(cx, cy + 0.7, rx + ring * 0.9, ry + ring * 0.8, (x, y) => s.put(x, y, under, 0.3 + ring * 0.4, 0.03, 0));
  s.blot(cx, cy, rx, ry, (x, y, u, v, d) => s.put(x, y, v - u * 0.4 < -0.3 ? light : v > 0.35 ? dark : body, 1, d > 0.78 ? 0.6 : 0.72 + (1 - d * d) * 0.28, GLOSS.stone));
}

/** so many stones in a wall, of sizes from 3 pixels across to 14 (few are large) */
function stones(s: Sheet, rng: () => number, count: number, most = 7): void {
  for (let n = 0; n < count; n++) {
    const rx = 1.5 + rng() ** 1.4 * (most - 1.5);
    stone(s, rng() * s.w, rng() * s.h, rx, Math.max(1.2, rx * (0.6 + rng() * 0.3)));
  }
}

type Knot = { x: number; y: number; r: number };
/** the way of a root: from a point it goes on a pixel at a time, wandering about its direction, thinning from `r0` to `r1` */
function rootWay(rng: () => number, x: number, y: number, angle: number, length: number, r0: number, r1: number, wander: number): Knot[] {
  const out: Knot[] = [];
  let a = angle;
  for (let n = 0; n < length; n++) {
    out.push({ x, y, r: r0 + ((r1 - r0) * n) / length });
    a += (rng() - 0.5) * wander + (angle - a) * 0.05;
    x += Math.cos(a);
    y += Math.sin(a);
  }
  return out;
}

/**
 * a root painted along its way: each pixel takes the knot of the way nearest it, so the root is one round body and no row of discs. the side the light comes from (`lit`, a direction on
 * the sheet) is its light ridge, the other its shade; marks of rings cross it; a dark rim lies round it, so it stands off the earth
 */
function paintRoot(s: Sheet, way: readonly Knot[], lit: readonly [number, number], seed: number): void {
  const [far, knot] = s.nearest();
  const touched: number[] = [];
  way.forEach((k, n) => {
    const reach = Math.ceil(k.r) + 1;
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const i = s.at(k.x + dx, k.y + dy);
        if (i < 0) continue;
        const d = Math.hypot(Math.round(k.x) + dx - k.x, Math.round(k.y) + dy - k.y);
        if (d > k.r + 1 || d >= far[i]) continue;
        if (far[i] === Infinity) touched.push(i);
        far[i] = d;
        knot[i] = n;
      }
    }
  });
  const [shade, body, ridge, glint, ring, rim] = [P.ROOTS.shade, P.ROOTS.body, P.ROOTS.ridge, P.ROOTS.glint, P.ROOTS.ring, P.ROOTS.rim].map(ch);
  for (const i of touched) {
    const [d, n] = [far[i], knot[i]];
    far[i] = Infinity;
    const k = way[n];
    const [x, y] = [i % s.w, Math.floor(i / s.w)];
    if (d > k.r) {
      if (k.r >= 1.2) s.put(x, y, rim, 0.72, 0.1);
      continue;
    }
    const side = ((x - k.x) * lit[0] + (y - k.y) * lit[1]) / Math.max(1, k.r);
    const round = 0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - (d / Math.max(1, k.r)) ** 2));
    let c = side > 0.72 && hs(x + seed, y) < 0.5 ? glint : side > 0.3 ? ridge : side < -0.35 ? shade : body;
    if (k.r > 2.2 && (n + Math.floor(hs(Math.floor(n / 9), seed) * 5)) % 9 === 0 && hs(x, y + seed) < 0.8) c = ring;
    s.put(x, y, c, 1, round);
  }
}

/** a root with its branches: the branches are painted first, so they come out from under it */
function rootTree(s: Sheet, rng: () => number, x: number, y: number, angle: number, length: number, r: number, lit: readonly [number, number], depth: number): void {
  const way = rootWay(rng, x, y, angle, length, r, Math.max(0.7, r * 0.4), 0.24);
  if (depth > 0 && r > 1.3) {
    const branches = 1 + Math.floor(rng() * 2.4);
    for (let b = 0; b < branches; b++) {
      const from = way[Math.floor(length * (0.18 + rng() * 0.6))];
      if (from) rootTree(s, rng, from.x, from.y, angle + (rng() < 0.5 ? -1 : 1) * (0.45 + rng() * 0.7), length * (0.35 + rng() * 0.35), Math.max(0.8, from.r * 0.6), lit, depth - 1);
    }
  }
  paintRoot(s, way, lit, Math.floor(x * 7 + y * 13));
}

/**
 * a vein of crystal painted (veins.ts gives its links): a broken crack, each link of its own width, facets of two lights in a darker rim, thin offshoots, and the foot of each druse.
 * `column` gives the column of the sheet of a place along the wall
 */
function vein(s: Sheet, v: Vein, column: (along: number) => number): void {
  const [rim, body, facet, core] = [P.CRYSTAL.rim, P.CRYSTAL.body, P.CRYSTAL.facet, P.CRYSTAL.core].map(ch);
  const line = (link: VeinLink): void => {
    const [ax, ay, bx, by] = [column(link.from[0]) * PX, rowOf(link.from[1]), column(link.to[0]) * PX, rowOf(link.to[1])];
    const half = Math.max(1, Math.round((link.wide * PX) / 2));
    const steep = Math.abs(by - ay) > Math.abs(bx - ax);
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay)));
    for (let i = 0; i <= n; i++) {
      const [x, y] = [Math.round(ax + ((bx - ax) * i) / n), Math.round(ay + ((by - ay) * i) / n)];
      for (let k = -half - 1; k <= half; k++) {
        const edge = k === -half - 1 || k === half;
        const c = edge ? rim : half > 1 && (k === -half || k === half - 1) ? body : (Math.floor(i / 3) + k) % 2 === 0 ? facet : core;
        const [px, py] = steep ? [x + k, y] : [x, y + k];
        s.put(px, py, c, edge ? 0.8 : 1, edge ? 0.05 : 0.95, edge ? 0 : GLOSS.crystal);
      }
    }
  };
  v.offshoots.forEach(line);
  v.links.forEach(line);
  for (const [along, high] of v.druses) {
    s.blot(column(along) * PX, rowOf(high), 5, 5, (x, y, pu, pv) => {
      if (Math.abs(pu) + Math.abs(pv) <= 1) s.put(x, y, Math.abs(pu) + Math.abs(pv) > 0.7 ? rim : body, 1, 0.9);
    });
  }
}

/**
 * the green bloom over a line of the sheet (the floor at a wall, the water at a bank): cushions of moss that sit on the line, some wide and some small, with bare earth between them
 * (never a green crumb along the whole line); `floorRow` gives the line at a column
 */
function bloom(s: Sheet, rng: () => number, floorRow: (column: number) => number, most: number, seed: number): void {
  for (let x = rng() * 20; x < s.w; x += 16 + rng() * 36) {
    if (noise(x / 60, 0.5, seed) < 0.3) continue;
    const [rx, ry] = [7 + rng() * most * 0.7, 3 + rng() * most * 0.3];
    mossBlot(s, rng, x, floorRow(Math.min(s.w - 1, Math.round(x))) - ry * 0.55, rx, ry);
  }
}

/** a cushion of moss on the ground: an oval of three greens with a ragged edge, darker at its foot */
function mossBlot(s: Sheet, rng: () => number, cx: number, cy: number, rx: number, ry: number): void {
  const [deep, body, light, tip] = [P.MOSS.deep, P.MOSS.body, P.MOSS.light, P.MOSS.tip].map(ch);
  s.blot(cx, cy, rx, ry, (x, y, u, v, d) => {
    if (d > 0.72 && rng() < (d - 0.72) * 3.2) return;
    const c = v > 0.55 ? deep : rng() < 0.07 ? tip : v - u * 0.3 < -0.2 && rng() < 0.6 ? light : body;
    // (soft heaps: the cushion is a dome, and small humps lie on it)
    s.put(x, y, c, 0.94, 0.5 + (1 - d * d) * 0.3 + noise(x / 2.6, y / 2.6, 41) * 0.16 + rng() * 0.04, GLOSS.moss);
  });
}

const rowOf = (y: number): number => Math.round((HALL.vault - y) * PX);
const WALL_HIGH = HALL.vault - (RIVER.bed - 1);
/** the height of the floor at a wall, by where along the wall: the near bank, the top of the water, the far bank */
const floorAtZ = (z: number): number => (z > RIVER_ZONE.z1 ? BANK.top : z > RIVER_ZONE.z0 ? RIVER.top : 0);

type WallPlan = {
  id: string;
  seed: number;
  /** how long the wall is, in blocks, and the height of the floor at a column of its sheet */
  long: number;
  floor: (column: number) => number;
  /** the name of the wall for the veins of crystal (none: it has no vein), and the place on its sheet, in blocks, of a place along the wall */
  vein: VeinWall | null;
  along: (at: number) => number;
};

/** a wall: the earth in layers, stones, the veins of crystal, the bloom at its foot */
function wall(plan: WallPlan): HallSheet {
  const [w, h] = [plan.long * PX, Math.round(WALL_HIGH * PX)];
  return spec(`burrow.sheet.${plan.id}`, w, h, (s) => {
    const rng = makeRng(plan.seed);
    earth(s, P.EARTH, plan.seed, "wall");
    stones(s, rng, Math.round((WALL_STONES[0] + rng() * (WALL_STONES[1] - WALL_STONES[0])) * (plan.long / (HALL.w + 2))));
    // (no great root is painted on a wall: the roots of the walls have bodies, tubes.ts. only hair roots are painted, each with its relief: they hang out of a seam, lit from above)
    for (let n = 0; n < HAIR_ROOTS; n++) rootTree(s, rng, rng() * w, rng() * h * 0.8, Math.PI / 2 + (rng() - 0.5) * 1.1, 12 + rng() * 26, 0.8 + rng() * 0.5, [-0.3, -0.95], 0);
    for (const v of VEINS) if (v.wall === plan.vein) vein(s, v, plan.along);
    bloom(s, rng, (c) => rowOf(plan.floor(c)), 16, plan.seed);
    // where the water stands at the wall, the earth is wet a block and a half up from it: darker, and it shines
    const wet = ch(P.WET.deep);
    for (let x = 0; x < w; x++) {
      if (plan.floor(x) !== RIVER.top) continue;
      const line = rowOf(RIVER.top);
      for (let k = 0; k < WET_WIDE; k++) {
        const i = s.at(x, line - k);
        if (i < 0) continue;
        const share = 1 - k / WET_WIDE;
        s.put(x, line - k, wet, 0.45 * share);
        s.gloss[i] = Math.max(s.gloss[i], GLOSS.wet * share);
      }
    }
  });
}
/** how many stones a wall has in its earth (from, to), and how many hair roots are painted on it */
const WALL_STONES = [34, 40] as const;
const HAIR_ROOTS = 7;

/** the place along the south wall of a place along x, and along the west wall of a place along z: the face of each is seen from the other side, so its sheet runs the other way */
const fromEast = (x: number): number => EDGE.east + 1 - x;
const fromSouth = (z: number): number => EDGE.south - z;
const fromNorth = (z: number): number => z - EDGE.north;
const fromWest = (x: number): number => x - (EDGE.west - 1);

export const NORTH_WALL = wall({
  id: "north",
  seed: 311,
  long: HALL.w + 2,
  floor: () => 0,
  vein: "n",
  along: fromWest,
});
export const SOUTH_WALL = wall({
  id: "south",
  seed: 523,
  long: HALL.w + 2,
  floor: () => BANK.top,
  vein: null,
  along: fromEast,
});
export const WEST_WALL = wall({
  id: "west",
  seed: 733,
  long: HALL.h,
  floor: (c) => floorAtZ(EDGE.south - c / PX),
  vein: "w",
  along: fromSouth,
});
export const EAST_WALL = wall({
  id: "east",
  seed: 947,
  long: HALL.h,
  floor: (c) => floorAtZ(EDGE.north + c / PX),
  vein: "e",
  along: fromNorth,
});

/** how long each wall with a vein is, and the place on its sheet of a place along it */
const VEIN_WALLS: Readonly<Record<VeinWall, readonly [number, (at: number) => number]>> = { n: [HALL.w + 2, fromWest], w: [HALL.h, fromSouth], e: [HALL.h, fromNorth] };
/**
 * the veins of crystal of a wall alone, as they are painted on its sheet and where they are on it: the earth of the walls is a soft sheet now (softHall.ts), and its veins are laid
 * over it. four bytes to a pixel, row 0 the top; the fourth is full where a vein is and nothing elsewhere
 */
export function veinPixels(wall: VeinWall): { bytes: Uint8ClampedArray; width: number; height: number } {
  const [long, along] = VEIN_WALLS[wall];
  const [width, height] = [long * PX, Math.round(WALL_HIGH * PX)];
  const s = new Sheet(width, height);
  const bare = s.relief[0];
  for (const v of VEINS) if (v.wall === wall) vein(s, v, along);
  const bytes = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    if (s.relief[i] === bare) continue;
    bytes.set([s.colour[i * 3], s.colour[i * 3 + 1], s.colour[i * 3 + 2], 255], i * 4);
  }
  return { bytes, width, height };
}

/**
 * the vault: darker earth in torn rings, stones in it, and the ragged dark rim of the slit the beam comes in by. no root is painted on it: the roots under the vault have bodies
 * (tubes.ts). a column is x from the west, a row z from the south
 */
export const VAULT = spec("burrow.sheet.vault", (HALL.w + 2) * PX, (HALL.h + 2) * PX, (s) => {
  const rng = makeRng(159);
  earth(s, P.VAULT, 159, "rings");
  stones(s, rng, WALL_STONES[0] + 5, 6);
  // the slit: the earth round it is torn and dark
  const crack = ch(P.EARTH.crack);
  const [x0, x1] = [fromWest(SLIT.x0) * PX, fromWest(SLIT.x1) * PX];
  const [y0, y1] = [(EDGE.south + 1 - SLIT.z1) * PX, (EDGE.south + 1 - SLIT.z0) * PX];
  for (let x = x0 - 5; x < x1 + 5; x++) for (let y = y0 - 5; y < y1 + 5; y++) if (Math.max(x0 - x, x - x1, y0 - y, y - y1) < rng() * 5) s.put(x, y, crack, 0.92, 0.02);
});

type BankPlan = { id: string; seed: number; deep: number; moss: number; pebbles: number; edge: "first" | "last"; trails: readonly (readonly [number, number, number, number])[] };

/** the top of a bank: trodden earth, a darker wet strip and moss at the water, moss in patches, pebbles, and (on the near bank) the marks of feet along the ways one walks */
function bank(plan: BankPlan): HallSheet {
  const [w, h] = [HALL.w * PX, plan.deep * PX];
  return spec(`burrow.sheet.${plan.id}`, w, h, (s) => {
    const rng = makeRng(plan.seed);
    earth(s, P.TRODDEN, plan.seed, null);
    const [wet, print] = [ch(P.WET.dark), ch(P.TRODDEN.crack)];
    const edgeRow = (k: number): number => (plan.edge === "first" ? k : h - 1 - k);
    for (let x = 0; x < w; x++) {
      const deep = 4 + noise(x / 17, 0.5, plan.seed) * 9;
      for (let k = 0; k < deep; k++) s.put(x, edgeRow(k), wet, 0.75 - (k / deep) * 0.6);
      // the wet strip at the water shines, a block and a half wide: most at the water
      for (let k = 0; k < WET_WIDE; k++) s.gloss[edgeRow(k) * w + x] = GLOSS.wet * (1 - k / WET_WIDE) ** 0.7;
    }
    for (let n = 0; n < plan.pebbles; n++) stone(s, rng() * w, rng() * h, 1.2 + rng() * 2.6, 1 + rng() * 1.8);
    // the marks of feet: two rows of small dark ovals, left and right in turn, along each way
    for (const [ax, ay, bx, by] of plan.trails) {
      const n = Math.round(Math.hypot(bx - ax, by - ay) / 7);
      const [nx, ny] = [-(by - ay), bx - ax].map((v) => v / Math.hypot(bx - ax, by - ay));
      for (let i = 0; i < n; i++) {
        const side = i % 2 === 0 ? 2.6 : -2.6;
        const [cx, cy] = [ax + ((bx - ax) * i) / n + nx * side + (rng() - 0.5) * 1.5, ay + ((by - ay) * i) / n + ny * side + (rng() - 0.5)];
        s.blot(cx, cy, Math.abs(bx - ax) > Math.abs(by - ay) ? 2.6 : 1.4, Math.abs(bx - ax) > Math.abs(by - ay) ? 1.4 : 2.6, (x, y) => s.put(x, y, print, 0.62, 0.08));
      }
    }
    for (let n = 0; n < plan.moss; n++) {
      const atEdge = rng() < 0.45;
      mossBlot(s, rng, rng() * w, atEdge ? edgeRow(4 + rng() * 6) : rng() * h, 9 + rng() * 14, 5 + rng() * 6);
    }
  });
}

/** the near bank (a column is x from the west, a row z from the river to the south wall): much moss, and the ways trodden from the foot of the stair east to the steps of the shoal and west along the water */
export const NEAR_BANK = bank({
  id: "bank.near",
  seed: 271,
  deep: BANK.depth,
  moss: 15,
  pebbles: 30,
  edge: "first",
  trails: [
    [23.2 * PX, 2.9 * PX, 28.4 * PX, 0.7 * PX],
    [21.4 * PX, 2.6 * PX, 7 * PX, 1.2 * PX],
    [7 * PX, 1.2 * PX, 1 * PX, 0.9 * PX],
  ],
});
/** the far bank (a row is z from the north wall to the river): bare, few patches of moss, many pebbles */
export const FAR_BANK = bank({ id: "bank.far", seed: 613, deep: RIVER_ZONE.z0 - EDGE.north, moss: 5, pebbles: 60, edge: "last", trails: [] });

/** the side of a bank over the water (`high` blocks of it, of which `wet` are under the top of the water): wet dark earth, moss that hangs over its edge and climbs from the water, thin roots that hang */
export function bankSide(id: string, seed: number, high: number, wet: number): HallSheet {
  return spec(`burrow.sheet.${id}`, HALL.w * PX, Math.round(high * PX), (s) => {
    const rng = makeRng(seed);
    earth(s, P.WET, seed, null);
    s.gloss.fill(GLOSS.side);
    for (let n = 0; n < 10; n++) stone(s, rng() * s.w, rng() * s.h, 2 + rng() * 3, 1.5 + rng() * 2);
    for (let n = 0; n < 9; n++) rootTree(s, rng, rng() * s.w, -1, Math.PI / 2 + (rng() - 0.5) * 0.8, 10 + rng() * 26, 0.8 + rng() * 1.2, [-0.25, 0.97], 0);
    const line = s.h - Math.round(wet * PX);
    bloom(s, rng, () => line, 14, seed);
    // the moss of the bank's top hangs over its edge, a cushion here and there
    for (let x = rng() * 30; x < s.w; x += 24 + rng() * 50) mossBlot(s, rng, x, 0, 8 + rng() * 13, 3 + rng() * 6);
  });
}

type Grain = { furrows: number; knots: number; bloom: number };
/** bark with its furrows along the sheet: a speckled body, furrows that break and step aside with a light ridge beside them, a grey bloom in blots, knots */
function barkOn(s: Sheet, rng: () => number, g: Grain, tones: { body: number; furrow: number; ridge: number; bloom: number; ring: number } = P.BARK): void {
  const [body, furrow, ridge, grey, ring] = [tones.body, tones.furrow, tones.ridge, tones.bloom, tones.ring].map(ch);
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const d = (rng() - 0.5) * 18;
      s.put(x, y, [body[0] + d, body[1] + d, body[2] + d], 1, 0.5 + d / 180, GLOSS.bark);
    }
  }
  for (let n = 0; n < g.bloom; n++) {
    const [cx, cy] = [rng() * s.w, rng() * s.h];
    s.blot(cx, cy, 3 + rng() * 5, 2 + rng() * 3, (x, y) => rng() < 0.8 && s.put(x, y, grey, 0.4));
  }
  for (let row = 0; row < g.furrows; row++) {
    let y = Math.floor((row + 0.5) * (s.h / g.furrows) + (rng() - 0.5) * 3);
    for (let x = 0; x < s.w; ) {
      const run = 5 + Math.floor(rng() * 12);
      // (a furrow is cut to the full depth, and a ridge of bark beside it stands out and shines a little)
      for (let k = 0; k < run && x < s.w; k++, x++) s.put(x, y, furrow, 0.85, 0.02, 0);
      if (rng() < 0.55) for (let k = 0; k < 3 + Math.floor(rng() * 5); k++) s.put(x - Math.floor(run / 2) + k, y + 1, ridge, 0.8, 0.85, GLOSS.ridge);
      x += rng() < 0.5 ? 1 + Math.floor(rng() * 2) : 0;
      y += rng() < 0.35 ? (rng() < 0.5 ? -1 : 1) : 0;
    }
  }
  for (let n = 0; n < g.knots; n++) {
    const [cx, cy, r] = [rng() * s.w, rng() * s.h, 2 + rng() * 2];
    s.blot(cx, cy, r + 1.5, r, (x, y, _u, _v, d) => s.put(x, y, d > 0.6 ? ring : d > 0.3 ? ridge : furrow, 0.9, d > 0.6 ? 0.2 : 0.9));
  }
}

/** how many blocks the sheet of bark of the big roots is across; it repeats */
export const BARK_BLOCKS = 4;
/** the earth of the ledge on the far bank, its sides and its top: sheets that repeat, 4 blocks each way, laid by the place of a face in the hall as the bark is */
export const EARTH_TILE = spec("burrow.sheet.earth-tile", BARK_BLOCKS * PX, BARK_BLOCKS * PX, (s) => earth(s, P.EARTH, 271, "wall"), { wraps: true });
export const TRODDEN_TILE = spec("burrow.sheet.trodden-tile", BARK_BLOCKS * PX, BARK_BLOCKS * PX, (s) => earth(s, P.TRODDEN, 389, null), { wraps: true });
/** the bark of the big roots, its furrows along the sheet (the bodies lay it along themselves, build.ts) */
export const BARK = spec("burrow.sheet.bark", BARK_BLOCKS * PX, BARK_BLOCKS * PX, (s) => barkOn(s, makeRng(77), { furrows: BARK_BLOCKS * 3, knots: 0, bloom: 8 }), { wraps: true, strength: 3 });

/**
 * the root one goes up by, the same sheet of bark with the light inside it: its body is deep amber, its furrows are the light itself, and flakes of dark bark lie on it. the amber is the
 * amber of the old stump above (world/palette.ts): the root is the stump's own
 */
export const ROOT_UP = spec(
  "burrow.sheet.root-up",
  BARK_BLOCKS * PX,
  BARK_BLOCKS * PX,
  (s) => barkOn(s, makeRng(55), { furrows: BARK_BLOCKS * 3, knots: 0, bloom: 26 }, { body: W.BLOCK_AMBER, furrow: W.BLOCK_AMBER_GLOW, ridge: W.BLOCK_AMBER_LIGHT, bloom: P.BARK.furrow, ring: W.BLOCK_AMBER_DEEP }),
  { wraps: true },
);

/** the top of the platform, a great flat root: bark worn light where one stands, moss along the walls it grows out of (the west and the south), a dark rim at its free edges */
export const PLATFORM_TOP_SHEET = spec("burrow.sheet.platform", PLATFORM.wide * PX, PLATFORM.deep * PX, (s) => {
  const rng = makeRng(401);
  barkOn(s, rng, { furrows: PLATFORM.deep * 3, knots: 0, bloom: 5 });
  const [worn, ring] = [ch(P.BARK.worn), ch(P.BARK.ring)];
  for (let n = 0; n < 30; n++) s.blot(s.w * (0.3 + rng() * 0.6), s.h * (0.1 + rng() * 0.6), 4 + rng() * 7, 1 + rng() * 1.5, (x, y) => rng() < 0.7 && s.put(x, y, worn, 0.5, 0.7, GLOSS.worn));
  for (let n = 0; n < 6; n++) mossBlot(s, rng, n % 2 ? rng() * 5 : rng() * s.w * 0.6, n % 2 ? rng() * s.h : s.h - rng() * 5, 6 + rng() * 7, 4 + rng() * 4);
  for (let x = 0; x < s.w; x++) for (let k = 0; k < 2; k++) s.put(x, k, ring, 0.7 - k * 0.3, 0.2);
  for (let y = 0; y < s.h; y++) for (let k = 0; k < 2; k++) s.put(s.w - 1 - k, y, ring, 0.7 - k * 0.3, 0.2);
});

/** a tread of the stair (a column is x: the stair goes down to the east; a row is z): bark worn light in the middle, a light worn nose at its east edge, dark under the rise of the tread above */
export const TREAD = spec("burrow.sheet.tread", PX, 2 * PX, (s) => {
  const rng = makeRng(88);
  barkOn(s, rng, { furrows: 5, knots: 0, bloom: 1 });
  const [worn, ring] = [ch(P.BARK.worn), ch(P.BARK.ring)];
  for (let y = 0; y < s.h; y++) {
    const middle = 1 - Math.abs(y / s.h - 0.5) * 2;
    for (let x = 4; x < s.w; x++) if (rng() < middle * 0.75) s.put(x, y, worn, 0.45, 0.7, GLOSS.worn);
    s.put(s.w - 1, y, worn, 0.9, 0.9, GLOSS.worn);
    s.put(s.w - 2, y, worn, 0.5, 0.8, GLOSS.worn);
    s.put(0, y, ring, 0.85, 0.1);
    s.put(1, y, ring, 0.45, 0.2);
  }
  mossBlot(s, rng, 5, s.h - 2, 5, 2.5);
});

/** a step out of the water at the shoal, a root 3 blocks long and half a block deep: bark, its edge toward the water worn light */
export const OUT_STEP = spec("burrow.sheet.out-step", 3 * PX, PX / 2, (s) => {
  barkOn(s, makeRng(91), { furrows: 2, knots: 0, bloom: 2 });
  const worn = ch(P.BARK.worn);
  for (let x = 0; x < s.w; x++) s.put(x, 0, worn, 0.8, 0.9);
});

/** the thick cushion of moss under the stair, `wide` blocks by `deep`: soft heaps of three greens */
const cushion = (id: string, wide: number, deep: number, seed: number): TextureSpec =>
  spec(
    `burrow.sheet.${id}`,
    wide * PX,
    deep * PX,
    (s) => {
      const [dark, body, light, tip] = [P.MOSS.deep, P.MOSS.body, P.MOSS.light, P.MOSS.tip].map(ch);
      for (let y = 0; y < s.h; y++) {
        for (let x = 0; x < s.w; x++) {
          const n = 0.6 * noise(x / 6, y / 6, seed) + 0.4 * noise(x / 2.4, y / 2.4, seed + 6);
          const c = hs(x * 7, y * 3) < 0.05 ? tip : n < 0.38 ? dark : n < 0.62 ? body : light;
          s.put(x, y, c, 1, clamp(n));
        }
      }
    },
    { strength: 4 },
  );
export const CUSHION = cushion("cushion", 3, 2, 31);
export const CUSHION_HEAP = cushion("cushion-heap", 2, 1, 47);

/* ---------- the pictures the water's own light is drawn with (life.ts): bytes of one sheet that repeats, red green blue and all ---------- */

/** the net of glints the water throws: bright lines between cells, as light through moving water lies on a wall */
export function netPixels(side: number, cells: number, seed: number): Uint8Array {
  const rng = makeRng(seed);
  const points = Array.from({ length: cells }, () => [rng(), rng()] as const);
  const px = new Uint8Array(side * side * 4);
  const near = (a: number, b: number): number => Math.min(Math.abs(a - b), 1 - Math.abs(a - b));
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      let [first, second] = [9, 9];
      for (const [cx, cy] of points) {
        const d = Math.hypot(near((x + 0.5) / side, cx), near((y + 0.5) / side, cy));
        if (d < first) [first, second] = [d, first];
        else if (d < second) second = d;
      }
      // (soft: a line of the net is wide and fades to its sides, it is no bright wire)
      const v = Math.round(255 * clamp(1 - (second - first) * Math.sqrt(cells) * 1.5) ** 1.7);
      px.set([v, v, v, 255], (y * side + x) * 4);
    }
  }
  return px;
}
