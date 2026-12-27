import * as P from "../palette";
import type { Tone } from "./scene";

/**
 * the colours of the examples of the sandbox: bright toy blocks, one colour to each part of an example, so a child sees which cubes were the first number and which the second,
 * which are a ten and which a hundred, which were taken and which are the answer. the food is the world's own kind of thing, made of coloured boxes.
 */

export const TONE_COLOUR: Readonly<Record<Tone, number>> = {
  a: 0xffb347,
  b: 0x6fb7e8,
  c: 0xb79cf0,
  take: 0xff8fa8,
  same: 0xd8d2c8,
  answer: 0xffd95a,
  rest: 0xff6f91,
  ten: 0x5cc98a,
  hundred: 0x9b7be0,
  wood: P.PLANKS,
  earth: P.EARTH,
  line: 0xfff3d6,
  ghost: 0xffffff,
  tile: P.SLAB,
  centre: 0xfff3b0,
  ice: 0xbfe8ff,
  fire: 0xff8a2a,
  snow: 0xf4f8ff,
  grass: P.GRASS,
};

/**
 * the snow field (.local/sandbox/food-snow-ways.md, section 1): snow white with a cold blue in its shade and a sparkle on top, the grass of the world with pink and yellow flowers
 * where the snow was, a carrot, coal, twigs and a tin bucket for a snowman, a drift with a wooden sign, a red flag. at night the moon lights it with a cold blue light and it twinkles
 */
export const SNOW = 0xf6faff;
export const SNOW_SHADE = 0xdde7f5;
export const SNOW_DEEP = 0xc4d4ea;
export const SNOW_SPARK = 0xffffff;
export const SNOW_GLOW = 0x9fbcff;
export const GRASS = P.GRASS;
export const GRASS_LIGHT = P.GRASS_LIGHT;
export const GRASS_DARK = P.GRASS_TUFT;
export const FLOWER_PINK = P.PINK;
export const FLOWER_YELLOW = 0xffe066;
export const FLOWER_WHITE = 0xfff6e8;
export const FLOWER_HEART = 0xffb02e;
export const COAL = P.INK;
export const TWIG = 0x7a5232;
export const TWIG_LIGHT = 0x9c6c44;
export const BUCKET = 0x8fa3b8;
export const BUCKET_DARK = 0x6a7d92;
export const BUCKET_LIGHT = 0xc2d0de;
export const SIGN_WOOD = P.PLANKS;
export const SIGN_WOOD_DARK = P.PLANKS_SEAM;
export const FLAG_RED = 0xff6f91;
export const FLAG_POLE = 0x9c6c44;
/** the cold light of the moon over the snow at night, and the glints of the snow */
export const MOON_LIGHT = 0xbcd4ff;
export const GLINT = 0xf2f9ff;
export const GLINT_NIGHT = 0xd8e8ff;
/** the snowflakes in the sky */
export const FLAKE = 0xffffff;
/** the sparkles of the end */
export const SPARKLE = 0xfff3b0;

/** the light shell of a ghost cube: how much of it is seen */
export const GHOST_OPACITY = 0.42;

/**
 * the ice and the fire of taking away (the owner, 23.12.2026): the number is ice, what is taken is fire, and where they meet there is a puff of steam. the ice is light blue with
 * white streaks and is seen a little through; the fire is warm orange with yellow and red flames that flicker
 */
export const ICE_LIGHT = 0xf2fbff;
export const ICE_DEEP = 0x8fd0f5;
export const ICE_OPACITY = 0.86;
export const FIRE_HOT = 0xffd34a;
export const FIRE_DEEP = 0xe8452a;
export const FIRE_GLOW = 0xff7a1a;
export const STEAM = 0xf4f8fb;
/** the chips a floe throws as it lands, and the ash of a stone of heat that has gone out */
export const ICE_CHIP = P.BLOCK_ICE_CLEAR;
export const ASH = P.BLOCK_HEAT_ASH;

/** the colour of a burst of each block of the free building */
export const MATERIAL_DEBRIS: Readonly<Record<string, number>> = { stone: P.STONE, planks: P.PLANKS, earth: P.EARTH };

/** the food: a carrot, an apple, a fish */
export const CARROT = 0xff8a2a;
export const CARROT_TIP = 0xe86a1a;
export const CARROT_LEAF = 0x4fb44a;
export const CARROT_LEAF_DARK = 0x2f8a3a;
export const APPLE = 0xe8484a;
export const APPLE_DARK = 0xb83236;
export const APPLE_SHINE = 0xffd0d0;
export const APPLE_STEM = 0x6e4a26;
export const APPLE_LEAF = 0x5cbf4a;
export const FISH = 0x6fb7e8;
export const FISH_DARK = 0x3f82c8;
export const FISH_BELLY = 0xdff1ff;
export const INK = P.INK;

/**
 * the numbers of the things, drawn on the faces of the blocks in the stuff of the block (example/digits.ts): the dark and the light a toy block's own colour is mixed with for the
 * figure and its thin edge; the cut in ice; the coal in fire; the snow pressed down; the wood burnt; the dark grains on the sand; the gold of the answer and its dark edge
 */
export const DIGIT_LIGHT = 0xffffff;
/** the warm white light of the number of an answer, the same on every stuff; and the dark a carved number is mixed toward */
export const DIGIT_WARM = 0xfff2cc;
export const DIGIT_DARK = 0x1c1612;
/** what the texture of a block is multiplied by on the floor of a cut (a toy block, a stone); round frost in ice; in the cooled crust round lava; in pressed snow, burnt wood, cut sand */
export const DIGIT_FLOOR = 0x6e6a78;
export const DIGIT_ICE_DEEP = 0x5f9fd8;
export const DIGIT_ICE_LIGHT = 0xc8ecff;
export const DIGIT_CRUST = 0x4a2a22;
export const DIGIT_SNOW = 0x9ab4e4;
export const DIGIT_BURNT = 0x5a4434;
export const DIGIT_EMBER = 0xff9a3a;
export const DIGIT_GOLD = 0xffcf3a;
/** what the block round the gold of an answer is multiplied by */
export const DIGIT_GOLD_EDGE = 0xa08a78;

/** the words on the ground: a light edge and a dark letter, as the world's badges */
export const NUMBER_FACE = P.NUMBER_FACE;
export const NUMBER_INK = P.NUMBER_INK;
/** the face of a number that is the answer */
export const NUMBER_ANSWER = 0xffe58a;
