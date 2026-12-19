import { ch, mix, type Rgb } from "../../kit/color";
import { hs } from "../../kit/hash";
import { pack, type Raster } from "../../kit/raster";
import { texel } from "../../kit/textures";
import { WHITE } from "../../palette";
import type { MaterialSpec, TextureSpec } from "../../types";
import * as C from "./palette";

/**
 * the drawings of the greenhouse: the textures of its slabs, wood, wicker and gravel, their materials, the little pictures of the plants (each is drawn on a
 * raster of 16 by 16 or so, with holes where it is not leaf, and stood on two crossed squares), and the two pictures over the door. painted by code from the
 * numbers of the prototype, once, and held for the page.
 */

const slab = (id: string, dark: boolean): TextureSpec => {
  const body = ch(dark ? C.SLAB.dark : C.SLAB.light);
  const shade: Rgb = [body[0] - 10, body[1] - 10, body[2] - 8];
  const edge = ch(C.SLAB.edge);
  const phase = dark ? 2 : 0;
  return {
    id,
    width: 32,
    height: 32,
    strength: 0.6,
    noise: 3,
    texel: (x, y) => {
      const e = Math.min(x, y, 31 - x, 31 - y);
      const col = mix(body, shade, 0.5 + 0.5 * Math.sin(x * 0.19 + y * 0.23 + phase));
      if (e < 1) return texel(edge, 0.3);
      if (e < 2) return texel([col[0] * 0.94, col[1] * 0.94, col[2] * 0.94], 0.7);
      return texel(col, 1);
    },
  };
};

const woodLow = ch(C.WOOD.low);
const woodHigh = ch(C.WOOD.high);
const woodSeam = ch(C.WOOD.seam);
const weave = ch(C.WICKER.weave);
const gap = ch(C.WICKER.gap);
const gravelLow = ch(C.GRAVEL.low);
const gravelHigh = ch(C.GRAVEL.high);
const pebble = ch(C.GRAVEL.pebble);

export const TEXTURES: Record<"slabLight" | "slabDark" | "wood" | "wicker" | "gravel", TextureSpec> = {
  slabLight: slab("greenhouse.slabLight", false),
  slabDark: slab("greenhouse.slabDark", true),
  wood: {
    id: "greenhouse.wood",
    width: 32,
    height: 32,
    strength: 0.5,
    noise: 2,
    texel: (x, y) => {
      const seam = y % 8 === 7;
      const g = 0.5 + 0.5 * Math.sin(y * 0.5 + Math.sin(x * 0.07) * 0.8);
      return texel(seam ? woodSeam : mix(woodLow, woodHigh, g), seam ? 0.5 : 1);
    },
  },
  wicker: {
    id: "greenhouse.wicker",
    width: 32,
    height: 32,
    strength: 1.2,
    noise: 3,
    texel: (x, y) => {
      const over = ((x >> 2) & 1) !== ((y >> 2) & 1);
      return texel(over ? weave : gap, over ? 1 : 0.6);
    },
  },
  gravel: {
    id: "greenhouse.gravel",
    width: 32,
    height: 32,
    strength: 0.9,
    noise: 3,
    texel: (x, y) => {
      const n = hs(x >> 1, y >> 1);
      if (hs(x, y + 50) > 0.93) return texel(pebble, 0.2);
      return texel(mix(gravelLow, gravelHigh, n), 0.5 + 0.5 * n);
    },
  },
};

const phong = (id: string, o: Omit<MaterialSpec, "id" | "kind">): MaterialSpec => ({ id: `greenhouse.${id}`, kind: "phong", ...o });
const glow = (id: string, color: number, shine: number): MaterialSpec => ({ id: `greenhouse.${id}`, kind: "glow", color, shine, strength: 0.6, shininess: 90 });

/** the materials of the greenhouse, named as the prototype named them */
export const MAT = {
  slabA: phong("slabA", { texture: TEXTURES.slabLight, shininess: 20, specular: C.SLAB_SPECULAR }),
  slabB: phong("slabB", { texture: TEXTURES.slabDark, shininess: 20, specular: C.SLAB_SPECULAR }),
  wood: phong("wood", { texture: TEXTURES.wood, shininess: 24, specular: C.WOOD_SPECULAR }),
  wicker: phong("wicker", { texture: TEXTURES.wicker, shininess: 10 }),
  gravel: phong("gravel", { texture: TEXTURES.gravel, shininess: 4, specular: C.GRAVEL_SPECULAR }),
  soil: phong("soil", { color: C.SOIL, shininess: 2 }),
  terra: phong("terra", { color: C.TERRA, shininess: 10 }),
  cream: phong("cream", { color: C.CREAM, shininess: 20 }),
  rose: phong("rose", { color: C.ROSE, shininess: 20 }),
  copper: phong("copper", { color: C.COPPER, shininess: 130, specular: C.COPPER_SPECULAR }),
  pad: phong("pad", { color: C.LEAF_PAD, shininess: 16 }),
  padDark: phong("padDark", { color: C.LEAF_PAD_DARK, shininess: 16 }),
  blossom: phong("blossom", { color: C.BLOSSOM, shininess: 14 }),
  water: phong("water", { color: C.WATER, shine: C.WATER_SHINE, strength: 0.3, shininess: 200, specular: WHITE, transparent: true, opacity: 0.9 }),
  flowerGlow: glow("flowerGlow", C.FLOWER_GLOW, C.FLOWER_SHINE),
  shade: glow("shade", C.SHADE, C.SHADE_SHINE),
} as const;

/* ---------- the plants: pictures with holes, each stood on two crossed squares ---------- */

export type PlantKey = "grass" | "fern" | "seed" | "pinkFlowers" | "whiteFlowers" | "bush" | "big" | "vine" | "trail" | "palm" | "leaf";
export type PlantPicture = { id: string; width: number; height: number; paint: (r: Raster) => void };

const GREEN = C.LEAF.mid;
const LIGHT = C.LEAF.light;
const DEEP = C.LEAF.deep;
const TAU_DEG = Math.PI / 180;

/** a point of the picture: the prototype rounds where it puts it, and a point outside is not drawn */
const put = (r: Raster, x: number, y: number, col: number): void => r.rect(Math.round(x), Math.round(y), 1, 1, col);

/** the leaf of the crown of a tree is the hash the prototype wrote for it, of the sine kind, not the kit's */
const wave = (x: number, y: number): number => {
  const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

export const PLANTS: Record<PlantKey, PlantPicture> = {
  grass: {
    id: "greenhouse.plant.grass",
    width: 16,
    height: 16,
    paint: (r) => {
      for (let x = 1; x < 15; x++) {
        if (hs(x, 2) < 0.22) continue;
        const h = 5 + hs(x, 1) * 10;
        for (let y = 0; y < h; y++) put(r, x + (y > h * 0.7 && hs(x, 5) > 0.5 ? 1 : 0), 15 - y, y > h * 0.6 ? LIGHT : hs(x, y) > 0.5 ? GREEN : DEEP);
      }
    },
  },
  fern: {
    id: "greenhouse.plant.fern",
    width: 16,
    height: 16,
    paint: (r) => {
      [-72, -48, -24, 0, 24, 48, 72].forEach((a, i) => {
        const rad = a * TAU_DEG;
        const len = 11 - Math.abs(a) / 16;
        for (let t = 0; t < len; t++) {
          const x = 7.5 + Math.sin(rad) * t;
          const y = 15 - Math.cos(rad) * t + t * t * 0.012 * (Math.abs(a) / 20);
          put(r, x, y, DEEP);
          if (t > 1) {
            put(r, x + (t % 2 ? 1 : -1), y, i % 2 ? LIGHT : GREEN);
            if (t % 3 === 0) put(r, x + (t % 2 ? -1 : 1), y - 1, LIGHT);
          }
        }
      });
    },
  },
  seed: {
    id: "greenhouse.plant.seed",
    width: 16,
    height: 16,
    paint: (r) => {
      for (let y = 9; y < 16; y++) put(r, 8, y, DEEP);
      [[6, 12], [7, 12], [9, 11], [10, 11], [5, 9], [6, 9], [7, 9], [9, 8], [10, 8], [11, 8], [8, 7], [8, 6], [7, 6]].forEach(([x, y], i) => put(r, x, y, i % 2 ? LIGHT : GREEN));
    },
  },
  pinkFlowers: {
    id: "greenhouse.plant.pinkFlowers",
    width: 16,
    height: 16,
    paint: (r) => {
      for (const [sx, sy] of [[4, 8], [8, 4], [12, 9]]) {
        for (let y = sy; y < 16; y++) put(r, sx, y, GREEN);
        put(r, sx + 1, sy + 4, LIGHT);
        put(r, sx - 1, sy + 6, LIGHT);
        put(r, sx + 2, sy + 4, LIGHT);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -2; dy <= 0; dy++) put(r, sx + dx, sy + dy, C.BLOOM.pink);
        put(r, sx, sy - 1, C.BLOOM.centre);
      }
    },
  },
  whiteFlowers: {
    id: "greenhouse.plant.whiteFlowers",
    width: 16,
    height: 16,
    paint: (r) => {
      for (const [sx, sy] of [[5, 6], [10, 8], [13, 5]]) {
        for (let y = sy; y < 16; y++) put(r, sx, y, GREEN);
        put(r, sx - 1, sy + 5, LIGHT);
        put(r, sx + 1, sy + 7, LIGHT);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -2; dy <= 0; dy++) put(r, sx + dx, sy + dy, C.BLOOM.white);
        put(r, sx, sy - 1, C.BLOOM.heart);
      }
    },
  },
  bush: {
    id: "greenhouse.plant.bush",
    width: 16,
    height: 16,
    paint: (r) => {
      for (let y = 2; y < 15; y++) {
        for (let x = 1; x < 15; x++) {
          const d = Math.pow((x - 7.5) / 7, 2) + Math.pow((y - 8.5) / 6.5, 2);
          if (d < 1 && hs(x, y) > 0.2) put(r, x, y, hs(x, y + 9) > 0.6 ? LIGHT : hs(x, y + 3) > 0.4 ? GREEN : DEEP);
        }
      }
      put(r, 7, 15, C.BLOOM.stem);
      put(r, 8, 15, C.BLOOM.stem);
      for (const [x, y] of [[4, 6], [10, 4], [12, 9], [6, 11]]) put(r, x, y, C.BLOOM.pink);
    },
  },
  big: {
    id: "greenhouse.plant.big",
    width: 32,
    height: 32,
    paint: (r) => {
      const line = (ax: number, ay: number, bx: number, by: number) => {
        const n = Math.ceil(Math.hypot(bx - ax, by - ay));
        for (let k = 0; k <= n; k++) put(r, ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, DEEP);
      };
      [[8, 13, 6, 8], [24, 12, 6, 8], [16, 7, 6, 7], [4, 24, 4, 4], [28, 23, 4, 4]].forEach(([cx, cy, rx, ry], i) => {
        line(16, 31, cx, cy + ry - 1);
        for (let y = -ry; y <= ry; y++) {
          for (let x = -rx; x <= rx; x++) {
            const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
            if (d >= 1) continue;
            if (Math.abs(x) > rx * 0.45 && (y + ry) % 4 === 1) continue;
            put(r, cx + x, cy + y, x === 0 ? DEEP : (i + x + y) % 5 === 0 ? GREEN : LIGHT);
          }
        }
      });
    },
  },
  vine: {
    id: "greenhouse.plant.vine",
    width: 16,
    height: 32,
    paint: (r) => {
      for (let y = 0; y < 32; y++) {
        const x = 8 + 2.4 * Math.sin(y * 0.42);
        put(r, x, y, DEEP);
        if (y % 4 === 1) {
          const sg = (y >> 2) % 2 ? 1 : -1;
          put(r, x + sg, y, LIGHT);
          put(r, x + sg * 2, y, LIGHT);
          put(r, x + sg * 2, y - 1, GREEN);
          put(r, x + sg * 3, y - 1, LIGHT);
          put(r, x + sg, y + 1, GREEN);
        }
        if (y % 11 === 5) {
          put(r, x - 2, y, C.BLOOM.white);
          put(r, x - 3, y, C.BLOOM.white);
          put(r, x - 2, y - 1, C.BLOOM.white);
        }
      }
    },
  },
  trail: {
    id: "greenhouse.plant.trail",
    width: 16,
    height: 24,
    paint: (r) => {
      [[2, 15], [5, 22], [8, 18], [11, 23], [14, 14]].forEach(([sx, sy], i) => {
        for (let y = 0; y < sy; y++) {
          put(r, sx, y, DEEP);
          if (y % 3 === 1) put(r, sx + ((y + i) % 2 ? 1 : -1), y, i % 2 ? LIGHT : GREEN);
        }
        if (i % 2 === 0) put(r, sx, sy, C.BLOOM.pink);
      });
    },
  },
  palm: {
    id: "greenhouse.plant.palm",
    width: 32,
    height: 16,
    paint: (r) => {
      [-82, -58, -34, -12, 12, 34, 58, 82].forEach((a, i) => {
        const rad = a * TAU_DEG;
        for (let t = 0; t < 16; t++) {
          const x = 15.5 + Math.sin(rad) * t;
          const y = 13 - Math.cos(rad) * t * 0.9 + t * t * 0.04;
          put(r, x, y, DEEP);
          if (t > 1) {
            put(r, x, y - 1, i % 2 ? LIGHT : GREEN);
            put(r, x, y + 1, i % 2 ? GREEN : LIGHT);
            if (t % 2) put(r, x + (a > 0 ? -1 : 1), y + 2, LIGHT);
          }
        }
      });
    },
  },
  leaf: {
    id: "greenhouse.plant.leaf",
    width: 16,
    height: 16,
    paint: (r) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (wave(x, y) > 0.3 || ((x >> 1) + (y >> 1)) % 3 === 0) put(r, x, y, wave(x + 3, y + 7) > 0.62 ? LIGHT : wave(x + 9, y + 1) > 0.4 ? GREEN : DEEP);
        }
      }
      for (const [x, y] of [[3, 4], [11, 6], [6, 11], [13, 13]]) {
        put(r, x, y, C.BLOOM.orange);
        put(r, x + 1, y, C.BLOOM.orange);
        put(r, x, y + 1, C.BLOOM.orange);
        put(r, x + 1, y + 1, C.BLOOM.orangeLight);
      }
    },
  },
};

/* ---------- the two pictures over the door ---------- */

/** a colour as the prototype wrote it, three whole numbers cut, from a mix of two colours */
const skyRow = (r: Raster, x: number, y: number, c: Rgb): void => r.rect(x, y, 1, 1, pack(Math.trunc(c[0]), Math.trunc(c[1]), Math.trunc(c[2])));

/** the sunflower: a dark blue sky with a glow behind, a few stars, a stem with two leaves, a ring of petals, a dark disc with seeds in a spiral */
export function paintSunflower(r: Raster): void {
  const S = C.SUNFLOWER;
  const top = ch(S.skyTop);
  const low = ch(S.skyLow);
  const glowCol = ch(S.glow);
  for (let y = 0; y < 44; y++) {
    for (let x = 0; x < 64; x++) {
      const d = Math.hypot(x - 32, y - 20);
      const g = Math.pow(Math.max(0, 1 - d / 28), 2) * 0.5;
      skyRow(r, x, y, mix(mix(top, low, y / 43), glowCol, g));
    }
  }
  for (let i = 0; i < 30; i++) r.rect(Math.trunc(hs(i, 11) * 64), Math.trunc(hs(i, 13) * 44), 1, 1, hs(i, 3) > 0.6 ? S.starPale : S.starDim);
  r.rect(31, 30, 2, 14, S.stem);
  r.rect(24, 34, 7, 2, S.leaf);
  r.rect(22, 33, 4, 1, S.leaf);
  r.rect(33, 37, 7, 2, S.leaf);
  r.rect(38, 36, 4, 1, S.leaf);
  for (let k = 0; k < 18; k++) {
    const an = (k / 18) * 6.283;
    for (let rad = 11; rad < 17; rad++) {
      const w = rad < 14 ? 1.3 : (17 - rad) * 0.45;
      for (let t = -w; t <= w; t += 0.5) put(r, 32 + Math.cos(an) * rad - Math.sin(an) * t, 20 + Math.sin(an) * rad + Math.cos(an) * t, k % 2 ? S.petalA : S.petalB);
    }
  }
  for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++) if (x * x + y * y <= 121) r.rect(32 + x, 20 + y, 1, 1, S.disc);
  for (let k = 1; k < 118; k++) {
    const rad = Math.sqrt(k);
    const an = k * 2.39996;
    put(r, 32 + Math.cos(an) * rad, 20 + Math.sin(an) * rad, k % 8 === 0 ? S.seedPink : k % 3 ? S.seedGold : S.seedPale);
  }
}

/** the moths: a night meadow under a violet sky with a moon and stars, small flowers, and five moths with mirrored wings that shine */
export function paintMoths(r: Raster): void {
  const S = C.MOTHS;
  const top = ch(S.skyTop);
  const low = ch(S.skyLow);
  const glowCol = ch(S.glow);
  const grassTop = ch(S.grassTop);
  const grassLow = ch(S.grassLow);
  for (let y = 0; y < 44; y++) {
    for (let x = 0; x < 64; x++) {
      const d = Math.hypot(x - 52, y - 8);
      const g = Math.pow(Math.max(0, 1 - d / 18), 2) * 0.5;
      const sky = mix(mix(top, low, Math.min(1, y / 34)), glowCol, g);
      skyRow(r, x, y, y >= 36 ? mix(grassTop, grassLow, (y - 36) / 8) : sky);
    }
  }
  for (let i = 0; i < 26; i++) r.rect(Math.trunc(hs(i, 11) * 64), Math.trunc(hs(i, 13) * 26), 1, 1, hs(i, 3) > 0.6 ? S.starPale : S.starDim);
  for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) if (x * x + y * y <= 9 && (x + 2) * (x + 2) + (y + 1) * (y + 1) > 7) r.rect(52 + x, 8 + y, 1, 1, S.moon);
  [[6, 38], [14, 36], [22, 39], [31, 37], [40, 39], [48, 36], [57, 38]].forEach(([x, y], i) => {
    r.rect(x, y, 1, 6, S.stem);
    r.rect(x - 1, y - 1, 3, 2, i % 2 ? S.flowerPink : S.flowerPale);
    r.rect(x, y - 1, 1, 1, S.flowerHeart);
  });
  for (const [x, y, n, pink] of [[14, 14, 3, 0], [30, 22, 4, 1], [44, 16, 3, 0], [22, 29, 2, 1], [52, 27, 2, 0]]) {
    const wing = pink ? S.wingPink : S.wingGold;
    const light = pink ? S.wingPinkLight : S.wingGoldLight;
    r.rect(x, y - n + 1, 1, n * 2 - 1, S.body);
    for (let k = 1; k <= n; k++) {
      for (const sg of [-1, 1]) {
        r.rect(x + sg * k, y - n + k - 1, 1, n - k + 2, wing);
        r.rect(x + sg * k, y + 1, 1, Math.max(1, n - k), wing);
      }
    }
    for (const sg of [-1, 1]) r.rect(x + sg * Math.ceil(n / 2), y - 1, 1, 1, light);
  }
}
