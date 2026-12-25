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
/** the small dark tufts in the grass of the ground (23.12.2026): a shade deeper than the lawn, so the field has a grain and no single mark that repeats block by block */
export const GRASS_TUFT = 0x6cb553;
export const GRASS_TUFT_LIGHT = 0x98da74;
/** the blades of grass that stand on the lawn (src/world/grass.ts), painted in points: the foot, the body, the light side and the tip */
export const BLADE_FOOT = 0x4f9c42;
export const BLADE_BODY = 0x6cba52;
export const BLADE_LIGHT = 0x92d46c;
export const BLADE_TIP = 0xc2ec92;
/** each clump of blades is tinted between these two: a cooler green and a warmer, sunnier one */
export const BLADE_TINT_COOL = 0xe4fff0;
export const BLADE_TINT_WARM = 0xfff6c6;
/**
 * the bushes of the world (src/world/bush.ts, 23.12.2026): clusters of leaves in three shades, the deep ones low and inside, the light ones on top, so a bush has depth and is no block
 * of sponge. the picture of the leaves is grey and takes the shade of each cluster; the flowers and berries on a bush
 */
export const BUSH_GREEN = [0x2f7436, 0x4b9a48, 0x7fc663] as const;
export const BUSH_PINK = [0xc4628c, 0xea92b4, 0xffcadc] as const;
export const BUSH_LEAF_SHEET = { base: 0xd4d4d4, light: 0xffffff, dark: 0xa6a6a6 } as const;
export const BERRY = 0xd9434f;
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

/** the paving of the village's square (22.12.2026): big slabs of warm sandstone in two shades laid as a chequer, with joints of a darker stone, so the square is another ground than the roads */
export const SQUARE_TILE = 0xe6cfa2;
export const SQUARE_TILE_DARK = 0xc9ad7e;
export const SQUARE_TILE_LIGHT = 0xf4e4c0;
export const SQUARE_TILE_JOINT = 0x7a6448;

/**
 * a block the red dragon's fire scorched (.local/sandbox/spec-table-dragon.md 2.3, the house's field): a coal black with cracks darker still, grey ash on its edges and a few embers still
 * glowing in the cracks, so it reads as burnt and not as another stone
 */
export const CHARRED = 0x2e2724;
export const CHARRED_CRACK = 0x120e10;
export const CHARRED_ASH = 0x7a706a;
export const CHARRED_EMBER = 0xf07a2a;

/**
 * the water of the world outside (the river, the moat, the fountains): whole blocks of blue, painted in points sixteen to a block, from the deep of a wave to its glint, and how much of what
 * is under it is seen through each (src/world/water.ts paints it; src/castle/outer/palette.ts gives the same colours to the castle)
 */
export const WATER_SHADES = [0x2f62c4, 0x3f76e4, 0x5c93ee, 0x9cc6ff] as const;
export const WATER_THROUGH = [0.7, 0.72, 0.76, 0.86] as const;

/**
 * the paints of the pictures on the walls of the houses of the village (src/world/paintings.ts): a letter of a picture's rows is one of these. a chalkboard and its chalks, a canvas, and
 * the bright colours of the drawings, in the colours of the village (the roofs, the flowers, the sky)
 */
export const PAINT = {
  /** the green of a school board, its chalk, and the cream of a canvas */
  A: 0x2f5d46,
  a: 0x3d7357,
  W: 0xf6f3ea,
  S: 0xf4ead2,
  /** ink and grey */
  K: 0x2b2233,
  L: 0x9aa0aa,
  /** red, pink, deep pink, orange, yellow */
  R: 0xe2504a,
  P: 0xff9cc2,
  M: 0xe05a92,
  O: 0xf29a3a,
  Y: 0xffd95a,
  /** greens */
  G: 0x6cc04a,
  g: 0x2f7a3a,
  /** blues and violet */
  B: 0x4a86e0,
  b: 0x9cc6ff,
  C: 0xbfe4ff,
  N: 0x3b4a9a,
  V: 0x9a6ad6,
  /** browns: wood, a light wood, sand */
  T: 0x8a5a34,
  t: 0xc89a62,
  D: 0xe6d49a,
} as const;
export type PaintKey = keyof typeof PAINT;

/**
 * the passage of cubes (travel/): the light of the place it goes to, which the whirl glows with and its rune is drawn in (jade for the village and the camp, royal blue for the castle, its
 * rooms and the view from above, warm amber for a house, rose for the sandbox; the column of light in the middle is always gold), the deep of the whirl by day and by night, and the spark
 * that is struck when a block lands
 */
export const TRAVEL_WOOD = 0x6fd6b4;
export const TRAVEL_MOON = 0x7f9cff;
export const TRAVEL_GOLD = 0xffc65a;
export const TRAVEL_ROSE = 0xf5a3c7;
export const TRAVEL_DEEP_DAY = 0x3b3a8c;
export const TRAVEL_DEEP_NIGHT = 0x0b0f3a;
export const TRAVEL_SPARK = 0xfff4d6;
export const TRAVEL_SPARK_WARM = 0xffbfe6;
/** the sky of the passage (25.12.2026, real blocks): high and low by day, by night; its big soft clouds lit by the sun and by the moon; the petals of the cherry and the light leaves in its wind */
export const TRAVEL_SKY_DAY_TOP = 0x3f8ff0;
export const TRAVEL_SKY_DAY_LOW = 0xbfe0fb;
export const TRAVEL_SKY_NIGHT_TOP = 0x141c48;
export const TRAVEL_SKY_NIGHT_LOW = 0x3a3f78;
export const TRAVEL_CLOUD_DAY = 0xffffff;
/** the warm light of the soft way (doors and pages, 25.12.2026): high and low by day, and the soft blue it goes to by night */
export const TRAVEL_SOFT_TOP = 0xffe6bf;
export const TRAVEL_SOFT_LOW = 0xfff7e8;
export const TRAVEL_SOFT_NIGHT = 0x7d86c4;
export const TRAVEL_CLOUD_NIGHT = 0x9aa6d8;
export const TRAVEL_PETAL = 0xffb7d0;
export const TRAVEL_PETAL_PALE = 0xfff0f4;
export const TRAVEL_LEAF = 0xc8ec8a;

export type Rgb = readonly [number, number, number];

/** the three channels of a colour number */
export function channels(hex: number): Rgb {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

/** the CSS text of a colour number, for the canvas that draws a number badge */
export function cssOf(hex: number): string {
  return `#${hex.toString(16).padStart(6, "0")}`;
}
