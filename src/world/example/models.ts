import type { RoundPet } from "../../look/roundPets";
import { petParts, roundOf, type Part } from "../shapes";
import type { PetFur } from "../vocabulary";
import * as C from "./palette";
import type { Look, Tone } from "./scene";

/**
 * the animals and the food of the examples, made of coloured boxes as every small thing of the world is (shapes.ts): the rabbit and the cat are the world's own, sitting; the carrot,
 * the apple and the fish are new, in the same style. each faces +z with its feet at 0.
 */

export const CARROT_PARTS: readonly Part[] = [
  [0.14, 0.16, 0.14, 0, 0.08, 0, C.CARROT_TIP],
  [0.22, 0.2, 0.22, 0, 0.25, 0, C.CARROT],
  [0.3, 0.24, 0.3, 0, 0.46, 0, C.CARROT],
  [0.08, 0.26, 0.08, -0.07, 0.7, 0, C.CARROT_LEAF],
  [0.08, 0.32, 0.08, 0.05, 0.73, 0.03, C.CARROT_LEAF],
  [0.08, 0.22, 0.08, 0, 0.68, -0.07, C.CARROT_LEAF_DARK],
];

export const APPLE_PARTS: readonly Part[] = [
  [0.5, 0.44, 0.5, 0, 0.24, 0, C.APPLE],
  [0.4, 0.08, 0.4, 0, 0.5, 0, C.APPLE_DARK],
  [0.06, 0.16, 0.06, 0, 0.6, 0, C.APPLE_STEM],
  [0.18, 0.05, 0.1, 0.1, 0.64, 0, C.APPLE_LEAF],
  [0.1, 0.12, 0.02, -0.13, 0.32, 0.255, C.APPLE_SHINE],
];

export const FISH_PARTS: readonly Part[] = [
  [0.2, 0.3, 0.5, 0, 0.22, 0, C.FISH],
  [0.21, 0.08, 0.36, 0, 0.1, 0.02, C.FISH_BELLY],
  [0.16, 0.3, 0.14, 0, 0.22, -0.32, C.FISH_DARK],
  [0.08, 0.1, 0.18, 0, 0.4, 0, C.FISH_DARK],
  [0.22, 0.06, 0.06, 0, 0.26, 0.18, C.INK],
];

/* ---------- the snow field (.local/sandbox/food-snow-ways.md, section 1) ---------- */

/** a plump cell of snow: a slab with a pillow on top, two soft lumps, a darker rim at its foot and two glints; drawn at SNOW_SIZE and stretched to each cell's height */
export const SNOW_PARTS: readonly Part[] = [
  [0.94, 0.05, 0.94, 0, 0.025, 0, C.SNOW_DEEP],
  [0.94, 0.17, 0.94, 0, 0.135, 0, C.SNOW_SHADE],
  [0.88, 0.08, 0.88, 0, 0.26, 0, C.SNOW],
  [0.38, 0.05, 0.3, -0.16, 0.3, -0.13, C.SNOW],
  [0.26, 0.04, 0.32, 0.2, 0.295, 0.15, C.SNOW],
  [0.08, 0.02, 0.08, 0.26, 0.3, -0.24, C.SNOW_SPARK],
  [0.06, 0.02, 0.06, -0.3, 0.3, 0.27, C.SNOW_SPARK],
];

/** the grass the snow leaves: a lawn of the world's grass with tufts, a pink flower, a yellow one and a small white one */
export const GRASS_PARTS: readonly Part[] = [
  [0.94, 0.08, 0.94, 0, 0.04, 0, C.GRASS],
  [0.1, 0.12, 0.1, -0.32, 0.1, 0.22, C.GRASS_LIGHT],
  [0.08, 0.1, 0.08, 0.3, 0.09, -0.3, C.GRASS_LIGHT],
  [0.1, 0.1, 0.1, 0.06, 0.09, 0.34, C.GRASS_DARK],
  [0.04, 0.16, 0.04, -0.16, 0.16, -0.14, C.GRASS_DARK],
  [0.18, 0.05, 0.18, -0.16, 0.26, -0.14, C.FLOWER_PINK],
  [0.07, 0.06, 0.07, -0.16, 0.285, -0.14, C.FLOWER_HEART],
  [0.04, 0.12, 0.04, 0.22, 0.14, 0.12, C.GRASS_DARK],
  [0.16, 0.05, 0.16, 0.22, 0.22, 0.12, C.FLOWER_YELLOW],
  [0.06, 0.06, 0.06, 0.22, 0.245, 0.12, C.FLOWER_HEART],
  [0.1, 0.04, 0.1, -0.3, 0.13, -0.33, C.FLOWER_WHITE],
];

/** a snowball one block across, made of blocks as the world is: a chunky round body with grey-blue patches that are seen turning as it rolls, and a glint */
/** a ball of slices: each slice an octagon of two crossed boxes, as wide as the ball is at its height, so it reads round from every side */
const SNOWBALL_SLICES = 8;
const ballSlices = (): Part[] => {
  const out: Part[] = [];
  const h = 1 / SNOWBALL_SLICES;
  for (let k = 0; k < SNOWBALL_SLICES; k++) {
    const y = (k + 0.5) * h;
    const w = 2 * Math.sqrt(Math.max(0, 0.25 - (y - 0.5) ** 2)) * 1.04;
    out.push([w, h, w * 0.62, 0, y, 0, C.SNOW], [w * 0.62, h, w, 0, y, 0, C.SNOW], [w * 0.88, h, w * 0.88, 0, y, 0, k % 2 === 0 ? C.SNOW : C.SNOW_SHADE]);
  }
  return out;
};
export const SNOWBALL_PARTS: readonly Part[] = [
  ...ballSlices(),
  [0.22, 0.2, 0.05, 0.16, 0.64, 0.51, C.SNOW_SHADE],
  [0.16, 0.14, 0.05, -0.2, 0.3, 0.51, C.SNOW_DEEP],
  [0.05, 0.2, 0.18, 0.51, 0.62, -0.12, C.SNOW_SHADE],
  [0.05, 0.16, 0.2, -0.51, 0.4, 0.14, C.SNOW_DEEP],
  [0.2, 0.05, 0.16, -0.08, 1.01, 0.14, C.SNOW_SHADE],
  [0.18, 0.05, 0.2, 0.12, -0.01, -0.1, C.SNOW_DEEP],
  [0.18, 0.18, 0.05, -0.1, 0.56, -0.51, C.SNOW_SHADE],
  [0.08, 0.08, 0.05, -0.18, 0.74, 0.43, C.SNOW_SPARK],
];

/** a snowdrift with a little wooden sign on a post, where the word of all the snow stands */
export const DRIFT_PARTS: readonly Part[] = [
  [1.5, 0.36, 1.1, 0, 0.18, 0, C.SNOW_SHADE],
  [1.3, 0.2, 0.96, -0.05, 0.42, -0.02, C.SNOW],
  [0.8, 0.18, 0.7, -0.15, 0.6, -0.04, C.SNOW],
  [0.36, 0.12, 0.4, 0.3, 0.55, 0.12, C.SNOW],
  [0.1, 0.8, 0.1, 0.45, 0.9, -0.2, C.SIGN_WOOD_DARK],
  [0.62, 0.36, 0.08, 0.45, 1.25, -0.14, C.SIGN_WOOD],
  [0.62, 0.05, 0.1, 0.45, 1.44, -0.14, C.SNOW],
  [0.12, 0.03, 0.03, 0.27, 1.19, -0.09, C.SIGN_WOOD_DARK],
];

/** a little red flag on a pole in a small heap of snow */
export const FLAG_PARTS: readonly Part[] = [
  [0.26, 0.1, 0.2, -0.16, 0.05, 0, C.SNOW],
  [0.06, 1.2, 0.06, -0.16, 0.6, 0, C.FLAG_POLE],
  [0.36, 0.24, 0.04, 0.05, 1.04, 0, C.FLAG_RED],
  [0.08, 0.08, 0.08, -0.16, 1.22, 0, C.FLAG_RED],
];

/** a carrot nose, pointing at the viewer */
export const NOSE_PARTS: readonly Part[] = [
  [0.12, 0.12, 0.12, 0, 0.06, -0.11, C.CARROT],
  [0.09, 0.09, 0.12, 0, 0.06, 0.01, C.CARROT],
  [0.05, 0.05, 0.1, 0, 0.06, 0.12, C.CARROT_TIP],
];

/** two eyes of coal */
export const EYES_PARTS: readonly Part[] = [
  [0.1, 0.1, 0.06, -0.12, 0.05, 0, C.COAL],
  [0.1, 0.1, 0.06, 0.12, 0.05, 0, C.COAL],
];

/** two twig arms going up and out, with little fingers */
export const ARMS_PARTS: readonly Part[] = [
  [0.34, 0.07, 0.07, -0.56, 0.16, 0, C.TWIG],
  [0.28, 0.07, 0.07, -0.82, 0.25, 0, C.TWIG],
  [0.06, 0.16, 0.06, -0.94, 0.38, 0, C.TWIG_LIGHT],
  [0.12, 0.05, 0.05, -0.78, 0.33, 0, C.TWIG_LIGHT],
  [0.34, 0.07, 0.07, 0.56, 0.16, 0, C.TWIG],
  [0.28, 0.07, 0.07, 0.82, 0.25, 0, C.TWIG],
  [0.06, 0.16, 0.06, 0.94, 0.38, 0, C.TWIG_LIGHT],
  [0.12, 0.05, 0.05, 0.78, 0.33, 0, C.TWIG_LIGHT],
];

/** a tin bucket for a hat, upside down */
export const BUCKET_PARTS: readonly Part[] = [
  [0.46, 0.06, 0.46, 0, 0.03, 0, C.BUCKET_DARK],
  [0.4, 0.26, 0.4, 0, 0.19, 0, C.BUCKET],
  [0.34, 0.04, 0.34, 0, 0.34, 0, C.BUCKET_LIGHT],
  [0.08, 0.2, 0.03, -0.1, 0.19, 0.205, C.BUCKET_LIGHT],
];

/** the coat an animal wears for each tone: the first number white, the second ginger, the third grey, what leaves black, the answer cream */
const FUR: Partial<Record<Tone, PetFur>> = { a: "white", b: "ginger", c: "grey", take: "black", answer: "cream" };

/** the boxes of a look that is a model of coloured boxes, in a tone; null for a look that is a box of the toy's colour */
export function modelParts(look: Look, tone: Tone): readonly Part[] | null {
  switch (look) {
    case "bunny":
    case "cat":
      return petParts(look, FUR[tone] ?? "white", "none", "sit");
    case "carrot":
      return CARROT_PARTS;
    case "apple":
      return APPLE_PARTS;
    case "fish":
      return FISH_PARTS;
    case "snow":
      return SNOW_PARTS;
    case "grass":
      return GRASS_PARTS;
    case "snowball":
      return SNOWBALL_PARTS;
    case "drift":
      return DRIFT_PARTS;
    case "flag":
      return FLAG_PARTS;
    case "nose":
      return NOSE_PARTS;
    case "eyes":
      return EYES_PARTS;
    case "arms":
      return ARMS_PARTS;
    case "bucket":
      return BUCKET_PARTS;
    default:
      return null;
  }
}

/** the round animal of the new look for a look that is an animal, in the coat of its tone; null for any other */
export const roundModel = (look: Look, tone: Tone): RoundPet | null => (look === "bunny" || look === "cat" ? roundOf(look, FUR[tone] ?? "white", "none", "sit") : null);

/** how much larger than drawn a food is shown, so it reads beside a rabbit */
export const FOOD_SCALE = 1.25;

/** how much larger than its parts a model is drawn: a food a little larger, an animal and the things of the snow as they are */
export const modelScale = (look: Look): number => (look === "carrot" || look === "apple" || look === "fish" ? FOOD_SCALE : 1);
