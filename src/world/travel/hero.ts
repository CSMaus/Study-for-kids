/**
 * the hero of the passage through the atlas: the world of the atlas is walked in the first person and gives no body of the hero to be read, so the page gives the boxes of the hero's
 * own model (src/castle/walk/hero.json with the player's look) here, and the passage draws the hero from them: rising in the column of light of the tornado, standing in the window of
 * the portal. each box: its middle from the point under the feet (the hero facing −z), its size, its colour as a number 0xrrggbb of the screen. the world does not read the castle,
 * so the page joins them (src/lib/travelHero.ts).
 */
export type TravelHeroBox = { at: readonly [number, number, number]; size: readonly [number, number, number]; colour: number };

let boxes: readonly TravelHeroBox[] = [];
let version = 0;

export const setTravelHero = (next: readonly TravelHeroBox[]): void => {
  boxes = next;
  version++;
};
export const travelHero = (): { boxes: readonly TravelHeroBox[]; version: number } => ({ boxes, version });
