import { ANNEX_IDS, ROOM_IDS, type AnnexId, type RoomId } from "../ids";
import type { PlaceId } from "./place";

/**
 * what the page of the walk (a tool of development, like the gallery) asks of its address, for the sheets that are looked at and the bot that walks: the place the walk begins in, the door one comes
 * in by, how many stages of the castle are built, which annexes, whether the seals are off and the chests opened, the evening, whether it is still, whether the village is empty. every part is kept
 * when it is one of the known ones and dropped when it is not, so any address gives a picture.
 */

export const WALK_PAGE = { title: "castle-walk" } as const;

export type WalkSearch = {
  place: PlaceId;
  /** the door one comes in by, or `village` for the world */
  by: string;
  stages: number;
  annexes: readonly AnnexId[];
  done: boolean;
  evening: boolean;
  still: boolean;
  empty: boolean;
};

const MOST_STAGES = 20;

const flag = (value: unknown, fallback: boolean): boolean => {
  if (value === true || value === "true" || value === "1" || value === 1) return true;
  if (value === false || value === "false" || value === "0" || value === 0) return false;
  return fallback;
};

export function walkSearch(search: Record<string, unknown>): WalkSearch {
  const place: PlaceId = search.place === "world" ? "world" : (ROOM_IDS.find((id: RoomId) => id === search.place) ?? "world");
  const stages = Math.round(Number(search.stages ?? MOST_STAGES));
  const names = typeof search.annexes === "string" ? search.annexes.split(",") : [];
  return {
    place,
    by: typeof search.by === "string" ? search.by : "village",
    stages: Number.isFinite(stages) ? Math.max(0, Math.min(MOST_STAGES, stages)) : MOST_STAGES,
    annexes: search.annexes === "all" || search.annexes === undefined ? [...ANNEX_IDS] : ANNEX_IDS.filter((id) => names.includes(id)),
    done: flag(search.done, true),
    evening: flag(search.evening, false),
    still: flag(search.still, false),
    empty: flag(search.empty, false),
  };
}
