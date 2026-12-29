/**
 * soft sheets: the earth, the moss, the bark, the boards, the stone and the lawn as smooth (not pixel) textures with a real relief.
 * for one kind it gives, out of a seed, sheets that repeat with no seam on both edges: the colour, the height, and out of the height
 * the normals (tangent space, green up) and the roughness. pure numbers: no three.js, no page, no clock, no random numbers of its own.
 * the colours come from the caller (the palettes), a number 0xRRGGBB for each name in SOFT_TONES
 */

/** the side of a sheet */
export const SOFT_SIZE = 512;
export const SOFT_KINDS = ["earth-wall", "earth-vault", "bank", "mud-wet", "moss", "bark", "plank", "castle-stone", "lawn"] as const;
export type SoftKind = (typeof SOFT_KINDS)[number];
/** the names of the colours each kind asks for */
export const SOFT_TONES: Readonly<Record<SoftKind, readonly string[]>> = {
  "earth-wall": ["deep", "dark", "body", "light", "crumb", "crack", "stoneDark", "stone", "stoneLight", "root"],
  "earth-vault": ["deep", "dark", "body", "light", "crumb", "crack", "stoneDark", "stone", "stoneLight"],
  bank: ["deep", "dark", "body", "light", "crumb", "crack", "stoneDark", "stone", "stoneLight"],
  "mud-wet": ["deep", "dark", "body", "light", "crumb", "water", "stoneDark", "stone", "stoneLight"],
  moss: ["deep", "body", "light", "tip"],
  bark: ["body", "furrow", "ridge", "bloom", "worn", "ring"],
  plank: ["light", "body", "grain", "end", "knot", "cut"],
  "castle-stone": ["base", "seam", "high"],
  lawn: ["base", "tuft", "blade", "clover"],
};
export type SoftColors = Readonly<Record<string, number>>;
export interface SoftSheets {
  size: number;
  /** RGBA, sRGB, row 0 is v = 0 */
  color: Uint8ClampedArray;
  /** 0..1: the big forms and the fine texture together */
  height: Float32Array;
  /** the part of the height that is the fine texture of each material (signed); the big forms are height - fine */
  fine: Float32Array;
  /** RGBA (alpha 255), tangent space, green up */
  normal: Uint8ClampedArray;
  /** 0 a mirror .. 1 matt */
  rough: Float32Array;
}

// the hash and the noise
const TWO32 = 4294967296;
const H1 = 374761393;
const H2 = 668265263;
const H3 = 1274126177;
const H4 = 2246822519;
const TAU = Math.PI * 2;
const DIRS = 64;
const PERLIN_GAIN = 1.5;
const OCTAVE_SALT = 17;
const SALT = 1013;
const SCATTER_SALT = 53;
const JITTER = 0.6;
const MASK16 = 65535;
const P16 = 65536;
const MASK10 = 1023;
const P10 = 1024;
const P12 = 4096;
const CELLS = 9;
const FAR = 9;
const BYTE = 255;
const HALF_BYTE = 127.5;
// the shade of the hollows, baked into the colour
const CAVITY_RADIUS = 5;
const CAVITY_MAX = 0.6;
const DIAGONAL = 0.7;
const RING = 8;
// a stone in the earth
const STONE = {
  wobble: 0.45, rim: 1.35, rimShade: 0.5, cover: 0.3, dark: 0.85, tone: 0.4, topLight: 0.12, rough: 0.6, mottleF: 24, mottle: 0.12,
  flat: 1.1, flatVar: 0.9, smooth: 0.92, dentF: 7, dentFrom: 0.3, dentTo: 0.75, dent: 0.07, crackF: 4, crackW: 0.028, crack: 0.09, maskF: 3, maskTo: 0.45,
  dentSalt: 20, crackSalt: 21, maskSalt: 22,
} as const;
/** the fine texture takes this part of the swing of the big forms at most, and is smoothed once before the normals are taken */
export const SOFT_FINE_SHARE = 0.13;
const BLUR = 9;

const W = {
  depth: 24, cavity: 1.3, layers: 4, warpF: 2, warpOct: 3, warp: 0.7, band: 0.25, grooveW: 0.08, groove: 0.1, grooveTint: 0.5,
  clodF: 5, clodOct: 2, clod: 0.22, mottle: 0.55, grainF: 26, crumbF: 13, grain: 0.05, speck: 0.3, speckTint: 1.2, level: 0.34, rough: 0.96,
  crackF: 3, crackOct: 3, crackW: 0.03, crackDeep: 0.26, maskF: 2, crackFrom: 0, crackTo: 0.3,
  rootF: 4, rootOct: 2, rootW: 0.022, rootLift: 0.1, rootFrom: 0.05, rootTo: 0.3, rootRough: 0.8,
  bigN: 3, big: { chance: 0.36, min: 0.24, max: 0.4, lift: 0.5 }, smallN: 7, small: { chance: 0.3, min: 0.18, max: 0.38, lift: 0.26 },
} as const;
const V = {
  depth: 24, cavity: 1.4, level: 0.22, lowF: 3, lowOct: 2, low: 0.16, grainF: 30, grain: 0.05, speck: 0.32, speckTint: 1,
  clodN: 6, clodMin: 0.4, clodMax: 0.62, clodWobble: 0.4, clodLift: 0.34, crumbN: 14, crumbChance: 0.6, crumbLift: 0.14, gapFrom: 0.8, gapTo: 1.15, gapTint: 0.7,
  rough: 0.97, stoneN: 4, stone: { chance: 0.28, min: 0.22, max: 0.4, lift: 0.36 },
} as const;
const B = {
  depth: 18, cavity: 1.2, level: 0.36, lowF: 3, lowOct: 2, low: 0.1, toneF: 2, toneOct: 3, tone: 0.9, grainF: 36, grain: 0.035, speck: 0.25, speckTint: 0.9,
  rough: 0.9, pressRough: 0.7, printN: 3, printChance: 0.55, printR: 0.36, printDeep: 0.16, printTint: 0.45, printSoft: 0.55,
  smallN: 11, small: { chance: 0.26, min: 0.18, max: 0.4, lift: 0.26 }, bigN: 5, big: { chance: 0.18, min: 0.25, max: 0.4, lift: 0.4 },
} as const;
/** a paw: the pad and three toes, each (x, y, half width, half height) in the radius of the print */
const PAW: readonly (readonly [number, number, number, number])[] = [[0, -0.25, 0.5, 0.42], [-0.48, 0.38, 0.2, 0.24], [0, 0.6, 0.2, 0.24], [0.48, 0.38, 0.2, 0.24]];
const M = {
  depth: 12, cavity: 0.8, lowF: 2, lowOct: 3, warpF: 3, warp: 0.07, level: 0.4, shore: 0.05, under: 0.03, grainF: 40, grain: 0.02, ripF: 12, rip: 0.02,
  rough: 0.42, roughVar: 0.12, wetRough: 0.04, waterTint: 0.55, dampFrom: 0.16, dampTint: 0.45,
  stoneN: 7, stone: { chance: 0.22, min: 0.18, max: 0.36, lift: 0.22 }, stoneDry: 0.5,
} as const;
const MS = {
  depth: 22, cavity: 1.5, bigN: 5, bigMin: 0.52, bigMax: 0.68, smallN: 11, smallChance: 0.85, smallMin: 0.4, smallMax: 0.62, wobble: 0.35, round: 0.6, small: 0.7,
  level: 0.12, lift: 0.62, fuzzF: 72, fuzz: 0.07, fineF: 144, fine: 0.03, pileFrom: 0.05, pileTo: 0.4, toneF: 2, toneOct: 3, tone: 0.3, bodyAt: 0.3, lightAt: 1.05, tipFrom: 0.15, tipTo: 0.6, tipTint: 0.75, rough: 0.97,
} as const;
const BK = {
  depth: 26, cavity: 0.55, warpF: 2, warpOct: 3, warp: 0.8, warpV: 0.3, burlN: 2, burlChance: 0.6, burlMin: 0.35, burlMax: 0.55, burlWobble: 0.3, bend: 1.4, burl: 0.2,
  fu: 11, fv: 1, second: 0.45, furrowIn: 0, furrowW: 0.3, ringIn: 0.3, ringDeep: 0.45, floor: 0.08, plate: 0.46, lumpF: 5, lump: 0.1, fibreF: 80, fibreV: 4, fibre: 0.06, fibreTone: 0.14,
  crossU: 5, crossV: 11, crossW: 0.05, cross: 0.2, crossFrom: 0, crossTo: 0.35, bloomF: 3, bloomFrom: 0.1, bloomTo: 0.5, bloom: 0.4, worn: 0.5, ringTint: 0.45,
  ridgeFrom: 0.5, rough: 0.93, wornRough: 0.7,
} as const;
const PL = {
  depth: 9, cavity: 1.1, planks: 4, gap: 0.02, bevel: 0.05, rings: 5, gu: 8, gv: 1, grainOct: 3, grainWarp: 2.4, shift: 10, sharp: 3, grainTint: 0.5, grainDeep: 0.06,
  knotChance: 0.6, knotFrom: 0.3, knotSpan: 0.4, knotStretch: 0.5, knotSize: 0.2, knotRings: 16, core: 0.07, coreIn: 0.6, knotTint: 0.3, knotLift: 0.05, coreDeep: 0.05,
  top: 0.72, step: 0.08, gapDeep: 0.62, poreF: 128, poreV: 4, pore: 0.02, slowF: 2, tone: 0.16, toneFrom: 0.92, endW: 0.2, endTint: 0.35,
  rough: 0.5, grainRough: 0.2, gapRough: 1,
} as const;
const CS = {
  depth: 15, cavity: 0.6, rows: 4, cols: 2, wobbleF: 6, wobble: 0.012, seam: 0.005, bevel: 0.018, round: 0.03, chipF: 12, chipFrom: 0.3, chipTo: 0.7, chip: 0.008,
  top: 0.58, rise: 0.12, tilt: 0.1, lowF: 4, lowOct: 2, low: 0.07, faceIn: 2, pitF: 72, pitFrom: 0.45, pitTo: 0.7, pit: 0.05, pitShade: 0.06, mortar: 0.1, mortarF: 64, mortarGrain: 0.04,
  tone: 0.75, stainF: 2, stainOct: 3, stain: 0.3, seamShade: 0.92, rough: 0.84, roughVar: 0.1, mortarRough: 0.98,
} as const;
const LN = {
  depth: 16, cavity: 1.2, layers: [38, 54], len: 0.3, lenVar: 0.25, width: 0.085, taper: 0.8, base: 0.35, level: 0.12, lift: 0.62, groundF: 32, ground: 0.08, groundShade: 0.62,
  toneF: 2, toneOct: 3, tone: 0.5, edgeShade: 0.25, tipTint: 0.6, rough: 0.82,
  cloverN: 8, cloverChance: 0.32, leaf: 0.17, leafAt: 0.2, leaves: 3, cloverH: 0.78, cloverDome: 0.16, markAt: 0.55, markW: 0.14, markTint: 0.4, cloverRough: 0.62,
} as const;

type Tone = readonly [number, number, number];
type Tones = Readonly<Record<string, Tone>>;
/** h: the big forms; f: the fine texture of the material that is here (signed, added over the forms) */
type Px = { h: number; f: number; r: number; g: number; b: number; k: number };
type Shader = (u: number, v: number, o: Px) => void;
type StoneSet = { readonly chance: number; readonly min: number; readonly max: number; readonly lift: number };

const GX = Float32Array.from({ length: DIRS }, (_, i) => Math.cos((i / DIRS) * TAU));
const GY = Float32Array.from({ length: DIRS }, (_, i) => Math.sin((i / DIRS) * TAU));

const mod = (a: number, n: number): number => ((a % n) + n) % n;
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
const salt = (seed: number, i: number): number => seed + i * SALT;

function hashInt(x: number, y: number, s: number): number {
  let h = (Math.imul(x, H1) + Math.imul(y, H2) + Math.imul(s, H3)) | 0;
  h = Math.imul(h ^ (h >>> 15), H4);
  h = Math.imul(h ^ (h >>> 13), H1);
  return (h ^ (h >>> 16)) >>> 0;
}
const hash = (x: number, y: number, s: number): number => hashInt(x, y, s) / TWO32;

/** gradient noise on a lattice that repeats every px by py cells, about -1..1 */
function noise(x: number, y: number, px: number, py: number, seed: number): number {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const xa = mod(x0, px), xb = (xa + 1) % px, ya = mod(y0, py), yb = (ya + 1) % py;
  const ka = hashInt(xa, ya, seed) & (DIRS - 1), kb = hashInt(xb, ya, seed) & (DIRS - 1);
  const kc = hashInt(xa, yb, seed) & (DIRS - 1), kd = hashInt(xb, yb, seed) & (DIRS - 1);
  const a = GX[ka] * fx + GY[ka] * fy, b = GX[kb] * (fx - 1) + GY[kb] * fy;
  const c = GX[kc] * fx + GY[kc] * (fy - 1), d = GX[kd] * (fx - 1) + GY[kd] * (fy - 1);
  const sx = fade(fx), sy = fade(fy);
  const top = a + (b - a) * sx;
  return (top + (c + (d - c) * sx - top) * sy) * PERLIN_GAIN;
}

/** octaves of the noise over the sheet (u, v in 0..1), fu by fv cells in the first one */
function fbm(u: number, v: number, fu: number, fv: number, octaves: number, seed: number): number {
  let sum = 0, amp = 1, norm = 0, a = fu, b = fv;
  for (let o = 0; o < octaves; o++) {
    sum += noise(u * a, v * b, a, b, seed + o * OCTAVE_SALT) * amp;
    norm += amp;
    amp /= 2;
    a *= 2;
    b *= 2;
  }
  return sum / norm;
}

// the nine cells round a point of a grid of n by n cells: where the point of each cell lies from here (in cells), and three numbers of the cell
const S_DX = new Float32Array(CELLS), S_DY = new Float32Array(CELLS), S_A = new Float32Array(CELLS), S_B = new Float32Array(CELLS), S_C = new Float32Array(CELLS);
function scatter(u: number, v: number, n: number, seed: number): void {
  const x = u * n, y = v * n, i0 = Math.floor(x), j0 = Math.floor(y);
  let k = 0;
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      const ci = i0 + di, cj = j0 + dj, wi = mod(ci, n), wj = mod(cj, n);
      const h1 = hashInt(wi, wj, seed), h2 = hashInt(wi, wj, seed + SCATTER_SALT);
      S_DX[k] = x - (ci + 0.5 + ((h1 & MASK16) / P16 - 0.5) * JITTER);
      S_DY[k] = y - (cj + 0.5 + ((h1 >>> 16) / P16 - 0.5) * JITTER);
      S_A[k] = (h2 & MASK10) / P10;
      S_B[k] = ((h2 >>> 10) & MASK10) / P10;
      S_C[k] = (h2 >>> 20) / P12;
      k++;
    }
  }
}
const dirOf = (t: number): number => Math.floor(t * DIRS) & (DIRS - 1);

// rounded bodies scattered over the sheet: the height of the dome here (0 outside), how far the nearest is (1 at its rim), and its own number
let D_H = 0, D_Q = FAR, D_ID = 0;
function domes(u: number, v: number, n: number, seed: number, chance: number, rMin: number, rMax: number, wobble: number): void {
  scatter(u, v, n, seed);
  const w = 1 + wobble * noise(u * n * 2, v * n * 2, n * 2, n * 2, seed + OCTAVE_SALT);
  D_Q = FAR;
  D_ID = 0;
  for (let k = 0; k < CELLS; k++) {
    if (S_A[k] > chance) continue;
    const r = rMin + (rMax - rMin) * S_B[k], d = dirOf(S_C[k]);
    const ex = S_DX[k] * GX[d] + S_DY[k] * GY[d], ey = (S_DY[k] * GX[d] - S_DX[k] * GY[d]) * (1 + S_C[k] / 2);
    const q = (Math.sqrt(ex * ex + ey * ey) / r) * w;
    if (q < D_Q) {
      D_Q = q;
      D_ID = S_A[k] / chance;
    }
  }
  D_H = D_Q < 1 ? Math.sqrt(1 - D_Q * D_Q) : 0;
}

const put = (o: Px, c: Tone): void => {
  o.r = c[0];
  o.g = c[1];
  o.b = c[2];
};
const tint = (o: Px, c: Tone, t: number): void => {
  o.r += (c[0] - o.r) * t;
  o.g += (c[1] - o.g) * t;
  o.b += (c[2] - o.b) * t;
};
const dim = (o: Px, s: number): void => {
  o.r *= s;
  o.g *= s;
  o.b *= s;
};

/**
 * what a place may ask of a sheet of earth: `stones`, how many of its stones there are (1: as the recipe has them, 0.5: half of them); `stoneMost`, the greatest radius of a stone
 * as a share of the side of the sheet. with neither the sheet is the recipe's own
 */
/**
 * (`calm`, of the earth of a wall: the sheet is the fine grain, the clods and the thin cracks of the earth alone. no groove between two layers, no painted root, and its layers are
 * `CALM_BAND` of their tones: what has a form in the place, a stone, a root, a seam, is a shape there and no picture)
 */
export type SoftTune = { stones?: number; stoneMost?: number; calm?: boolean };
/** the asking of the sheet being counted now (softSheets sets it and puts it back) */
const TUNE = { stones: 1, most: Infinity, calm: false };
const CALM_BAND = 0.3;
/** (and its cracks are this much of themselves: a black line drawn on a wall is read as a pattern from afar) */
const CALM_CRACK = 0.25;

/** stones grown into what is already drawn: a dome over the surface, a dark ring of the earth round it */
function embed(o: Px, u: number, v: number, n: number, seed: number, s: StoneSet, c: Tones): void {
  // (a radius is counted in cells, and there are n cells across the sheet)
  const most = TUNE.most * n;
  domes(u, v, n, seed, s.chance * TUNE.stones, Math.min(s.min, most), Math.min(s.max, most), STONE.wobble);
  if (D_Q < 1) {
    const cover = sstep(0, STONE.cover, D_H);
    const m = noise(u * STONE.mottleF, v * STONE.mottleF, STONE.mottleF, STONE.mottleF, seed + SALT) * STONE.mottle;
    // each stone has its own form: one a dome, another flat on top with round shoulders
    const form = Math.min(1, D_H * (STONE.flat + D_ID * STONE.flatVar));
    // a stone is smooth: almost none of the grain of the earth, a few soft dents and a thin crack or two
    const dent = sstep(STONE.dentFrom, STONE.dentTo, noise(u * STONE.dentF, v * STONE.dentF, STONE.dentF, STONE.dentF, salt(seed, STONE.dentSalt)));
    const mask = sstep(0, STONE.maskTo, noise(u * STONE.maskF, v * STONE.maskF, STONE.maskF, STONE.maskF, salt(seed, STONE.maskSalt)));
    const crack = (1 - sstep(0, STONE.crackW, Math.abs(noise(u * STONE.crackF, v * STONE.crackF, STONE.crackF, STONE.crackF, salt(seed, STONE.crackSalt))))) * mask;
    o.h += form * s.lift - cover * (dent * STONE.dent + crack * STONE.crack);
    o.f *= 1 - cover * STONE.smooth;
    // dark, and with the dirt of the earth it lies in: never a clean light pebble
    tint(o, c.stoneDark, cover * STONE.dark);
    tint(o, c.stone, cover * clamp01(D_ID + m) * STONE.tone);
    tint(o, c.stoneLight, cover * form * form * STONE.topLight);
    dim(o, 1 - cover * crack / 2);
    o.k += (STONE.rough - o.k) * cover;
  } else if (D_Q < STONE.rim) {
    dim(o, 1 - STONE.rimShade * (1 - (D_Q - 1) / (STONE.rim - 1)));
  }
}

function earthWall(c: Tones, seed: number): Shader {
  const layers = [c.body, c.dark, c.light, c.deep];
  return (u, v, o) => {
    const t = v * W.layers + fbm(u, v, W.warpF, W.warpF, W.warpOct, seed) * W.warp;
    const li = Math.floor(t), lf = t - li;
    const calm = TUNE.calm;
    if (calm) {
      put(o, c.body);
      tint(o, layers[mod(li, W.layers)], CALM_BAND);
      tint(o, layers[mod(li + 1, W.layers)], sstep(0, 1, lf) * CALM_BAND);
    } else {
      put(o, layers[mod(li, W.layers)]);
      tint(o, layers[mod(li + 1, W.layers)], sstep(1 - W.band, 1, lf));
    }
    const groove = calm ? 0 : 1 - sstep(0, W.grooveW, Math.min(lf, 1 - lf));
    const clod = fbm(u, v, W.clodF, W.clodF, W.clodOct, salt(seed, 1));
    const grain = (noise(u * W.grainF, v * W.grainF, W.grainF, W.grainF, salt(seed, 2)) + noise(u * W.crumbF, v * W.crumbF, W.crumbF, W.crumbF, salt(seed, 9))) / 2;
    if (clod > 0) tint(o, c.crumb, clod * W.mottle);
    else tint(o, c.deep, -clod * W.mottle);
    if (grain > W.speck) tint(o, c.crumb, clamp01((grain - W.speck) * W.speckTint));
    tint(o, c.crack, groove * W.grooveTint);
    o.h = W.level + clod * W.clod - groove * W.groove;
    o.k = W.rough;
    const crackMask = sstep(W.crackFrom, W.crackTo, noise(u * W.maskF, v * W.maskF, W.maskF, W.maskF, salt(seed, 4)));
    const crack = (1 - sstep(0, W.crackW, Math.abs(fbm(u, v, W.crackF, W.crackF, W.crackOct, salt(seed, 3))))) * crackMask * (calm ? CALM_CRACK : 1);
    o.h -= crack * W.crackDeep;
    tint(o, c.crack, crack);
    const rootMask = sstep(W.rootFrom, W.rootTo, noise(u * W.maskF, v * W.maskF, W.maskF, W.maskF, salt(seed, 6)));
    const root = calm ? 0 : (1 - sstep(0, W.rootW, Math.abs(fbm(u, v, W.rootF, W.rootF, W.rootOct, salt(seed, 5))))) * rootMask;
    o.h += Math.sqrt(root) * W.rootLift;
    tint(o, c.root, root);
    o.k += (W.rootRough - o.k) * root;
    // the grain is the earth's alone: none in a groove, a crack or on a root
    o.f = grain * W.grain * (1 - groove) * (1 - crack) * (1 - root);
    embed(o, u, v, W.bigN, salt(seed, 7), W.big, c);
    embed(o, u, v, W.smallN, salt(seed, 8), W.small, c);
  };
}

function earthVault(c: Tones, seed: number): Shader {
  return (u, v, o) => {
    const low = fbm(u, v, V.lowF, V.lowF, V.lowOct, seed);
    const grain = noise(u * V.grainF, v * V.grainF, V.grainF, V.grainF, salt(seed, 1));
    domes(u, v, V.clodN, salt(seed, 2), 1, V.clodMin, V.clodMax, V.clodWobble);
    const clod = D_H, gap = sstep(V.gapFrom, V.gapTo, D_Q), id = D_ID;
    domes(u, v, V.crumbN, salt(seed, 3), V.crumbChance, V.clodMin, V.clodMax, V.clodWobble);
    put(o, c.dark);
    tint(o, c.body, clod);
    tint(o, c.light, clod * id);
    tint(o, c.deep, clamp01(-low));
    tint(o, c.crack, gap * V.gapTint);
    tint(o, c.crumb, D_H * D_ID);
    if (grain > V.speck) tint(o, c.crumb, clamp01((grain - V.speck) * V.speckTint));
    o.h = V.level + low * V.low + clod * V.clodLift + D_H * V.crumbLift;
    o.f = grain * V.grain * (1 - gap);
    o.k = V.rough;
    embed(o, u, v, V.stoneN, salt(seed, 4), V.stone, c);
  };
}

function bank(c: Tones, seed: number): Shader {
  return (u, v, o) => {
    const low = fbm(u, v, B.lowF, B.lowF, B.lowOct, seed);
    const tone = fbm(u, v, B.toneF, B.toneF, B.toneOct, salt(seed, 1)) * B.tone;
    const grain = noise(u * B.grainF, v * B.grainF, B.grainF, B.grainF, salt(seed, 2));
    put(o, c.body);
    if (tone > 0) tint(o, c.light, clamp01(tone));
    else tint(o, c.dark, clamp01(-tone));
    if (grain > B.speck) tint(o, c.crumb, clamp01((grain - B.speck) * B.speckTint));
    else if (grain < -B.speck) tint(o, c.deep, clamp01((-grain - B.speck) * B.speckTint));
    o.h = B.level + low * B.low;
    o.k = B.rough;
    scatter(u, v, B.printN, salt(seed, 3));
    let press = 0;
    for (let k = 0; k < CELLS; k++) {
      if (S_A[k] > B.printChance) continue;
      const d = dirOf(S_C[k]);
      const ex = (S_DX[k] * GX[d] + S_DY[k] * GY[d]) / B.printR, ey = (S_DY[k] * GX[d] - S_DX[k] * GY[d]) / B.printR;
      for (const p of PAW) {
        const qx = (ex - p[0]) / p[2], qy = (ey - p[1]) / p[3], q = qx * qx + qy * qy;
        if (q < 1) press = Math.max(press, 1 - q);
      }
    }
    press = sstep(0, B.printSoft, press);
    o.h -= press * B.printDeep;
    o.f = grain * B.grain * (1 - press);
    tint(o, c.dark, press * B.printTint);
    o.k += (B.pressRough - o.k) * press;
    embed(o, u, v, B.smallN, salt(seed, 4), B.small, c);
    embed(o, u, v, B.bigN, salt(seed, 5), B.big, c);
  };
}

function mudWet(c: Tones, seed: number): Shader {
  return (u, v, o) => {
    const uu = u + noise(u * M.warpF, v * M.warpF, M.warpF, M.warpF, salt(seed, 1)) * M.warp;
    const raw = 0.5 + fbm(uu, v, M.lowF, M.lowF, M.lowOct, seed) / 2;
    const wet = 1 - sstep(M.level - M.under, M.level + M.shore, raw);
    const grain = noise(u * M.grainF, v * M.grainF, M.grainF, M.grainF, salt(seed, 2));
    const rip = noise(u * M.ripF, v * M.ripF, M.ripF, M.ripF, salt(seed, 3));
    put(o, c.dark);
    tint(o, c.body, sstep(M.level, 1 - M.level / 2, raw));
    tint(o, c.light, clamp01(rip) * (1 - wet) / 2);
    tint(o, c.deep, (1 - sstep(M.level, M.level + M.dampFrom, raw)) * M.dampTint);
    tint(o, c.water, wet * M.waterTint);
    o.h = raw + (M.level - raw) * wet;
    o.f = (grain * M.grain + rip * M.rip) * (1 - wet);
    o.k = M.rough + grain * M.roughVar + (M.wetRough - M.rough) * wet;
    if (wet < M.stoneDry) embed(o, u, v, M.stoneN, salt(seed, 4), M.stone, c);
  };
}

function moss(c: Tones, seed: number): Shader {
  return (u, v, o) => {
    domes(u, v, MS.bigN, seed, 1, MS.bigMin, MS.bigMax, MS.wobble);
    const big = Math.pow(D_H, MS.round);
    domes(u, v, MS.smallN, salt(seed, 1), MS.smallChance, MS.smallMin, MS.smallMax, MS.wobble);
    const top = Math.max(big, Math.pow(D_H, MS.round) * MS.small);
    const fuzz = noise(u * MS.fuzzF, v * MS.fuzzF, MS.fuzzF, MS.fuzzF, salt(seed, 2));
    const fine = noise(u * MS.fineF, v * MS.fineF, MS.fineF, MS.fineF, salt(seed, 3));
    const tone = fbm(u, v, MS.toneF, MS.toneF, MS.toneOct, salt(seed, 4));
    put(o, c.deep);
    tint(o, c.body, sstep(0, MS.bodyAt, top));
    tint(o, c.light, sstep(MS.bodyAt, MS.lightAt, top + tone * MS.tone));
    tint(o, c.tip, sstep(MS.tipFrom, MS.tipTo, fuzz + fine) * top * MS.tipTint);
    o.h = MS.level + top * MS.lift;
    // the pile is on the cushions only: the gaps between them are clean depth
    o.f = (fuzz * MS.fuzz + fine * MS.fine) * sstep(MS.pileFrom, MS.pileTo, top);
    o.k = MS.rough;
  };
}

function bark(c: Tones, seed: number): Shader {
  return (u, v, o) => {
    const wv = fbm(u, v, BK.warpF, BK.warpF, BK.warpOct, salt(seed, 1));
    domes(u, v, BK.burlN, salt(seed, 2), BK.burlChance, BK.burlMin, BK.burlMax, BK.burlWobble);
    const burl = D_H * D_H * D_H * D_H;
    const x = u * BK.fu + wv * BK.warp + burl * BK.bend, y = v * BK.fv + wv * BK.warpV;
    const n = noise(x, y, BK.fu, BK.fv, salt(seed, 3)) + BK.second * noise(x * 2, y * 2, BK.fu * 2, BK.fv * 2, salt(seed, 4));
    const plate = sstep(BK.furrowIn, BK.furrowW, Math.abs(n));
    const lump = noise(u * BK.lumpF, v * BK.lumpF, BK.lumpF, BK.lumpF, salt(seed, 5));
    const fibre = noise(u * BK.fibreF + wv, v * BK.fibreV, BK.fibreF, BK.fibreV, salt(seed, 6));
    const crossMask = sstep(BK.crossFrom, BK.crossTo, noise(u * BK.warpF, v * BK.warpF, BK.warpF, BK.warpF, salt(seed, 8)));
    const cross = (1 - sstep(0, BK.crossW, Math.abs(noise(u * BK.crossU + wv, v * BK.crossV, BK.crossU, BK.crossV, salt(seed, 7))))) * plate * crossMask;
    const bloom = sstep(BK.bloomFrom, BK.bloomTo, noise(u * BK.bloomF, v * BK.bloomF, BK.bloomF, BK.bloomF, salt(seed, 9))) * plate;
    // a furrow is a hollow with sloping sides, dark brown: its darkest is only at its very bottom, so it is read by its relief and is no black stroke
    put(o, c.furrow);
    tint(o, c.ring, (1 - sstep(0, BK.ringIn, plate)) * BK.ringDeep);
    tint(o, c.body, plate);
    tint(o, c.ridge, sstep(BK.ridgeFrom, 1, plate) * clamp01(0.5 + lump));
    tint(o, c.bloom, bloom * BK.bloom);
    tint(o, c.worn, burl * BK.worn);
    tint(o, c.ring, cross * BK.ringTint);
    dim(o, 1 + fibre * BK.fibreTone);
    o.h = BK.floor + plate * (BK.plate + lump * BK.lump) + burl * BK.burl - cross * BK.cross;
    o.f = fibre * BK.fibre * plate * plate * (1 - cross);
    o.k = BK.rough + (BK.wornRough - BK.rough) * burl;
  };
}

function plank(c: Tones, seed: number): Shader {
  return (u, v, o) => {
    const p = u * PL.planks, pi = mod(Math.floor(p), PL.planks), pf = p - Math.floor(p);
    const own = hash(pi, 0, seed), joint = hash(pi, 1, seed), knotRoll = hash(pi, 2, seed);
    let dj = Math.abs(v - joint);
    dj = Math.min(dj, 1 - dj) * PL.planks;
    const seam = 1 - sstep(PL.gap, PL.gap + PL.bevel, Math.min(pf, 1 - pf, dj));
    let g = pf * PL.rings + own * PL.shift + fbm(u, v, PL.gu, PL.gv, PL.grainOct, salt(seed, pi + 1)) * PL.grainWarp;
    let knot = 0, core = 0;
    if (knotRoll < PL.knotChance) {
      let dv = v - hash(pi, 3, seed);
      dv -= Math.round(dv);
      const dx = pf - (PL.knotFrom + PL.knotSpan * hash(pi, 4, seed)), dy = dv * PL.planks * PL.knotStretch;
      const d = Math.sqrt(dx * dx + dy * dy);
      knot = Math.exp((-d * d) / (PL.knotSize * PL.knotSize));
      core = 1 - sstep(PL.core * PL.coreIn, PL.core, d);
      g += (d * PL.knotRings - g) * knot;
    }
    const line = Math.pow(0.5 + Math.cos(g * TAU) / 2, PL.sharp);
    const slow = 0.5 + noise(u * PL.slowF, v * PL.slowF, PL.slowF, PL.slowF, salt(seed, PL.planks + 1)) / 2;
    const pore = noise(u * PL.poreF, v * PL.poreV, PL.poreF, PL.poreV, salt(seed, PL.planks + 2));
    put(o, c.body);
    tint(o, c.light, clamp01(slow));
    dim(o, PL.toneFrom + PL.tone * own);
    tint(o, c.grain, line * PL.grainTint);
    tint(o, c.knot, knot * PL.knotTint);
    tint(o, c.knot, core);
    tint(o, c.end, (1 - sstep(0, PL.endW, dj)) * PL.endTint);
    tint(o, c.cut, seam);
    o.h = PL.top + (own - 0.5) * PL.step + knot * PL.knotLift - core * PL.coreDeep - seam * PL.gapDeep;
    // the grain of a board runs along its fibres only, and stops at a gap
    o.f = (pore * PL.pore - line * PL.grainDeep) * (1 - seam);
    o.k = PL.rough + line * PL.grainRough + (PL.gapRough - PL.rough) * seam;
  };
}

function castleStone(c: Tones, seed: number): Shader {
  return (u, v, o) => {
    const wx = noise(u * CS.wobbleF, v * CS.wobbleF, CS.wobbleF, CS.wobbleF, salt(seed, 1)) * CS.wobble;
    const wy = noise(u * CS.wobbleF, v * CS.wobbleF, CS.wobbleF, CS.wobbleF, salt(seed, 2)) * CS.wobble;
    const y = v * CS.rows + wy, row = Math.floor(y), by = y - row;
    const x = u * CS.cols + (mod(row, 2) / 2) + wx, col = Math.floor(x), bx = x - col;
    const wr = mod(row, CS.rows), wc = mod(col, CS.cols);
    const id = hash(wc, wr, seed), tiltX = hash(wc, wr, salt(seed, 3)) - 0.5, tiltY = hash(wc, wr, salt(seed, 4)) - 0.5;
    const ex = Math.min(bx, 1 - bx) / CS.cols, ey = Math.min(by, 1 - by) / CS.rows;
    let d = Math.min(ex, ey);
    if (ex < CS.round && ey < CS.round) d = CS.round - Math.sqrt((CS.round - ex) * (CS.round - ex) + (CS.round - ey) * (CS.round - ey));
    d -= sstep(CS.chipFrom, CS.chipTo, noise(u * CS.chipF, v * CS.chipF, CS.chipF, CS.chipF, salt(seed, 5))) * CS.chip;
    const ramp = sstep(CS.seam, CS.seam + CS.bevel, d);
    const face = 1 - (1 - ramp) * (1 - ramp);
    const low = fbm(u, v, CS.lowF, CS.lowF, CS.lowOct, salt(seed, 6));
    const pit = sstep(CS.pitFrom, CS.pitTo, noise(u * CS.pitF, v * CS.pitF, CS.pitF, CS.pitF, salt(seed, 7)));
    const stain = fbm(u, v, CS.stainF, CS.stainF, CS.stainOct, salt(seed, 8));
    const fine = noise(u * CS.mortarF, v * CS.mortarF, CS.mortarF, CS.mortarF, salt(seed, 9));
    put(o, c.base);
    tint(o, c.high, id * CS.tone);
    tint(o, c.seam, clamp01(stain + (1 - id) / 2) * CS.stain);
    dim(o, 1 - pit * CS.pitShade + fine * CS.mortarGrain);
    tint(o, c.seam, 1 - face);
    dim(o, 1 - (1 - face) * (1 - CS.seamShade));
    const top = CS.top + (id - 0.5) * CS.rise + ((bx - 0.5) * tiltX + (by - 0.5) * tiltY) * CS.tilt + low * CS.low;
    o.h = CS.mortar + (top - CS.mortar) * face;
    // a light roughness on the face of a block only: the bevel and the seam are smooth
    o.f = (fine * CS.mortarGrain - pit * CS.pit) * sstep(CS.seam + CS.bevel, CS.seam + CS.bevel * CS.faceIn, d);
    o.k = CS.mortarRough + (CS.rough - id * CS.roughVar - CS.mortarRough) * face;
  };
}

function lawn(c: Tones, seed: number): Shader {
  return (u, v, o) => {
    const tone = fbm(u, v, LN.toneF, LN.toneF, LN.toneOct, seed) * LN.tone;
    const ground = noise(u * LN.groundF, v * LN.groundF, LN.groundF, LN.groundF, salt(seed, 1));
    let best = 0, shade = 0, along = 0, edge = 0;
    for (let l = 0; l < LN.layers.length; l++) {
      scatter(u, v, LN.layers[l], salt(seed, 2 + l));
      for (let k = 0; k < CELLS; k++) {
        const d = dirOf(S_C[k]), len = LN.len + LN.lenVar * S_B[k];
        const a = S_DX[k] * GX[d] + S_DY[k] * GY[d];
        if (a < 0 || a > len) continue;
        const t = a / len, cover = 1 - Math.abs(S_DY[k] * GX[d] - S_DX[k] * GY[d]) / (LN.width * (1 - t * LN.taper));
        if (cover <= 0) continue;
        const h = (LN.base + (1 - LN.base) * t) * (0.5 + S_A[k] / 2);
        if (h > best) {
          best = h;
          shade = S_A[k];
          along = t;
          edge = cover;
        }
      }
    }
    put(o, c.tuft);
    dim(o, LN.groundShade + ground * LN.ground);
    // the strokes of the blades are the whole relief of a lawn: no grain under them
    o.h = LN.level;
    o.f = 0;
    o.k = LN.rough;
    if (best > 0) {
      put(o, c.tuft);
      tint(o, c.base, clamp01(shade + tone));
      tint(o, c.blade, clamp01(along * LN.tipTint + tone));
      dim(o, 1 - LN.edgeShade * (1 - sstep(0, 1, edge)));
      o.h = LN.level + best * LN.lift;
    }
    scatter(u, v, LN.cloverN, salt(seed, 2 + LN.layers.length));
    for (let k = 0; k < CELLS; k++) {
      if (S_A[k] > LN.cloverChance) continue;
      for (let i = 0; i < LN.leaves; i++) {
        const d = dirOf(S_C[k] + i / LN.leaves);
        const dx = S_DX[k] - GX[d] * LN.leafAt, dy = S_DY[k] - GY[d] * LN.leafAt;
        const q = Math.sqrt(dx * dx + dy * dy) / LN.leaf;
        if (q >= 1) continue;
        put(o, c.clover);
        tint(o, c.blade, (1 - sstep(0, LN.markW, Math.abs(q - LN.markAt))) * LN.markTint);
        dim(o, 1 - LN.edgeShade * sstep(1 - LN.markW, 1, q));
        o.h = LN.cloverH + (1 - q * q) * LN.cloverDome + S_B[k] * LN.ground;
        o.k = LN.cloverRough;
      }
    }
  };
}

const RECIPES: Readonly<Record<SoftKind, { depth: number; cavity: number; make: (c: Tones, seed: number) => Shader }>> = {
  "earth-wall": { depth: W.depth, cavity: W.cavity, make: earthWall },
  "earth-vault": { depth: V.depth, cavity: V.cavity, make: earthVault },
  bank: { depth: B.depth, cavity: B.cavity, make: bank },
  "mud-wet": { depth: M.depth, cavity: M.cavity, make: mudWet },
  moss: { depth: MS.depth, cavity: MS.cavity, make: moss },
  bark: { depth: BK.depth, cavity: BK.cavity, make: bark },
  plank: { depth: PL.depth, cavity: PL.cavity, make: plank },
  "castle-stone": { depth: CS.depth, cavity: CS.cavity, make: castleStone },
  lawn: { depth: LN.depth, cavity: LN.cavity, make: lawn },
};

function tonesOf(kind: SoftKind, colors: SoftColors): Tones {
  const out: Record<string, Tone> = {};
  for (const name of SOFT_TONES[kind]) {
    const n = colors[name];
    if (n === undefined) throw new Error(`soft sheet ${kind}: the colour "${name}" is not given`);
    out[name] = [(n >> 16) & BYTE, (n >> 8) & BYTE, n & BYTE];
  }
  return out;
}

/** the sheets of one kind: the same kind, colours, seed and size always give the same bytes */
export function softSheets(kind: SoftKind, colors: SoftColors, seed: number, size: number = SOFT_SIZE, tune: SoftTune = {}): SoftSheets {
  TUNE.stones = tune.stones ?? 1;
  TUNE.most = tune.stoneMost ?? Infinity;
  TUNE.calm = tune.calm ?? false;
  try {
    return counted(kind, colors, seed, size);
  } finally {
    TUNE.stones = 1;
    TUNE.most = Infinity;
    TUNE.calm = false;
  }
}

function counted(kind: SoftKind, colors: SoftColors, seed: number, size: number): SoftSheets {
  const recipe = RECIPES[kind], shader = recipe.make(tonesOf(kind, colors), seed | 0);
  const count = size * size, scale = size / SOFT_SIZE;
  const color = new Uint8ClampedArray(count * 4), normal = new Uint8ClampedArray(count * 4);
  const height = new Float32Array(count), rough = new Float32Array(count), tone = new Float32Array(count * 3);
  const form = new Float32Array(count), fine = new Float32Array(count), relief = new Float32Array(count);
  const o: Px = { h: 0, f: 0, r: 0, g: 0, b: 0, k: 1 };
  let formMin = 1, formMax = 0, fineMin = 0, fineMax = 0;
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      o.f = 0;
      shader(x / size, y / size, o);
      form[i] = clamp01(o.h);
      fine[i] = o.f;
      formMin = Math.min(formMin, form[i]);
      formMax = Math.max(formMax, form[i]);
      fineMin = Math.min(fineMin, o.f);
      fineMax = Math.max(fineMax, o.f);
      rough[i] = clamp01(o.k);
      tone[i * 3] = o.r;
      tone[i * 3 + 1] = o.g;
      tone[i * 3 + 2] = o.b;
    }
  }
  // the budget of the height: the fine texture never takes more than its share of the swing of the big forms
  const most = (formMax - formMin) * SOFT_FINE_SHARE, keep = fineMax - fineMin > most ? most / (fineMax - fineMin) : 1;
  for (let i = 0; i < count; i++) {
    height[i] = clamp01(form[i] + fine[i] * keep);
    fine[i] = height[i] - form[i];
  }
  // the normals are taken from the big forms and the fine texture smoothed once (3 by 3), so the grain never drowns a form
  for (let y = 0, i = 0; y < size; y++) {
    const up = mod(y - 1, size) * size, row = y * size, down = mod(y + 1, size) * size;
    for (let x = 0; x < size; x++, i++) {
      const l = mod(x - 1, size), r = mod(x + 1, size);
      relief[i] = form[i] + (fine[up + l] + fine[up + x] + fine[up + r] + fine[row + l] + fine[i] + fine[row + r] + fine[down + l] + fine[down + x] + fine[down + r]) / BLUR;
    }
  }
  const far = Math.max(1, Math.round(CAVITY_RADIUS * scale)), near = Math.max(1, Math.round(far * DIAGONAL));
  const slope = (recipe.depth * scale) / 2;
  for (let y = 0, i = 0; y < size; y++) {
    for (let x = 0; x < size; x++, i++) {
      const at = (dx: number, dy: number): number => form[mod(y + dy, size) * size + mod(x + dx, size)];
      const bump = (dx: number, dy: number): number => relief[mod(y + dy, size) * size + mod(x + dx, size)];
      const around = (at(far, 0) + at(-far, 0) + at(0, far) + at(0, -far) + at(near, near) + at(-near, near) + at(near, -near) + at(-near, -near)) / RING;
      const lit = 1 - Math.min(CAVITY_MAX, Math.max(0, (around - form[i]) * recipe.cavity));
      color[i * 4] = tone[i * 3] * lit;
      color[i * 4 + 1] = tone[i * 3 + 1] * lit;
      color[i * 4 + 2] = tone[i * 3 + 2] * lit;
      color[i * 4 + 3] = BYTE;
      const nx = (bump(-1, 0) - bump(1, 0)) * slope, ny = (bump(0, -1) - bump(0, 1)) * slope;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      normal[i * 4] = (nx * inv + 1) * HALF_BYTE;
      normal[i * 4 + 1] = (ny * inv + 1) * HALF_BYTE;
      normal[i * 4 + 2] = (inv + 1) * HALF_BYTE;
      normal[i * 4 + 3] = BYTE;
    }
  }
  return { size, color, height, fine, normal, rough };
}
