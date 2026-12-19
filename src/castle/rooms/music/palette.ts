import { c } from "../../palette";

/** the colours of the music room, from the prototype: bilberry panels, curtains and ribbon in shades of it, red touches, gold */

export const TEAL = c(92, 70, 140);
export const TEAL_V = 0x5f4a8c;

export const BOIS = c(240, 234, 224);
export const BOIS_TINT = 0x9c88c8;
export const BOIS_SPECULAR = 0x1c1a1e;

export const CURTAIN = { low: c(52, 36, 92), high: c(108, 84, 160), trimLow: c(190, 140, 40), trimHigh: c(250, 214, 96) } as const;

/** the parquet: two shades, a darker seam */
export const PARQUET = { low: c(192, 142, 98), high: c(206, 158, 110), seam: c(160, 114, 78) } as const;
export const PARQUET_SPECULAR = 0x1c1712;

/** the sofa's seat, the tufting of its back, the cushion of the armchair */
export const FABRIC = { low: c(222, 208, 234), high: c(238, 228, 244), stitch: c(198, 180, 224), button: c(214, 170, 70) } as const;
export const TUFT = { low: c(196, 178, 222), high: c(232, 222, 242), button: c(214, 170, 70) } as const;
export const PILLOW = 0xa890dc;

export const LACQ = 0x16131c;
export const LACQ_SPECULAR = 0xbbbbcc;
export const CREAM = 0xfff3e6;

/** the rug: a bilberry edge with a gold band, a cream field with a round medallion, a gold star, a red heart */
export const RUG = {
  field: c(240, 230, 208),
  field2: c(250, 244, 230),
  gold: c(214, 170, 70),
  goldDark: c(170, 126, 44),
  goldLight: c(232, 196, 104),
  violet: c(150, 128, 196),
  wine: c(160, 40, 64),
  heart: c(176, 44, 70),
  speck: c(206, 186, 146),
} as const;

/** the tapestry: a bilberry field going lighter, a gold border and lyre, stars, a red hem */
export const TAPESTRY = {
  low: c(46, 28, 94),
  high: c(76, 52, 128),
  rim: c(150, 112, 40),
  gold: c(232, 186, 84),
  red: c(176, 44, 70),
  string: c(255, 244, 214),
  pink: c(255, 170, 200),
  star: c(255, 224, 138),
} as const;

/** the tint of the fog in the open doorway: the light of the gallery beyond */
export const FOG_TINT = c(244, 232, 214);

/** the three lamps of the room: the chandelier's warm one, and the two lamps over the piano and the harp */
export const LAMP_CHANDELIER = 0xffd9a0;
export const LAMP_SIDE = 0xffe2c8;

/** the spiral of Fibonacci over the piano */
export const SPIRAL = {
  skyTop: c(12, 20, 58),
  skyLow: c(28, 62, 96),
  glow: c(120, 200, 210),
  starPale: 0xcfe6ff,
  starDim: 0x7f9ad0,
  square: 0x78a0dc,
  gold: 0xffe08a,
  goldCore: 0xfffbe0,
  pink: 0xff9cc2,
  pinkCore: 0xffe6f0,
} as const;

/** the night melody on the west wall */
export const NOTES = {
  skyTop: c(20, 10, 56),
  skyLow: c(68, 40, 114),
  glow: c(236, 226, 255),
  starPale: 0xe6dcff,
  starDim: 0xa894dc,
  moon: 0xfff8dc,
  staff: 0xe8be60,
  gold: 0xffe08a,
  goldCore: 0xfffbe0,
  pink: 0xff9cc2,
  pinkCore: 0xffe6f0,
  stem: 0xfff2c0,
  white: 0xffffff,
} as const;
