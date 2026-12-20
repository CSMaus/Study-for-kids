import { ch, mix, type Rgb } from "../../kit/color";
import { edgeOf } from "../../kit/furnish";
import { hs } from "../../kit/hash";
import { pack, type Raster } from "../../kit/raster";
import { FRAME_LINE } from "../../palette";
import * as D from "../../dragon/palette";
import * as C from "./palette";

/**
 * the drawings of the vestibule, painted on rasters with no canvas, from the numbers of the prototype: the big picture of the kingdom by night on the
 * gallery wall, the two small pictures over the sealed doors of the niches (the rabbits and the books), the compass star on the floor, the starry dome and the
 * sky seen through the open entrance. the walls use the materials of the throne room, as the prototype's two rooms share them (rooms/throne/pictures.ts).
 */

/** a pixel of three channels that are cut to whole numbers, as the prototype wrote them to its canvas */
const put = (g: Raster, x: number, y: number, a: Rgb): void => g.mixed(x, y, Math.trunc(a[0]), Math.trunc(a[1]), Math.trunc(a[2]));

/** a four-pointed star: a cross of one colour with a point of another at its heart */
const star = (g: Raster, x: number, y: number, colour: number, heart: number): void => {
  g.rect(x - 1, y, 3, 1, colour);
  g.rect(x, y - 1, 1, 3, colour);
  g.rect(x, y, 1, 1, heart);
};

export const KINGDOM_SIZE: readonly [number, number] = [96, 60];
export const NICHE_SIZE: readonly [number, number] = [64, 44];

/** the kingdom by night: windows lit in the castle and in the village, a dragon by the moon */
export function paintKingdom(g: Raster): void {
  const K = C.KINGDOM;
  const top = ch(K.skyTop);
  const low = ch(K.skyLow);
  const glow = ch(K.moonGlow);
  for (let y = 0; y < 60; y++) {
    for (let x = 0; x < 96; x++) {
      const t = Math.min(1, y / 40);
      const d = Math.hypot(x - 75, y - 12);
      const l = Math.pow(Math.max(0, 1 - d / 26), 2) * 0.5;
      put(g, x, y, mix(mix(top, low, t * t), glow, l));
    }
  }
  for (let i = 0; i < 90; i++) g.rect(Math.trunc(hs(i, 11) * 96), Math.trunc(hs(i, 13) * 30), 1, 1, hs(i, 3) > 0.6 ? K.starPale : K.starDim);
  const stars: readonly (readonly [number, number])[] = [[8, 6], [20, 12], [31, 4], [52, 7], [62, 15], [88, 6], [90, 22], [12, 22]];
  stars.forEach(([x, y], i) => star(g, x, y, i % 3 === 2 ? K.starPink : K.starGold, K.starGoldCore));
  // the moon: a disc with a bite out of it
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y <= 36 && (x + 3) * (x + 3) + (y + 2) * (y + 2) > 30) g.rect(75 + x, 12 + y, 1, 1, K.moon);
  for (let x = 0; x < 96; x++) g.rect(x, Math.trunc(35 - 4 * Math.sin(x * 0.09 + 0.5) - 2 * Math.sin(x * 0.23)), 1, 30, K.hillFar);
  for (let x = 0; x < 96; x++) g.rect(x, Math.trunc(42 - 3 * Math.sin(x * 0.07 + 2) - 1.5 * Math.sin(x * 0.3) - 9 * Math.exp(-Math.pow((x - 40) / 13, 2))), 1, 30, K.hillNear);
  // the river with a path of moonlight
  for (let y = 40; y < 60; y++) {
    const middle = 70 + (y - 40) * 0.5 + 3 * Math.sin(y * 0.5);
    const width = 2 + (y - 40) * 0.45;
    g.rect(Math.round(middle - width / 2), y, Math.round(width), 1, K.river);
    if (y % 2) g.rect(Math.round(middle), y, Math.max(1, Math.round(width * 0.3)), 1, K.riverLight);
  }
  // the castle
  g.rect(33, 24, 15, 10, K.dark);
  g.rect(28, 20, 5, 14, K.dark);
  g.rect(48, 22, 5, 12, K.dark);
  g.rect(38, 13, 5, 11, K.dark);
  const roofs: readonly (readonly [number, number, number])[] = [[28, 5, 19], [48, 5, 21], [38, 5, 12]];
  for (const [x, w, y] of roofs) for (let k = 0; k < 4; k++) g.rect(Math.trunc(x + k * 0.5 + 0.5), y - k, w - k, 1, K.roof);
  g.rect(40, 6, 1, 4, K.roof);
  g.rect(41, 6, 3, 2, K.flag);
  for (let x = 33; x < 48; x += 2) g.rect(x, 23, 1, 1, K.dark);
  const lit: readonly (readonly [number, number])[] = [[30, 23], [30, 28], [50, 25], [50, 30], [40, 16], [40, 20], [35, 27], [38, 27], [44, 27], [36, 31], [45, 31], [41, 29]];
  for (const [x, y] of lit) g.rect(x, y, 1, 2, K.window);
  g.rect(40, 31, 2, 3, K.fire);
  // the village and the forest
  const houses: readonly (readonly [number, number])[] = [[6, 47], [12, 49], [18, 46], [24, 50], [84, 50], [90, 47]];
  houses.forEach(([x, y], i) => {
    g.rect(x, y, 4, 3, K.dark);
    g.rect(x + 1, y - 1, 2, 1, K.dark);
    g.rect(x + 1, y + 1, 1, 1, i % 2 ? K.houseLight : K.window);
  });
  for (let i = 0; i < 26; i++) {
    const x = Math.trunc(hs(i, 71) * 96);
    const y = 52 + Math.trunc(hs(i, 73) * 6);
    g.rect(x, y, 3, 8, K.forest);
    g.rect(x + 1, y - 2, 1, 2, K.forest);
  }
  const lamps: readonly (readonly [number, number])[] = [[4, 42], [15, 40], [26, 43], [58, 46], [66, 43], [82, 42], [92, 40]];
  for (const [x, y] of lamps) {
    g.rect(x, y, 1, 1, K.lamp);
    g.rect(x - 1, y, 3, 1, K.lampGlow, 0.4);
    g.rect(x, y - 1, 1, 3, K.lampGlow, 0.4);
  }
  // a dragon far off, by the moon
  g.rect(58, 10, 5, 1, K.dark);
  g.rect(56, 9, 3, 1, K.dark);
  g.rect(62, 9, 3, 1, K.dark);
  g.rect(60, 11, 2, 1, K.dark);
  g.rect(63, 10, 2, 1, K.dark);
  g.rect(64, 10, 1, 1, K.dragonEye);
  g.frame(0, 0, KINGDOM_SIZE[0], KINGDOM_SIZE[1], FRAME_LINE);
}

export const EMBLEM_SIZE: readonly [number, number] = [32, 32];

/**
 * the emblem of the dragon, in the dragon's own colours (dragon/palette.ts) on the night of the kingdom: its head from the side, looking east to the door of its nest, two horns, an amber
 * eye, a sandy jaw with teeth and a breath of fire; the one who touches it on the gallery is taken to the nest
 */
export function paintEmblem(g: Raster): void {
  const K = C.KINGDOM;
  const [side, back, belly] = [D.SIDE[0], D.BACK[0], D.BELLY[0]];
  const amber = D.GLOW_PARTS[0][0];
  const ember = D.GLOW_PARTS[1][0];
  const top = ch(K.skyTop);
  const low = ch(K.skyLow);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) put(g, x, y, mix(top, low, Math.pow(y / 31, 2) * 0.7));
  const stars: readonly (readonly [number, number])[] = [[22, 5], [27, 9], [17, 3], [28, 26], [4, 12]];
  stars.forEach(([x, y], i) => g.rect(x, y, 1, 1, i % 2 ? K.starPale : K.starGold));
  // the neck, with the sandy belly along its front and the spikes of the crest along its back
  g.rect(6, 18, 9, 12, side);
  g.rect(12, 21, 3, 9, belly);
  for (const y of [23, 26]) g.rect(12, y, 3, 1, D.BELLY_LINE);
  for (const [x, y] of [[5, 17], [4, 21], [4, 25]] as const) g.rect(x, y, 2, 2, D.SPIKE_TIP);
  // the skull and the snout, darker along the top
  g.rect(8, 9, 12, 10, side);
  g.rect(20, 12, 7, 6, side);
  g.rect(27, 13, 1, 4, side);
  g.rect(8, 9, 12, 2, back);
  g.rect(20, 12, 7, 1, back);
  g.rect(8, 11, 1, 8, back);
  // the lower jaw and the teeth
  g.rect(14, 19, 11, 2, belly);
  for (const x of [21, 23, 25]) g.rect(x, 18, 1, 1, D.TOOTH);
  // the eye and the nostril
  g.rect(15, 12, 3, 3, amber);
  g.rect(17, 12, 1, 3, D.DARK_EYE);
  g.rect(25, 14, 1, 1, D.DARK_EYE);
  // two horns, swept back, with amber tips
  g.rect(8, 6, 2, 3, D.BONE[0]);
  g.rect(6, 4, 2, 3, D.BONE[0]);
  g.rect(5, 3, 1, 1, D.BONE[2]);
  g.rect(12, 6, 2, 3, D.BONE[1]);
  g.rect(11, 5, 1, 1, D.BONE[2]);
  // a breath of fire
  g.rect(27, 18, 2, 2, ember);
  g.rect(29, 17, 1, 2, amber);
  g.rect(29, 20, 1, 1, amber);
  g.frame(0, 0, EMBLEM_SIZE[0], EMBLEM_SIZE[1], FRAME_LINE);
}

/** the rabbits: three sit in a row on a meadow, and a wooden tray lies apart with carrots on it */
export function paintShare(g: Raster): void {
  const S = C.SHARE;
  const top = ch(S.skyTop);
  const low = ch(S.skyLow);
  for (let y = 0; y < 44; y++) {
    const a = mix(top, low, y / 43);
    g.rect(0, y, 64, 1, pack(Math.trunc(a[0]), Math.trunc(a[1]), Math.trunc(a[2])));
  }
  g.rect(0, 24, 64, 20, S.meadow);
  for (let i = 0; i < 34; i++) g.rect(Math.trunc(hs(i, 5) * 64), 25 + Math.trunc(hs(i, 7) * 18), 2, 1, hs(i, 2) > 0.5 ? S.grassDark : S.grassLight);
  const clouds: readonly (readonly [number, number, number])[] = [[6, 5, 7], [25, 3, 6], [44, 6, 7], [56, 4, 5]];
  for (const [x, y, w] of clouds) {
    g.rect(x, y, w, 2, S.cloud);
    g.rect(x + 1, y - 1, w - 3, 1, S.cloud);
  }
  // the rabbits sit in a row, their paws drawn in, a shadow under each
  for (const x of [12, 31, 50]) {
    g.rect(x - 6, 26, 14, 1, S.shadow);
    g.rect(x - 5, 18, 10, 7, S.rabbit);
    g.rect(x - 6, 20, 12, 5, S.rabbit);
    g.rect(x + 1, 13, 6, 6, S.rabbit);
    g.rect(x + 1, 7, 2, 6, S.rabbit);
    g.rect(x + 4, 7, 2, 6, S.rabbit);
    g.rect(x + 1, 8, 1, 4, S.ear);
    g.rect(x + 4, 8, 1, 4, S.ear);
    g.rect(x + 5, 15, 1, 1, S.eye);
    g.rect(x + 6, 17, 1, 1, S.nose);
    g.rect(x - 7, 21, 2, 2, S.tail);
    g.rect(x - 3, 24, 7, 1, S.paw);
  }
  // a wooden tray apart, with the carrots lying on it on their sides
  g.rect(9, 31, 46, 10, S.trayEdge);
  g.rect(10, 32, 44, 8, S.trayMiddle);
  g.rect(11, 33, 42, 6, S.trayLight);
  g.rect(7, 34, 2, 4, S.trayEdge);
  g.rect(55, 34, 2, 4, S.trayEdge);
  const carrots: readonly (readonly [number, number])[] = [[13, 34], [22, 36], [31, 34], [40, 36], [47, 34]];
  for (const [x, y] of carrots) {
    g.rect(x, y, 2, 1, S.leafDark);
    g.rect(x - 1, y - 1, 2, 1, S.leafLight);
    g.rect(x - 1, y + 1, 2, 1, S.leafLight);
    g.rect(x + 2, y - 1, 3, 3, S.carrot);
    g.rect(x + 5, y, 2, 2, S.carrot);
    g.rect(x + 7, y, 1, 1, S.carrotTip);
    g.rect(x + 3, y - 1, 2, 1, S.carrotLight);
  }
  edgeOf(g, NICHE_SIZE[0], NICHE_SIZE[1]);
}

/** the books: a night library, a window of stars, two shelves of books with some spines lit, a table with an open book and a candle, a constellation over it */
export function paintBooks(g: Raster): void {
  const B = C.BOOKS;
  const top = ch(B.skyTop);
  const low = ch(B.skyLow);
  const glow = ch(B.glow);
  for (let y = 0; y < 44; y++) {
    for (let x = 0; x < 64; x++) {
      const d = Math.hypot(x - 32, (y - 31) * 1.3);
      const l = Math.pow(Math.max(0, 1 - d / 22), 2) * 0.7;
      put(g, x, y, mix(mix(top, low, y / 43), glow, l));
    }
  }
  // the window
  g.rect(25, 7, 14, 21, B.windowFrame);
  g.rect(26, 5, 12, 2, B.windowFrame);
  g.rect(28, 3, 8, 2, B.windowFrame);
  g.rect(26, 8, 12, 19, B.windowSky);
  g.rect(27, 6, 10, 2, B.windowSky);
  g.rect(29, 4, 6, 2, B.windowSky);
  for (let i = 0; i < 14; i++) g.rect(26 + Math.trunc(hs(i, 41) * 12), 6 + Math.trunc(hs(i, 43) * 18), 1, 1, i % 3 ? B.starPale : B.white);
  g.rect(33, 9, 3, 3, B.moon);
  g.rect(34, 9, 2, 2, B.windowSky);
  g.rect(31, 4, 1, 23, B.windowFrame);
  g.rect(26, 16, 12, 1, B.windowFrame);
  // the shelves of books
  const shelves: readonly (readonly [number, number])[] = [[2, 22], [42, 62]];
  for (const [from, to] of shelves) {
    [5, 13, 21].forEach((y0, r) => {
      g.rect(from - 1, y0 + 6, to - from + 2, 1, B.shelf);
      for (let x = from; x < to; x += 2) {
        const k = Math.trunc(hs(x, y0) * 8);
        const h = 4 + Math.trunc(hs(x, y0 + 7) * 3);
        if (hs(x, r + 90) > 0.9) continue;
        g.rect(x, y0 + 6 - h, 2, h, B.spines[k]);
        g.rect(x, y0 + 6 - h, 1, h, B.spineLight, 0.35);
        if (hs(x, r + 50) > 0.6) g.rect(x, y0 + 8 - h, 2, 1, B.gilt);
      }
    });
    g.rect(from - 1, 3, 1, 26, B.shelf);
    g.rect(to, 3, 1, 26, B.shelf);
  }
  // the table, the open book, the candle
  g.rect(12, 34, 40, 1, B.tableTop);
  g.rect(12, 35, 40, 3, B.tableEdge);
  g.rect(15, 38, 3, 6, B.leg);
  g.rect(46, 38, 3, 6, B.leg);
  g.rect(25, 31, 7, 3, B.page);
  g.rect(33, 31, 7, 3, B.page);
  g.rect(32, 30, 1, 4, B.spine);
  g.rect(26, 32, 5, 1, B.pageShade);
  g.rect(34, 32, 5, 1, B.pageShade);
  g.rect(46, 29, 2, 5, B.candle);
  g.rect(46, 27, 2, 2, B.flame);
  g.rect(46, 28, 1, 1, B.white);
  g.rect(45, 26, 4, 4, B.flameGlow, 0.4);
  const gold: readonly (readonly [number, number])[] = [[32, 26], [27, 21], [37, 19], [30, 14], [35, 11], [23, 12]];
  const pink: readonly (readonly [number, number])[] = [[40, 24], [24, 25], [41, 13]];
  for (const [x, y] of gold) star(g, x, y, B.starGold, B.starGoldCore);
  for (const [x, y] of pink) star(g, x, y, B.starPink, B.starPinkCore);
  edgeOf(g, NICHE_SIZE[0], NICHE_SIZE[1]);
}

/** the compass star on the floor: a ring of gold and blue teeth, four short rays between and four long rays at the exits, a pink heart; the rest is clear */
export const STAR_SIZE = 96;
const MIDDLE = 47.5;
/** one ray: how far along it a point lies, and which side of it; 1 or 2 for the two sides, 0 when it is off the ray */
function ray(dx: number, dy: number, ux: number, uy: number, length: number, width: number): 0 | 1 | 2 {
  const along = dx * ux + dy * uy;
  const aside = dx * uy - dy * ux;
  if (along < 0 || along > length) return 0;
  return Math.abs(aside) < (1 - along / length) * width ? (aside > 0 ? 1 : 2) : 0;
}

export function paintStar(g: Raster): void {
  const S = C.STAR;
  const slant = Math.SQRT1_2;
  const shorts: readonly (readonly [number, number])[] = [[slant, slant], [-slant, slant], [slant, -slant], [-slant, -slant]];
  const longs: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let y = 0; y < STAR_SIZE; y++) {
    for (let x = 0; x < STAR_SIZE; x++) {
      const dx = x - MIDDLE;
      const dy = y - MIDDLE;
      const r = Math.hypot(dx, dy);
      let colour: number | null = null;
      if (r > 43 && r < 46) colour = S.gold;
      else if (r > 40.5 && r < 41.5) colour = S.gold;
      else if (r <= 40.5 && r > 37.5 && Math.trunc((Math.atan2(dy, dx) / Math.PI) * 16 + 32) % 2) colour = S.teeth;
      for (const [ux, uy] of shorts) {
        const k = ray(dx, dy, ux, uy, 27, 6);
        if (k) colour = k === 1 ? S.shortLight : S.shortDark;
      }
      for (const [ux, uy] of longs) {
        const k = ray(dx, dy, ux, uy, 40, 7.5);
        if (k) colour = k === 1 ? S.longLight : S.longDark;
      }
      if (r < 5.5) colour = S.heart;
      if (r < 2.5) colour = S.core;
      if (r >= 5.5 && r < 7) colour = S.gold;
      if (colour !== null) g.rect(x, y, 1, 1, colour);
    }
  }
}

/** the dome: a night sky that is paler toward the foot, many small stars, some big gold and pink ones, a gold band round its foot with a tick of light on it */
export const DOME_SIZE: readonly [number, number] = [256, 96];

export function paintDome(g: Raster): void {
  const D = C.DOME;
  const top = ch(D.top);
  const low = ch(D.low);
  for (let y = 0; y < 96; y++) {
    const a = mix(top, low, y / 95);
    g.rect(0, y, 256, 1, pack(Math.trunc(a[0]), Math.trunc(a[1]), Math.trunc(a[2])));
  }
  for (let i = 0; i < 150; i++) g.rect(Math.trunc(hs(i, 11) * 256), Math.trunc(hs(i, 13) * 80), 1, 1, hs(i, 3) > 0.6 ? D.starPale : D.starDim);
  for (let i = 0; i < 34; i++) {
    const x = 4 + Math.trunc(hs(i, 61) * 248);
    const y = 4 + Math.trunc(hs(i, 67) * 70);
    if (i % 4 === 0) star(g, x, y, D.pink, D.pinkCore);
    else star(g, x, y, D.gold, D.goldCore);
  }
  g.rect(0, 88, 256, 3, D.band);
  for (let x = 0; x < 256; x += 8) g.rect(x + 2, 92, 4, 2, D.tick);
}

/* ---------- the sky in the open entrance: the kit's own stub sky, as the windows have it ---------- */

export const SKY_SIZE: readonly [number, number] = [256, 128];

/** the sky of the prototype as a picture of 256 by 128: a gradient, stars and a moon by night, clouds, three bands of hills, a few trees */
export function paintSky(r: Raster, night: boolean): void {
  const S = C.SKY;
  const [width, height] = SKY_SIZE;
  const top = ch(night ? S.nightTop : S.dayTop);
  const low = ch(night ? S.nightLow : S.dayLow);
  for (let y = 0; y < height; y++) {
    const a = mix(top, low, Math.min(1, y / 86));
    r.rect(0, y, width, 1, pack(Math.floor(a[0]), Math.floor(a[1]), Math.floor(a[2])));
  }
  if (night) {
    for (let i = 0; i < 320; i++) {
      const x = Math.floor(hs(i, 3) * width);
      const y = Math.floor(hs(i, 9) * 78);
      const b = hs(i, 5);
      const col = b > 0.85 ? S.starWhite : b > 0.5 ? S.starPale : S.starDim;
      r.dot(x, y, col);
      if (b > 0.95) {
        r.rect(x - 1, y, 3, 1, col);
        r.rect(x, y - 1, 1, 3, col);
      }
    }
    r.rect(180, 14, 8, 8, S.moon);
    r.rect(179, 16, 10, 4, S.moon);
    r.rect(182, 13, 4, 10, S.moon);
    r.rect(183, 14, 5, 5, S.moonCut);
  }
  for (let i = 0; i < 16; i++) {
    const cx = Math.floor(hs(i, 21) * width);
    const cy = 10 + Math.floor(hs(i, 22) * 56);
    const w = 12 + Math.floor(hs(i, 23) * 20);
    const col = night ? S.cloudNight : S.cloudDay;
    const alpha = night ? 0.5 : 0.9;
    for (const o of [0, -width]) {
      r.rect(cx + o, cy, w, 3, col, alpha);
      r.rect(cx + o + 2, cy - 2, w - 6, 2, col, alpha);
      r.rect(cx + o + 4, cy + 3, w - 7, 1, col, alpha);
    }
  }
  for (let x = 0; x < width; x++) {
    const a1 = (x / width) * Math.PI * 2;
    const m = 78 - 9 * Math.abs(Math.sin(a1 * 3 + 0.7)) - 6 * Math.abs(Math.sin(a1 * 7 + 2));
    const h = 90 - 5 * Math.sin(a1 * 2 + 1) - 3 * Math.sin(a1 * 5);
    r.rect(x, Math.trunc(m), 1, height, night ? S.farNight : S.farDay);
    r.rect(x, Math.trunc(h), 1, height, night ? S.hillNight : S.hillDay);
    r.rect(x, 100 + Math.trunc(2 * Math.sin(a1 * 4)), 1, height, night ? S.meadowNight : S.meadowDay);
  }
  for (let i = 0; i < 26; i++) {
    const tx = Math.floor(hs(i, 41) * width);
    const ty = 92 + Math.floor(hs(i, 42) * 10);
    r.rect(tx, ty - 4, 4, 5, night ? S.treeNight : hs(i, 43) > 0.7 ? S.treePink : S.treeDay);
    r.rect(tx + 1, ty - 6, 2, 2, night ? S.treeNight : hs(i, 43) > 0.7 ? S.treePink : S.treeDay);
    r.rect(tx + 1, ty + 1, 2, 2, night ? S.trunkNight : S.trunkDay);
  }
}
