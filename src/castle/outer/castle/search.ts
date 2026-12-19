import { ANNEX_IDS, STAGE_IDS, type AnnexId } from "../../ids";
import { VIEW_NAMES, WALK_NAMES, type OuterViewName, type WalkName, type PartId } from "./data";

/**
 * what the viewer page of the castle seen from outside asks of its address, for the sheets that are looked at: how many stages are built (0 to 20), which annexes, the night,
 * the camera, whether the picture is still, whether a new stage grows. the page is a tool of development, so its names are plain ids and not texts of the app. every part is kept when it is
 * one of the known ones and dropped when it is not, so any address gives a picture.
 */

export const OUTER = {
  title: "castle-outer",
  stage: "stage",
  annexes: "annexes",
  cameras: "camera",
  light: "light",
  day: "day",
  night: "night",
  still: "still",
  grow: "grow",
} as const;

export const CAMERAS = ["village", ...VIEW_NAMES, ...WALK_NAMES] as const;
export type OuterCamera = "village" | OuterViewName | WalkName;

/** `annexes` is the ids of the annexes with commas between, or "all", or nothing: it is kept as that text so the address can be written by hand */
export type OuterSearch = { stage: number; annexes: string; night: boolean; camera: OuterCamera; still: boolean; grow: boolean };

const flag = (value: unknown, fallback: boolean): boolean => {
  if (value === true || value === "true" || value === "1" || value === 1) return true;
  if (value === false || value === "false" || value === "0" || value === 0) return false;
  return fallback;
};

/** the annexes a text names: "all", or ids with commas between, or none; each at most once, in their order */
export function annexesOf(value: unknown): AnnexId[] {
  if (value === "all") return [...ANNEX_IDS];
  if (typeof value !== "string") return [];
  const names = value.split(",");
  return ANNEX_IDS.filter((id) => names.includes(id));
}

export function outerSearch(search: Record<string, unknown>): OuterSearch {
  const stage = Math.round(Number(search.stage ?? STAGE_IDS.length));
  return {
    stage: Number.isFinite(stage) ? Math.max(0, Math.min(STAGE_IDS.length, stage)) : STAGE_IDS.length,
    annexes: annexesOf(search.annexes).join(","),
    night: flag(search.night, false),
    camera: CAMERAS.find((c) => c === search.camera) ?? "front",
    still: flag(search.still, false),
    grow: flag(search.grow, false),
  };
}

/** the parts that stand when `stage` stages are built, with the annexes: the first `stage` of the twenty, in their order */
export function partsOf(stage: number, annexes: readonly AnnexId[]): PartId[] {
  return [...STAGE_IDS.slice(0, stage), ...annexes];
}

/** the annexes with this one added or taken away, as the text of an address */
export function toggled(annexes: string, id: AnnexId): string {
  const list = annexesOf(annexes);
  return (list.includes(id) ? list.filter((a) => a !== id) : [...list, id]).join(",");
}
