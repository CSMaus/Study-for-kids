import { petParts, type Part } from "../shapes";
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
    default:
      return null;
  }
}

/** how much larger than drawn a food is shown, so it reads beside a rabbit */
export const FOOD_SCALE = 1.25;
