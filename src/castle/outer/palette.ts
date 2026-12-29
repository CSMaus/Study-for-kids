/**
 * the colours of the castle seen from outside, as whole numbers (0xRRGGBB, or c(r, g, b) where the prototype wrote three channels).
 * the prototype is docs/story-pack-k2-cas/prototypes/castle-outer.html; every number here is one of its own. no file of the castle writes a colour anywhere else.
 */

import { c } from "../palette";

/* ---------- the stones: the colour of a block, the colour of its seam, the colour of the lit edge ---------- */
export const WALL = { base: c(240, 232, 218), seam: c(196, 182, 164), high: c(255, 252, 246) } as const;
export const BASE = { base: c(176, 172, 176), seam: c(110, 106, 116), high: c(214, 212, 218) } as const;
export const TRIM = { base: c(252, 250, 246), line: c(210, 200, 186) } as const;
export const PAVE = { base: c(222, 212, 196), line: c(160, 146, 126) } as const;
/** the dark edge each block of the prototype's textures has round it */
export const EDGE = c(40, 30, 50);

/* ---------- the roofs of tile: the colour, the seams between the tiles, the lit tiles ---------- */
export const ROOF_BLUE = c(62, 110, 160);
export const ROOF_TEAL = c(44, 138, 140);
export const TILE_SEAM = c(10, 20, 50);
export const TILE_HIGH = c(255, 255, 255);

/* ---------- wood ---------- */
export const WOOD = { base: c(150, 100, 58), line: c(80, 48, 22), knob: 0xffd95a } as const;
export const PLANK = { base: c(196, 150, 96), line: c(110, 74, 38) } as const;
export const LOG = { base: c(112, 80, 52), line: c(56, 36, 20) } as const;

/* ---------- leaves and hedges ---------- */
export const LEAF = { base: c(70, 150, 70), high: c(126, 204, 110) } as const;
export const LEAF_PINK = { base: c(246, 176, 202), high: c(255, 226, 236) } as const;
export const HEDGE = { base: c(58, 132, 66), high: c(120, 196, 104) } as const;

/* ---------- the glass of the windows and of the greenhouse ---------- */
export const GLASS = { base: c(255, 236, 170), line: c(110, 84, 50), shine: 0xffc24a } as const;
export const PANE = { base: c(206, 238, 246), line: c(255, 255, 255), shine: 0xa8ffd8 } as const;

/* ---------- the new look (src/look/masonry.ts): the scales of the roofs of the round towers, and their panes by day; the page of prototypes has these colours ---------- */
export const SCALES = { blue: 0x5f9fe8, teal: 0x3fbfae, navy: 0x5a6fc4 } as const;
export const PANE_BLUE = 0xa9dcf5;

/* ---------- plain colours (the prototype's flat materials) ---------- */
export const BUTTER = 0xf6e6b8;
export const TERRACOTTA = 0xc8643c;
export const PURPLE = 0x7a5aa8;
export const STRAW = 0xe6c46a;
export const GOLD = 0xf3c64a;
export const RED = 0xd9435a;
export const PINK = 0xff9cc2;
export const WHITE = 0xffffff;
export const DARK = 0x3a3344;
export const STEM = 0x4f9a3f;
export const NAVY = 0x3b4a9a;
export const LAWN = 0x86cf68;
/** the lawn of the court as it is painted (the owner, 26.12.2026: no smooth green): mown grass with darker tufts, lighter blades, a little clover and a daisy here and there */
export const LAWN_SHEET = { base: c(98, 168, 82), tuft: c(66, 132, 62), blade: c(146, 208, 106), clover: c(52, 118, 70), daisy: c(250, 246, 226) } as const;
export const WATER = 0x4aa6e0;
/**
 * the water of the world outside (the river, the moat, the fountain): whole blocks of blue, painted in points sixteen to a block, from the deep of a wave to its glint, and how much of what
 * is under it is seen through each; and the bed and the banks of the channel it lies in: sand with its specks, and the earth of the banks, which is the same sand made darker
 */
export { WATER_SHADES, WATER_THROUGH } from "@/world/palette";
export const WATER_BED = { base: 0xd8c48e, speck: 0xb39a62, stone: 0x8f8a80 } as const;
export const WATER_BANK = 0xa9825c;

/* ---------- the little lamps: the colour of the body and the colour it shines with (gold, pink, blue) ---------- */
export const GLOW = { body: 0xffe9a0, shine: 0xffb347 } as const;
export const GLOW_PINK = { body: 0xffb6d2, shine: 0xff6fa8 } as const;
export const GLOW_BLUE = { body: 0xb6ecff, shine: 0x4fc4ff } as const;

/* ---------- the night lights of the prototype ---------- */
export const TORCH = 0xffb347;
export const GREENHOUSE_LIGHT = 0xfff0c0;

/* ---------- the blades of grass: the lowest colour of a blade and how much each channel may rise, as the prototype's setRGB(.42 + k * .14, .74 + k * .14, .34 + k * .1) ---------- */
export const BLADE = { low: [0.42, 0.74, 0.34], rise: [0.14, 0.14, 0.1] } as const;
