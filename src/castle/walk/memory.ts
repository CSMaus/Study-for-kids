import { BURROW_IDS, type BurrowId } from "../burrow/ids";
import { LINKS, type RoomId } from "../ids";
import type { PlaceId } from "./place";

/**
 * the memory of the walk (90-ACCEPTANCE.md, section 7, "Memory"): each room that was entered has a library of its own (the textures and materials it made), kept while the child is within two
 * doors of it, so that going back to the room next door is quick, and let go of when the child has gone farther than that. the doors are those of the castle (`LINKS`), and the village is the place
 * outside the vestibule's entrance.
 */

/** how many doors away a room may be and its textures still be kept */
export const KEEP_DOORS = 2;

/** the number of doors between two places along the castle's doors, or Infinity when there is no way */
export function doorsBetween(from: PlaceId, to: PlaceId): number {
  if (from === to) return 0;
  const near = new Map<PlaceId, PlaceId[]>();
  const join = (a: PlaceId, b: PlaceId) => {
    near.set(a, [...(near.get(a) ?? []), b]);
    near.set(b, [...(near.get(b) ?? []), a]);
  };
  for (const link of Object.values(LINKS)) join(link.from === "outside" ? "world" : link.from, link.to);
  // each place under the ground is one way from the world (the slit of the old stump, the mine of the dragons)
  for (const id of BURROW_IDS) join("world", id);
  const seen = new Map<PlaceId, number>([[from, 0]]);
  const queue: PlaceId[] = [from];
  while (queue.length > 0) {
    const here = queue.shift() as PlaceId;
    for (const next of near.get(here) ?? []) {
      if (seen.has(next)) continue;
      seen.set(next, (seen.get(here) as number) + 1);
      if (next === to) return seen.get(next) as number;
      queue.push(next);
    }
  }
  return Infinity;
}

/** the rooms, of those held, that are farther than `KEEP_DOORS` doors from the place the child is in: their libraries are to be let go of */
export function farRooms<T extends RoomId | BurrowId>(held: Iterable<T>, here: PlaceId): T[] {
  return [...held].filter((room) => doorsBetween(here, room) > KEEP_DOORS);
}
