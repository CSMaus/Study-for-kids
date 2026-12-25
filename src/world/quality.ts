/**
 * the quality of the picture as numbers, given from outside the picture: a game that has a setting of the quality (the castle: src/game/quality.json, given by src/lib/castleQuality.ts)
 * says what the level in hand is, and every picture of the world and every guest of it reads the numbers here each frame, so a change of the setting acts at once and nothing is made
 * again. while nothing is given (`null`) a picture is drawn as it always was: the world with its own most points and a stage with its own. nothing here reads the page or three.js.
 */
export type Quality = {
  /** the most points of the screen drawn for one point of the page, the same for the world and for a room: a door between them makes no new canvas */
  pixelRatio: number;
  /** the share of the puffs of cloud that are drawn, 0 to 1 */
  clouds: number;
  /** the share of the wild flowers of the lawn that are drawn, 0 to 1 */
  wildflowers: number;
  /** the share of the blades of grass on the lawns of the village and round the castle that are drawn (world/grass.ts), 0 to 1: at 0 there is no grass that stands, only the grass of the ground */
  blades: number;
};

let source: (() => Quality | null) | null = null;

export function setQualitySource(next: (() => Quality | null) | null): void {
  source = next;
}

/** the quality that is given now, or null when none is given */
export function qualityGiven(): Quality | null {
  return source ? source() : null;
}

/** a share of a count as a whole number of things: all of them at 1, none at 0 */
export function shareOf(count: number, share: number): number {
  return Math.max(0, Math.min(count, Math.round(count * Math.max(0, Math.min(1, share)))));
}
