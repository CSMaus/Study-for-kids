import type { Pt } from "./core";
import type { AtlasMountain, AtlasRect } from "./types";

/**
 * the mountain of the dragons in the pixel manner of the land (land.ts): the rock is drawn from its own heights, seen a little from the south as an old map draws a mountain, so its peaks stand up
 * over what lies behind them, each crest in ink, its west side lit and its east side hatched, snow on the tops; and in it the dwelling: the terraces paved with stone, the paths, the stairs
 * step by step, the hot pool with the water falling to it. it is painted into a picture of its own, in steps; a cell with no rock on it is 0
 */

type Field = { F: AtlasRect; ppb: number; W: number; H: number };
type Paints = Record<"ink" | "rock" | "rockL" | "rockD" | "snow" | "hill" | "hillLight" | "hatch" | "paved" | "pavedD" | "road" | "pebL" | "pebD" | "water" | "shallow" | "foam", number>;
type Chance = { hash(x: number, y: number, s: number): number; noise(x: number, y: number, s: number): number; bayer: readonly number[] };

/** the heights, in blocks: under `none` there is no rock, up to `foot` it is a green hill, over `snow` (and up to `drift` more, by chance) snow lies */
const HIGH = { none: 0.7, foot: 4, snow: 42, drift: 12 } as const;
/** how uneven the rock is made between the heights that are told: by this many blocks, no more than this share of its height, in grains of this many blocks */
const ROUGH = { most: 3.2, share: 0.3, grain: 2.2 } as const;
/**
 * the light comes from the west and a little (`north`) from the north, for the sides that are seen are the south ones and they are not to lie all in the shade: how far the heights are looked
 * at on both sides, and how steep a side is before it is wholly lit or wholly dark
 */
const LIGHT = { reach: 1.4, north: 0.15, steep: 5, lit: 0.1, dark: -0.35, deep: -0.9 } as const;
const SEED = 29;
/** what a cell of the dwelling is */
const PAVED = 1,
  EARTH = 2,
  STEP = 3,
  WATER = 4,
  FALLS = 5;

export function* paintRock(mountain: AtlasMountain, { F, ppb, W, H }: Field, P: Paints, { hash, noise, bayer }: Chance): Generator<void, Uint32Array> {
  const out = new Uint32Array(W * H);
  const R = mountain.relief;
  const high = R.rows.map((row) => Array.from(row, (c) => parseInt(c, 36) * R.step));
  const told = (j: number, i: number): number => high[j]?.[i] ?? 0;
  const height = (x: number, z: number): number => {
    const a = (x - R.x0) / R.cell - 0.5,
      b = (z - R.z0) / R.cell - 0.5;
    const i = Math.floor(a),
      j = Math.floor(b),
      u = a - i,
      v = b - j;
    const h = (told(j, i) * (1 - u) + told(j, i + 1) * u) * (1 - v) + (told(j + 1, i) * (1 - u) + told(j + 1, i + 1) * u) * v;
    return h <= 0 ? 0 : h + (noise(x / ROUGH.grain, z / ROUGH.grain, SEED) - 0.5) * Math.min(ROUGH.most, h * ROUGH.share);
  };
  const colour = (px: number, py: number, x: number, z: number, h: number): number => {
    const lean = (height(x + LIGHT.reach, z + LIGHT.reach * LIGHT.north) - height(x - LIGHT.reach, z - LIGHT.reach * LIGHT.north)) / LIGHT.steep + bayer[(py & 3) * 4 + (px & 3)] * 0.3;
    const hatched = (px - py + 4096) % 3 === 0;
    if (h > HIGH.snow + noise(x / 5, z / 5, SEED + 1) * HIGH.drift) return lean > LIGHT.dark ? P.snow : hatched ? P.rock : P.rockL;
    if (h < HIGH.foot) return lean > LIGHT.dark ? P.hillLight : hatched ? P.hatch : P.hill;
    if (lean > LIGHT.lit) return hash(px, py, SEED + 2) < 0.04 ? P.rock : P.rockL;
    if (lean > LIGHT.dark) return P.rock;
    return lean > LIGHT.deep && !hatched ? P.rock : P.rockD;
  };

  /* the rock, column by column from the south: what stands nearer hides what lies behind it, and each crest that hides something is a line of ink */
  const from = Math.max(0, Math.floor((R.x0 - F.x0) * ppb)),
    to = Math.min(W, Math.ceil((R.x0 + (high[0]?.length ?? 0) * R.cell - F.x0) * ppb));
  const first = Math.min(Math.ceil((R.z0 + high.length * R.cell - F.z0) * ppb), H + Math.ceil(36 * R.step * R.tilt * ppb));
  for (let px = from; px < to; px++) {
    const x = F.x0 + (px + 0.5) / ppb;
    let seen = first,
      hidden = false,
      stood = false;
    const crest = (): void => {
      if (seen - 1 >= 0 && seen - 1 < H) out[(seen - 1) * W + px] = P.ink;
    };
    for (let py = first - 1; py >= 0; py--) {
      const z = F.z0 + (py + 0.5) / ppb;
      const h = height(x, z);
      if (h < HIGH.none) {
        if (stood && py < seen) crest();
        if (py < seen) {
          // (the line of ink stays: the ground behind begins over it)
          seen = Math.min(seen, py);
          stood = false;
          hidden = false;
        }
        continue;
      }
      const top = Math.round(py - h * R.tilt * ppb);
      if (top >= seen) {
        hidden = true;
        continue;
      }
      const c = colour(px, py, x, z, h);
      for (let y = Math.max(0, top); y < Math.min(H, seen); y++) out[y * W + px] = c;
      if (hidden) crest();
      hidden = false;
      stood = true;
      seen = top;
    }
    if (px % 24 === 0) yield;
  }
  yield;

  /* the dwelling: what each cell of it is, the lower places first */
  const kind = new Uint8Array(W * H);
  const X = (x: number) => (x - F.x0) * ppb,
    Z = (z: number) => (z - F.z0) * ppb;
  const area = (x0: number, x1: number, y0: number, y1: number, what: number, round: boolean): void => {
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2;
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(H, Math.round(y1)); y++)
      for (let x = Math.max(0, Math.round(x0)); x < Math.min(W, Math.round(x1)); x++) {
        if (round && ((x + 0.5 - cx) / (x1 - cx)) ** 2 + ((y + 0.5 - cy) / (y1 - cy)) ** 2 > 1) continue;
        kind[y * W + x] = what;
      }
  };
  for (const p of mountain.flats) {
    const up = p.high * R.tilt;
    area(X(p.x0), X(p.x1), Z(p.z0 - up), Z(p.z1 - up), PAVED, p.round);
  }
  const line = (a: Pt, b: Pt, wide: number, what: (along: number) => number): void => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(long * ppb));
    const r = (wide / 2) * ppb;
    for (let k = 0; k <= n; k++) {
      const x = X(a[0] + ((b[0] - a[0]) * k) / n),
        y = Z(a[1] + ((b[1] - a[1]) * k) / n);
      area(x - r, x + r, y - r, y + r, what((long * k) / n), true);
    }
  };
  for (const w of mountain.ways) line(w.from, w.to, w.wide, (along) => (w.steps && Math.floor(along) % 2 === 1 ? STEP : EARTH));
  const { fall } = mountain;
  line(fall.top, fall.foot, 3, () => FALLS);
  for (const pool of mountain.pools) {
    line(fall.foot, pool.at, 1.6, () => WATER);
    area(X(pool.at[0] - pool.r), X(pool.at[0] + pool.r), Z(pool.at[1] - pool.r * 0.8), Z(pool.at[1] + pool.r * 0.8), WATER, true);
  }
  yield;

  /* a wall of dark stone under the south edge of what lies high, then the ground of the dwelling itself with its edge in ink */
  const wall = Math.max(1, Math.round(ppb * 0.9));
  for (let y = 0; y < H - 1; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (kind[i] === 0 || kind[i + W] !== 0 || out[i + W] === 0) continue;
      for (let d = 1; d <= wall && y + d < H && kind[i + d * W] === 0; d++) out[i + d * W] = d === wall ? P.ink : (x + d) % 4 === 0 ? P.ink : P.rockD;
    }
  const outside = (i: number): boolean => kind[i] === 0;
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x,
        k = kind[i];
      if (k === 0) continue;
      const wet = k === WATER || k === FALLS;
      const edge = outside(i - 1) || outside(i + 1) || outside(i - W) || outside(i + W);
      if (edge) out[i] = P.ink;
      else if (k === FALLS) out[i] = (x + (y >> 1)) % 3 === 0 ? P.shallow : P.foam;
      else if (wet) {
        const dry = [i - 1, i + 1, i - W, i + W].some((n) => kind[n] !== WATER && kind[n] !== FALLS);
        out[i] = dry ? P.ink : hash(x >> 1, y, SEED + 3) < 0.14 ? P.foam : P.water;
      } else if (k === STEP) out[i] = P.pebD;
      else if (k === EARTH) out[i] = hash(x, y, SEED + 4) < 0.08 ? P.pebL : P.road;
      else out[i] = ((x >> 1) + (y >> 1)) % 2 === 0 && hash(x >> 1, y >> 1, SEED) < 0.6 ? P.pavedD : P.paved;
    }
  return out;
}
