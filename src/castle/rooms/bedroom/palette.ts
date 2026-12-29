import { c } from "../../palette";

/** the colours of the bedroom, from the prototype: deep blue, ivory and soft rose, with gold */

export const BLUE = c(36, 62, 120);
export const BLUE_LIGHT = c(70, 104, 172);

/** the bow of the toy hare on the shelf in the new look, and its knot */
export const HARE_BOW = 0x46689c;
export const HARE_KNOT = 0x7fa4d8;

export const PLANK = { low: c(186, 134, 90), high: c(200, 148, 102), seam: c(146, 100, 66) } as const;
export const PLANK_SPECULAR = 0x1c1712;

export const BOIS = c(240, 234, 224);
export const BOIS_TINT = 0x3a58a4;
export const BOIS_SPECULAR = 0x1a1c22;

export const CURTAIN = { low: c(26, 46, 96), high: c(52, 84, 150), trimLow: c(190, 140, 40), trimHigh: c(250, 214, 96) } as const;

export const RUG = {
  field: c(234, 222, 198),
  field2: c(246, 238, 222),
  gold: c(214, 170, 70),
  goldDark: c(170, 126, 44),
  rose: c(226, 170, 186),
  speck: c(214, 196, 160),
} as const;

export const PLASTER = { joint: c(222, 210, 188), body: c(240, 230, 210) } as const;

export const BLUE_V = 0x2c4a8c;
export const ROSE = 0xeedad6;
export const PINK_S = 0xe6a9ba;
export const BROWN = 0x9a6a42;
export const SHELF = 0xd8b08a;
export const SHELF_SPECULAR = 0x1a1510;
export const RED_T = 0xc21d2b;
export const SHADE = 0xffe6c8;
export const SHADE_SHINE = 0xffb070;
export const YELLOW = 0xf6d15a;
export const SKY_BLUE = 0x7fb6ee;
export const CREAM = 0xfff3e6;

/** the tint of the fog in the open doorway: the light of the gallery beyond */
export const FOG_TINT = c(240, 228, 214);

/** the three lamps of the room: the chandelier's warm white, and the two candle-warm lamps of the set */
export const LAMP_CHANDELIER = 0xffe2c8;
export const LAMP_WARM = 0xffc890;

/** the map of the fractal tree hung on the east wall */
export const MAP = {
  paper: [236, 220, 184],
  rim: [24, 26, 30],
  rimWidth: 3,
  noise: 14,
  trunk: 0x6b4630,
  branch: 0x7a5a34,
  twig: 0x4f8a44,
  bloom: 0xff9cc2,
  bloomLight: 0xffd0e2,
  line: 0xb9945a,
} as const;
