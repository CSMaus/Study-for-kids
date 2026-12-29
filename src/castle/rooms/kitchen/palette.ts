import { c } from "../../palette";

/**
 * the colours of the kitchen, from the prototype: a terracotta floor, cream wall tiles with a row of a pattern, oiled plaster, warm wood, copper lines,
 * a white plastered hood with a thin copper edge, jars that shine (honey, jam, and the others)
 */

/* ---------- the textures: colours in three channels, as the prototype wrote them ---------- */

/** the two floor tiles: the body of each, what is added to it by the slow wave over the tile, the line of the joint, and the shade of the rim */
export const TILE = {
  bodyA: c(206, 128, 92),
  bodyB: c(196, 116, 82),
  lift: [10, 8, 6],
  joint: c(150, 110, 92),
  rim: 0.9,
} as const;

/** the cream wall tile, and the one with the pattern in its middle (a diamond ring, a diamond of gold, a heart, and a gold line near the edge) */
export const WALL_TILE = {
  body: c(250, 242, 226),
  joint: c(196, 184, 166),
  rim: c(236, 226, 208),
  ring: c(196, 96, 70),
  gold: c(226, 160, 84),
} as const;

/** the oiled plaster of the upper wall */
export const PLASTER = c(248, 232, 196);

/** the wood of the frames and of the chairs, the top of the tables (with a darker seam), and the panels of the cupboards */
export const WOOD = { low: c(150, 100, 62), high: c(166, 112, 70) } as const;
export const TOP = { low: c(196, 150, 100), high: c(212, 166, 112), seam: c(170, 126, 84) } as const;
export const PANEL = { edge: c(120, 78, 48), raisedLow: c(168, 116, 74), raisedHigh: c(182, 128, 82), groove: c(118, 76, 46), boss: c(200, 122, 72) } as const;

/** the wicker of the seats, the benches and the basket: two shades in a check */
export const WEAVE = { light: c(222, 190, 128), dark: c(200, 164, 104) } as const;

/** the curtain: a terracotta stripe, and a band of gold at its foot */
export const CURTAIN = { low: c(206, 112, 74), high: c(244, 164, 112), trimLow: c(190, 140, 40), trimHigh: c(250, 214, 96) } as const;

/** the cloth that lies along the big table */
export const CLOTH = { body: c(250, 242, 226), red: c(196, 96, 70), gold: c(226, 160, 84) } as const;

/** the rug under the big table */
export const RUG = {
  field: c(226, 160, 96),
  field2: c(238, 188, 128),
  cream: c(250, 236, 206),
  dark: c(170, 74, 54),
  rim: c(206, 120, 80),
} as const;

/** the brick of the stove: the brick, the mortar, the light on the top of each course */
export const BRICK = { base: c(186, 104, 76), mortar: c(128, 70, 52), high: c(206, 126, 96) } as const;

/** the white plaster of the hood, with a raised relief: the body, the thin dark line at the very edge, the lit lip, the shaded step, the lit step */
export const HOOD = { body: c(255, 250, 240), edge: c(226, 216, 198), lip: c(255, 252, 246), step: c(236, 228, 212), stepHigh: c(250, 244, 232) } as const;

/* ---------- the materials ---------- */

export const TILE_SPECULAR = 0x2a2018;
export const WALL_TILE_SPECULAR = 0x444038;
export const PLASTER_SPECULAR = 0x111111;
export const WOOD_SPECULAR = 0x443322;
export const TOP_SPECULAR = 0x554433;
export const HOOD_SPECULAR = 0x3a3630;

export const COPPER = 0xd08450;
export const COPPER_SPECULAR = 0xffd0a8;
export const CREAM = 0xfff3e6;
export const CREAM_SPECULAR = 0x333333;
export const TERRA = 0xb4603c;
export const CARROT = 0xf08a2c;
/** the small fish for the cats: the back, the belly, the tail */
export const FISH = 0x5fa8e0;
export const FISH_SIDE = 0xa9d8f5;
export const FISH_FIN = 0x3a74c0;
export const BREAD = 0xd89a54;
export const APPLE = 0xc2283a;
export const APPLE_SPECULAR = 0x554444;

/** the jars that shine: the colour of the glass and the colour it shines with */
export const HONEY = { body: 0xffd070, shine: 0xffb030 } as const;
export const JAM = { body: 0xff8fb8, shine: 0xff5a90 } as const;
export const RUBY = { body: 0xd03a50, shine: 0xa01428 } as const;
export const BLUEBERRY = { body: 0x8a6ad8, shine: 0x5030b0 } as const;
export const SKY = { body: 0x8fd0f0, shine: 0x3a90d0 } as const;

/* ---------- the fog in the doorway, the lights ---------- */

/** the tint of the fog in the open doorway: the light of the vestibule beyond */
export const FOG_TINT = c(246, 230, 204);

/** the four lights of the room: the fire, the middle of the room, the sink, and the chandelier of the set */
export const LAMP_FIRE = 0xff9a3c;
export const LAMP_ROOM = 0xffe2c8;
export const LAMP_CHANDELIER = 0xffd9a0;

/* ---------- the two small pictures on the east wall: the garden under the stars, and the kettle ---------- */

export const GARDEN = {
  skyTop: c(16, 20, 62),
  skyLow: c(92, 78, 140),
  skyGlow: c(236, 232, 255),
  groundTop: c(26, 56, 50),
  groundLow: c(40, 78, 58),
  starPale: 0xe6e8ff,
  starDim: 0x9aa2e0,
  moon: 0xfff8dc,
  hill: 0x262a66,
  house: 0x12143a,
  houseWindow: 0xffd860,
  houseWindowLow: 0xffb040,
  soil: 0x3a2a30,
  soilSpeck: 0x4a363a,
  stem: 0x63b36a,
  carrot: 0xff9a3c,
  bloomPink: 0xff9cc2,
  bloomGold: 0xffe08a,
  bloomCore: 0xfffbe0,
  rabbit: 0xf6f2ff,
  rabbitEar: 0xffb6d2,
  rabbitEye: 0x2a2233,
  rabbitNose: 0xff8fb8,
  rabbitTail: 0xffffff,
  fly: 0xfff0a0,
  flyGlow: 0xffe078,
} as const;

export const KETTLE = {
  skyTop: c(28, 16, 52),
  skyLow: c(104, 50, 60),
  skyGlow: c(255, 196, 120),
  shelf: 0x5a3826,
  shelfEdge: 0x7a5236,
  body: 0xd88a50,
  light: 0xf0b080,
  shade: 0xa85e34,
  knob: 0xffd860,
  starGold: 0xffe08a,
  starPink: 0xff9cc2,
  starCore: 0xfffbe0,
  steam: 0xfff2c8,
  spark: 0xf6e8d8,
} as const;
