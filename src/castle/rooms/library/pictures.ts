import { hs } from "../../kit/hash";
import { ch, mix, type Rgb } from "../../kit/color";
import { edgeOf } from "../../kit/furnish";
import type { Raster } from "../../kit/raster";
import { TX, texel } from "../../kit/textures";
import type { MaterialSpec, TextureSpec } from "../../types";
import * as C from "./palette";

/**
 * the drawings of the library: the textures of its boards, its red cloth, its books, its floor, its furniture panels and its rug, their materials, the two
 * small pictures over the west wall's door, and the globe. painted by code from the numbers of the prototype, once, and held for the page.
 */

const book = C.BOOK_COVERS.map((v) => ch(v));
const gap = ch(C.BOOK_GAP);
const mark = ch(C.BOOK_MARK);

type Spine = { x: number; w: number; cover: number; top: number; mark: number };

/** the spines of one row of books across 64 points: width 4 to 7, a colour, how far the top is down, and whether and how it is marked in gold */
function spines(seed: number): Spine[] {
  const out: Spine[] = [];
  let x = 0;
  let k = 0;
  while (x < 64) {
    let w = 4 + Math.trunc(hs(k, seed) * 4);
    if (x + w > 64) w = 64 - x;
    out.push({ x, w, cover: Math.trunc(hs(k, seed + 5) * book.length), top: 2 + Math.trunc(hs(k, seed + 9) * 7), mark: hs(k, seed + 13) });
    x += w;
    k++;
  }
  return out;
}

function books(id: string, seed: number): TextureSpec {
  const row = spines(seed);
  return {
    id,
    width: 64,
    height: 32,
    strength: 1.3,
    noise: 3,
    texel: (px, py) => {
      for (const b of row) {
        if (px < b.x || px >= b.x + b.w) continue;
        if (py < b.top) return texel(gap, 0);
        let col: Rgb = book[b.cover];
        const edge = px === b.x || px === b.x + b.w - 1;
        if (b.mark > 0.35 && (py === b.top + 3 || py === 26)) col = mark;
        if (b.mark > 0.75 && py > b.top + 7 && py < b.top + 11 && px > b.x && px < b.x + b.w - 1) col = mark;
        if (edge) col = [col[0] * C.BOOK_EDGE_SHADE, col[1] * C.BOOK_EDGE_SHADE, col[2] * C.BOOK_EDGE_SHADE];
        return texel(col, edge ? 0.55 : 1);
      }
      return texel(gap, 0);
    },
  };
}

const plank = (id: string, end: boolean): TextureSpec => {
  const low = ch(C.PLANK.low);
  const high = ch(C.PLANK.high);
  const seamColour = ch(C.PLANK.seam);
  return {
    id,
    width: 32,
    height: 32,
    strength: 0.45,
    noise: 3,
    texel: (x, y) => {
      const seam = y === 15 || y === 31 || (end && x === 31 && y < 16) || (end && x === 13 && y >= 16);
      const g = 0.5 + 0.5 * Math.sin(y * 0.42 + Math.sin(x * 0.11) * 1.2 + (y >> 4) * 1.7);
      return texel(seam ? seamColour : mix(low, high, g), seam ? 0.6 : 1);
    },
  };
};

const board = (id: string, cap: boolean): TextureSpec => {
  const low = ch(C.BOARD.low);
  const high = ch(C.BOARD.high);
  const groove = ch(C.BOARD.groove);
  const capLow = ch(C.BOARD.capLow);
  const capHigh = ch(C.BOARD.capHigh);
  const capLine = ch(C.BOARD.capLine);
  return {
    id,
    width: 32,
    height: 32,
    strength: 0.8,
    noise: 2,
    texel: (x, y) => {
      const g = 0.5 + 0.5 * Math.sin(y * 0.35 + (x >> 4) * 1.9 + Math.sin(y * 0.11) * 1.2);
      let col = mix(low, high, g);
      let h = 0.8;
      if (x % 16 === 15 || x % 16 === 0) {
        col = groove;
        h = 0.35;
      }
      if (cap) {
        if (y < 5) {
          col = mix(capLow, capHigh, g);
          h = 1;
        } else if (y === 5 || y === 6) {
          col = capLine;
          h = 0.5;
        }
      }
      return texel(col, h);
    },
  };
};

const panelLow = ch(C.PANEL.low);
const panelHigh = ch(C.PANEL.high);
const panelEdge = ch(C.PANEL.edge);
const panelRimLow = ch(C.PANEL.rimLow);
const panelRimHigh = ch(C.PANEL.rimHigh);
const panelSink = ch(C.PANEL.sink);
const panelGold = ch(C.PANEL.gold);
const red = ch(C.RED);
const clothBody = ch(C.CLOTH.body);
const clothMark = ch(C.CLOTH.mark);
const clothHeart = ch(C.CLOTH.heart);
const curtainLow = ch(C.CURTAIN.low);
const curtainHigh = ch(C.CURTAIN.high);
const curtainTrimLow = ch(C.CURTAIN.trimLow);
const curtainTrimHigh = ch(C.CURTAIN.trimHigh);
const rugGold = ch(C.RUG.gold);
const rugGoldDark = ch(C.RUG.goldDark);
const rugDark = ch(C.RUG.dark);
const rugCream = ch(C.RUG.cream);
const rugField2 = ch(C.RUG.field2);
const rugSpeck = ch(C.RUG.speck);

export const TEXTURES: Record<"booksA" | "booksB" | "plank" | "plankEnd" | "bois" | "cap" | "panel" | "smooth" | "cloth" | "curtain" | "rug", TextureSpec> = {
  booksA: books("library.booksA", 3),
  booksB: books("library.booksB", 41),
  plank: plank("library.plank", false),
  plankEnd: plank("library.plankEnd", true),
  bois: board("library.bois", false),
  cap: board("library.cap", true),
  /** furniture panel: a sunk frame in smooth wood, a small gold diamond with a red heart */
  panel: {
    id: "library.panel",
    width: 32,
    height: 32,
    strength: 1,
    noise: 2,
    texel: (x, y) => {
      const e = Math.min(x, y, 31 - x, 31 - y);
      const g = 0.5 + 0.5 * Math.sin(y * 0.5 + Math.sin(x * 0.07) * 0.8);
      const d = Math.abs(x - 15.5) + Math.abs(y - 15.5);
      let col = mix(panelLow, panelHigh, g);
      let h = 0.8;
      if (e < 1) {
        col = panelEdge;
        h = 0.4;
      } else if (e >= 4 && e < 6) {
        col = mix(panelRimLow, panelRimHigh, g);
        h = 1;
      } else if (e >= 6 && e < 7) {
        col = panelSink;
        h = 0.3;
      } else if (e >= 7) h = 0.65;
      if (d < 3.2) {
        col = panelGold;
        h = 1;
      }
      if (d < 1.2) {
        col = red;
        h = 0.9;
      }
      return texel(col, h);
    },
  },
  smooth: {
    id: "library.smooth",
    width: 32,
    height: 32,
    strength: 0.3,
    noise: 2,
    texel: (x, y) => {
      const g = 0.5 + 0.5 * Math.sin(y * 0.5 + Math.sin(x * 0.07) * 0.8);
      return texel(mix(panelLow, panelHigh, g), 0.9 + 0.1 * g);
    },
  },
  /** the red cloth: no relief; a diamond in each panel, a cross in its middle, a small diamond at the corners */
  cloth: {
    id: "library.cloth",
    width: 32,
    height: 32,
    strength: 0,
    noise: 3,
    flat: true,
    texel: (x, y) => {
      const d = Math.abs(x - 15.5) + Math.abs(y - 15.5);
      const dc = Math.abs(((x + 16) % 32) - 15.5) + Math.abs(((y + 16) % 32) - 15.5);
      let col = clothBody;
      if ((d > 9 && d < 10.5) || (d < 4 && (Math.abs(x - 15.5) < 1 || Math.abs(y - 15.5) < 1)) || (dc < 3.2 && dc > 2)) col = clothMark;
      if (d < 1.6) col = clothHeart;
      return texel(col, 1);
    },
  },
  curtain: {
    id: "library.curtain",
    width: 32,
    height: 32,
    strength: 3,
    noise: 4,
    texel: (x, y) => {
      const f = 0.5 + 0.5 * Math.sin((x / 32) * Math.PI * 6);
      return texel(y > 26 ? mix(curtainTrimLow, curtainTrimHigh, f) : mix(curtainLow, curtainHigh, f), f);
    },
  },
  /** the rug, 256 across so that it is not coarse */
  rug: {
    id: "library.rug",
    width: 256,
    height: 256,
    strength: 1.2,
    noise: 4,
    texel: (px, py) => {
      const x = px / 4;
      const y = py / 4;
      const ex = Math.min(x, 63.75 - x);
      const ey = Math.min(y, 63.75 - y);
      const e = Math.min(ex, ey);
      const tt = ex < ey ? y : x;
      const dx = Math.abs(x - 31.875);
      const dy = Math.abs(y - 31.875);
      const r = Math.hypot(dx, dy);
      let col: Rgb = red;
      let h = 0.45;
      if (e < 2) col = rugDark;
      else if (e < 8) {
        col = rugGold;
        h = 1;
        if (Math.abs((tt % 8) - 4) + Math.abs(e - 4.9) < 2.5) {
          col = rugDark;
          h = 0.4;
        }
        if (e < 2.6 || e >= 7.4) {
          col = rugGoldDark;
          h = 0.7;
        }
      } else if (e < 10) col = rugDark;
      else {
        if (r < 21) {
          col = rugField2;
          h = 0.6;
        }
        if (r > 19.6 && r < 21) {
          col = rugGold;
          h = 1;
        }
        if (r > 12.6 && r < 13.8) {
          col = rugCream;
          h = 0.8;
        }
        const star = 8 + 5 * Math.pow(Math.abs(Math.cos(Math.atan2(dy, dx) * 4)), 3);
        if (r < star) {
          col = rugGold;
          h = 1;
        }
        if (r < star - 1 && r > 4.6) {
          col = rugCream;
          h = 0.9;
        }
        if (r < 4) {
          col = rugDark;
          h = 0.8;
        }
        if (r < 4.6 && r >= 4) {
          col = rugGoldDark;
          h = 0.7;
        }
        const d2 = Math.abs(dx - 21) + Math.abs(dy - 21);
        if (d2 < 4.5) {
          col = d2 > 3 ? rugGold : rugCream;
          h = 1;
        }
        if (r > 24 && d2 > 6 && Math.hypot((x % 8) - 4, (y % 8) - 4) < 0.8) {
          col = rugSpeck;
          h = 0.6;
        }
      }
      return texel(col, h);
    },
  },
};

const phong = (id: string, o: Omit<MaterialSpec, "id" | "kind">): MaterialSpec => ({ id: `library.${id}`, kind: "phong", ...o });

/** the materials of the library, named as the prototype named them */
export const MAT = {
  plankA: phong("plankA", { texture: TEXTURES.plank, shininess: 22, specular: C.PLANK_SPECULAR }),
  plankE: phong("plankE", { texture: TEXTURES.plankEnd, shininess: 22, specular: C.PLANK_SPECULAR }),
  bois: phong("bois", { texture: TEXTURES.bois, shininess: 22, specular: C.BOARD_SPECULAR }),
  cap: phong("cap", { texture: TEXTURES.cap, shininess: 22, specular: C.BOARD_SPECULAR }),
  smooth: phong("smooth", { texture: TEXTURES.smooth, shininess: 60, specular: C.SMOOTH_SPECULAR }),
  panel: phong("panel", { texture: TEXTURES.panel, shininess: 44, specular: C.PANEL_SPECULAR }),
  cloth: phong("cloth", { texture: TEXTURES.cloth, shininess: 4, specular: C.CLOTH_SPECULAR }),
  curtain: phong("curtain", { texture: TEXTURES.curtain, shininess: 10 }),
  booksA: phong("booksA", { texture: TEXTURES.booksA, shininess: 14, specular: C.BOOK_SPECULAR }),
  booksB: phong("booksB", { texture: TEXTURES.booksB, shininess: 14, specular: C.BOOK_SPECULAR }),
  wood: phong("wood", { texture: TX.wood, color: C.WOOD_TINT, shininess: 26, specular: C.WOOD_SPECULAR }),
  back: phong("back", { color: C.BACK, shininess: 4 }),
  cream: phong("cream", { color: C.CREAM, shininess: 10 }),
  shade: { id: "library.shade", kind: "glow", color: C.SHADE, shine: C.SHADE_SHINE, strength: 0.6, shininess: 90 } satisfies MaterialSpec,
  bookGlow: { id: "library.bookGlow", kind: "glow", color: C.BOOK_GLOW, shine: C.BOOK_GLOW_SHINE, strength: 0.7, shininess: 90 } satisfies MaterialSpec,
} as const;

/** a pixel of three channels cut to whole numbers, as the prototype wrote them to its canvas */
const put = (g: Raster, x: number, y: number, a: Rgb): void => g.mixed(x, y, Math.trunc(a[0]), Math.trunc(a[1]), Math.trunc(a[2]));

/** a four-pointed star: a cross of one colour with a point of another at its heart */
const star = (g: Raster, x: number, y: number, colour: number, heart: number): void => {
  g.rect(x - 1, y, 3, 1, colour);
  g.rect(x, y - 1, 1, 3, colour);
  g.rect(x, y, 1, 1, heart);
};

const SIZE: readonly [number, number] = [64, 44];

/** "the tree": a golden tree grows from an open book, with a star at the end of each branch */
export function paintTree(g: Raster): void {
  const T = C.TREE;
  const top = ch(T.skyTop);
  const low = ch(T.skyLow);
  const glow = ch(T.glow);
  for (let y = 0; y < 44; y++) {
    for (let x = 0; x < 64; x++) {
      const d = Math.hypot(x - 32, (y - 38) * 1.3);
      put(g, x, y, mix(mix(top, low, y / 43), glow, Math.pow(Math.max(0, 1 - d / 24), 2) * 0.75));
    }
  }
  for (let i = 0; i < 26; i++) g.rect(Math.trunc(hs(i, 11) * 64), Math.trunc(hs(i, 13) * 26), 1, 1, hs(i, 3) > 0.6 ? T.starPale : T.starDim);
  const tips: (readonly [number, number])[] = [];
  const branch = (x: number, y: number, an: number, len: number, dp: number): void => {
    const x2 = x + Math.cos(an) * len;
    const y2 = y - Math.sin(an) * len;
    const n = Math.ceil(len);
    for (let k = 0; k <= n; k++) g.rect(Math.round(x + ((x2 - x) * k) / n), Math.round(y + ((y2 - y) * k) / n), dp > 3 ? 2 : 1, 1, dp > 3 ? T.trunk : T.twig);
    if (dp === 0) {
      tips.push([Math.round(x2), Math.round(y2)]);
      return;
    }
    branch(x2, y2, an + 0.5, len * 0.72, dp - 1);
    branch(x2, y2, an - 0.5, len * 0.72, dp - 1);
  };
  branch(32, 36, Math.PI / 2, 9, 4);
  tips.forEach(([x, y], i) => star(g, x, y, i % 4 === 1 ? T.pink : T.gold, i % 4 === 1 ? T.pinkCore : T.goldCore));
  g.rect(21, 38, 22, 3, T.cover);
  g.rect(22, 36, 10, 3, T.page);
  g.rect(33, 36, 10, 3, T.page);
  g.rect(32, 35, 1, 5, T.spine);
  g.rect(23, 37, 8, 1, T.line);
  g.rect(34, 37, 8, 1, T.line);
  edgeOf(g, SIZE[0], SIZE[1]);
}

/** "the isles": four golden isles by night, a dotted pink path from one to the next, a compass rose */
export function paintIsles(g: Raster): void {
  const S = C.ISLES;
  const top = ch(S.skyTop);
  const low = ch(S.skyLow);
  const haze = ch(S.haze);
  for (let y = 0; y < 44; y++) {
    for (let x = 0; x < 64; x++) {
      const n = Math.sin(x * 0.5 + y * 0.3) * 0.5 + 0.5;
      put(g, x, y, mix(mix(top, low, y / 43), haze, n * 0.12));
    }
  }
  const isles: readonly (readonly [number, number, number])[] = [[11, 31, 6], [24, 14, 5], [38, 28, 7], [53, 13, 5]];
  for (const [cx, cy, size] of isles) {
    for (let y = -8; y <= 8; y++) {
      for (let x = -9; x <= 9; x++) {
        const r = Math.hypot(x, y * 1.3) + 2.2 * Math.sin(x * 0.9 + cx) + 1.5 * Math.sin(y * 1.1);
        if (r < size) g.rect(cx + x, cy + y, 1, 1, r < size - 2 ? S.land : S.shore);
      }
    }
  }
  for (let k = 0; k < 3; k++) {
    const a = isles[k];
    const b = isles[k + 1];
    for (let t = 1; t < 8; t++) {
      const u = t / 8;
      g.rect(Math.round(a[0] + (b[0] - a[0]) * u), Math.round(a[1] + (b[1] - a[1]) * u + Math.sin(u * Math.PI) * -3), 1, 1, S.path);
    }
  }
  for (const [x, y] of isles) star(g, x, y, S.star, S.starCore);
  const cx = 54;
  const cy = 34;
  for (let k = 0; k <= 6; k++) {
    g.rect(cx, cy - k, 1, 1, S.compass);
    g.rect(cx, cy + k > 43 ? 43 : cy + k, 1, 1, S.compass);
    g.rect(cx - k, cy, 1, 1, S.compass);
    g.rect(cx + k, cy, 1, 1, S.compass);
  }
  for (let k = 1; k <= 3; k++) for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.rect(cx + sx * k, cy + sy * k, 1, 1, S.compassDark);
  g.rect(cx, cy - 7, 1, 2, S.needle);
  edgeOf(g, SIZE[0], SIZE[1]);
}

/** the picture of the globe: a dark sea, islands of gold, a grid of pale lines, and points of light that are stars */
export function paintGlobe(g: Raster): void {
  const G = C.GLOBE;
  const seaLow = ch(G.seaLow);
  const seaHigh = ch(G.seaHigh);
  const land = ch(G.land);
  const landHigh = ch(G.landHigh);
  const grid = ch(G.grid);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 128; x++) {
      let a = mix(seaLow, seaHigh, 0.5 + 0.5 * Math.sin(y * 0.1));
      const n = Math.sin(x * 0.19 + 1) * Math.cos(y * 0.23) + 0.6 * Math.sin(x * 0.07 + y * 0.11) + 0.4 * Math.sin(x * 0.41 - y * 0.33);
      if (n > 0.55) a = n > 0.8 ? landHigh : land;
      if (x % 16 === 0 || y % 16 === 0) a = mix(a, grid, 0.25);
      put(g, x, y, a);
    }
  }
  const stars: readonly (readonly [number, number])[] = [[14, 20], [40, 34], [66, 16], [90, 40], [112, 24], [54, 48], [100, 10]];
  stars.forEach(([x, y], i) => {
    const col = i % 3 === 1 ? G.starPink : G.star;
    g.rect(x - 1, y, 3, 1, col);
    g.rect(x, y - 1, 1, 3, col);
    g.rect(x, y, 1, 1, G.starCore);
  });
}
