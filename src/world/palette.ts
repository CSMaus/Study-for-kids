/**
 * the colours of the world, as whole numbers (0xRRGGBB). the world is a picture of blocks, not a page of the app,
 * so its colours are its own and are all here; no file of the world writes a colour anywhere else.
 */

export const SKY_DAY = 0xa8dcff;
export const SKY_NIGHT = 0x101c58;
export const HAZE_DAY = 0xd6ecff;
/** the day sky from the top of the dome to the horizon, and the ground side of it */
export const SKY_TOP = 0x62b4ff;
export const SKY_MIDDLE = 0x9fd4ff;
export const SKY_LOW = 0xd6ecff;
export const SKY_BELOW = 0xffeef4;
export const SUN_BODY = 0xfff3b0;
export const MOON_BODY = 0xe8ecf8;
export const MOON_SPOT = 0xc4cadc;
/** the small blocks of the world's wild flowers, and the blocks of leaves of a flowering bush's flowers */
export const WILD_STEM = 0x4f9a3f;
/** the fur of the reward cat: a warm white, a little off the white of the other animals, so it reads as another animal */
export const REWARD_FUR = 0xfffaf3;
export const REWARD_BLUSH = 0xff8fb8;
/** the other coats of the reward cat: black (with eyes that are seen on it) and ginger; the cat with patches is white with ginger */
export const REWARD_FUR_BLACK = 0x2e2c38;
export const REWARD_FUR_GINGER = 0xe98f3a;
export const REWARD_EYE_BRIGHT = 0xf6d65a;
/** the coats and the scarf of the small animals of the houses of the village (shapes.ts, `petParts`) */
export const PET_GREY = 0xa9adb9;
export const PET_CREAM = 0xf3dcb4;
export const PET_SCARF = 0x6fb7e8;
export const SUN = 0xffffff;
export const LAMP_LIGHT = 0xffb347;

export const GRASS = 0x7ec662;
export const GRASS_LIGHT = 0xb0ea86;
/** the top of a block of grass: a little deeper than the ground, so a block stands out of the lawn */
export const GRASS_CAP = 0x6fbd52;
/** the flat lawn of a plot that waits for a theme, and the board and post of a plot's sign */
export const LAWN = 0x93d672;
export const SIGN_BOARD = 0xf0e2c4;
export const EARTH = 0x966a48;
export const EARTH_DARK = 0x604028;
export const EARTH_LIGHT = 0xc49c74;
export const STONE = 0xb4b6be;
export const STONE_SEAM = 0x686a76;
export const STONE_LIGHT = 0xe2e4ea;
export const PLANKS = 0xcca066;
export const PLANKS_SEAM = 0x6e4a26;
export const PLANKS_LIGHT = 0xe8c48c;
export const LOG = 0x705034;
export const LOG_DARK = 0x382414;
export const LOG_LIGHT = 0xa07a54;
export const LEAVES = 0x469646;
export const LEAVES_LIGHT = 0x7ecc6e;
export const LEAVES_DARK = 0x286832;
export const ROOF_PINK = 0xe26e84;
export const ROOF_BLUE = 0x7aa0e2;
export const ROOF_SEAM = 0x3c1830;
export const ROOF_LIGHT = 0xffffff;
export const DOOR = 0x845834;
export const DOOR_DARK = 0x462a14;
export const GOLD = 0xffd95a;
export const GLASS = 0xfff4ba;
export const GLASS_GLOW = 0xffc94a;
export const SLAB = 0xf0e2c4;
export const SLAB_FRAME = 0x78542c;
export const LID = 0xff9cc2;
export const LID_KNOB = 0xf06aa0;
export const CHEST = 0x966234;
export const CHEST_DARK = 0x503016;
export const BORDER = 0x1e1422;

export const WHITE = 0xffffff;
export const PINK = 0xff9cc2;
export const PINK_DEEP = 0xf06aa0;
export const INK = 0x2b2233;
export const STEM = 0x4f9a3f;
export const YELLOW = 0xffd95a;
export const LAMP_GLOW = 0xffe9a0;

export const MOUNTAIN_ROCK = [0x8d93a0, 0x7d8391] as const;
export const MOUNTAIN_HILL = [0x6aa860, 0x5d9a58] as const;
export const MOUNTAIN_SNOW = 0xf4f8ff;

export const CLOUD = 0xffffff;
export const STAR = 0xffffff;
/** the glow round a block just set, and the frame of a cell the page points at: good (free), warn (taken or not allowed), soft (neutral) */
export const GLOW = 0xfff3b0;
export const HIGHLIGHT_GOOD = 0xb8f2a0;
export const HIGHLIGHT_WARN = 0xff9cc2;
export const HIGHLIGHT_SOFT = 0xffffff;
export const NUMBER_FACE = 0xfff8f1;
export const NUMBER_INK = 0x2b2233;

export const PLASTER = 0xf4e8cf;
export const PLASTER_SHADE = 0xdccdae;
export const PLASTER_DARK = 0x8a7656;
export const BRICK = 0xb85a3c;
export const BRICK_DARK = 0x7c3522;
export const BRICK_MORTAR = 0xe2d9c8;
export const DOOR_LEAF = 0x8c5c36;
export const DOOR_LEAF_DARK = 0x442814;
export const DOOR_LEAF_LIGHT = 0xb27a48;
export const PATH_TILE = 0xd2cec2;
export const PATH_TILE_LIGHT = 0xeae6da;
export const PATH_TILE_JOINT = 0x5e5a50;
export const PORCH = 0xaaa39a;
export const PORCH_LIGHT = 0xc8c2b6;
export const PORCH_DARK = 0x56504a;
export const FLOWER_BOX = 0xb27c46;
export const FLOWER_BOX_LIGHT = 0xd8a064;
export const FLOWER_BOX_DARK = 0x58381a;
export const FLOWER_SOIL = 0x4c8a3a;
export const FLOWER_LEAF = 0x6cb454;
export const BLOSSOM = 0xf6b0ca;
export const BLOSSOM_LIGHT = 0xffe2ec;
export const BLOSSOM_DARK = 0xd67096;
/** the sand of a sandbox: its grains, the darker ones and the light ones */
export const SAND = 0xe6d49a;
export const SAND_DARK = 0xb89a5c;
export const SAND_LIGHT = 0xf6ecc4;

export type Rgb = readonly [number, number, number];

/** the three channels of a colour number */
export function channels(hex: number): Rgb {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

/** the CSS text of a colour number, for the canvas that draws a number badge */
export function cssOf(hex: number): string {
  return `#${hex.toString(16).padStart(6, "0")}`;
}
