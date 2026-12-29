import type { RoundPet } from "../look/roundPets";
import * as P from "./palette";
import type { FlowerVariety, PetAnimal, PetFur, PetPose, PetTrim } from "./vocabulary";

/**
 * the models of the world that are made of coloured boxes and stand in many places (the rabbit and the flowers). a part
 * is a box: width, height, depth, where its middle is, its colour, and how far it is tipped. pure data, so a test can say
 * how thin the thinnest thing is; the picture turns it into a geometry (view.ts).
 */

export type Part = readonly [w: number, h: number, d: number, x: number, y: number, z: number, colour: number, tilt?: number];

/**
 * the thinnest side of a box of a flower, in blocks. the village camera at the width of a phone shows 13 pixels to a block,
 * so a pixel and a half is a seventh of a block: anything thinner than this shimmers as the camera moves, a pixel there and not the next
 */
export const THIN_LEAST = 0.14;

export const BUNNY: readonly Part[] = [
  [0.5, 0.45, 0.7, 0, 0.3, 0, P.WHITE],
  [0.42, 0.4, 0.4, 0, 0.62, 0.38, P.WHITE],
  [0.11, 0.42, 0.08, -0.12, 1.0, 0.36, P.WHITE],
  [0.11, 0.42, 0.08, 0.12, 1.0, 0.36, P.WHITE],
  [0.05, 0.3, 0.02, -0.12, 1.0, 0.41, P.PINK],
  [0.05, 0.3, 0.02, 0.12, 1.0, 0.41, P.PINK],
  [0.08, 0.06, 0.04, 0, 0.6, 0.6, P.PINK_DEEP],
  [0.06, 0.07, 0.03, -0.11, 0.7, 0.585, P.INK],
  [0.06, 0.07, 0.03, 0.11, 0.7, 0.585, P.INK],
  [0.18, 0.18, 0.14, 0, 0.4, -0.4, P.PINK],
];

/** the petals and the middle of each kind of flower: pink on yellow, white on pink, deep pink on yellow */
export const PETALS: Record<FlowerVariety, number> = { 0: P.PINK, 1: P.WHITE, 2: P.PINK_DEEP };
export const MIDDLE: Record<FlowerVariety, number> = { 0: P.YELLOW, 1: P.PINK, 2: P.YELLOW };

export const flowerParts = (variety: FlowerVariety): readonly Part[] => [
  [0.14, 0.5, 0.14, 0, 0.25, 0, P.STEM],
  [0.2, 0.14, 0.14, 0.12, 0.18, 0, P.STEM],
  [0.2, 0.14, 0.14, -0.12, 0.28, 0, P.STEM],
  [0.16, 0.16, 0.16, 0, 0.58, 0, MIDDLE[variety]],
  [0.18, 0.18, 0.18, 0.17, 0.58, 0, PETALS[variety]],
  [0.18, 0.18, 0.18, -0.17, 0.58, 0, PETALS[variety]],
  [0.18, 0.18, 0.18, 0, 0.58, 0.17, PETALS[variety]],
  [0.18, 0.18, 0.18, 0, 0.58, -0.17, PETALS[variety]],
  [0.14, 0.14, 0.14, 0, 0.72, 0, P.PINK_DEEP],
];

/** the colour of each coat of a small animal of a house */
export const PET_FUR: Record<PetFur, number> = { white: P.WHITE, ginger: P.REWARD_FUR_GINGER, grey: P.PET_GREY, black: P.REWARD_FUR_BLACK, cream: P.PET_CREAM };

/**
 * a small animal of a house of the village (the word `pet`): the cat and the rabbit of the world (the cat of creatures.ts, the rabbit `BUNNY`) as one still model, in a coat of its own, with a
 * trim of its own (a bow under the chin, a scarf round the neck, or patches of another colour), sitting up or lying with its eyes shut. it faces +z, its feet at 0
 */
export function petParts(animal: PetAnimal, fur: PetFur, trim: PetTrim, pose: PetPose): Part[] {
  const coat = PET_FUR[fur];
  const eye = fur === "black" ? P.REWARD_EYE_BRIGHT : P.INK;
  const patch = fur === "white" || fur === "cream" ? P.REWARD_FUR_GINGER : P.WHITE;
  const lying = pose === "lie";
  const parts: Part[] = [];
  if (animal === "cat") {
    const drop = lying ? 0.2 : 0;
    const headY = lying ? 0.56 : 0.72;
    parts.push([0.4, 0.38, 0.9, 0, 0.46 - drop, 0, coat], [0.3, 0.2, 0.1, 0, 0.42 - drop, 0.47, coat], [0.46, 0.4, 0.4, 0, headY, 0.52, coat]);
    for (const s of [-1, 1]) {
      parts.push([0.14, 0.16, 0.1, s * 0.15, headY + 0.26, 0.52, coat], [0.08, 0.1, 0.02, s * 0.15, headY + 0.25, 0.575, P.PINK], [0.1, 0.05, 0.02, s * 0.17, headY - 0.07, 0.725, P.PINK]);
      parts.push(lying ? [0.1, 0.025, 0.03, s * 0.11, headY + 0.04, 0.725, P.INK] : [0.07, 0.09, 0.03, s * 0.11, headY + 0.06, 0.725, eye]);
      for (const z of [-0.3, 0.3]) parts.push(lying ? [0.12, 0.1, 0.24, s * 0.13, 0.05, z + 0.04, coat] : [0.12, 0.28, 0.12, s * 0.13, 0.14, z, coat], [0.12, 0.05, 0.12, s * 0.13, 0.025, lying ? z + 0.18 : z, P.PINK]);
    }
    parts.push([0.08, 0.06, 0.04, 0, headY - 0.04, 0.74, P.PINK_DEEP]);
    // the tail rises behind the back when it sits, and lies round the side when it sleeps
    parts.push(...(lying ? ([[0.1, 0.1, 0.5, 0.26, 0.08, -0.32, coat], [0.12, 0.12, 0.12, 0.26, 0.08, -0.03, P.PINK]] as Part[]) : ([[0.1, 0.1, 0.5, 0, 0.78, -0.62, coat, 0.9], [0.12, 0.14, 0.12, 0, 1.0, -0.8, P.PINK]] as Part[])));
    const neck = headY - 0.24;
    if (trim === "bow") parts.push([0.16, 0.12, 0.06, -0.1, neck, 0.76, P.PINK_DEEP], [0.16, 0.12, 0.06, 0.1, neck, 0.76, P.PINK_DEEP], [0.08, 0.08, 0.08, 0, neck, 0.77, P.PINK]);
    if (trim === "scarf") parts.push([0.5, 0.1, 0.46, 0, neck, 0.5, P.PET_SCARF], [0.12, 0.22, 0.05, 0.14, neck - 0.12, 0.75, P.PET_SCARF]);
    if (trim === "patches") parts.push([0.24, 0.06, 0.4, 0.04, 0.68 - drop, -0.12, patch], [0.2, 0.08, 0.3, -0.1, headY + 0.22, 0.5, patch]);
    return parts;
  }
  const drop = lying ? 0.12 : 0;
  parts.push([0.5, 0.45 - drop, 0.7, 0, 0.3 - drop / 2, 0, coat], [0.42, 0.4, 0.4, 0, 0.62 - drop, 0.38, coat], [0.08, 0.06, 0.04, 0, 0.6 - drop, 0.6, P.PINK_DEEP], [0.18, 0.18, 0.14, 0, 0.4 - drop, -0.4, P.PINK]);
  for (const s of [-1, 1]) {
    // the ears stand up, and lie back along the back when it sleeps
    parts.push(lying ? [0.11, 0.08, 0.42, s * 0.12, 0.86 - drop, 0.12, coat] : [0.11, 0.42, 0.08, s * 0.12, 1.0, 0.36, coat]);
    parts.push(lying ? [0.05, 0.02, 0.3, s * 0.12, 0.91 - drop, 0.12, P.PINK] : [0.05, 0.3, 0.02, s * 0.12, 1.0, 0.41, P.PINK]);
    parts.push(lying ? [0.1, 0.025, 0.03, s * 0.11, 0.68 - drop, 0.585, P.INK] : [0.06, 0.07, 0.03, s * 0.11, 0.7, 0.585, eye]);
  }
  const neck = 0.44 - drop;
  if (trim === "bow") parts.push([0.16, 0.12, 0.06, -0.1, neck, 0.6, P.PINK_DEEP], [0.16, 0.12, 0.06, 0.1, neck, 0.6, P.PINK_DEEP], [0.08, 0.08, 0.08, 0, neck, 0.61, P.PINK]);
  if (trim === "scarf") parts.push([0.46, 0.1, 0.44, 0, neck, 0.36, P.PET_SCARF], [0.12, 0.22, 0.05, 0.14, neck - 0.12, 0.59, P.PET_SCARF]);
  if (trim === "patches") parts.push([0.3, 0.06, 0.36, 0.06, 0.53 - drop, -0.08, patch], [0.2, 0.06, 0.22, -0.08, 0.83 - drop, 0.36, patch]);
  return parts;
}

/** the coats of the houses that have a file of the round animals of the new look; any other is the plain one painted (look/roundPets.ts) */
const ROUND_COATS: Record<PetAnimal, Partial<Record<PetFur, string>>> = { cat: { ginger: "ginger", grey: "grey", black: "black" }, bunny: { white: "white", grey: "grey" } };
const PATCHED: Record<PetAnimal, string> = { cat: "patched", bunny: "spotted" };

/** the same animal as `petParts` makes of boxes, for the new look */
export function roundOf(animal: PetAnimal, fur: PetFur, trim: PetTrim, pose: PetPose): RoundPet {
  const coat = trim === "patches" ? PATCHED[animal] : ROUND_COATS[animal][fur];
  return {
    kind: animal,
    coat: coat ?? fur,
    pose,
    ...(coat ? {} : { fur: PET_FUR[fur] }),
    ...(!coat && fur === "black" ? { eye: P.REWARD_EYE_BRIGHT } : {}),
    ...(trim === "bow" ? { trim: { sort: trim, colour: P.PINK_DEEP, knot: P.PINK } } : trim === "scarf" ? { trim: { sort: trim, colour: P.PET_SCARF, knot: P.PET_SCARF } } : {}),
  };
}

/** a small wild flower of the lawn: a stem and a head of the kind's petals, each part at least as thick as the thinnest thing may be */
export const wildParts = (variety: FlowerVariety): readonly Part[] => [
  [0.14, 0.3, 0.14, 0, 0.15, 0, P.STEM],
  [0.2, 0.16, 0.2, 0, 0.38, 0, PETALS[variety]],
  [0.14, 0.14, 0.14, 0, 0.53, 0, MIDDLE[variety]],
];
