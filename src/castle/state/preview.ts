import { ANNEX_IDS, CHEST_ROOMS, ROOM_IDS, STAGE_IDS, type RoomId } from "../ids";
import type { CastleState } from "../types";
import { emptyCastle } from "./shape";
import { SEALED_DOORS } from "./rules";

/**
 * the three states that the sheets of the small map are made of, and the reading of the address of the page of development that shows them (`/castle-unlock`): nothing built, all built and
 * nothing opened, all opened. the page exists only in development.
 */

export const PREVIEW_STATES = ["none", "built", "all"] as const;
export type PreviewName = (typeof PREVIEW_STATES)[number];

export function previewState(name: PreviewName): CastleState {
  const built: CastleState = { ...emptyCastle(), built: [...STAGE_IDS], dragonAt: "nest" };
  if (name === "none") return emptyCastle();
  if (name === "built") return built;
  return { ...built, annexes: [...ANNEX_IDS], unsealed: [...SEALED_DOORS], chests: [...CHEST_ROOMS], finds: [...CHEST_ROOMS] };
}

export type PreviewSearch = { state: PreviewName; open: boolean; here: RoomId | null; press: boolean };

export function previewSearch(search: Record<string, unknown>): PreviewSearch {
  const state = PREVIEW_STATES.find((name) => name === search.state) ?? "none";
  const here = ROOM_IDS.find((room) => room === search.here) ?? null;
  return { state, open: search.open === true || search.open === "true", here, press: search.press === true || search.press === "true" };
}
