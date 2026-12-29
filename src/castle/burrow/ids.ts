/**
 * the names of the places under the ground (.local/labyrinth/v2/pieces/02-descent.md): the burrow under the old stump, and the cave behind the mine of the dragons. they are a list of their
 * own and no rooms of the castle: a place here has no stage of the building, no place on the plan of the castle, in the atlas or on the map of the rooms, and the state of the castle knows
 * nothing of it. the walk goes into them as into a room (walk/place.ts, `PlaceId`).
 */

export const BURROW_IDS = ["hall", "cave"] as const;
export type BurrowId = (typeof BURROW_IDS)[number];

export const isBurrow = (id: string): id is BurrowId => (BURROW_IDS as readonly string[]).includes(id);

/** the one way between the world and the burrow, named the same on both of its sides (as a door of the castle is): down by the slit of the old stump, up by the root of the hall */
export const BURROW_WAY = "burrow";
/** the place of the burrow the slit of the stump leads to */
export const BURROW_FIRST: BurrowId = "hall";
/** the way between the mine of the dragons and the cave behind it, and that place */
export const CAVE_WAY = "cave";
export const CAVE: BurrowId = "cave";
/** the way each place under the ground is gone into and left by */
export const WAY_OF: Readonly<Record<BurrowId, string>> = { hall: BURROW_WAY, cave: CAVE_WAY };
/** whether a way leads under the ground: one comes out by it where one went in, and not at the castle's entrance */
export const isUnderWay = (way: string): boolean => way === BURROW_WAY || way === CAVE_WAY;
