import { c } from "../../palette";

/**
 * the colours of the nest, as the prototype wrote them ("гнездо дракона"): the large slabs of the floor, the bark of the logs of the rim, the straw, the roof of the
 * little tower, the cloth of the banners, the water of the trough, the crates and the barrels; the ground far below and the glow of the village by evening.
 */

export const FLAG = { low: c(146, 142, 158), high: c(166, 162, 176), joint: c(108, 104, 120) };
export const BARK_A = { low: c(64, 44, 36), high: c(88, 62, 46) };
export const BARK_B = { low: c(86, 62, 46), high: c(112, 84, 60) };
/** the knot of a log is this much darker than the bark */
export const KNOT_DARK = 0.7;
export const STRAW = { low: c(186, 150, 84), high: c(226, 196, 120) };
export const CRATE = { low: c(150, 108, 66), high: c(172, 126, 78), frameLow: c(124, 86, 52), frameHigh: c(140, 98, 60), plank: c(112, 78, 48), edge: c(96, 66, 40) };
export const STAVE = { low: c(128, 86, 52), high: c(150, 104, 62), seam: c(92, 60, 36) };

export const SPECULAR_FLAG = 0x333340;
export const SPECULAR_LOG = 0x18120c;
export const SPECULAR_STRAW = 0x221a0c;
export const SPECULAR_CRATE = 0x1a140c;
export const ROOF = 0x9a3d3a;
export const ROOF_SPECULAR = 0x442222;
export const CLOTH = 0xb0222e;
export const CLOTH_SPECULAR = 0x331a1a;
export const WATER = 0x6fb6e0;
export const WATER_SPECULAR = 0xffffff;
export const RING_MARK = 0xffffff;
export const EMBER_BODY = 0xffb060;
export const EMBER_SHINE = 0xff5a12;
/** the fog in the doorway of the little tower */
export const DOOR_FOG = c(244, 230, 206);
/** the soot and the claw marks at the gap in the parapet */
export const SOOT = c(30, 22, 26);
export const MARK = c(20, 14, 18);

export const LIGHT_HALL = 0xffb060;
export const LIGHT_EMBER = 0xff9a40;

export const HEMI_SKY = 0xffffff;
export const HEMI_GROUND = 0x8a7a70;

/** the ground far below by day and by evening */
export const GROUND_DAY = 0x93d484;
export const GROUND_EVE = 0x12283a;
export const ROOF_PINK = 0xe89aa8;
export const ROOF_BROWN = 0x9a6a4a;
export const WALL_CREAM = 0xf0e2c8;
export const WALL_ROSE = 0xe6c8c0;
export const WINDOW_LIT = 0xffd27a;
