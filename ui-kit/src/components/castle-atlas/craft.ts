import { rng } from "./core";
import type { AtlasBookPaint } from "./types";

/**
 * the crafted stuff of the book (the owner's word of 24.12.2026, .local/game-design.md "Атлас-книга"): its leather, its old paper, the marbled paper inside the cover and the wood of the
 * desk it lies on. each is a small picture drawn once on a canvas, in big pixels, and laid as a tile enlarged without smoothing, so the book is of the game's pixels and still rich: the
 * leather has a pebbled grain with creases between its pebbles, scuffs and a sheen; the paper is mottled, with fibres and a few brown spots of age; the marbling is combed waves of four
 * paints; the desk is planks with their grain and knots. they are drawn in a free moment before the book is opened (prepare.ts) and kept by their paints.
 */

export type CraftPictures = { leather: string; paper: string; marble: string; wood: string };

const MADE = new Map<string, CraftPictures | null>();
/** the pictures of a book drawn so far, while not all are: each is drawn in a task of its own (all four at once took up to 45 ms on a slow machine, near a long task) */
const SOME = new Map<string, Partial<CraftPictures>>();
const DRAW: [keyof CraftPictures, (p: AtlasBookPaint) => string | null][] = [
  ["leather", (p) => drawLeather(p)],
  ["paper", (p) => drawPaper(p)],
  ["marble", (p) => drawMarble(p)],
  ["wood", (p) => drawWood(p)],
];

/** the pictures of a book's paints, if they are made already (else undefined) */
export function craftMade(p: AtlasBookPaint): CraftPictures | null | undefined {
  return MADE.get(JSON.stringify(p));
}

/** draws one more picture of a book's paints; true when all are made (or none can be: no canvas) */
export function craftSome(p: AtlasBookPaint): boolean {
  const key = JSON.stringify(p);
  if (MADE.has(key)) return true;
  const some = SOME.get(key) ?? {};
  SOME.set(key, some);
  const next = DRAW.find(([k]) => some[k] === undefined);
  if (next) {
    let got: string | null;
    try {
      got = next[1](p);
    } catch {
      got = null;
    }
    if (!got) {
      SOME.delete(key);
      keep(key, null);
      return true;
    }
    some[next[0]] = got;
  }
  if (DRAW.some(([k]) => some[k] === undefined)) return false;
  SOME.delete(key);
  keep(key, some as CraftPictures);
  return true;
}

function keep(key: string, made: CraftPictures | null) {
  MADE.set(key, made);
  if (MADE.size > 4) MADE.delete(MADE.keys().next().value as string);
}

/** the pictures of a book's paints: drawn now if they are not yet (a few tens of milliseconds), null where nothing can be drawn (no canvas) */
export function craftPictures(p: AtlasBookPaint): CraftPictures | null {
  while (!craftSome(p));
  return MADE.get(JSON.stringify(p)) ?? null;
}

type Px = { c: HTMLCanvasElement; g: CanvasRenderingContext2D; d: ImageData };

function pixels(w: number, h: number): Px | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = typeof c.getContext === "function" ? c.getContext("2d") : null;
  if (!g || typeof c.toDataURL !== "function" || typeof g.createImageData !== "function") return null;
  return { c, g, d: g.createImageData(w, h) };
}

const rgbOf = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const put = (px: Px, x: number, y: number, c: [number, number, number], a = 255) => {
  const i = (y * px.c.width + x) * 4;
  px.d.data[i] = Math.max(0, Math.min(255, c[0]));
  px.d.data[i + 1] = Math.max(0, Math.min(255, c[1]));
  px.d.data[i + 2] = Math.max(0, Math.min(255, c[2]));
  px.d.data[i + 3] = Math.max(0, Math.min(255, a));
};
const done = (px: Px): string => {
  px.g.putImageData(px.d, 0, 0);
  return px.c.toDataURL("image/png");
};

/** a smooth noise that goes on round at the tile's edges: a few waves of each size */
function waves(seed: number, w: number, h: number, n: number): (x: number, y: number) => number {
  const r = rng(seed);
  const list = Array.from({ length: n }, () => ({ fx: 1 + Math.floor(r() * 4), fy: 1 + Math.floor(r() * 4), p: r() * Math.PI * 2, a: 0.5 + r() }));
  const sum = list.reduce((s, q) => s + q.a, 0);
  return (x, y) => list.reduce((s, q) => s + q.a * Math.sin((x / w) * q.fx * Math.PI * 2 + (y / h) * q.fy * Math.PI * 2 + q.p), 0) / sum;
}

/** leather: pebbles of grain (cells round random points, the tile goes on round), a crease of shadow between them, a sheen on each, scuffs, and a slow light over the whole */
function drawLeather(p: AtlasBookPaint): string | null {
  const W = 96,
    H = 96;
  const px = pixels(W, H);
  if (!px) return null;
  const r = rng(7);
  const base = rgbOf(p.leather),
    light = rgbOf(p.leatherLight),
    dark = rgbOf(p.leatherDark);
  const pts = Array.from({ length: 70 }, () => [r() * W, r() * H]);
  const slow = waves(3, W, H, 5);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let d1 = Infinity,
        d2 = Infinity;
      for (const [qx, qy] of pts) {
        let dx = Math.abs(x - qx),
          dy = Math.abs(y - qy);
        if (dx > W / 2) dx = W - dx;
        if (dy > H / 2) dy = H - dy;
        const d = dx * dx + dy * dy;
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) d2 = d;
      }
      // near the line between two pebbles the leather creases
      const crease = Math.max(0, 1 - (Math.sqrt(d2) - Math.sqrt(d1)) / 1.6);
      const top = Math.max(0, 1 - Math.sqrt(d1) / 5);
      let c = mix(base, light, 0.12 + 0.22 * top + 0.12 * slow(x, y));
      c = mix(c, dark, 0.55 * crease);
      const n = (r() - 0.5) * 14;
      put(px, x, y, [c[0] + n, c[1] + n, c[2] + n]);
    }
  // scuffs: short pale strokes where the leather was rubbed
  for (let i = 0; i < 9; i++) {
    let x = r() * W,
      y = r() * H;
    const a = r() * Math.PI,
      len = 4 + r() * 9;
    for (let k = 0; k < len; k++) {
      const xi = Math.floor((x + W) % W),
        yi = Math.floor((y + H) % H);
      const j = (yi * W + xi) * 4;
      const c = mix([px.d.data[j], px.d.data[j + 1], px.d.data[j + 2]], light, 0.35);
      put(px, xi, yi, c);
      x += Math.cos(a);
      y += Math.sin(a);
    }
  }
  return done(px);
}

/** old paper, laid over the pages: clear in itself, a mottled warm tone of age, fibres, a few brown spots (as alpha over the page's own colour) */
function drawPaper(p: AtlasBookPaint): string | null {
  const W = 128,
    H = 128;
  const px = pixels(W, H);
  if (!px) return null;
  const r = rng(19);
  const tone = rgbOf(p.age),
    spot = rgbOf(p.spot);
  const slow = waves(11, W, H, 14),
    fine = waves(29, W, H, 18);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // many waves of each size, so their sum is a cloud and not a row of stripes
      const v = 0.5 + 0.4 * slow(x, y) + 0.15 * fine(x, y);
      const a = 10 + 22 * v + (r() - 0.5) * 12;
      put(px, x, y, tone, a);
    }
  // fibres: thin pale or dark hairs in the paper, faint (stronger ones read as cracks)
  for (let i = 0; i < 18; i++) {
    let x = r() * W,
      y = r() * H;
    const a = r() * Math.PI * 2,
      len = 2 + r() * 4,
      dark = r() < 0.5;
    for (let k = 0; k < len; k++) {
      put(px, Math.floor((x + W) % W), Math.floor((y + H) % H), dark ? spot : [255, 255, 255], dark ? 26 : 22);
      x += Math.cos(a);
      y += Math.sin(a);
    }
  }
  // spots of age (foxing): a few soft brown dots, one or two larger
  for (let i = 0; i < 5; i++) {
    const cx = r() * W,
      cy = r() * H,
      rad = i < 2 ? 2.5 + r() * 2 : 0.8 + r() * 1.4;
    for (let y = Math.floor(cy - rad - 1); y <= cy + rad + 1; y++)
      for (let x = Math.floor(cx - rad - 1); x <= cx + rad + 1; x++) {
        const d = Math.hypot(x - cx, y - cy) / rad;
        if (d > 1) continue;
        put(px, (x + W) % W, (y + H) % H, spot, 18 + 42 * (1 - d));
      }
  }
  return done(px);
}

/** marbled paper for the inside of the cover: bands of four paints combed into waves, as the marbler's comb draws them through the floating paint */
function drawMarble(p: AtlasBookPaint): string | null {
  const W = 96,
    H = 128;
  const px = pixels(W, H);
  if (!px) return null;
  const cols = p.marble.map(rgbOf);
  const warp = waves(5, W, H, 4),
    comb = waves(13, W, H, 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // the stripes run across, bent by a slow warp and combed into tight waves
      const u = y / H + 0.12 * warp(x, y) + 0.035 * Math.sin((x / W) * Math.PI * 2 * 6 + 3 * comb(x, y));
      const band = (((u * 9) % 1) + 1) % 1;
      const i = Math.floor(band * cols.length) % cols.length;
      const edge = Math.abs((band * cols.length) % 1 - 0.5) * 2;
      const c = mix(cols[i], cols[(i + 1) % cols.length], edge > 0.86 ? 0.35 : 0);
      put(px, x, y, c);
    }
  return done(px);
}

/** the desk: planks along it, each its own shade, with a wavy grain and a knot or two, and the dark seam between planks */
function drawWood(p: AtlasBookPaint): string | null {
  const W = 128,
    H = 64;
  const px = pixels(W, H);
  if (!px) return null;
  const r = rng(23);
  const base = rgbOf(p.wood),
    light = rgbOf(p.woodLight),
    dark = rgbOf(p.woodDark);
  const plank = 16;
  const shades = Array.from({ length: H / plank }, () => (r() - 0.5) * 0.3);
  const knots = Array.from({ length: 3 }, () => ({ x: r() * W, y: r() * H, rad: 2 + r() * 2 }));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const row = Math.floor(y / plank);
      let gy = y;
      for (const k of knots) {
        const d = Math.hypot((x - k.x) * 0.5, y - k.y);
        if (d < k.rad * 4) gy += (k.rad * 4 - d) * 0.35 * Math.sign(y - k.y || 1);
      }
      const grain = 0.5 + 0.5 * Math.sin(gy * 1.7 + Math.sin(x * 0.07 + row * 3) * 2.4);
      let c = mix(base, grain > 0.75 ? dark : light, grain > 0.75 ? (grain - 0.75) * 1.6 : (0.75 - grain) * 0.25);
      c = shades[row] > 0 ? mix(c, light, shades[row]) : mix(c, dark, -shades[row]);
      for (const k of knots) if (Math.hypot((x - k.x) * 0.6, y - k.y) < k.rad) c = mix(c, dark, 0.6);
      if (y % plank === 0) c = mix(c, dark, 0.85);
      if (y % plank === 1) c = mix(c, light, 0.25);
      const n = (r() - 0.5) * 8;
      put(px, x, y, [c[0] + n, c[1] + n, c[2] + n]);
    }
  return done(px);
}
