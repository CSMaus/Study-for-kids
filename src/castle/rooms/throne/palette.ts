import { c } from "../../palette";

/** the colours of the throne room, from the prototype: pale stone, white wainscot, a thin gold ribbon, a gold frieze, a red carpet, a blue jewel */

/** the wainscot of the lower walls: a white panel with a raised edge */
export const PANEL = c(244, 238, 228);
export const PANEL_SPECULAR = 0x1c1b18;
/** the plaster above the ribbon */
export const PLASTER = c(246, 238, 222);
/** the ribbon over the wainscot: plaster, gold, a lighter gold line, a darker edge and a pale foot, in rows of a texture 16 across */
export const RAIL = { plaster: c(246, 238, 222), gold: c(214, 168, 64), goldHigh: c(244, 206, 96), edge: c(190, 150, 70), foot: c(226, 216, 198) } as const;
export const RAIL_SPECULAR = 0x8a7440;

/** the tint of the fog in an open doorway: the light of the next room */
export const FOG_TINT = c(240, 228, 214);

/** the gold bow of the statue of the rabbit in the new look, and its knot */
export const STATUE_BOW = 0xd6a840;
export const STATUE_KNOT = 0xf4ce60;

/** the lights of the room: the two braziers, the two chandeliers of the set, and the soft one over the throne */
export const LAMP_BRAZIER = 0xff9a3c;
export const LAMP_CHANDELIER = 0xffd9a0;
export const LAMP_THRONE = 0xffe2c8;

/** the jewel in the top of the throne's back: the colours of its eight facets, of its middle, and what it shines with */
export const GEM_FACETS = [0xcfeeff, 0x4fa8ee, 0xf2fbff, 0x2f86d8, 0xbfe6ff, 0x5fb6f4, 0xe6f6ff, 0x3a92e0] as const;
export const GEM_TOP = [0xdff3ff, 0xf6fcff] as const;
export const GEM_SHINE = 0x3aa0ff;
export const GEM_SPECULAR = 0xffffff;
/** the soft halo round the jewel: a colour and an opacity at the middle, at 0.35 of the radius and at the edge */
export const GEM_HALO = [
  { at: 0, color: c(190, 232, 255), alpha: 0.8 },
  { at: 0.35, color: c(110, 190, 255), alpha: 0.28 },
  { at: 1, color: c(80, 160, 255), alpha: 0 },
] as const;
/** the spark over the jewel: white, with a faint blue at its edge */
export const GEM_SPARK = { core: c(255, 255, 255), edge: c(200, 235, 255) } as const;

/** the picture over the west door, the greenhouse at dusk: the sky, the stars and the moon, the hills, the glasshouse that shines, the bed of flowers, the fireflies */
export const DUSK = {
  skyTop: c(26, 24, 78),
  skyLow: c(214, 128, 150),
  skyGlow: c(255, 224, 150),
  starPale: 0xe6e0ff,
  starDim: 0xa79ad8,
  moon: 0xf4f0d8,
  moonCut: 0x2a2668,
  hill: 0x2c2c66,
  groundDark: c(24, 52, 60),
  groundLight: c(150, 170, 96),
  groundTuft: c(60, 110, 90),
  glassMiddle: c(255, 250, 214),
  glassEdge: c(255, 214, 120),
  leafDark: 0x2f6a3a,
  leafLight: 0x3f8a4a,
  bloomPink: 0xff7fb0,
  white: 0xffffff,
  lattice: 0xfffaf0,
  spire: 0xffd860,
  sill: 0x6a6488,
  door: 0xfff2b8,
  pathUpper: 0xf6dc9c,
  pathLower: 0xd8c090,
  stemFlowerPink: 0xff8fb8,
  flowerPinkLight: 0xffe6f0,
  flowerPale: 0xfff2c0,
  fly: 0xfff0a0,
  flyGlow: 0xffe078,
} as const;

/** the picture over the east door, the stars over the tower: the sky, two constellations, the hills, the tower with its two lit windows */
export const STARS = {
  skyTop: c(14, 18, 56),
  skyLow: c(58, 74, 140),
  starPale: 0xcfd8ff,
  starDim: 0x8f9ad8,
  moon: 0xf4f0d8,
  moonCut: 0x1a2260,
  lineGold: 0x8f8f5a,
  linePink: 0x8a6a8a,
  lineLink: 0x5a6494,
  starGold: 0xffe08a,
  starGoldCore: 0xfff6cf,
  starPink: 0xff9cc2,
  starPinkCore: 0xffe6f0,
  hill: 0x141c44,
  tower: 0x0e1434,
  window: 0xffd98a,
} as const;
