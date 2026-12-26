import data from "@/castle/walk/hero.json";
import { heroBoxes, heroColours, type HeroLook } from "@/castle/walk/heroBody";
import type { TravelHeroBox } from "@/world/travel/hero";

/**
 * the boxes of the hero with the player's look, for the passage through the atlas (src/world/travel/hero.ts): each box where it stands when the hero stands still, from the point under
 * its feet, turned to face −z (as the sketch of the passage turns it), with its colour as a number. the world does not read the castle, so the page joins them here.
 */
type Joint = { id: string; parent: string | null; at: number[] };
const JOINTS = (data as unknown as { joints: Joint[] }).joints;

export function travelHeroOf(look: HeroLook): TravelHeroBox[] {
  const at = new Map<string, [number, number, number]>();
  for (const j of JOINTS) {
    const p = j.parent ? at.get(j.parent) ?? [0, 0, 0] : [0, 0, 0];
    at.set(j.id, [p[0] + j.at[0], p[1] + j.at[1], p[2] + j.at[2]]);
  }
  const colours = heroColours(look);
  return heroBoxes(look).map((b) => {
    const j = at.get(b.joint) ?? [0, 0, 0];
    const hex = colours[b.colour] ?? b.colour;
    return { at: [-(j[0] + b.at[0]), j[1] + b.at[1], -(j[2] + b.at[2])], size: [b.size[0], b.size[1], b.size[2]], colour: Number.parseInt(hex.replace("#", ""), 16) || 0 };
  });
}
