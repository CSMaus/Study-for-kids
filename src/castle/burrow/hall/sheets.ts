import * as W from "@/world/palette";
import { makeRng } from "@/world/rng";
import { ch, type Rgb } from "../../kit/color";
import { hs } from "../../kit/hash";
import type { Texel, TextureSpec } from "../../types";
import { BANK, EDGE, HALL, PLATFORM, RIVER, RIVER_ZONE, SLIT } from "./data";
import * as P from "./palette";
import { DROP_END, WALL_HITS, type WallHit } from "./ribs";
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
  constructor(
    readonly w: number,
    readonly h: number,
    /** the sheet repeats: what is painted past an edge comes in at the other */
    readonly wraps = false,
  ) {
    this.colour = new Float32Array(w * h * 3);
    this.relief = new Float32Array(w * h).fill(0.3);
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

  put(x: number, y: number, c: Rgb, alpha = 1, relief?: number): void {
    const i = this.at(x, y);
    if (i < 0) return;
    for (let k = 0; k < 3; k++) this.colour[i * 3 + k] = this.colour[i * 3 + k] * (1 - alpha) + c[k] * alpha;
    if (relief !== undefined) this.relief[i] = relief;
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

/** a sheet as the kit takes a texture: it is painted when its first pixel is asked for, and let go of when its last one was given */
function spec(id: string, w: number, h: number, paint: (s: Sheet) => void, o: { strength?: number; wraps?: boolean } = {}): TextureSpec {
  let sheet: Sheet | null = null;
  const texel = (x: number, y: number): Texel => {
    if (!sheet) {
      sheet = new Sheet(w, h, o.wraps);
      paint(sheet);
    }
    const i = y * w + x;
    const out: Texel = [sheet.colour[i * 3], sheet.colour[i * 3 + 1], sheet.colour[i * 3 + 2], sheet.relief[i]];
    if (x === w - 1 && y === h - 1) sheet = null;
    return out;
  };
  return { id, width: w, height: h, texel, strength: o.strength ?? 2.6, noise: 2 };
}

type Tones = { deep: number; dark: number; body: number; light: number; crumb: number; crack: number };

/** the earth: four tones in soft blots of two sizes, crumbs and little holes, and (on a wall) thin darker layers that lie across it */
function earth(s: Sheet, tones: Tones, seed: number, strata: boolean): void {
  const tone = [tones.deep, tones.dark, tones.body, tones.light].map(ch);
  const [crumb, crack] = [ch(tones.crumb), ch(tones.crack)];
  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      const n = 0.56 * noise(x / 27, y / 27, seed) + 0.36 * noise(x / 9, y / 9, seed + 7) + 0.08 * noise(x / 3.3, y / 3.3, seed + 13);
      let k = n < 0.4 ? 0 : n < 0.5 ? 1 : n < 0.6 ? 2 : 3;
      let relief = 0.18 + n * 0.3;
      if (strata && (y + 6 * noise(x / 31, 0.5, seed + 3)) % 43 < 1.3 && hs(x + seed, y) < 0.85) {
        k = Math.max(0, k - 1);
        relief -= 0.1;
      }
      const speck = hs(x * 3 + seed, y * 5);
      if (speck < 0.006) s.put(x, y, crumb, 1, relief + 0.2);
      else if (speck < 0.014) s.put(x, y, crack, 1, relief - 0.15);
      else s.put(x, y, tone[k], 1, relief);
    }
  }
}

/** a stone in the earth, or a pebble: light at its upper left, dark at its foot, a shadow under it */
function stone(s: Sheet, cx: number, cy: number, rx: number, ry: number): void {
  const [dark, body, light, under] = [ch(P.STONE.dark), ch(P.STONE.body), ch(P.STONE.light), ch(P.EARTH.crack)];
  s.blot(cx, cy + 1, rx, ry, (x, y) => s.put(x, y, under, 0.6));
  s.blot(cx, cy, rx, ry, (x, y, u, v) => s.put(x, y, v - u * 0.4 < -0.3 ? light : v > 0.35 ? dark : body, 1, 0.8 - (u * u + v * v) * 0.3));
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
        s.put(px, py, c, edge ? 0.8 : 1, edge ? 0.25 : 0.95);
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
    s.put(x, y, c, 0.94, 0.55 + (1 - d) * 0.35 + rng() * 0.1);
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
  /** the columns the big roots of the vault come down the wall at, and the height they end at: a painted root goes on from each */
  drops: readonly number[];
  dropEnd: number;
  /** the name of the wall for the veins of crystal (none: it has no vein), and the place on its sheet, in blocks, of a place along the wall */
  vein: VeinWall | null;
  along: (at: number) => number;
};

/** a wall: the earth in layers, stones, roots that come down from the vault and weave across, the veins of crystal, the bloom at its foot */
function wall(plan: WallPlan): TextureSpec {
  const [w, h] = [plan.long * PX, Math.round(WALL_HIGH * PX)];
  return spec(`burrow.sheet.${plan.id}`, w, h, (s) => {
    const rng = makeRng(plan.seed);
    earth(s, P.EARTH, plan.seed, true);
    for (let n = 0; n < plan.long * 0.4; n++) stone(s, rng() * w, rng() * h, 2 + rng() * 4, 1.5 + rng() * 2.5);
    // (the water lights a wall from below: the under side of a root is its light one)
    const lit: [number, number] = [-0.25, 0.97];
    // thin roots that weave across, under the others
    // (few, so the earth between the big roots is calm)
    for (let n = 0; n < 3; n++) rootTree(s, rng, rng() * w, rowOf(13 - rng() * 8), (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 0.9, 70 + rng() * 110, 1.2 + rng() * 1, lit, 0);
    // the roots that come down from the vault
    for (let n = 0; n < plan.long / 9; n++) rootTree(s, rng, rng() * w, -2, Math.PI / 2 + (rng() - 0.5) * 0.7, 90 + rng() * 120, 3 + rng() * 2.5, lit, 1);
    // the big roots of the vault go on down the wall, painted, from where their bodies end
    for (const column of plan.drops) rootTree(s, rng, column * PX, rowOf(plan.dropEnd) - 3, Math.PI / 2 + (rng() - 0.5) * 0.3, 110 + rng() * 60, 6.5 + rng() * 1.5, lit, 1);
    for (const v of VEINS) if (v.wall === plan.vein) vein(s, v, plan.along);
    bloom(s, rng, (c) => rowOf(plan.floor(c)), 16, plan.seed);
  });
}

/** the place along the south wall of a place along x, and along the west wall of a place along z: the face of each is seen from the other side, so its sheet runs the other way */
const fromEast = (x: number): number => EDGE.east + 1 - x;
const fromSouth = (z: number): number => EDGE.south - z;
const fromNorth = (z: number): number => z - EDGE.north;
const fromWest = (x: number): number => x - (EDGE.west - 1);

/** the places along a wall where a rib of the vault comes down it (ribs.ts), as places on the wall's sheet */
const dropsOf = (wall: WallHit["wall"], along: (at: number) => number): number[] => WALL_HITS.filter((h) => h.wall === wall).map((h) => along(h.at));

export const NORTH_WALL = wall({
  id: "north",
  seed: 311,
  long: HALL.w + 2,
  floor: () => 0,
  drops: dropsOf("n", fromWest),
  dropEnd: DROP_END,
  vein: "n",
  along: fromWest,
});
export const SOUTH_WALL = wall({
  id: "south",
  seed: 523,
  long: HALL.w + 2,
  floor: () => BANK.top,
  drops: dropsOf("s", fromEast),
  dropEnd: DROP_END,
  vein: null,
  along: fromEast,
});
export const WEST_WALL = wall({
  id: "west",
  seed: 733,
  long: HALL.h,
  floor: (c) => floorAtZ(EDGE.south - c / PX),
  drops: dropsOf("w", fromSouth),
  dropEnd: DROP_END,
  vein: "w",
  along: fromSouth,
});
export const EAST_WALL = wall({
  id: "east",
  seed: 947,
  long: HALL.h,
  floor: (c) => floorAtZ(EDGE.north + c / PX),
  drops: dropsOf("e", fromNorth),
  dropEnd: DROP_END,
  vein: "e",
  along: fromNorth,
});

/** the vault: darker earth, roots that run over it every way and weave, and the ragged dark rim of the slit the beam comes in by. a column is x from the west, a row z from the south */
export const VAULT = spec("burrow.sheet.vault", (HALL.w + 2) * PX, (HALL.h + 2) * PX, (s) => {
  const rng = makeRng(159);
  earth(s, P.VAULT, 159, false);
  for (let n = 0; n < 10; n++) stone(s, rng() * s.w, rng() * s.h, 2 + rng() * 4, 2 + rng() * 3);
  // (the river lies under the middle of the vault: a root's side toward it is its light one. the light is taken as coming from the north-east of the sheet for all)
  const lit: [number, number] = [0.5, -0.86];
  for (let n = 0; n < 4; n++) rootTree(s, rng, rng() * s.w, rng() * s.h, rng() * Math.PI * 2, 90 + rng() * 150, 1.2 + rng() * 1, lit, 0);
  for (let n = 0; n < 7; n++) {
    const side = Math.floor(rng() * 4);
    const [x, y, a] = side === 0 ? [0, rng() * s.h, 0] : side === 1 ? [s.w, rng() * s.h, Math.PI] : side === 2 ? [rng() * s.w, 0, Math.PI / 2] : [rng() * s.w, s.h, -Math.PI / 2];
    rootTree(s, rng, x, y, a + (rng() - 0.5) * 0.9, 140 + rng() * 220, 3 + rng() * 3, lit, 1);
  }
  // the slit: the earth round it is torn and dark
  const crack = ch(P.EARTH.crack);
  const [x0, x1] = [fromWest(SLIT.x0) * PX, fromWest(SLIT.x1) * PX];
  const [y0, y1] = [(EDGE.south + 1 - SLIT.z1) * PX, (EDGE.south + 1 - SLIT.z0) * PX];
  for (let x = x0 - 5; x < x1 + 5; x++) for (let y = y0 - 5; y < y1 + 5; y++) if (Math.max(x0 - x, x - x1, y0 - y, y - y1) < rng() * 5) s.put(x, y, crack, 0.92, 0.02);
});

type BankPlan = { id: string; seed: number; deep: number; moss: number; pebbles: number; edge: "first" | "last"; trails: readonly (readonly [number, number, number, number])[] };

/** the top of a bank: trodden earth, a darker wet strip and moss at the water, moss in patches, pebbles, and (on the near bank) the marks of feet along the ways one walks */
function bank(plan: BankPlan): TextureSpec {
  const [w, h] = [HALL.w * PX, plan.deep * PX];
  return spec(`burrow.sheet.${plan.id}`, w, h, (s) => {
    const rng = makeRng(plan.seed);
    earth(s, P.TRODDEN, plan.seed, false);
    const [wet, print] = [ch(P.WET.dark), ch(P.TRODDEN.crack)];
    const edgeRow = (k: number): number => (plan.edge === "first" ? k : h - 1 - k);
    for (let x = 0; x < w; x++) {
      const deep = 4 + noise(x / 17, 0.5, plan.seed) * 9;
      for (let k = 0; k < deep; k++) s.put(x, edgeRow(k), wet, 0.75 - (k / deep) * 0.6);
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
export function bankSide(id: string, seed: number, high: number, wet: number): TextureSpec {
  return spec(`burrow.sheet.${id}`, HALL.w * PX, Math.round(high * PX), (s) => {
    const rng = makeRng(seed);
    earth(s, P.WET, seed, true);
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
      s.put(x, y, [body[0] + d, body[1] + d, body[2] + d], 1, 0.5 + d / 90);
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
      for (let k = 0; k < run && x < s.w; k++, x++) s.put(x, y, furrow, 0.85, 0.12);
      if (rng() < 0.55) for (let k = 0; k < 3 + Math.floor(rng() * 5); k++) s.put(x - Math.floor(run / 2) + k, y + 1, ridge, 0.8, 0.85);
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
export const EARTH_TILE = spec("burrow.sheet.earth-tile", BARK_BLOCKS * PX, BARK_BLOCKS * PX, (s) => earth(s, P.EARTH, 271, true), { wraps: true });
export const TRODDEN_TILE = spec("burrow.sheet.trodden-tile", BARK_BLOCKS * PX, BARK_BLOCKS * PX, (s) => earth(s, P.TRODDEN, 389, false), { wraps: true });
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
  for (let n = 0; n < 30; n++) s.blot(s.w * (0.3 + rng() * 0.6), s.h * (0.1 + rng() * 0.6), 4 + rng() * 7, 1 + rng() * 1.5, (x, y) => rng() < 0.7 && s.put(x, y, worn, 0.5, 0.7));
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
    for (let x = 4; x < s.w; x++) if (rng() < middle * 0.75) s.put(x, y, worn, 0.45, 0.7);
    s.put(s.w - 1, y, worn, 0.9, 0.9);
    s.put(s.w - 2, y, worn, 0.5, 0.8);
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
