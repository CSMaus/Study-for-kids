import { hs } from "../../kit/hash";
import { ch, mix, type Rgb } from "../../kit/color";
import { M } from "../../kit/materials";
import type { Raster } from "../../kit/raster";
import { texel } from "../../kit/textures";
import type { MaterialSpec, TextureSpec } from "../../types";
import * as C from "./palette";

/**
 * the drawings of the bedroom: its own textures and materials, and the map of the tree that hangs on the east wall. the textures are painted by code
 * from the numbers of the prototype, once, and held for the page; the map is painted on a raster, with no canvas.
 */

const plank = (id: string, end: boolean): TextureSpec => {
  const low = ch(C.PLANK.low);
  const high = ch(C.PLANK.high);
  const seamColour = ch(C.PLANK.seam);
  return {
    id,
    width: 32,
    height: 32,
    strength: 0.5,
    noise: 3,
    texel: (x, y) => {
      const seam = y === 0 || y === 31 || (end && x === 31);
      const g = 0.5 + 0.5 * Math.sin(y * 0.42 + Math.sin(x * 0.11) * 1.2);
      return texel(seam ? seamColour : mix(low, high, g), seam ? 0.6 : 1);
    },
  };
};

const boisBase = ch(C.BOIS);
const curtainLow = ch(C.CURTAIN.low);
const curtainHigh = ch(C.CURTAIN.high);
const curtainTrimLow = ch(C.CURTAIN.trimLow);
const curtainTrimHigh = ch(C.CURTAIN.trimHigh);
const plasterJoint = ch(C.PLASTER.joint);
const plasterBody = ch(C.PLASTER.body);
const blue = ch(C.BLUE);
const blueLight = ch(C.BLUE_LIGHT);
const rugField = ch(C.RUG.field);
const rugField2 = ch(C.RUG.field2);
const rugGold = ch(C.RUG.gold);
const rugGoldDark = ch(C.RUG.goldDark);
const rugRose = ch(C.RUG.rose);
const rugSpeck = ch(C.RUG.speck);

export const TEXTURES: Record<"plank" | "plankEnd" | "bois" | "curtain" | "plaster" | "rug", TextureSpec> = {
  plank: plank("bedroom.plank", false),
  plankEnd: plank("bedroom.plankEnd", true),
  bois: {
    id: "bedroom.bois",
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
    id: "bedroom.curtain",
    width: 32,
    height: 32,
    strength: 3,
    noise: 4,
    texel: (x, y) => {
      const f = 0.5 + 0.5 * Math.sin((x / 32) * Math.PI * 6);
      return texel(y > 26 ? mix(curtainTrimLow, curtainTrimHigh, f) : mix(curtainLow, curtainHigh, f), f);
    },
  } satisfies TextureSpec,
  plaster: {
    id: "bedroom.plaster",
    width: 32,
    height: 32,
    strength: 0,
    noise: 7,
    flat: true,
    texel: (x, y) => {
      const joint = y % 16 === 15 || (x + (Math.floor(y / 16) % 2 ? 16 : 0)) % 32 === 31;
      return texel(joint ? plasterJoint : plasterBody, 1);
    },
  } satisfies TextureSpec,
  /** a square rug: a blue band edged with gold, a cream field with a diamond of gold, a rose heart, and four small figures */
  rug: {
    id: "bedroom.rug",
    width: 64,
    height: 64,
    strength: 1.4,
    noise: 6,
    texel: (x, y) => {
      const ex = Math.min(x, 63 - x);
      const ey = Math.min(y, 63 - y);
      const e = Math.min(ex, ey);
      const tt = ex < ey ? y : x;
      let col: Rgb = rugField;
      let h = 0.45;
      const dx = Math.abs(x - 31.5);
      const dy = Math.abs(y - 31.5);
      const d = dx + dy;
      if (e < 2) col = blue;
      else if (e < 8) {
        col = rugGold;
        h = 1;
        if (Math.abs((tt % 8) - 4) + Math.abs(e - 4.5) < 2.6) {
          col = blue;
          h = 0.4;
        }
        if (e === 2 || e === 7) {
          col = rugGoldDark;
          h = 0.7;
        }
      } else if (e < 10) col = blue;
      else {
        if (d < 21.5) {
          col = rugField2;
          h = 0.6;
        }
        if (d > 19.5 && d < 21.5) {
          col = rugGold;
          h = 1;
        }
        if (d > 12 && d < 13.6) {
          col = blueLight;
          h = 0.8;
        }
        if (d < 8) {
          col = dx < 1.6 || dy < 1.6 ? rugGold : rugRose;
          h = dx < 1.6 || dy < 1.6 ? 1 : 0.7;
        }
        const d2 = Math.abs(dx - 17) + Math.abs(dy - 17);
        if (d2 < 5.5) {
          col = d2 > 3.5 ? rugGold : blueLight;
          h = 1;
        }
        if (d > 25 && x % 8 === 3 && y % 8 === 3 && d2 > 7) {
          col = rugSpeck;
          h = 0.6;
        }
      }
      return texel(col, h);
    },
  } satisfies TextureSpec,
};

const phong = (id: string, o: Omit<MaterialSpec, "id" | "kind">): MaterialSpec => ({ id: `bedroom.${id}`, kind: "phong", ...o });

/** the materials of the bedroom, named as the prototype named them */
export const MAT = {
  plankA: phong("plankA", { texture: TEXTURES.plank, shininess: 18, specular: C.PLANK_SPECULAR }),
  plankE: phong("plankE", { texture: TEXTURES.plankEnd, shininess: 18, specular: C.PLANK_SPECULAR }),
  curtain: phong("curtain", { texture: TEXTURES.curtain, shininess: 10 }),
  boisBlue: phong("boisBlue", { texture: TEXTURES.bois, color: C.BOIS_TINT, shininess: 16, specular: C.BOIS_SPECULAR }),
  plaster: phong("plaster", { texture: TEXTURES.plaster, shininess: 3 }),
  blueV: phong("blueV", { color: C.BLUE_V, shininess: 14 }),
  rose: phong("rose", { texture: M.cushion.texture, color: C.ROSE, shininess: 10 }),
  pinkS: phong("pinkS", { color: C.PINK_S, shininess: 16 }),
  brown: phong("brown", { color: C.BROWN, shininess: 10 }),
  shelf: phong("shelf", { texture: TEXTURES.plank, color: C.SHELF, shininess: 14, specular: C.SHELF_SPECULAR }),
  redT: phong("redT", { color: C.RED_T, shininess: 20 }),
  yellow: phong("yellow", { color: C.YELLOW, shininess: 30 }),
  sky: phong("sky", { color: C.SKY_BLUE, shininess: 30 }),
  cream: phong("cream", { color: C.CREAM, shininess: 10 }),
  shade: { id: "bedroom.shade", kind: "glow", color: C.SHADE, shine: C.SHADE_SHINE, strength: 0.55, shininess: 90 } satisfies MaterialSpec,
} as const;

/** the map of a fractal tree: paper with a darker rim, a tree of branches and blooms, a ground line and four small crosses in the corners */
export function paintMap(r: Raster): void {
  for (let y = 0; y < 80; y++) {
    for (let x = 0; x < 64; x++) {
      const n = hs(x, y) * C.MAP.noise;
      const ed = Math.min(x, y, 63 - x, 79 - y);
      const rim = ed < C.MAP.rimWidth ? 1 : 0;
      r.mixed(x, y, C.MAP.paper[0] - n - rim * C.MAP.rim[0], C.MAP.paper[1] - n - rim * C.MAP.rim[1], C.MAP.paper[2] - n - rim * C.MAP.rim[2]);
    }
  }
  const seg = (x0: number, y0: number, x1: number, y1: number, col: number, w: number) => {
    const st = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
    for (let k = 0; k <= st; k++) {
      const t = k / st;
      r.rect(Math.round(x0 + (x1 - x0) * t - w / 2), Math.round(y0 + (y1 - y0) * t - w / 2), w, w, col);
    }
  };
  const tree = (x: number, y: number, a: number, len: number, dep: number): void => {
    const x1 = x + Math.cos(a) * len;
    const y1 = y - Math.sin(a) * len;
    seg(x, y, x1, y1, dep > 4 ? C.MAP.trunk : dep > 2 ? C.MAP.branch : C.MAP.twig, dep > 5 ? 3 : dep > 3 ? 2 : 1);
    if (dep === 0) {
      r.rect(Math.round(x1) - 1, Math.round(y1) - 1, 2, 2, hs(Math.round(x1), Math.round(y1)) > 0.5 ? C.MAP.bloom : C.MAP.bloomLight);
      return;
    }
    tree(x1, y1, a + 0.46, len * 0.74, dep - 1);
    tree(x1, y1, a - 0.46, len * 0.74, dep - 1);
  };
  tree(32, 74, Math.PI / 2, 17, 7);
  r.rect(6, 76, 52, 1, C.MAP.line);
  for (const [x, y] of [[8, 8], [55, 8], [8, 71], [55, 71]]) {
    r.rect(x - 2, y, 5, 1, C.MAP.line);
    r.rect(x, y - 2, 1, 5, C.MAP.line);
  }
}
