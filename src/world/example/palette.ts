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
};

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

/** the numbers written over the things: a light round face and a dark figure, as the world's badges */
export const NUMBER_FACE = P.NUMBER_FACE;
export const NUMBER_INK = P.NUMBER_INK;
/** the face of a number that is the answer */
export const NUMBER_ANSWER = 0xffe58a;
