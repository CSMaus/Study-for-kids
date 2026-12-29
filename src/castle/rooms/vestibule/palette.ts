import { c } from "../../palette";

/** the colours of the vestibule, from the prototype: a hall under a starry dome, a compass star on the floor, the pictures of the gallery and of the two niches */

/** the tints of the fog in the open doorways: the light of the throne room, of the bedroom, of the music room */
export const FOG_PORTAL = c(255, 224, 170);
export const FOG_WEST = c(170, 196, 246);
export const FOG_EAST = c(250, 200, 220);

/** the lights of the room: over the middle, over the gallery, one in each niche */
export const LAMP_MIDDLE = 0xffd9a0;
export const LAMP_GALLERY = 0xffe2c8;
export const LAMP_NICHE = 0xffc890;

/** the compass star on the floor: the ring of gold, the blue teeth, the four short and four long rays (each with a light and a dark side), the heart */
export const STAR = {
  gold: c(226, 178, 70),
  teeth: c(58, 88, 164),
  shortLight: c(70, 104, 172),
  shortDark: c(44, 74, 140),
  longLight: c(250, 214, 110),
  longDark: c(206, 158, 60),
  heart: c(255, 156, 194),
  core: c(255, 236, 244),
  specular: 0x555544,
} as const;

/** the dome: a sky that goes from deep blue to a paler one, stars, bigger gold and pink stars, a gold band at its foot */
export const DOME = {
  top: c(16, 18, 64),
  low: c(52, 70, 150),
  starPale: 0xdfe6ff,
  starDim: 0x98a4e0,
  pink: 0xff9cc2,
  pinkCore: 0xffe6f0,
  gold: 0xffe08a,
  goldCore: 0xfffbe0,
  band: 0xe8b840,
  tick: 0xffd860,
  line: 0xc9a55a,
} as const;

/** a coffer of the ceiling: its frame, the side in the shade and the one in the light, its sunken field, the gold line and the rosette in its middle */
export const COFFER = { face: 0xf1e9dc, seam: 0xcfc4b2, shade: 0xb3a792, light: 0xfffaf0, field: 0xdfd4c2, gold: 0xe0b34c, goldLight: 0xffe08a } as const;

/** the sky in the open doorway of the entrance (the same sky as the windows of the kit's stub, for the day and for the night) */
export const SKY = {
  dayTop: c(138, 198, 248),
  dayLow: c(224, 240, 255),
  nightTop: c(8, 12, 40),
  nightLow: c(40, 54, 112),
  starWhite: 0xffffff,
  starPale: 0xcfd8ff,
  starDim: 0x8f9ad8,
  moon: 0xf4f0d8,
  moonCut: 0x10164a,
  cloudDay: 0xffffff,
  cloudNight: c(120, 134, 196),
  farDay: 0x9fb2dc,
  farNight: 0x232a5c,
  hillDay: 0x7fc070,
  hillNight: 0x17304a,
  meadowDay: 0x8fd07c,
  meadowNight: 0x12283a,
  treeDay: 0x3f8a4a,
  treePink: 0xf4a6c6,
  treeNight: 0x0c1c2a,
  trunkDay: 0x7a5236,
  trunkNight: 0x0a141e,
} as const;

/** the big picture on the gallery wall, the kingdom by night: the sky and the moon, two ranges of hills, a river with a path of moonlight, the castle, the village, the forest, a dragon far off */
export const KINGDOM = {
  skyTop: c(12, 14, 54),
  skyLow: c(96, 78, 150),
  moonGlow: c(220, 226, 255),
  starPale: 0xe6e8ff,
  starDim: 0x9aa2e0,
  starGold: 0xffe08a,
  starGoldCore: 0xfffbe0,
  starPink: 0xff9cc2,
  moon: 0xfff8dc,
  hillFar: 0x34387c,
  hillNear: 0x1c2056,
  river: 0x3a58a4,
  riverLight: 0xcfe0ff,
  dark: 0x0e1036,
  roof: 0x24306e,
  flag: 0xff7fb0,
  window: 0xffd860,
  fire: 0xffb040,
  houseLight: 0xffc870,
  forest: 0x0a0d2c,
  lamp: 0xfff0a0,
  lampGlow: 0xffe078,
  dragonEye: 0xff5a4a,
} as const;

/** the picture over the west niche door: three white rabbits in a row on a meadow, and a tray of carrots */
export const SHARE = {
  skyTop: c(196, 228, 250),
  skyLow: c(244, 238, 214),
  meadow: 0x8fd07c,
  grassDark: 0x7cc068,
  grassLight: 0xa6de90,
  cloud: 0xffffff,
  shadow: 0x6fb060,
  rabbit: 0xffffff,
  ear: 0xffb6d2,
  eye: 0x2a2233,
  nose: 0xff8fb8,
  tail: 0xf2e8ee,
  paw: 0xf0e4ea,
  trayEdge: 0x8a5a3c,
  trayMiddle: 0xb9824f,
  trayLight: 0xd3a06c,
  leafDark: 0x4f9a3f,
  leafLight: 0x63b36a,
  carrot: 0xf08a2c,
  carrotTip: 0xe07018,
  carrotLight: 0xffb060,
} as const;

/** the picture over the east niche door: a library at night with a window of stars, shelves of books with lit spines, a table, a candle, a constellation */
export const BOOKS = {
  skyTop: c(34, 22, 44),
  skyLow: c(70, 44, 48),
  glow: c(255, 214, 130),
  windowFrame: 0xc89a48,
  windowSky: 0x171d5c,
  starPale: 0xaab4f0,
  white: 0xffffff,
  moon: 0xf4f0d8,
  shelf: 0x5a3826,
  spines: [0xb03a48, 0x3a58a4, 0x3f8a4a, 0xd8a848, 0x7a4a9a, 0xe8dcc0, 0xc2607e, 0x2c8a94],
  spineLight: 0xffffff,
  gilt: 0xffd860,
  tableTop: 0x7a5236,
  tableEdge: 0x5a3826,
  leg: 0x4a2c1e,
  page: 0xfff6d2,
  spine: 0xe8cf90,
  pageShade: 0xd8b870,
  candle: 0xfffaf0,
  flame: 0xffd860,
  flameGlow: 0xffdc78,
  starGold: 0xffe08a,
  starGoldCore: 0xfffbe0,
  starPink: 0xff9cc2,
  starPinkCore: 0xffe6f0,
} as const;
