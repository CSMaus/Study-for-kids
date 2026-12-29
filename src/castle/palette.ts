/**
 * the colours of the castle's kit, as whole numbers (0xRRGGBB, or c(r, g, b) when the prototype wrote three channels).
 * the colours of a room lie in its own folder; the colours of the castle seen from outside lie in outer/palette.ts.
 * no file of the castle writes a colour anywhere else (src/castle/rules.test.ts).
 */

const RED_STEP = 65536;
const GREEN_STEP = 256;
/** a colour number from the three channels the prototype wrote */
export const c = (r: number, g: number, b: number): number => r * RED_STEP + g * GREEN_STEP + b;

/* ---------- plain colours of the materials of the kit ---------- */
export const WHITE = 0xffffff;
export const DARK = 0x2a2233;
export const DARK_SPECULAR = 0x8888aa;
export const GOLD_PLAIN = 0xe8b840;
export const GOLD_SPECULAR = 0x8a7440;
export const IVORY_PLAIN = 0xf2ece2;
export const IVORY_SPECULAR = 0x1c1b18;
export const LEAF = 0x3f8a4a;
export const PINK = 0xff9cc2;
/** the foot of a dark leaf, the tip of a fresh one, the middle of a flower (the new look, kit/foliage.ts) */
export const LEAF_DEEP = 0x2c6838;
export const LEAF_LIGHT = 0x62b068;
export const BLOOM_HEART = 0xffe082;
export const PLANK_TINT = 0xffe0c0;
export const RED_DARK = 0x7c1228;
export const GEM = 0x9fd8f0;
export const GEM_RED = 0xff6a6a;
export const GEM_RED_GLOW = 0xff2a2a;
export const RIBBON = 0xb0243e;
export const SPECULAR_WOOD = 0x443322;
export const SPECULAR_CARVED = 0x554433;
export const SPECULAR_FLUTE = 0x33333a;
export const SPECULAR_STONE = 0x555566;
export const SPECULAR_IRON = 0xaaaacc;
export const SPECULAR_MARBLE = 0x44444e;
export const SPECULAR_DIM = 0x111111;
export const SPECULAR_FAINT = 0x222222;

/* ---------- the glow materials: a colour, the colour it shines with, the strength by day ---------- */
export const GLASS_BODY = 0xcfeaff;
export const GLASS_SHINE = 0x8fc8ff;
export const CHEST_GLOW_BODY = 0xffe08a;
export const CHEST_GLOW_SHINE = 0xffc23a;
export const PINK_GLOW_BODY = 0xffb6d2;
export const PINK_GLOW_SHINE = 0xff6fa8;
export const CRYSTAL_BODY = 0xb6ecff;
export const CRYSTAL_SHINE = 0x4fc4ff;

/* ---------- fire and candles shine by themselves ---------- */
export const FIRE_EDGE = 0xf0842c;
export const FIRE_MIDDLE = 0xf7a83e;
export const FIRE_HEART = 0xfcd27a;
export const CANDLE = 0xf9c66a;

/* ---------- the stage: the walls of the viewer, the lights of the day and of the evening ---------- */
export const BACKGROUND_DAY = 0x241c2e;
export const BACKGROUND_EVE = 0x100c1a;
export const AMBIENT_DAY = 0xffffff;
export const AMBIENT_EVE = 0xb8b0e0;
export const SUN = 0xfff2dd;
export const MOON = 0x9fb4ff;

/* ---------- the chest ---------- */
export const CHEST_GOLD = 0xf2c450;
export const CHEST_GOLD_SPECULAR = 0xfff4c8;
export const CHEST_GOLD_SHINE = 0xffc040;
export const CHEST_MARK = 0xffd24a;
export const CHEST_MARK_HARD = 0xff4a52;
export const CHEST_MARK_CORE = 0xfff6cf;
export const CHEST_MARK_CORE_HARD = 0xffd0d0;
export const CHEST_SEAM = 0xffe6a0;
export const CHEST_SEAM_HARD = 0xff9a8a;
export const CHEST_AURA = 0xffcf70;
export const CHEST_AURA_HARD = 0xff6a5a;

/* ---------- the colours of the painted textures of the kit (three channels, as the prototype wrote them) ---------- */
export const TEXTURE = {
  wall: { base: c(240, 232, 218), seam: c(200, 188, 170), high: c(250, 246, 240) },
  base: { base: c(176, 168, 186), seam: c(120, 112, 134), high: c(204, 196, 214) },
  marbleA: { body: c(238, 232, 242), vein: c(206, 198, 220), edge: c(196, 188, 206), corner: c(226, 180, 70) },
  marbleB: { body: c(204, 190, 214), vein: c(236, 226, 240), edge: c(160, 148, 172), corner: c(226, 180, 70) },
  gold: { low: c(214, 168, 64), high: c(240, 200, 96), groove: c(170, 126, 44), spark: c(250, 226, 150), bead: c(176, 132, 48) },
  velvet: { low: c(118, 22, 44), high: c(150, 32, 56) },
  cushion: { low: c(222, 128, 160), high: c(248, 170, 196), button: c(236, 196, 110) },
  wood: { low: c(120, 72, 42), high: c(160, 104, 64) },
  carved: { low: c(128, 80, 50), high: c(152, 100, 64), groove: c(98, 58, 36), raised: c(196, 150, 92), sunk: c(112, 68, 42), boss: c(232, 190, 90) },
  door: { low: c(124, 74, 44), high: c(158, 102, 62), rim: c(96, 56, 32), frame: c(176, 120, 76), groove: c(92, 52, 30), panel: c(190, 134, 86), knob: c(236, 188, 70), cross: c(100, 58, 34) },
  ivory: c(242, 236, 226),
  stone: { body: c(226, 218, 234), seam: c(176, 166, 190) },
  trim: { body: c(252, 250, 246), seam: c(214, 206, 196), gold: c(232, 184, 62) },
  iron: { plate: c(74, 70, 90), seam: c(44, 40, 56), rivet: c(150, 146, 170) },
  ceramic: { body: c(246, 248, 255), blue: c(60, 110, 200), light: c(150, 186, 236) },
  flute: { low: c(196, 188, 206), high: c(250, 246, 252) },
  carpet: { field: c(168, 24, 47), field2: c(196, 44, 70), dark: c(92, 12, 28), gold: c(226, 177, 60), pink: c(244, 140, 168) },
  tapestry: { field: c(34, 56, 110), field2: c(56, 92, 170), dark: c(18, 30, 72), gold: c(226, 177, 60), pink: c(255, 170, 200) },
  banner: {
    low: c(150, 22, 48),
    high: c(206, 44, 72),
    trimLow: c(190, 140, 40),
    trimHigh: c(250, 214, 96),
    line: c(92, 12, 28),
    gold: c(244, 200, 80),
    pink: c(255, 160, 196),
    blue: c(120, 200, 255),
  },
} as const;

/** the three small wall textures of the prototype (16 by 16): the base colour, the noise on it, and what is laid over it as a colour and its opacity */
export const TEXTURE16 = {
  wall: { base: c(240, 232, 218), noise: 4, seam: c(196, 182, 164), seamAlpha: 0.55, high: c(255, 252, 246), highAlpha: 0.7, edge: 0.18 },
  base: { base: c(176, 168, 186), noise: 8, seam: c(110, 100, 124), seamAlpha: 0.7, high: c(214, 206, 224), highAlpha: 0.6, edge: 0.18 },
  trim: { base: c(252, 250, 246), noise: 3, edge: 0.14 },
  shadow: 0x000000,
  light: WHITE,
  lightShare: 0.7,
} as const;
export const TRIM_SPECULAR = 0x222222;

/* ---------- the glass, the halo, the patch of daylight, the soft glow ---------- */
export const GLINT = WHITE;
export const DAY_PATCH = c(255, 244, 214);
export const HALO_CORE = c(255, 214, 140);
export const HALO_MIDDLE = c(255, 170, 80);
export const HALO_EDGE = c(255, 140, 40);
export const SOFT_WHITE = WHITE;

/* ---------- the view out of a window: the sky of the prototype, the stub the outlook of the walk replaces ---------- */
export const SKY_STUB = {
  dayTop: c(138, 198, 248),
  dayLow: c(224, 240, 255),
  nightTop: c(8, 12, 40),
  nightLow: c(40, 54, 112),
  starWhite: WHITE,
  starPale: 0xcfd8ff,
  starDim: 0x8f9ad8,
  moon: 0xf4f0d8,
  moonCut: 0x10164a,
  cloudDay: WHITE,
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

/* ---------- the picture frame and the sealed door ---------- */
export const FRAME_LINE = 0x8a6a2a;
export const CANVAS_EDGE = 0x000000;

/* ---------- the small map ---------- */
/** where the picture from above shows nothing (beyond the walls of a room): the dark glass of the map's window (ui-kit mini-map.css, `--g-glass-2`) */
export const MAP_GLASS = 0x282360;
