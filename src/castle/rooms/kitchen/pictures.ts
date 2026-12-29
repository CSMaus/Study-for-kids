import { ch, mix, type Rgb } from "../../kit/color";
import { edgeOf } from "../../kit/furnish";
import { hs } from "../../kit/hash";
import type { Raster } from "../../kit/raster";
import { texel } from "../../kit/textures";
import type { MaterialSpec, TextureSpec } from "../../types";
import * as C from "./palette";

/**
 * the drawings of the kitchen: its own textures (the terracotta floor tiles, the cream wall tiles with a pattern, the plaster, the woods, the wicker, the
 * curtain, the cloth, the rug, the brick, the white relief of the hood), their materials, and the two small pictures that hang on the east wall, the garden
 * under the stars and the kettle. the textures are painted by code from the numbers of the prototype, once, and held for the page; the pictures are painted on
 * a raster, with no canvas.
 */

const woodLow = ch(C.WOOD.low);
const woodHigh = ch(C.WOOD.high);
const topLow = ch(C.TOP.low);
const topHigh = ch(C.TOP.high);
const topSeam = ch(C.TOP.seam);

const tile = (id: string, variant: 0 | 1): TextureSpec => {
  const body = ch(variant ? C.TILE.bodyB : C.TILE.bodyA);
  const lit: Rgb = [body[0] + C.TILE.lift[0], body[1] + C.TILE.lift[1], body[2] + C.TILE.lift[2]];
  const joint = ch(C.TILE.joint);
  return {
    id,
    width: 32,
    height: 32,
    strength: 0.7,
    noise: 3,
    texel: (x, y) => {
      const e = Math.min(x, y, 31 - x, 31 - y);
      const n = 0.5 + 0.5 * Math.sin(x * 0.21 + y * 0.17 + variant * 2);
      const c = mix(body, lit, n);
      if (e < 1) return texel(joint, 0.3);
      if (e < 2) return texel([c[0] * C.TILE.rim, c[1] * C.TILE.rim, c[2] * C.TILE.rim], 0.7);
      return texel(c, 1);
    },
  };
};

const wallBody = ch(C.WALL_TILE.body);
const wallJoint = ch(C.WALL_TILE.joint);
const wallRim = ch(C.WALL_TILE.rim);
const wallRing = ch(C.WALL_TILE.ring);
const wallGold = ch(C.WALL_TILE.gold);
const plasterBody = ch(C.PLASTER);
const panelEdge = ch(C.PANEL.edge);
const panelRaisedLow = ch(C.PANEL.raisedLow);
const panelRaisedHigh = ch(C.PANEL.raisedHigh);
const panelGroove = ch(C.PANEL.groove);
const panelBoss = ch(C.PANEL.boss);
const weaveLight = ch(C.WEAVE.light);
const weaveDark = ch(C.WEAVE.dark);
const curtainLow = ch(C.CURTAIN.low);
const curtainHigh = ch(C.CURTAIN.high);
const curtainTrimLow = ch(C.CURTAIN.trimLow);
const curtainTrimHigh = ch(C.CURTAIN.trimHigh);
const clothBody = ch(C.CLOTH.body);
const clothRed = ch(C.CLOTH.red);
const clothGold = ch(C.CLOTH.gold);
const rugField = ch(C.RUG.field);
const rugField2 = ch(C.RUG.field2);
const rugCream = ch(C.RUG.cream);
const rugDark = ch(C.RUG.dark);
const rugRim = ch(C.RUG.rim);
const brickBase = ch(C.BRICK.base);
const brickMortar = ch(C.BRICK.mortar);
const brickHigh = ch(C.BRICK.high);
const hoodBody = ch(C.HOOD.body);
const hoodEdge = ch(C.HOOD.edge);
const hoodLip = ch(C.HOOD.lip);
const hoodStep = ch(C.HOOD.step);
const hoodStepHigh = ch(C.HOOD.stepHigh);

export const TEXTURES: Record<"tileA" | "tileB" | "wallTile" | "wallMotif" | "plaster" | "wood" | "top" | "panel" | "weave" | "curtain" | "cloth" | "rug" | "brick" | "hood", TextureSpec> = {
  tileA: tile("kitchen.tileA", 0),
  tileB: tile("kitchen.tileB", 1),
  wallTile: {
    id: "kitchen.wallTile",
    width: 32,
    height: 32,
    strength: 0.7,
    noise: 2,
    texel: (x, y) => {
      const e = Math.min(x, y, 31 - x, 31 - y);
      if (e < 1) return texel(wallJoint, 0.3);
      if (e < 2) return texel(wallRim, 0.75);
      return texel(wallBody, 1);
    },
  },
  /** the wall tile with a pattern in its middle: a ring of terracotta, a diamond of gold, a terracotta heart, and a line of gold four from the edge */
  wallMotif: {
    id: "kitchen.wallMotif",
    width: 32,
    height: 32,
    strength: 0.5,
    noise: 2,
    texel: (x, y) => {
      const e = Math.min(x, y, 31 - x, 31 - y);
      const d = Math.abs(x - 15.5) + Math.abs(y - 15.5);
      if (e < 1) return texel(wallJoint, 0.3);
      if (e < 2) return texel(wallRim, 0.75);
      let col = wallBody;
      if (d < 9 && d > 6.6) col = wallRing;
      if (d < 4.4) col = wallGold;
      if (d < 1.6) col = wallRing;
      if (e === 4) col = wallGold;
      return texel(col, 1);
    },
  },
  plaster: { id: "kitchen.plaster", width: 32, height: 32, strength: 0, noise: 5, flat: true, texel: () => texel(plasterBody, 1) },
  wood: {
    id: "kitchen.wood",
    width: 32,
    height: 32,
    strength: 0.3,
    noise: 2,
    texel: (x, y) => {
      const g = 0.5 + 0.5 * Math.sin(y * 0.5 + Math.sin(x * 0.07) * 0.8);
      return texel(mix(woodLow, woodHigh, g), 0.9 + 0.1 * g);
    },
  },
  top: {
    id: "kitchen.top",
    width: 32,
    height: 32,
    strength: 0.3,
    noise: 2,
    texel: (x, y) => {
      const g = 0.5 + 0.5 * Math.sin(y * 0.45 + Math.sin(x * 0.09) * 0.9);
      const seam = y % 16 === 15;
      return texel(seam ? topSeam : mix(topLow, topHigh, g), seam ? 0.7 : 1);
    },
  },
  /** a panel of a cupboard: a dark rim, a raised frame, a groove, a sunk field, and a boss in the middle */
  panel: {
    id: "kitchen.panel",
    width: 32,
    height: 32,
    strength: 1,
    noise: 2,
    texel: (x, y) => {
      const e = Math.min(x, y, 31 - x, 31 - y);
      const g = 0.5 + 0.5 * Math.sin(y * 0.5 + Math.sin(x * 0.07) * 0.8);
      let col = mix(woodLow, woodHigh, g);
      let h = 0.8;
      if (e < 1) {
        col = panelEdge;
        h = 0.4;
      } else if (e >= 4 && e < 6) {
        col = mix(panelRaisedLow, panelRaisedHigh, g);
        h = 1;
      } else if (e >= 6 && e < 7) {
        col = panelGroove;
        h = 0.3;
      } else if (e >= 7) h = 0.65;
      if (Math.abs(x - 15.5) < 1.6 && Math.abs(y - 15.5) < 1.6) {
        col = panelBoss;
        h = 1;
      }
      return texel(col, h);
    },
  },
  weave: {
    id: "kitchen.weave",
    width: 32,
    height: 32,
    strength: 1.2,
    noise: 3,
    texel: (x, y) => {
      const odd = ((x >> 2) & 1) ^ ((y >> 2) & 1);
      return texel(odd ? weaveLight : weaveDark, odd ? 1 : 0.6);
    },
  },
  curtain: {
    id: "kitchen.curtain",
    width: 32,
    height: 32,
    strength: 3,
    noise: 4,
    texel: (x, y) => {
      const f = 0.5 + 0.5 * Math.sin((x / 32) * Math.PI * 6);
      return texel(y > 26 ? mix(curtainTrimLow, curtainTrimHigh, f) : mix(curtainLow, curtainHigh, f), f);
    },
  },
  /** the cloth of the big table: a red edge, a gold line, a red line, and a row of diamonds that repeats every 32 */
  cloth: {
    id: "kitchen.cloth",
    width: 64,
    height: 64,
    strength: 1,
    noise: 3,
    texel: (x, y) => {
      const e = Math.min(y, 63 - y);
      let col = clothBody;
      let h = 0.6;
      if (e < 3) {
        col = clothRed;
        h = 1;
      } else if (e < 5) {
        col = clothGold;
        h = 0.8;
      } else if (e >= 8 && e < 10) {
        col = clothRed;
        h = 0.9;
      }
      const d = Math.abs((x % 32) - 15.5) + Math.abs(y - 31.5);
      if (d < 7 && d > 5) {
        col = clothGold;
        h = 0.9;
      }
      if (d < 2.4) {
        col = clothRed;
        h = 1;
      }
      return texel(col, h);
    },
  },
  /** the rug: a dark edge, a cream band with a pattern of terracotta along it, a dark line, and a field of diamonds */
  rug: {
    id: "kitchen.rug",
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
      let col: Rgb = rugField;
      let h = 0.45;
      if (e < 2) col = rugDark;
      else if (e < 8) {
        col = rugCream;
        h = 1;
        if (Math.abs((tt % 8) - 4) + Math.abs(e - 4.9) < 2.5) {
          col = rugDark;
          h = 0.4;
        }
        if (e < 2.6 || e >= 7.4) {
          col = rugRim;
          h = 0.7;
        }
      } else if (e < 10) col = rugDark;
      else {
        const d = Math.abs((x % 16) - 8) + Math.abs((y % 16) - 8);
        if (d < 5) {
          col = rugField2;
          h = 0.7;
        }
        if (d < 5 && d > 3.9) {
          col = rugCream;
          h = 1;
        }
        if (d < 1.5) {
          col = rugDark;
          h = 0.9;
        }
      }
      return texel(col, h);
    },
  },
  brick: {
    id: "kitchen.brick",
    width: 16,
    height: 16,
    strength: 1.2,
    noise: 8,
    texel: (x, y) => {
      const row = Math.floor(y / 5);
      const off = row % 2 ? 4 : 0;
      const seam = y % 5 === 4 || (x + off) % 8 === 7;
      return texel(seam ? brickMortar : y % 5 === 0 ? brickHigh : brickBase, seam ? 0 : 1);
    },
  },
  /** the hood: white plaster with a raised lip and a stepped relief, so it does not melt into the wall in the evening */
  hood: {
    id: "kitchen.hood",
    width: 32,
    height: 32,
    strength: 1.1,
    noise: 2,
    texel: (x, y) => {
      const e = Math.min(x, y, 31 - x, 31 - y);
      if (e < 1) return texel(hoodEdge, 0.35);
      if (e < 3) return texel(hoodLip, 1);
      if (e < 5) return texel(hoodStep, 0.45);
      if (e < 6) return texel(hoodStepHigh, 0.85);
      return texel(hoodBody, 0.7);
    },
  },
};

const phong = (id: string, o: Omit<MaterialSpec, "id" | "kind">): MaterialSpec => ({ id: `kitchen.${id}`, kind: "phong", ...o });
const glow = (id: string, colors: { body: number; shine: number }, strength: number): MaterialSpec => ({ id: `kitchen.${id}`, kind: "glow", color: colors.body, shine: colors.shine, strength, shininess: 90 });

/** the materials of the kitchen, named as the prototype named them */
export const MAT = {
  tileA: phong("tileA", { texture: TEXTURES.tileA, shininess: 30, specular: C.TILE_SPECULAR }),
  tileB: phong("tileB", { texture: TEXTURES.tileB, shininess: 30, specular: C.TILE_SPECULAR }),
  wallTile: phong("wallTile", { texture: TEXTURES.wallTile, shininess: 60, specular: C.WALL_TILE_SPECULAR }),
  wallMotif: phong("wallMotif", { texture: TEXTURES.wallMotif, shininess: 60, specular: C.WALL_TILE_SPECULAR }),
  plaster: phong("plaster", { texture: TEXTURES.plaster, shininess: 3, specular: C.PLASTER_SPECULAR }),
  wood: phong("wood", { texture: TEXTURES.wood, shininess: 40, specular: C.WOOD_SPECULAR }),
  top: phong("top", { texture: TEXTURES.top, shininess: 50, specular: C.TOP_SPECULAR }),
  panel: phong("panel", { texture: TEXTURES.panel, shininess: 40, specular: C.WOOD_SPECULAR }),
  weave: phong("weave", { texture: TEXTURES.weave, shininess: 10 }),
  curtain: phong("curtain", { texture: TEXTURES.curtain, shininess: 10 }),
  cloth: phong("cloth", { texture: TEXTURES.cloth, shininess: 5 }),
  brick: phong("brick", { texture: TEXTURES.brick, shininess: 6 }),
  hood: phong("hood", { texture: TEXTURES.hood, shininess: 26, specular: C.HOOD_SPECULAR }),
  copper: phong("copper", { color: C.COPPER, shininess: 130, specular: C.COPPER_SPECULAR }),
  cream: phong("cream", { color: C.CREAM, shininess: 30, specular: C.CREAM_SPECULAR }),
  terra: phong("terra", { color: C.TERRA, shininess: 10 }),
  carrot: phong("carrot", { color: C.CARROT, shininess: 10 }),
  fish: phong("fish", { color: C.FISH, shininess: 40 }),
  fishSide: phong("fishSide", { color: C.FISH_SIDE, shininess: 40 }),
  fishFin: phong("fishFin", { color: C.FISH_FIN, shininess: 20 }),
  bread: phong("bread", { color: C.BREAD, shininess: 6 }),
  apple: phong("apple", { color: C.APPLE, shininess: 40, specular: C.APPLE_SPECULAR }),
  honey: glow("honey", C.HONEY, 0.7),
  jam: glow("jam", C.JAM, 0.6),
  ruby: glow("ruby", C.RUBY, 0.45),
  blueberry: glow("blueberry", C.BLUEBERRY, 0.45),
  sky: glow("sky", C.SKY, 0.4),
} as const;

/** a pixel of three channels that are cut to whole numbers, as the prototype wrote them to its canvas */
const put = (g: Raster, x: number, y: number, a: Rgb): void => g.mixed(x, y, Math.trunc(a[0]), Math.trunc(a[1]), Math.trunc(a[2]));

/** a four-pointed star: a cross of one colour with a point of another at its heart */
const star = (g: Raster, x: number, y: number, colour: number, heart: number): void => {
  g.rect(x - 1, y, 3, 1, colour);
  g.rect(x, y - 1, 1, 3, colour);
  g.rect(x, y, 1, 1, heart);
};

export const PICTURE_SIZE: readonly [number, number] = [64, 44];
const SIDE = 64;
const HIGH = 44;
const GROUND_FROM = 27;
const GROUND_SPAN = 16;
const SKY_DEEP = 26;

/** the garden under the stars: a night sky with a moon, hills, a house with three lit windows, a field of carrots with flowers that shine like stars, three white rabbits, fireflies */
export function paintGarden(g: Raster): void {
  const G = C.GARDEN;
  const top = ch(G.skyTop);
  const low = ch(G.skyLow);
  const glow = ch(G.skyGlow);
  const groundTop = ch(G.groundTop);
  const groundLow = ch(G.groundLow);
  for (let y = 0; y < HIGH; y++) {
    for (let x = 0; x < SIDE; x++) {
      const t = Math.min(1, y / SKY_DEEP);
      const d = Math.hypot(x - 12, y - 9);
      const l = Math.pow(Math.max(0, 1 - d / 20), 2) * 0.5;
      put(g, x, y, y >= GROUND_FROM ? mix(groundTop, groundLow, (y - GROUND_FROM) / GROUND_SPAN) : mix(mix(top, low, t * t), glow, l));
    }
  }
  const stars = 30;
  for (let i = 0; i < stars; i++) g.rect(Math.trunc(hs(i, 11) * SIDE), Math.trunc(hs(i, 13) * 22), 1, 1, hs(i, 3) > 0.6 ? G.starPale : G.starDim);
  for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= 16) g.rect(12 + x, 9 + y, 1, 1, G.moon);
  for (let x = 0; x < SIDE; x++) g.rect(x, Math.trunc(27 - 2 * Math.sin(x * 0.14 + 1) - 1.2 * Math.sin(x * 0.37)), 1, 4, G.hill);
  g.rect(44, 15, 12, 12, G.house);
  for (let k = 0; k < 7; k++) g.rect(43 + k, 14 - k, 14 - 2 * k, 1, G.house);
  g.rect(47, 20, 2, 3, G.houseWindow);
  g.rect(52, 20, 2, 3, G.houseWindow);
  g.rect(49, 24, 2, 3, G.houseWindowLow);
  g.rect(2, 36, 60, 5, G.soil);
  for (let x = 3; x < 62; x += 2) g.rect(x, 37 + (x % 4 ? 0 : 2), 1, 1, G.soilSpeck);
  [6, 14, 22, 30, 38, 46, 54].forEach((x, i) => {
    g.rect(x, 32, 1, 4, G.stem);
    g.rect(x - 1, 33, 1, 2, G.stem);
    g.rect(x + 1, 33, 1, 2, G.stem);
    g.rect(x - 1, 36, 3, 1, G.carrot);
    star(g, x, 31, i % 3 === 1 ? G.bloomPink : G.bloomGold, G.bloomCore);
  });
  for (const x of [16, 30, 50]) {
    g.rect(x - 3, 28, 7, 4, G.rabbit);
    g.rect(x + 2, 25, 4, 4, G.rabbit);
    g.rect(x + 2, 21, 1, 4, G.rabbit);
    g.rect(x + 4, 21, 1, 4, G.rabbit);
    g.rect(x + 2, 22, 1, 2, G.rabbitEar);
    g.rect(x + 4, 22, 1, 2, G.rabbitEar);
    g.rect(x + 4, 26, 1, 1, G.rabbitEye);
    g.rect(x + 5, 27, 1, 1, G.rabbitNose);
    g.rect(x - 4, 29, 2, 2, G.rabbitTail);
  }
  for (const [x, y] of [[4, 24], [24, 22], [38, 25], [58, 23], [60, 30], [10, 29]]) {
    g.rect(x, y, 1, 1, G.fly);
    g.rect(x - 1, y, 3, 1, G.flyGlow, 0.45);
    g.rect(x, y - 1, 1, 3, G.flyGlow, 0.45);
  }
  edgeOf(g, PICTURE_SIZE[0], PICTURE_SIZE[1]);
}

/** the kettle: a warm evening sky, a shelf, a copper kettle with a gold knob, from whose spout the steam rises and curls into stars */
export function paintKettle(g: Raster): void {
  const K = C.KETTLE;
  const top = ch(K.skyTop);
  const low = ch(K.skyLow);
  const glow = ch(K.skyGlow);
  for (let y = 0; y < HIGH; y++) {
    for (let x = 0; x < SIDE; x++) {
      const d = Math.hypot(x - 22, (y - 34) * 1.2);
      const l = Math.pow(Math.max(0, 1 - d / 26), 2) * 0.8;
      put(g, x, y, mix(mix(top, low, y / (HIGH - 1)), glow, l));
    }
  }
  g.rect(0, 39, SIDE, 5, K.shelf);
  g.rect(0, 38, SIDE, 1, K.shelfEdge);
  g.rect(13, 27, 16, 11, K.body);
  g.rect(15, 25, 12, 2, K.body);
  g.rect(15, 28, 2, 8, K.light);
  g.rect(27, 28, 2, 10, K.shade);
  g.rect(17, 23, 8, 2, K.body);
  g.rect(20, 21, 2, 2, K.knob);
  g.rect(29, 29, 3, 2, K.body);
  g.rect(31, 27, 3, 2, K.body);
  g.rect(33, 25, 2, 2, K.body);
  g.rect(9, 28, 2, 1, K.shade);
  g.rect(8, 29, 2, 6, K.shade);
  g.rect(9, 35, 4, 1, K.shade);
  let n = 0;
  for (let t = 0; t < 26; t++) {
    const an = t * 0.42;
    const r = 2 + t * 0.72;
    const x = Math.round(40 + Math.cos(an) * r * 0.9);
    const y = Math.round(19 - t * 0.35 + Math.sin(an) * r * 0.45);
    if (x < 2 || x > 61 || y < 2 || y > 36) continue;
    n++;
    if (t % 2 === 0) star(g, x, y, n % 3 === 0 ? K.starPink : K.starGold, K.starCore);
    else g.rect(x, y, 1, 1, K.steam);
  }
  for (const [x, y] of [[36, 22], [35, 24]]) g.rect(x, y, 1, 1, K.spark);
  edgeOf(g, PICTURE_SIZE[0], PICTURE_SIZE[1]);
}
