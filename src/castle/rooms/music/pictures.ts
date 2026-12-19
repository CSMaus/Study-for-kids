import { hs } from "../../kit/hash";
import { ch, mix, type Rgb } from "../../kit/color";
import { edgeOf } from "../../kit/furnish";
import type { Raster } from "../../kit/raster";
import { texel } from "../../kit/textures";
import { FRAME_LINE } from "../../palette";
import type { MaterialSpec, TextureSpec } from "../../types";
import * as C from "./palette";

/**
 * the drawings of the music room: its own textures and materials (the bilberry panel, the curtain, the parquet, the rug, the fabrics, the tapestry), the
 * spiral of Fibonacci over the piano and the night melody on the west wall. the textures are painted by code from the numbers of the prototype, once, and
 * held for the page; the pictures are painted on a raster, with no canvas.
 */

const teal = ch(C.TEAL);
const boisBase = ch(C.BOIS);
const curtainLow = ch(C.CURTAIN.low);
const curtainHigh = ch(C.CURTAIN.high);
const curtainTrimLow = ch(C.CURTAIN.trimLow);
const curtainTrimHigh = ch(C.CURTAIN.trimHigh);
const parquetLow = ch(C.PARQUET.low);
const parquetHigh = ch(C.PARQUET.high);
const parquetSeam = ch(C.PARQUET.seam);
const fabricLow = ch(C.FABRIC.low);
const fabricHigh = ch(C.FABRIC.high);
const fabricStitch = ch(C.FABRIC.stitch);
const fabricButton = ch(C.FABRIC.button);
const tuftLow = ch(C.TUFT.low);
const tuftHigh = ch(C.TUFT.high);
const tuftButton = ch(C.TUFT.button);
const R = {
  field: ch(C.RUG.field),
  field2: ch(C.RUG.field2),
  gold: ch(C.RUG.gold),
  goldDark: ch(C.RUG.goldDark),
  goldLight: ch(C.RUG.goldLight),
  violet: ch(C.RUG.violet),
  wine: ch(C.RUG.wine),
  heart: ch(C.RUG.heart),
  speck: ch(C.RUG.speck),
};
const T = {
  low: ch(C.TAPESTRY.low),
  high: ch(C.TAPESTRY.high),
  rim: ch(C.TAPESTRY.rim),
  gold: ch(C.TAPESTRY.gold),
  red: ch(C.TAPESTRY.red),
  string: ch(C.TAPESTRY.string),
  pink: ch(C.TAPESTRY.pink),
  star: ch(C.TAPESTRY.star),
};

/** the sizes of the tapestry and of the rug on the page, as the prototype's textures are */
export const TAPESTRY_SIZE = { width: 48, height: 112 } as const;
const RUG_SIZE = 256;
const RUG_UNIT = 4;
const RUG_SPAN = 63.75;
const RUG_MIDDLE = 31.875;

/** the tapestry: a bilberry field going lighter downward, a gold border with a red line in it, a gold lyre with white strings, five stars, three gold gems */
function tapestry(x: number, y: number) {
  const bx = Math.min(x, TAPESTRY_SIZE.width - 1 - x);
  const by = Math.min(y, TAPESTRY_SIZE.height - 1 - y);
  const e = Math.min(bx, by);
  let col: Rgb = mix(T.low, T.high, y / (TAPESTRY_SIZE.height - 1));
  let h = 0.5;
  if (e < 1) return texel(T.rim, 0.8);
  if (e < 3) return texel(T.gold, 1);
  if (e === 4) return texel(T.red, 0.7);
  const star = (sx: number, sy: number) => (Math.abs(x - sx) <= 1 && y === sy) || (Math.abs(y - sy) <= 1 && x === sx);
  const u = (x - 23.5) / 9;
  const v = (y - 58) / 13;
  const el = Math.abs(u * u + v * v - 1);
  const gild = () => {
    col = T.gold;
    h = 1;
  };
  if (el < 0.26 && y > 52) gild();
  if ((x === 14 || x === 15 || x === 32 || x === 33) && y >= 42 && y <= 56) gild();
  if (((x >= 12 && x <= 14) || (x >= 33 && x <= 35)) && y >= 39 && y <= 42) gild();
  if (y >= 46 && y <= 47 && x >= 15 && x <= 32) gild();
  if ((x === 19 || x === 23 || x === 24 || x === 28) && y > 47 && y < 69) {
    col = T.string;
    h = 0.9;
  }
  if (y >= 72 && y <= 74 && x >= 19 && x <= 28) gild();
  const stars: readonly (readonly [number, number])[] = [[12, 24], [35, 24], [23, 14], [17, 32], [30, 32]];
  stars.forEach(([sx, sy], i) => {
    if (star(sx, sy)) {
      col = i === 2 ? T.pink : T.star;
      h = 1;
    }
  });
  const gems: readonly (readonly [number, number])[] = [[14, 90], [24, 94], [33, 90]];
  for (const [gx, gy] of gems) {
    if (Math.abs(x - gx) + Math.abs(y - gy) < 3) gild();
    if (Math.abs(x - gx) + Math.abs(y - gy) < 1) col = T.red;
  }
  return texel(col, h);
}

/** the parquet of one of four kinds: the planks run along x or along z, and the end seam is at the near or the far end */
const parquet = (n: number): TextureSpec => {
  const horizontal = n < 2;
  const end = (n & 1) === 1;
  return {
    id: `music.parquet${n}`,
    width: 32,
    height: 32,
    strength: 0.4,
    noise: 3,
    texel: (x, y) => {
      const a = horizontal ? x : y;
      const b = horizontal ? y : x;
      const seam = b % 16 === 15 || (end ? a === 31 : a === 0);
      const g = 0.5 + 0.5 * Math.sin(a * 0.3 + (b >> 4) * 2.3 + Math.sin(b * 0.4) * 0.6);
      return texel(seam ? parquetSeam : mix(parquetLow, parquetHigh, g), seam ? 0.6 : 1);
    },
  };
};

/** the rug: a bilberry edge round a gold band with a pattern of small diamonds, a cream field with a round medallion, an eight-point gold star, a red heart */
function rugTexel(px: number, py: number) {
  const x = px / RUG_UNIT;
  const y = py / RUG_UNIT;
  const ex = Math.min(x, RUG_SPAN - x);
  const ey = Math.min(y, RUG_SPAN - y);
  const e = Math.min(ex, ey);
  const tt = ex < ey ? y : x;
  const dx = Math.abs(x - RUG_MIDDLE);
  const dy = Math.abs(y - RUG_MIDDLE);
  const r = Math.hypot(dx, dy);
  let col: Rgb;
  let h = 0.45;
  if (e < 2) col = teal;
  else if (e < 8) {
    col = R.gold;
    h = 1;
    if (Math.abs((tt % 8) - 4) + Math.abs(e - 4.9) < 2.5) {
      col = teal;
      h = 0.4;
    }
    if (e < 2.6 || e >= 7.4) {
      col = R.goldDark;
      h = 0.7;
    }
  } else if (e < 10) col = teal;
  else {
    col = R.field;
    if (r < 21) {
      col = R.field2;
      h = 0.6;
    }
    if (r > 19.6 && r < 21) {
      col = R.gold;
      h = 1;
    }
    if (r > 12.6 && r < 13.8) {
      col = R.violet;
      h = 0.8;
    }
    if (r > 21.8 && r < 22.5) {
      col = R.wine;
      h = 0.8;
    }
    const an = Math.atan2(dy, dx);
    const st = 8 + 5 * Math.pow(Math.abs(Math.cos(an * 4)), 3);
    if (r < st) {
      col = R.gold;
      h = 1;
    }
    if (r < st - 1 && r > 4.6) {
      col = R.goldLight;
      h = 0.9;
    }
    if (r < 4) {
      col = R.heart;
      h = 0.8;
    }
    if (r < 4.6 && r >= 4) {
      col = R.goldDark;
      h = 0.7;
    }
    if (r > 24 && Math.hypot((x % 8) - 4, (y % 8) - 4) < 0.8) {
      col = R.speck;
      h = 0.6;
    }
  }
  return texel(col, h);
}

export const TEXTURES = {
  tapestry: { id: "music.tapestry", width: TAPESTRY_SIZE.width, height: TAPESTRY_SIZE.height, strength: 1.2, noise: 3, clamp: true, texel: tapestry } satisfies TextureSpec,
  bois: {
    id: "music.bois",
    width: 32,
    height: 32,
    strength: 0.9,
    noise: 2,
    texel: (x, y) => {
      const e = Math.min(x, y, 31 - x, 31 - y);
      let h = 0.6;
      if (e >= 4 && e < 6) h = 1;
      else if (e >= 6 && e < 8) h = 0.3;
      else if (e >= 8) h = 0.75;
      if (e >= 11 && e < 12) h = 0.5;
      return texel(boisBase, h);
    },
  } satisfies TextureSpec,
  curtain: {
    id: "music.curtain",
    width: 32,
    height: 32,
    strength: 3,
    noise: 4,
    texel: (x, y) => {
      const f = 0.5 + 0.5 * Math.sin((x / 32) * Math.PI * 6);
      return texel(y > 26 ? mix(curtainTrimLow, curtainTrimHigh, f) : mix(curtainLow, curtainHigh, f), f);
    },
  } satisfies TextureSpec,
  rug: { id: "music.rug", width: RUG_SIZE, height: RUG_SIZE, strength: 1.2, noise: 4, texel: rugTexel } satisfies TextureSpec,
  /** the seat of the sofa: soft stripes with a small diamond quilting and a gold button at each crossing */
  fabric: {
    id: "music.fabric",
    width: 32,
    height: 32,
    strength: 0.8,
    noise: 3,
    texel: (x, y) => {
      const st = 0.5 + 0.5 * Math.sin((x / 32) * Math.PI * 8);
      let col = mix(fabricLow, fabricHigh, st);
      const d = Math.abs(((x + 8) % 16) - 8) + Math.abs((y % 16) - 8);
      let h = 0.6 + 0.25 * st;
      if (d < 3.2 && d > 1.6) {
        col = fabricStitch;
        h = 0.9;
      }
      if (d <= 1) {
        col = fabricButton;
        h = 1;
      }
      return texel(col, h);
    },
  } satisfies TextureSpec,
  /** the tufting of the sofa's back: sunk dimples with a gold button in each */
  tuft: {
    id: "music.tuft",
    width: 32,
    height: 32,
    strength: 1.6,
    noise: 3,
    texel: (x, y) => {
      const d = Math.hypot(((x + 16) % 16) - 8, (y % 16) - 8);
      const d2 = Math.hypot((x % 16) - 8, ((y + 8) % 16) - 8);
      const m = Math.min(d, d2);
      const col = m < 1.3 ? tuftButton : mix(tuftLow, tuftHigh, Math.min(1, m / 7));
      return texel(col, Math.min(1, 0.25 + m / 7));
    },
  } satisfies TextureSpec,
  parquet: [0, 1, 2, 3].map(parquet),
};

const phong = (id: string, o: Omit<MaterialSpec, "id" | "kind">): MaterialSpec => ({ id: `music.${id}`, kind: "phong", ...o });

/** the materials of the music room, named as the prototype named them */
export const MAT = {
  bois: phong("bois", { texture: TEXTURES.bois, color: C.BOIS_TINT, shininess: 16, specular: C.BOIS_SPECULAR }),
  curtain: phong("curtain", { texture: TEXTURES.curtain, shininess: 10 }),
  tealV: phong("tealV", { color: C.TEAL_V, shininess: 14 }),
  fabric: phong("fabric", { texture: TEXTURES.fabric, shininess: 8 }),
  tuft: phong("tuft", { texture: TEXTURES.tuft, shininess: 10 }),
  pillow: phong("pillow", { texture: TEXTURES.fabric, color: C.PILLOW, shininess: 14 }),
  lacq: phong("lacq", { color: C.LACQ, shininess: 160, specular: C.LACQ_SPECULAR }),
  cream: phong("cream", { color: C.CREAM, shininess: 10 }),
  parquet: TEXTURES.parquet.map((t, n) => phong(`parquet${n}`, { texture: t, shininess: 22, specular: C.PARQUET_SPECULAR })),
};

/** the sizes of the two pictures in pixels */
export const SPIRAL_SIZE: readonly [number, number] = [96, 60];
export const NOTES_SIZE: readonly [number, number] = [64, 44];

/** a pixel of three channels that are cut to whole numbers, as the prototype wrote them to its canvas */
const put = (g: Raster, x: number, y: number, a: Rgb): void => g.mixed(x, y, Math.trunc(a[0]), Math.trunc(a[1]), Math.trunc(a[2]));

/** a four-pointed star: a cross of one colour with a point of another at its heart */
const star = (g: Raster, x: number, y: number, colour: number, heart: number): void => {
  g.rect(x - 1, y, 3, 1, colour);
  g.rect(x, y - 1, 1, 3, colour);
  g.rect(x, y, 1, 1, heart);
};

/** the outline of a square one point wide, the line lying on the pixels the square's edges cover */
const outline = (g: Raster, x: number, y: number, size: number, colour: number, alpha: number): void => {
  g.rect(x, y, size + 1, 1, colour, alpha);
  g.rect(x, y + size, size + 1, 1, colour, alpha);
  g.rect(x, y + 1, 1, size - 1, colour, alpha);
  g.rect(x + size, y + 1, 1, size - 1, colour, alpha);
};

/** the sizes of the squares of the spiral, from the largest: 55, 34, 21, 13, 8, 5, 3, 2, 1, 1 */
const SQUARES: readonly number[] = [55, 34, 21, 13, 8, 5, 3, 2, 1, 1];
const QUARTER = 90;
const FULL_TURN = 180;
const ARC_FACTOR = 1.57;
const ARC_STEP = 4.2;
const BIG_SQUARE = 8;
const EVERY_PINK = 5;

/** a golden spiral of stars in a rectangle of squares, over a night sky */
export function paintSpiral(g: Raster): void {
  const S = C.SPIRAL;
  const top = ch(S.skyTop);
  const low = ch(S.skyLow);
  const glow = ch(S.glow);
  for (let y = 0; y < 60; y++) {
    for (let x = 0; x < 96; x++) {
      const d = Math.hypot(x - 66, y - 36);
      const l = Math.pow(Math.max(0, 1 - d / 30), 2) * 0.35;
      put(g, x, y, mix(mix(top, low, y / 59), glow, l));
    }
  }
  for (let i = 0; i < 60; i++) g.rect(Math.trunc(hs(i, 11) * 96), Math.trunc(hs(i, 13) * 60), 1, 1, hs(i, 3) > 0.6 ? S.starPale : S.starDim);
  let x = 3;
  let y = 2;
  let w = 89;
  let h = 55;
  let n = 0;
  SQUARES.forEach((size, i) => {
    const side = i % 4;
    let sx: number;
    let sy: number;
    let cx: number;
    let cy: number;
    let a0: number;
    if (side === 0) {
      sx = x;
      sy = y;
      cx = x + size;
      cy = y + size;
      a0 = FULL_TURN;
      x += size;
      w -= size;
    } else if (side === 1) {
      sx = x;
      sy = y;
      cx = x;
      cy = y + size;
      a0 = FULL_TURN + QUARTER;
      y += size;
      h -= size;
    } else if (side === 2) {
      sx = x + w - size;
      sy = y;
      cx = x + w - size;
      cy = y;
      a0 = 0;
      w -= size;
    } else {
      sx = x;
      sy = y + h - size;
      cx = x + size;
      cy = y + h - size;
      a0 = QUARTER;
      h -= size;
    }
    outline(g, sx, sy, size, S.square, 0.38);
    const steps = Math.max(2, Math.round((size * ARC_FACTOR) / ARC_STEP));
    for (let k = 0; k <= steps; k++) {
      const an = ((a0 + (QUARTER * k) / steps) * Math.PI) / FULL_TURN;
      const px = Math.round(cx + Math.cos(an) * size);
      const py = Math.round(cy + Math.sin(an) * size);
      const pink = n % EVERY_PINK === EVERY_PINK - 1;
      n++;
      if (size >= BIG_SQUARE) star(g, px, py, pink ? S.pink : S.gold, pink ? S.pinkCore : S.goldCore);
      else g.rect(px, py, 1, 1, pink ? S.pink : S.gold);
    }
  });
  g.frame(0, 0, SPIRAL_SIZE[0], SPIRAL_SIZE[1], FRAME_LINE);
}

/** the line of the staff: the row of a point along it, for the line k */
const wave = (x: number, k: number): number => Math.round(15 + k * 4 + 3.2 * Math.sin(x * 0.13 + 0.4) + 1.2 * Math.sin(x * 0.31));

/** the night melody: a moon, a wavy staff in gold, a clef and seven notes whose heads shine like stars */
export function paintNotes(g: Raster): void {
  const N = C.NOTES;
  const top = ch(N.skyTop);
  const low = ch(N.skyLow);
  const glow = ch(N.glow);
  for (let y = 0; y < 44; y++) {
    for (let x = 0; x < 64; x++) {
      const d = Math.hypot(x - 50, y - 9);
      const l = Math.pow(Math.max(0, 1 - d / 20), 2) * 0.5;
      put(g, x, y, mix(mix(top, low, y / 43), glow, l));
    }
  }
  for (let i = 0; i < 34; i++) g.rect(Math.trunc(hs(i, 11) * 64), Math.trunc(hs(i, 13) * 44), 1, 1, hs(i, 3) > 0.6 ? N.starPale : N.starDim);
  for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= 16 && (x + 2) * (x + 2) + (y + 1) * (y + 1) > 12) g.rect(50 + x, 9 + y, 1, 1, N.moon);
  for (let k = 0; k < 5; k++) for (let x = 3; x < 61; x++) g.rect(x, wave(x, k), 1, 1, N.staff, 0.6);
  // the treble clef
  const clef: readonly (readonly [number, number, number, number])[] = [[8, 12, 1, 22], [9, 11, 2, 1], [11, 12, 1, 4], [9, 16, 2, 1], [6, 20, 1, 5], [7, 19, 2, 1], [7, 25, 3, 1], [10, 21, 1, 4], [8, 22, 2, 1], [6, 33, 2, 2]];
  for (const [cx, cy, cw, ch2] of clef) g.rect(cx, wave(8, 0) - 15 + cy, cw, ch2, N.gold);
  // the notes: the head shines, the stem goes up
  const notes: readonly (readonly [number, number, number])[] = [[17, 3.5, 0], [24, 2.5, 0], [30, 1.5, 1], [36, 2, 0], [42, 0.5, 0], [48, 1.5, 1], [54, 3, 0]];
  for (const [x, rise, pink] of notes) {
    const y = Math.round(wave(x, 0) + rise * 4);
    g.rect(x + 1, y - 8, 1, 8, N.stem);
    star(g, x, y, pink ? N.pink : N.gold, pink ? N.pinkCore : N.goldCore);
    g.rect(x - 1, y - 1, 3, 3, pink ? N.pink : N.gold);
    g.rect(x, y, 1, 1, N.white);
  }
  g.rect(43, wave(42, 0) - 6, 6, 1, N.stem);
  g.rect(48, wave(48, 0) - 2, 1, 3, N.stem);
  edgeOf(g, NOTES_SIZE[0], NOTES_SIZE[1]);
}
