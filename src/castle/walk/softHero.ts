import type { Model, ModelPart } from "@/look/models";
import type { HeroBox } from "./heroBody";

/**
 * the hero of the new look: the parts of the hero of the sample (src/assets/look/hero-parts.glb, made by .local/look/heroParts.ts) on the joints of the body of the game. the joints have
 * the same names and the same moves (heroBody.ts); only their places are those of the sample, whose head is larger and whose legs are shorter. the picture on the top is
 * still built of the numbers of hero.json, for any choice of the player, and is carried over to the new top here; the beard and the moustache are locks of hair (softBeard.ts).
 */

/** the file of the parts */
export const HERO_PARTS = "hero-parts";

/** the places of the joints, each in the measures of its parent, at the same height of the whole (2): the same as `AT` in heroParts.ts */
export const SOFT_JOINTS: Readonly<Record<string, readonly [number, number, number]>> = {
  hips: [0, 0.62, 0],
  torso: [0, 0.06, 0],
  head: [0, 0.46, 0],
  "arm.left": [0.3, 0.37, 0],
  "arm.right": [-0.3, 0.37, 0],
  "thigh.left": [0.14, -0.02, 0],
  "thigh.right": [-0.14, -0.02, 0],
  "shin.left": [0, -0.24, 0],
  "shin.right": [0, -0.24, 0],
};

/** a part whose colours are its own, not the player's */
export const FIXED = "fixed";
const ANY_STYLE = "all";
export type HeroPart = { joint: string; colour: string; part: ModelPart };

/** the parts of the hero with a hairstyle: each stuff of the file is named <joint>/<colour>/<hairstyle or "all"> */
export function partsOf(file: Model, style: string): HeroPart[] {
  return file.parts.flatMap((part) => {
    const [joint, colour, variant] = part.material.name.split("/");
    return variant === ANY_STYLE || variant === style ? [{ joint, colour, part }] : [];
  });
}

/** the picture on the top: its cells a little larger, round the middle of the chest, half in the cloth */
const CHEST = { cell: 1.15, middle: 0.25, front: 0.176, deep: 0.022 } as const;
export function onChest(boxes: readonly HeroBox[]): HeroBox[] {
  if (boxes.length === 0) return [];
  const [low, high] = [Math.min(...boxes.map((b) => b.at[1])), Math.max(...boxes.map((b) => b.at[1]))];
  return boxes.map((b) => ({ ...b, at: [b.at[0] * CHEST.cell, CHEST.middle + (b.at[1] - (low + high) / 2) * CHEST.cell, CHEST.front], size: [b.size[0] * CHEST.cell, b.size[1] * CHEST.cell, CHEST.deep] }));
}
