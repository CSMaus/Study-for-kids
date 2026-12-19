import { hs } from "../../kit/hash";
import { ch, mix, type Rgb } from "../../kit/color";
import type { Raster } from "../../kit/raster";
import { edgeOf } from "../../kit/furnish";
import { texel } from "../../kit/textures";
import type { MaterialSpec, TextureSpec } from "../../types";
import * as C from "./palette";

/**
 * the drawings of the throne room: the textures of its walls (the white panel, the plaster, the gold ribbon), their materials, and the two small pictures that
 * hang over the sealed doors, the greenhouse at dusk over the west door and the stars over the east door. the textures are painted by code from the numbers
 * of the prototype, once, and held for the page; the pictures are painted on a raster, with no canvas.
 */

const panelColour = ch(C.PANEL);
const plasterColour = ch(C.PLASTER);
const railPlaster = ch(C.RAIL.plaster);
const railGold = ch(C.RAIL.gold);
const railGoldHigh = ch(C.RAIL.goldHigh);
const railEdge = ch(C.RAIL.edge);
const railFoot = ch(C.RAIL.foot);

export const TEXTURES: Record<"panel" | "plaster" | "rail", TextureSpec> = {
  /** a panel with a raised frame and a sunk field, the relief that makes the white wainscot look carved */
  panel: {
    id: "throne.panel",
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
      return texel(panelColour, h);
    },
  },
  plaster: {
    id: "throne.plaster",
    width: 32,
    height: 32,
    strength: 0,
    noise: 5,
    flat: true,
    texel: () => texel(plasterColour, 1),
  },
  /** the ribbon over the wainscot: a plaster row, a gold band with a light line in it, a darker edge each side and a pale foot */
  rail: {
    id: "throne.rail",
    width: 16,
    height: 16,
    strength: 1.2,
    noise: 3,
    texel: (_x, y) => {
      if (y >= 11 && y <= 13) return texel(y === 12 ? railGoldHigh : railGold, 1);
      if (y === 14 || y === 10) return texel(railEdge, 0.4);
      if (y === 15) return texel(railFoot, 0.3);
      return texel(railPlaster, 0.6);
    },
  },
};

const phong = (id: string, o: Omit<MaterialSpec, "id" | "kind">): MaterialSpec => ({ id: `throne.${id}`, kind: "phong", ...o });

/** the materials of the throne room, named as the prototype named them */
export const MAT = {
  panel: phong("panel", { texture: TEXTURES.panel, shininess: 16, specular: C.PANEL_SPECULAR }),
  plaster: phong("plaster", { texture: TEXTURES.plaster, shininess: 3 }),
  rail: phong("rail", { texture: TEXTURES.rail, shininess: 90, specular: C.RAIL_SPECULAR }),
} as const;

/** a pixel of three channels that are cut to whole numbers, as the prototype wrote them to its canvas */
const put = (g: Raster, x: number, y: number, a: Rgb): void => g.mixed(x, y, Math.trunc(a[0]), Math.trunc(a[1]), Math.trunc(a[2]));

/** a four-pointed star: a cross of one colour with a point of another at its heart */
const star = (g: Raster, x: number, y: number, colour: number, heart: number): void => {
  g.rect(x - 1, y, 3, 1, colour);
  g.rect(x, y - 1, 1, 3, colour);
  g.rect(x, y, 1, 1, heart);
};

const SIZE: readonly [number, number] = [64, 44];
const LATTICE_ROWS = 12;

/** the greenhouse at dusk: a sky going to pink, a glasshouse that shines from within with green and flowers behind its panes, a bed of flowers that shine like stars, fireflies */
export function paintDusk(g: Raster): void {
  const D = C.DUSK;
  const top = ch(D.skyTop);
  const low = ch(D.skyLow);
  const glow = ch(D.skyGlow);
  for (let y = 0; y < 44; y++) {
    for (let x = 0; x < 64; x++) {
      const t = Math.min(1, y / 30);
      const d = Math.hypot(x - 32, (y - 19) * 1.2);
      const l = Math.pow(Math.max(0, 1 - d / 27), 2) * 0.75;
      put(g, x, y, mix(mix(top, low, t * t), glow, l));
    }
  }
  for (let i = 0; i < 26; i++) g.rect(Math.trunc(hs(i, 11) * 64), Math.trunc(hs(i, 13) * 13), 1, 1, hs(i, 3) > 0.6 ? D.starPale : D.starDim);
  g.rect(7, 4, 4, 4, D.moon);
  g.rect(6, 5, 6, 2, D.moon);
  g.rect(9, 4, 2, 3, D.moonCut);
  for (let x = 0; x < 64; x++) {
    const h = 28 - 2 * Math.sin(x * 0.16 + 1) - 1.5 * Math.sin(x * 0.4);
    g.rect(x, Math.trunc(h), 1, 8, D.hill);
  }
  const groundDark = ch(D.groundDark);
  const groundLight = ch(D.groundLight);
  const groundTuft = ch(D.groundTuft);
  for (let y = 31; y < 44; y++) {
    for (let x = 0; x < 64; x++) {
      const d = Math.hypot(x - 32, (y - 31) * 1.6);
      const l = Math.pow(Math.max(0, 1 - d / 24), 2) * 0.7;
      let a = mix(groundDark, groundLight, l);
      if (hs(x, y) > 0.86) a = mix(a, groundTuft, 0.5);
      put(g, x, y, a);
    }
  }
  // the glass shines: the middle is nearly white, the rim warm
  const glassMiddle = ch(D.glassMiddle);
  const glassEdge = ch(D.glassEdge);
  const pane = (x: number, y: number) => put(g, x, y, mix(glassMiddle, glassEdge, Math.min(1, Math.hypot(x - 32, y - 20) / 20)));
  const half = (y: number) => Math.round(((y - 4) / 11) * 18);
  for (let y = 4; y <= 15; y++) for (let x = 32 - half(y); x <= 32 + half(y); x++) pane(x, y);
  for (let y = 16; y <= 30; y++) for (let x = 14; x <= 50; x++) pane(x, y);
  // the green and the flowers behind the glass: dark shapes against the light
  for (let i = 0; i < 40; i++) g.rect(16 + Math.trunc(hs(i, 21) * 32), 20 + Math.trunc(hs(i, 23) * 10), 2, 2, hs(i, 29) > 0.5 ? D.leafDark : D.leafLight);
  g.rect(24, 9, 2, 8, D.leafDark);
  g.rect(21, 10, 8, 2, D.leafLight);
  g.rect(22, 13, 6, 1, D.leafLight);
  g.rect(39, 10, 2, 7, D.leafDark);
  g.rect(36, 11, 8, 2, D.leafLight);
  g.rect(37, 14, 6, 1, D.leafLight);
  for (let i = 0; i < 11; i++) g.rect(16 + Math.trunc(hs(i, 31) * 32), 18 + Math.trunc(hs(i, 37) * 10), 2, 1, i % 3 ? D.bloomPink : D.white);
  // the lattice and the gold spire
  for (let y = 4; y <= 15; y++) {
    g.rect(32 - half(y), y, 1, 1, D.lattice);
    g.rect(32 + half(y), y, 1, 1, D.lattice);
  }
  for (const x of [14, 20, 26, 32, 38, 44, 50]) g.rect(x, 16, 1, 15, D.lattice);
  g.rect(14, 16, 37, 1, D.lattice);
  g.rect(14, 23, 37, 1, D.lattice);
  g.rect(26, 10, 13, 1, D.lattice);
  g.rect(32, 4, 1, LATTICE_ROWS, D.lattice);
  g.rect(31, 2, 3, 2, D.spire);
  g.rect(32, 0, 1, 2, D.spire);
  g.rect(13, 31, 39, 1, D.sill);
  g.rect(29, 21, 7, 10, D.lattice);
  g.rect(30, 22, 5, 9, D.door);
  g.rect(32, 22, 1, 9, D.lattice);
  g.rect(33, 26, 1, 1, D.spire);
  for (let y = 32; y < 44; y++) {
    const w = 5 + Math.trunc((y - 32) * 0.7);
    g.rect(32 - (w >> 1), y, w, 1, y < 37 ? D.pathUpper : D.pathLower);
  }
  // the bed of flowers: they shine like stars
  const bed: readonly (readonly [number, number])[] = [[4, 1], [9, 1], [14, 0], [19, 1], [24, 1], [41, 0], [45, 1], [49, 0], [53, 1], [57, 1], [61, 0]];
  bed.forEach(([x, k], i) => {
    const y = 37 + (i % 2);
    g.rect(x, y + 2, 1, 4, D.leafDark);
    g.rect(x - 1, y + 4, 1, 1, D.leafLight);
    g.rect(x + 1, y + 3, 1, 1, D.leafLight);
    if (k) star(g, x, y, D.stemFlowerPink, D.flowerPinkLight);
    else star(g, x, y, D.flowerPale, D.white);
  });
  // fireflies
  for (const [x, y] of [[6, 24], [12, 31], [20, 27], [44, 28], [54, 24], [59, 32], [50, 34], [16, 34]]) {
    g.rect(x, y, 1, 1, D.fly);
    g.rect(x - 1, y, 3, 1, D.flyGlow, 0.45);
    g.rect(x, y - 1, 1, 3, D.flyGlow, 0.45);
  }
  edgeOf(g, SIZE[0], SIZE[1]);
}

/** the stars over the tower: a sky with two constellations of gold and of pink stars joined by a faint line, hills, and the tower with its two lit windows */
export function paintStars(g: Raster): void {
  const S = C.STARS;
  const top = ch(S.skyTop);
  const low = ch(S.skyLow);
  for (let y = 0; y < 44; y++) {
    const row = mix(top, low, y / 43);
    for (let x = 0; x < 64; x++) put(g, x, y, row);
  }
  for (let i = 0; i < 46; i++) g.rect(Math.trunc(hs(i, 11) * 64), Math.trunc(hs(i, 13) * 30), 1, 1, hs(i, 3) > 0.6 ? S.starPale : S.starDim);
  g.rect(52, 5, 5, 5, S.moon);
  g.rect(51, 6, 7, 3, S.moon);
  g.rect(54, 5, 3, 3, S.moonCut);
  const gold: readonly (readonly [number, number])[] = [[6, 22], [10, 14], [16, 9], [23, 7], [30, 9], [35, 14], [33, 21], [26, 24]];
  const pink: readonly (readonly [number, number])[] = [[40, 20], [45, 14], [50, 18], [47, 25], [41, 27]];
  for (let k = 0; k < gold.length - 1; k++) g.line(gold[k][0], gold[k][1], gold[k + 1][0], gold[k + 1][1], S.lineGold);
  for (let k = 0; k < pink.length; k++) g.line(pink[k][0], pink[k][1], pink[(k + 1) % pink.length][0], pink[(k + 1) % pink.length][1], S.linePink);
  g.line(gold[6][0], gold[6][1], pink[0][0], pink[0][1], S.lineLink);
  for (const [x, y] of gold) star(g, x, y, S.starGold, S.starGoldCore);
  for (const [x, y] of pink) star(g, x, y, S.starPink, S.starPinkCore);
  for (let x = 0; x < 64; x++) {
    const h = 36 - 3 * Math.sin(x * 0.21) - 2 * Math.sin(x * 0.5 + 1);
    g.rect(x, Math.trunc(h), 1, 44, S.hill);
  }
  g.rect(14, 27, 6, 12, S.tower);
  g.rect(13, 25, 8, 2, S.tower);
  g.rect(15, 21, 4, 4, S.tower);
  g.rect(16, 19, 2, 2, S.tower);
  g.rect(16, 30, 2, 3, S.window);
  g.rect(16, 23, 1, 1, S.window);
  edgeOf(g, SIZE[0], SIZE[1]);
}
