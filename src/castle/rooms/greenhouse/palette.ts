import { c } from "../../palette";

/** the colours of the greenhouse, from the prototype: pale slabs, gravel and dark soil, white frames, green leaves, warm light */

/** the slabs of the path: two shades, laid in a chequer, with a pale edge sunk a little */
export const SLAB = { light: c(232, 222, 202), dark: c(222, 210, 188), edge: c(176, 166, 150) } as const;
export const SLAB_SPECULAR = 0x222018;

export const WOOD = { low: c(172, 122, 78), high: c(188, 136, 88), seam: c(130, 90, 58) } as const;
export const WOOD_SPECULAR = 0x33261a;

export const WICKER = { weave: c(226, 196, 138), gap: c(204, 170, 112) } as const;

/** the gravel under the beds: brown, with a pale pebble here and there */
export const GRAVEL = { low: c(84, 56, 40), high: c(98, 66, 46), pebble: c(176, 160, 134) } as const;
export const GRAVEL_SPECULAR = 0x0c0c0a;

export const SOIL = 0x5e3e2c;
export const TERRA = 0xb4603c;
export const CREAM = 0xfff3e6;
export const ROSE = 0xff7fa8;
export const COPPER = 0xd08450;
export const COPPER_SPECULAR = 0xffd0a8;
export const LEAF_PAD = 0x5aa862;
export const LEAF_PAD_DARK = 0x2f7a40;
export const BLOSSOM = 0xffb6d2;

/** water, the veil that falls from the bowls, the glass bell over the flower */
export const WATER = 0x7cc8ee;
export const WATER_SHINE = 0x2a7ab0;
export const FALL = 0xe6f6ff;
export const FALL_SHINE = 0x8fd0ff;
export const BELL = 0xdff4ff;

/** the things that shine by themselves: the flower that is found, the shades of the lanterns */
export const FLOWER_GLOW = 0xffb6d2;
export const FLOWER_SHINE = 0xff7fb0;
export const SHADE = 0xffe6c8;
export const SHADE_SHINE = 0xffb070;

/** the fog in the open doorway, the two lamps of the room */
export const FOG_TINT = c(246, 232, 210);
export const LAMP_ROOM = 0xffe2c8;
export const LAMP_SET = 0xffd9a0;

/** the three greens of the leaves, and what grows among them */
export const LEAF = { mid: c(63, 138, 74), light: c(98, 176, 104), deep: c(44, 104, 56) } as const;
export const BLOOM = { pink: c(255, 156, 194), white: c(255, 246, 236), orange: c(255, 160, 48), orangeLight: c(255, 196, 96), centre: c(255, 224, 130), heart: c(255, 214, 110), stem: c(120, 80, 50) } as const;

/** the picture of the sunflower over the door: a night sky with a glow, stars, and the flower */
export const SUNFLOWER = {
  skyTop: c(14, 22, 64),
  skyLow: c(30, 70, 96),
  glow: c(255, 220, 130),
  starPale: 0xdfe8ff,
  starDim: 0x8fa2e0,
  stem: 0x3f8a4a,
  leaf: 0x63b36a,
  petalA: 0xffd24a,
  petalB: 0xffb62a,
  disc: 0x3a2418,
  seedPink: 0xff9cc2,
  seedGold: 0xffe08a,
  seedPale: 0xfff6c8,
} as const;

/** the picture of the moths over the door: a night meadow, a moon, flowers, four moths with mirrored wings */
export const MOTHS = {
  skyTop: c(20, 16, 62),
  skyLow: c(86, 60, 130),
  glow: c(236, 232, 255),
  grassTop: c(24, 52, 48),
  grassLow: c(36, 72, 56),
  starPale: 0xe6e8ff,
  starDim: 0x9aa2e0,
  moon: 0xfff8dc,
  stem: 0x3f8a4a,
  flowerPink: 0xff8fb8,
  flowerPale: 0xfff2c0,
  flowerHeart: 0xffffff,
  body: 0xfff6d8,
  wingGold: 0xffe08a,
  wingPink: 0xff9cc2,
  wingGoldLight: 0xfffbe0,
  wingPinkLight: 0xffe6f0,
} as const;
