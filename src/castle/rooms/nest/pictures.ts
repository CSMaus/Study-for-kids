import { ch, mix } from "../../kit/color";
import { hs } from "../../kit/hash";
import type { Raster } from "../../kit/raster";
import { pack } from "../../kit/raster";
import { texel } from "../../kit/textures";
import { SKY_STUB as S } from "../../palette";
import type { MaterialSpec, TextureSpec } from "../../types";
import * as C from "./palette";

/**
 * the drawings of the nest: its own textures and materials (the large slabs of the floor, the bark of the logs, the straw, the crates and staves), the marks of fire
 * and claws at the gap, and the sky round the tower. painted by code from the numbers of the prototype, once, and held for the page.
 */

const flagLow = ch(C.FLAG.low);
const flagHigh = ch(C.FLAG.high);
const flagJoint = ch(C.FLAG.joint);
const strawLow = ch(C.STRAW.low);
const strawHigh = ch(C.STRAW.high);
const crateLow = ch(C.CRATE.low);
const crateHigh = ch(C.CRATE.high);
const crateFrameLow = ch(C.CRATE.frameLow);
const crateFrameHigh = ch(C.CRATE.frameHigh);
const cratePlank = ch(C.CRATE.plank);
const crateEdge = ch(C.CRATE.edge);
const staveLow = ch(C.STAVE.low);
const staveHigh = ch(C.STAVE.high);
const staveSeam = ch(C.STAVE.seam);

const bark = (id: string, low: number, high: number): TextureSpec => {
  const a = ch(low);
  const b = ch(high);
  return {
    id,
    width: 32,
    height: 32,
    strength: 0.9,
    noise: 4,
    texel: (x, y) => {
      const g = 0.5 + 0.5 * Math.sin(x * 0.9 + Math.sin(y * 0.3) * 1.6);
      const knot = Math.hypot((x % 16) - 8, (y % 32) - 14) < 2.2;
      const col = knot ? ([a[0] * C.KNOT_DARK, a[1] * C.KNOT_DARK, a[2] * C.KNOT_DARK] as const) : mix(a, b, g);
      return texel(col, knot ? 0.3 : 0.5 + 0.5 * g);
    },
  };
};

export const TEXTURES = {
  flag: {
    id: "nest.flag",
    width: 64,
    height: 64,
    strength: 0.7,
    noise: 4,
    texel: (x, y) => {
      const row = y >> 5;
      const xo = (x + (row ? 16 : 0)) % 64;
      const id = (xo >> 5) + row * 2;
      const joint = y % 32 < 2 || xo % 32 < 2;
      const n = 0.5 + 0.5 * Math.sin(x * 0.21 + y * 0.17 + id * 2.3);
      const col = joint ? flagJoint : mix(flagLow, flagHigh, hs(id, 91) * 0.6 + n * 0.4);
      return texel(col, joint ? 0.3 : 0.85 + 0.15 * n);
    },
  } satisfies TextureSpec,
  barkA: bark("nest.barkA", C.BARK_A.low, C.BARK_A.high),
  barkB: bark("nest.barkB", C.BARK_B.low, C.BARK_B.high),
  straw: {
    id: "nest.straw",
    width: 64,
    height: 64,
    strength: 0.8,
    noise: 5,
    texel: (x, y) => {
      const g = 0.5 + 0.5 * Math.sin(x * 0.7 + y * 1.9 + Math.sin(y * 0.23 + x * 0.05) * 3);
      const g2 = 0.5 + 0.5 * Math.sin(x * 1.7 - y * 0.6 + 2);
      return texel(mix(strawLow, strawHigh, g * 0.7 + g2 * 0.3), 0.4 + 0.6 * g);
    },
  } satisfies TextureSpec,
  crate: {
    id: "nest.crate",
    width: 32,
    height: 32,
    strength: 0.9,
    noise: 3,
    texel: (x, y) => {
      const frame = x < 4 || x > 27 || y < 4 || y > 27;
      const diagonal = Math.abs(x - y) < 2;
      const plank = x % 8 === 0;
      const g2 = 0.5 + 0.5 * Math.sin(y * 0.6 + (x >> 3) * 2.1);
      let col = mix(crateLow, crateHigh, g2);
      let h = 0.7;
      if (plank) {
        col = cratePlank;
        h = 0.3;
      }
      if (frame || diagonal) {
        col = mix(crateFrameLow, crateFrameHigh, g2);
        h = 1;
      }
      if ((x === 4 || x === 27 || y === 4 || y === 27) && !diagonal) {
        col = crateEdge;
        h = 0.4;
      }
      return texel(col, h);
    },
  } satisfies TextureSpec,
  stave: {
    id: "nest.stave",
    width: 32,
    height: 32,
    strength: 0.8,
    noise: 3,
    texel: (x, y) => {
      const seam = x % 6 === 0;
      const g2 = 0.5 + 0.5 * Math.sin(y * 0.3 + Math.floor(x / 6) * 1.7);
      return texel(seam ? staveSeam : mix(staveLow, staveHigh, g2), seam ? 0.3 : 0.9);
    },
  } satisfies TextureSpec,
};

const phong = (id: string, o: Omit<MaterialSpec, "id" | "kind">): MaterialSpec => ({ id, kind: "phong", ...o });

export const MAT = {
  flag: phong("nest.flag", { texture: TEXTURES.flag, shininess: 16, specular: C.SPECULAR_FLAG }),
  logA: phong("nest.logA", { texture: TEXTURES.barkA, shininess: 8, specular: C.SPECULAR_LOG }),
  logB: phong("nest.logB", { texture: TEXTURES.barkB, shininess: 8, specular: C.SPECULAR_LOG }),
  straw: phong("nest.straw", { texture: TEXTURES.straw, shininess: 6, specular: C.SPECULAR_STRAW }),
  roof: phong("nest.roof", { color: C.ROOF, shininess: 20, specular: C.ROOF_SPECULAR }),
  cloth: phong("nest.cloth", { color: C.CLOTH, shininess: 14, specular: C.CLOTH_SPECULAR }),
  water: phong("nest.water", { color: C.WATER, shininess: 120, specular: C.WATER_SPECULAR, transparent: true, opacity: 0.85 }),
  ember: { id: "nest.ember", kind: "glow", color: C.EMBER_BODY, shine: C.EMBER_SHINE, strength: 0.8, shininess: 90 } satisfies MaterialSpec,
  crate: phong("nest.crate", { texture: TEXTURES.crate, shininess: 10, specular: C.SPECULAR_CRATE }),
  stave: phong("nest.stave", { texture: TEXTURES.stave, shininess: 14, specular: C.SPECULAR_CRATE }),
};

/** the soot round the gap and three claw marks, twice: a picture of 128 by 128 (the prototype's canvas) */
export const TRACE = { id: "nest.trace", size: 128 };
export function paintTrace(r: Raster): void {
  const [sr, sg, sb] = ch(C.SOOT);
  const [mr, mg, mb] = ch(C.MARK);
  const mid = TRACE.size / 2;
  for (let y = 0; y < TRACE.size; y++)
    for (let x = 0; x < TRACE.size; x++) {
      const d = Math.hypot(x + 0.5 - mid, y + 0.5 - mid);
      if (d >= 62) continue;
      const t = Math.max(0, (d - 4) / 58);
      const a = t < 0.6 ? 0.62 + (0.3 - 0.62) * (t / 0.6) : 0.3 * (1 - (t - 0.6) / 0.4);
      r.mixedAlpha(x, y, sr, sg, sb, a);
    }
  for (const o of [
    [30, 40],
    [70, 78],
  ])
    for (let i = 0; i < 3; i++)
      for (let k = 0; k <= 18; k++) {
        const x = o[0] + i * 7 + k;
        const y = o[1] + Math.round((16 * k) / 18);
        r.mixedAlpha(x, y, mr, mg, mb, 0.7);
        r.mixedAlpha(x + 1, y, mr, mg, mb, 0.7);
      }
}

/** the sky seen round the tower: a gradient with bands of hills (the walk's deeper view replaces it) */
export const SKY = { width: 256, height: 128 };
export function paintSky(r: Raster, night: boolean): void {
  const top = ch(night ? S.nightTop : S.dayTop);
  const low = ch(night ? S.nightLow : S.dayLow);
  for (let y = 0; y < SKY.height; y++) {
    const a = mix(top, low, Math.min(1, y / 86));
    r.rect(0, y, SKY.width, 1, pack(a[0], a[1], a[2]));
  }
  if (night)
    for (let i = 0; i < 320; i++) {
      const b = hs(i, 5);
      r.dot(Math.floor(hs(i, 3) * SKY.width), Math.floor(hs(i, 9) * 78), b > 0.85 ? S.starWhite : b > 0.5 ? S.starPale : S.starDim);
    }
  for (let x = 0; x < SKY.width; x++) {
    const a1 = (x / SKY.width) * Math.PI * 2;
    const m = 78 - 9 * Math.abs(Math.sin(a1 * 3 + 0.7)) - 6 * Math.abs(Math.sin(a1 * 7 + 2));
    const h = 90 - 5 * Math.sin(a1 * 2 + 1) - 3 * Math.sin(a1 * 5);
    r.rect(x, Math.trunc(m), 1, SKY.height, night ? S.farNight : S.farDay);
    r.rect(x, Math.trunc(h), 1, SKY.height, night ? S.hillNight : S.hillDay);
  }
}
