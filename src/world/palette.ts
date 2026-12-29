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
/** the coats of the cats and rabbits that are stroked on the walk (pets.ts): the stripes of the tabby, the sand of a rabbit, the dark of a patch, and the heart that rises over one */
export const PET_TABBY = 0xb98a5a;
export const PET_STRIPE = 0x6e4a2c;
export const PET_SANDY = 0xdcb980;
export const PET_PATCH = 0x6b5a52;
export const PET_HEART = 0xff5f9e;
export const PET_RIM = 0xc9c5e6;
/** the carrot a rabbit is fed (its thick end, its thin end, its leaves) */
export const PET_CARROT = 0xff8a2a;
export const PET_CARROT_TIP = 0xe86a1a;
export const PET_CARROT_LEAF = 0x4fb44a;
export const PET_CARROT_LEAF_DARK = 0x2f8a3a;
/** the small fish a cat is fed (its back, its lighter side, its fins and tail), and the wicker and the rim of the baskets the food lies in */
export const PET_FISH = 0x5fa8e0;
export const PET_FISH_SIDE = 0xa9d8f5;
export const PET_FISH_FIN = 0x3a74c0;
export const PET_BASKET = 0xc98f4e;
export const PET_BASKET_DARK = 0x9a6532;
/** the carrot the dragon has roasted, and the small flame it roasts it with (its outside, its heart) */
export const PET_CARROT_ROAST = 0x9a4f1c;
export const PET_FLAME = 0xff9a2e;
export const PET_FLAME_CORE = 0xffe27a;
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
/** the tufts of the new look (src/look): the colours of the painted ground (`grass.top`, src/look/faces.ts), dark at the foot and light at the tip, and their two faint tints */
export const TUFT_DARK = 0x66bf4c;
export const TUFT_BASE = 0x8ed95b;
export const TUFT_LIGHT = 0xb4ec7a;
export const TUFT_TINT_COOL = 0xf0fff2;
export const TUFT_TINT_WARM = 0xfffbe0;
/** each clump of blades of the old look is tinted between these two: a cooler green and a warmer, sunnier one */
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
/** the portal of the passage (26.12.2026, the owner's choice of the sketch «Портал»): the warm dusk the world goes into round the window by day and by night (high, low, its clouds), the ring of small lit cubes from the hot gold of its inner edge through rose to lilac outside, the hot glow of the edge */
export const TRAVEL_DUSK_TOP = 0x8a7478;
export const TRAVEL_DUSK_LOW = 0xe9cdb0;
export const TRAVEL_DUSK_CLOUD = 0xfff0dc;
export const TRAVEL_DUSK_NIGHT_TOP = 0x1c1a3a;
export const TRAVEL_DUSK_NIGHT_LOW = 0x5e4c74;
export const TRAVEL_DUSK_NIGHT_CLOUD = 0xb39ac8;
export const TRAVEL_RING_GOLD = 0xffd27a;
export const TRAVEL_RING_ROSE = 0xff9ec8;
export const TRAVEL_RING_LILAC = 0xc9a6f0;
export const TRAVEL_RING_HOT = 0xffc77a;
/** the tornado: the soft warm blue of the round of sky over the funnel, and the lilac and rose haze on its blocks */
export const TRAVEL_FUNNEL_TOP = 0x8fb2ec;
export const TRAVEL_FUNNEL_HAZE = 0xe8c8e0;
/** the swarm in the funnel's walls, in the colours of the village's own blocks (cherry blossom, leaves, boards, stone, cream), and the warm bluish haze over the place come to */
export const TRAVEL_SWARM_CHERRY = 0xf2b9cc;
export const TRAVEL_SWARM_LEAF = 0x7cb85a;
export const TRAVEL_SWARM_WOOD = 0xc9975a;
export const TRAVEL_SWARM_STONE = 0xb9b4ad;
export const TRAVEL_SWARM_CREAM = 0xf3e6cc;
export const TRAVEL_SWARM_HAZE = 0xcfdcef;

/**
 * the blocks of ice and of heat (world/blocks.ts; 26.12.2026: each has to read as what it is). a floe: clear light ice at its rim, deep blue in
 * its depth, a bright edge, white cracks and frost, a blue shade under the frost, a cold light of its own at night. a stone of heat: a dark crust, lighter where it is worn, lava
 * in its cracks from red-orange to a yellow-white core, grey ash when it has gone out; and the warm light it throws
 */
export const BLOCK_ICE_CLEAR = 0xc4ebff;
export const BLOCK_ICE_DEEP = 0x3f8fd6;
export const BLOCK_ICE_EDGE = 0xf6fdff;
export const BLOCK_ICE_FROST = 0xffffff;
export const BLOCK_ICE_SHADE = 0x2f64b0;
export const BLOCK_ICE_NIGHT = 0x8fb4ff;
export const BLOCK_HEAT_CRUST = 0x2a1a17;
export const BLOCK_HEAT_WORN = 0x5a382c;
export const BLOCK_HEAT_LAVA = 0xff4a10;
export const BLOCK_HEAT_CORE = 0xffee9a;
export const BLOCK_HEAT_ASH = 0x8c8682;
export const BLOCK_FIRE_LIGHT = 0xff8a3a;
export const BLOCK_STEAM_UNDER = 0x9fb6d2;
// the dragon's treasure, which adding is shown with: sun amber (honey, deep, the light inside it), moonstone (milk, deep blue, silver, its shade, its light at night), and the gold
// that solders them and caps a ten grown into one ingot
export const BLOCK_AMBER = 0xe57f0a;
export const BLOCK_AMBER_DEEP = 0x9a3c05;
export const BLOCK_AMBER_LIGHT = 0xffbd14;
export const BLOCK_AMBER_GLOW = 0xfff2a2;
// (moonstone: pearl, the milk of its cloud, silver, the blue shade under its number, the blue of its sheen, the blue of its light on the ground)
// (the owner, 27.12.2026: its body is warm, pearl with a grey lilac shade; the only blue of it is its sheen, and its number is the deep blue of a night sky)
export const BLOCK_MOON = 0xf8f3ee;
export const BLOCK_MOON_DEEP = 0xa3aec8;
export const BLOCK_MOON_SILVER = 0xf6f9ff;
export const BLOCK_MOON_SHADE = 0x16266a;
export const BLOCK_MOON_NIGHT = 0x2382ff;
/** the floor of the number of a moonstone by day: a deep full blue, far darker than its body */
export const BLOCK_MOON_INK = 0x1148d2;
export const BLOCK_MOON_GLOW = 0x4a78ff;
export const BLOCK_GEM_GOLD = 0xffcf3a;
export const BLOCK_GEM_GOLD_DEEP = 0xb07a10;
// the hewn stones of a wall, which multiplying is shown with (sandstone, slate, a green stone for a third kind, the mortar of their joints, moss), and the crates things are
// dealt into, which dividing is shown with (its boards, the gaps between them, its iron, a number burnt into it, its rope)
export const BLOCK_STONE_SAND = 0xdcc08a;
export const BLOCK_STONE_SLATE = 0x8a9bb4;
export const BLOCK_STONE_GREEN = 0x9fae8c;
/** the plain grey stone of the world: a slab of a path or of a floor, a post */
export const BLOCK_STONE_FLAG = 0xc9c4b8;
/** the two woods of a fence whose sides are told apart: a light board and a dark one */
export const FENCE_LIGHT = 0xf0d9a8;
export const FENCE_DARK = 0x8a5a36;
export const BLOCK_STONE_MORTAR = 0x6b6156;
export const BLOCK_STONE_MOSS = 0x6f9a4a;
export const BLOCK_CRATE_WOOD = 0xe0b072;
export const BLOCK_CRATE_DARK = 0x9a6a3c;
export const BLOCK_CRATE_IRON = 0x4a4f5c;
export const BLOCK_CRATE_BURN = 0x2e1a10;
export const BLOCK_CRATE_ROPE = 0xe6d3a0;
// (the tag of planed wood on a crate, which its number is burnt on, and the scorched rim of the burn)
export const BLOCK_CRATE_TAG = 0xfff1d2;
export const BLOCK_CRATE_SCORCH = 0xd06a1c;

// what is seen far beyond the fence of the world's edge (far.ts): the stones of the sea's shore and the dark rocks of the ridge in the sea, the foam where a creature breaks the water,
// the whale (its back in two shades, its pale underside, the water of its spout), the sea serpent (its body in two shades, its crest, its eyes), and the far dragons, which are the red
// dragon of the castle (src/castle/dragon/palette.ts: the dark back, the red sides, the sandy belly, the dark horns, the wing's skin from dark to orange, the amber eyes, the flame)
export const FAR_SHORE_STONE = [0x9a9ca6, 0x7f828e] as const;
export const FAR_RIDGE = [0x3f4354, 0x2f3242, 0x565a6c] as const;
export const FAR_FOAM = 0xe8f4ff;
export const FAR_WHALE = [0x27406e, 0x1d3158] as const;
export const FAR_WHALE_BELLY = 0x9fb8d8;
export const FAR_SPOUT = [0xffffff, 0xd4ecff] as const;
export const FAR_SERPENT = [0x1f6b4a, 0x175639] as const;
export const FAR_SERPENT_CREST = 0x8fdc9a;
export const FAR_SERPENT_EYE = 0xffe23a;
export const FAR_DRAGON_BACK = 0x5e0c18;
export const FAR_DRAGON_SIDE = [0xc21d2b, 0xa61523] as const;
export const FAR_DRAGON_BELLY = 0xf1d19a;
export const FAR_DRAGON_HORN = 0x2c1a22;
export const FAR_DRAGON_WING = [0x8c1622, 0xcc4530] as const;
export const FAR_DRAGON_EYE = 0xffc23a;
export const FAR_FIRE = [0xfff79e, 0xffc733, 0xff7314] as const;
/** the silver the tops of the sea's waves take under the moon, and the gold of the sun's glints by day */
export const FAR_MOON_GLINT = 0xcfe0ff;
export const FAR_SUN_GLINT = 0xfff6d0;
/** the sea by its depth: the turquoise of the shallows over the sand, and the dark blue far out (between them the water is of the river's shades, WATER_SHADES) */
export const FAR_SEA_SHALLOW = 0x58cfc4;
export const FAR_SEA_DEEP = 0x1f4396;
/**
 * the rock of the ridge in the sea, by its height: the dark wet foot at the water, the damp stone and the moss over it, the layers of the stone (cool slate and warm brown by turns), the
 * pale stone of a bare top and the wet top of a low rock; the grass of a top is MOUNTAIN_HILL, and the bushes on it are of these greens
 */
export const FAR_ROCK_WET = 0x262b3d;
export const FAR_ROCK_DAMP = 0x3d4358;
export const FAR_ROCK_MOSS = [0x4f8a4c, 0x3f7344] as const;
export const FAR_ROCK_LAYERS = [0x6d7289, 0x8a7f86, 0x596078, 0x9a8f8a, 0x777d94] as const;
export const FAR_ROCK_TOP = 0xa9abba;
export const FAR_ROCK_LEDGE = 0x8a8fa3;
export const FAR_BUSH = [0x3f8a45, 0x58a852] as const;
/**
 * the mountains, by their height: the earth and the wood of the foot, the grass of the low shelves, the layers of the rock (grey, warm and blue by turns), the pale rock of a bare
 * shelf, the snow and its shade on a side; and the colour of the air a far mountain goes into
 */
export const PEAK_EARTH = [0x7c705f, 0x6b6456] as const;
export const PEAK_WOOD = [0x3f7d4a, 0x4c8c50] as const;
export const PEAK_LAYERS = [0x7d8394, 0x94857c, 0x686f82, 0xa08f80, 0x5d6478] as const;
export const PEAK_SHELF = [0xb4b8c4, 0xa2a7b5] as const;
export const PEAK_SNOW_SHADE = [0xf6f9ff, 0xe4edfc] as const;
export const PEAK_AIR = 0xb6d2f2;
/** the dark of a gully between two spurs, the bare dark rock of a cliff in the snow, and the shade under the crowns of the wood of the foot */
export const PEAK_CLEFT = [0x4d5366, 0x434959] as const;
export const PEAK_CLIFF = [0x5f6679, 0x545b6e] as const;
export const PEAK_WOOD_SHADE = [0x2f6239, 0x275531] as const;
/** the light of the moon on the top of a rock by night, and on the sand of the beach (cold and pale) */
export const FAR_MOON_RIM = 0x6f86c8;
export const FAR_MOON_SAND = 0x8ea6e6;
/**
 * the painted backdrop of the mountains (farBack.ts): the air a far band goes into and the mist of a foot; the rock on the side of the light (warm, from the lightest) and in the
 * shade (blue, to the darkest); the snow from the lit to the shaded; the wood of a slope from the lit to the darkest; the firs of the two near rows (the far row's lit side and its
 * body, then the near row's); and the dark a band goes to by night
 */
export const BACK_AIR = 0xbcd8f4;
export const BACK_MIST = 0xe2effc;
export const BACK_ROCK_LIT = [0xf0dcc0, 0xd9bfa2, 0xb9a59c] as const;
export const BACK_ROCK_SHADE = [0x8094bf, 0x657bad, 0x506496, 0x3f5183] as const;
export const BACK_SNOW = [0xfffbf2, 0xe8f0fd, 0xbfd1f2, 0x9fb6e6] as const;
export const BACK_WOOD = [0x6f9c72, 0x55855f, 0x3d6b62, 0x2f5559, 0x25464f] as const;
export const BACK_FIR = [0x3f7a5c, 0x2c5c50, 0x2c6a48, 0x1b4636] as const;
export const BACK_NIGHT = 0x0a1238;

export type Rgb = readonly [number, number, number];

/** the three channels of a colour number */
export function channels(hex: number): Rgb {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

/** the CSS text of a colour number, for the canvas that draws a number badge */
export function cssOf(hex: number): string {
  return `#${hex.toString(16).padStart(6, "0")}`;
}
