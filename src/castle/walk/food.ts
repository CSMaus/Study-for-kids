import type { Food } from "@/world/pets";
import { GROUND_TOP, PLATE_SIZE, SLAB_MIDDLE } from "@/world/vocabulary";
import { TY, type PartId } from "../outer/castle/data";
import { CASTLE_AT } from "../outer/place";

/**
 * the baskets of food that stand about the world (the rabbits are fed with carrots, the cats with small fish; carrot.ts): where each stands. each is near the animals it is for: on the
 * square of the village, on the bank of the river, in the court of the castle, and the fish by the sea too. they never end. a basket is a body: the hero and the animals go round it
 * (world.ts lays them down with the things of the site), and it is drawn by foodView.ts.
 */
export type FoodPile = {
  id: string;
  food: Food;
  x: number;
  z: number;
  /** the height of the ground it stands on, from the ground of the village */
  floor: number;
  /** how it is turned, in radians */
  yaw: number;
  /** the part of the castle that lays the ground under it: with no such part there is no basket */
  needs?: PartId;
};

const court = (x: number, z: number): { x: number; z: number; floor: number; needs: PartId } => ({ x: CASTLE_AT.x + x, z: CASTLE_AT.z + z, floor: TY, needs: "yard" });

/** the square of the village is paved: the top of its plates over the ground */
const PAVED = SLAB_MIDDLE + PLATE_SIZE[1] / 2 - GROUND_TOP;

export const FOOD_PILES: readonly FoodPile[] = [
  { id: "carrot.square", food: "carrot", x: -5.5, z: 4.5, floor: PAVED, yaw: 0.3 },
  { id: "fish.square", food: "fish", x: 5.5, z: 17.5, floor: PAVED, yaw: -0.5 },
  { id: "carrot.river", food: "carrot", x: -25, z: -18, floor: 0, yaw: 0.8 },
  { id: "fish.river", food: "fish", x: -9, z: -18, floor: 0, yaw: -0.2 },
  { id: "fish.sea", food: "fish", x: 47, z: 8, floor: 0, yaw: 0.5 },
  { id: "carrot.road", food: "carrot", x: -62, z: 5, floor: 0, yaw: 1.1 },
  { id: "carrot.court", food: "carrot", ...court(-5.5, 8), yaw: 0.4 },
  { id: "fish.court", food: "fish", ...court(5.5, 8), yaw: -0.4 },
];

/** a basket as a body: how wide and how high */
export const BASKET = { wide: 0.84, high: 0.44 } as const;
/** how near its middle the hero takes food out of it */
export const PILE_REACH = 1.5;

/** the baskets that stand when these parts of the castle are built */
export const pilesOf = (built: readonly PartId[]): FoodPile[] => FOOD_PILES.filter((p) => !p.needs || built.includes(p.needs));

/** the basket the hero stands by, on the same ground: the nearest within the reach, or null */
export function pileNear(piles: readonly FoodPile[], at: { x: number; z: number; floor: number }): FoodPile | null {
  let best: FoodPile | null = null;
  let least: number = PILE_REACH;
  for (const p of piles) {
    const far = Math.hypot(p.x - at.x, p.z - at.z);
    if (far > least || Math.abs(p.floor - at.floor) > BASKET.high) continue;
    best = p;
    least = far;
  }
  return best;
}
