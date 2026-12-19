import { c } from "../../palette";

/**
 * the colours of the star tower, from the prototype: a walnut board at the foot of the wall, a deep blue painted sky above it, brass and gold, a glowing sun
 * and stars. whole numbers only; the textures and the pictures are painted from these in pictures.ts and build-parts.ts.
 */

/* ---------- the walls: the painted blue, the walnut board with its cap, the planks of the floor, the smooth wood ---------- */
export const NAVY = { low: c(14, 18, 56), high: c(18, 24, 66) } as const;
export const NAVY_SPECULAR = 0x161a2a;
export const BOARD = { low: c(132, 88, 58), high: c(150, 102, 66), groove: c(100, 64, 42), capLow: c(146, 100, 64), capHigh: c(160, 110, 72), capLine: c(98, 62, 40) } as const;
export const BOARD_SPECULAR = 0x2a2018;
export const PLANK = { low: c(112, 76, 54), high: c(126, 88, 62), seam: c(84, 56, 40) } as const;
export const PLANK_SPECULAR = 0x1c1712;
export const SMOOTH = { low: c(120, 76, 48), high: c(134, 88, 56) } as const;
export const SMOOTH_SPECULAR = 0x554433;

/** the lattice of the scroll rack: dark wood, the lattice, the pale pegs with a darker heart */
export const RACK = { dark: c(52, 32, 24), lattice: c(134, 88, 56), peg: c(240, 226, 196), heart: c(196, 170, 120) } as const;
export const RACK_SPECULAR = 0x222018;

/** the rug of the set: a blue field with a gold border and small gold diamonds */
export const RUG = { field: c(34, 50, 110), edge: c(20, 30, 74), gold: c(226, 182, 84), diamond: c(240, 206, 120), bead: c(150, 168, 230) } as const;

/* ---------- the plain materials: brass, dark brass, cream, blue, the sun, a lantern star, a rock ---------- */
export const BRASS = 0xd8aa50;
export const BRASS_SPECULAR = 0xffe0a0;
export const BRASS_DARK = 0x8a6a2a;
export const BRASS_DARK_SPECULAR = 0xaa8a50;
export const CREAM = 0xfff3e6;
export const NAVY_PLAIN = 0x2a3c84;
export const SUN_BODY = 0xffe08a;
export const SUN_SHINE = 0xffb020;
export const STAR_BODY = 0xfff0b0;
export const STAR_SHINE = 0xffc040;
export const ROCK = 0x3a3440;
export const ROCK_SPECULAR = 0x555566;

/** the five planets: the colour, and the specular they share */
export const PLANET_COLOURS: readonly number[] = [0xd8c8a8, 0xf0b060, 0x5a9ae0, 0xd8583c, 0xe6c08a];
export const PLANET_SPECULAR = 0x666666;

/* ---------- the painted sky of the wall: a gradient from a deep dark to blue, a nebula, stars, five galaxies, three constellations ---------- */
export const MURAL = {
  top: c(7, 7, 30),
  bottom: c(30, 44, 98),
  tints: [c(120, 72, 176), c(226, 112, 170), c(78, 126, 214)],
  starBright: 0xe6ecff,
  starMid: 0x8f9fdc,
  starDim: 0x5a68b0,
  dustPale: 0xfff4d6,
  dustPink: 0xffc8e0,
  dustBlue: 0xbcd2ff,
  dustAlpha: 0.55,
  haze: 0xdce2ff,
  hazeAlpha: 0.55,
  heart: 0xfff4d6,
  heartAlpha: 0.5,
  core: 0xfffbe6,
  rayPink: 0xffb0d8,
  rayGold: 0xfff0b0,
  rayWhite: 0xffffff,
  rayGlow: 0xfff0be,
  rayGlowAlpha: 0.5,
  line: 0xe8be60,
  lineAlpha: 0.45,
  point: 0xffe08a,
  specular: 0x0a0a10,
} as const;
/** the five galaxies: where each is in the painting, its size, how flat it is seen, its turn, the colour of its heart and of its arms */
export const GALAXIES: readonly { x: number; y: number; size: number; flat: number; turn: number; heart: number; arms: number }[] = [
  { x: 100, y: 34, size: 13, flat: 0.5, turn: 0.3, heart: 0xffe6b0, arms: 0xffb0d8 },
  { x: 392, y: 92, size: 10, flat: 0.6, turn: -0.5, heart: 0xe6f0ff, arms: 0x8fb8ff },
  { x: 640, y: 30, size: 15, flat: 0.45, turn: 0.9, heart: 0xffe6b0, arms: 0xc8a0ff },
  { x: 770, y: 96, size: 9, flat: 0.7, turn: 0.2, heart: 0xffd8ec, arms: 0xff9cc2 },
  { x: 920, y: 48, size: 12, flat: 0.5, turn: -0.2, heart: 0xe6f0ff, arms: 0x9fd0ff },
];
/** the three constellations: where each begins, and the points of each */
export const CONSTELLATIONS: readonly { x: number; points: readonly (readonly [number, number])[] }[] = [
  { x: 220, points: [[0, 22], [14, 10], [30, 16], [44, 6], [60, 14], [50, 28], [30, 16]] },
  { x: 520, points: [[0, 60], [12, 74], [28, 70], [40, 84], [58, 80]] },
  { x: 850, points: [[0, 14], [16, 22], [30, 12], [46, 20], [40, 34], [16, 22]] },
];

/* ---------- the dome: a gradient, stars, nine constellations, a gold band at its foot ---------- */
export const DOME = { top: c(10, 12, 48), bottom: c(36, 50, 120), starBright: 0xdfe6ff, starDim: 0x98a4e0, line: 0xe2b654, lineAlpha: 0.6, gold: 0xffe08a, pink: 0xff9cc2, band: 0xe8b840 } as const;

/* ---------- the map of the stars on the floor: a blue disc with gold rings and spokes, small stars, eight gold points ---------- */
export const STAR_MAP = { disc: 0x1e2c6c, gold: 0xe2b654, star: 0xf0d890, pink: 0xff9cc2, specular: 0x444444, white: 0xffffff } as const;

/* ---------- the star globe: a blue ball with stars and gold lines ---------- */
export const GLOBE = { sea: 0x1a2460, star: 0xf0d890, pink: 0xff9cc2, line: 0xe2b654, lineAlpha: 0.7, specular: 0x555566, white: 0xffffff } as const;

/* ---------- the model of the phases of the moon: a dark blue ball and a pale light part ---------- */
export const MOON = { dark: 0x2a2a64, light: 0xfff4d6, white: 0xffffff } as const;

/* ---------- the two small pictures over the scroll rack ---------- */
export const ORBITS = {
  top: c(10, 14, 50),
  bottom: c(30, 36, 92),
  glow: c(255, 214, 120),
  starPale: 0xdfe6ff,
  starDim: 0x8f9ad8,
  orbit: 0xe8be60,
  orbitAlpha: 0.55,
  planets: [0xe8d0a8, 0xffc070, 0x7fb6ee, 0xff7a5a, 0xf0c890],
  white: 0xffffff,
  ring: 0xe8b840,
  moon: 0xf4f0d8,
  sun: 0xffd860,
  sunHeart: 0xfff8dc,
  starPink: 0xff9cc2,
  starPinkCore: 0xffe6f0,
  starGold: 0xffe08a,
  starGoldCore: 0xfffbe0,
} as const;
export const PHASES = {
  top: c(14, 14, 56),
  bottom: c(66, 56, 128),
  starPale: 0xe6e8ff,
  starDim: 0x9aa2e0,
  light: 0xfff6d8,
  dark: 0x34347a,
  hill: 0x141a48,
  house: 0x0c1034,
  window: 0xffd860,
} as const;

/* ---------- the doorway: the tint of its fog; the lights of the room ---------- */
export const FOG_TINT = c(244, 230, 206);
export const LAMP_SUN = 0xffc860;
export const LAMP_MOON = 0xdfe6ff;
export const LAMP_SET = 0xffe0a0;
