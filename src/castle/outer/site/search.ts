import { ANNEX_IDS, STAGE_IDS } from "../../ids";
import { VIEW_NAMES, WALK_NAMES, type OuterViewName, type WalkName } from "../castle/data";
import { annexesOf } from "../castle/search";

/**
 * what the viewer page of the site asks of its address, for the sheets that are looked at: how many stages of the castle are built (0 is the empty site with its marks, 20 the whole castle),
 * which annexes, the night, the camera, whether the picture is still, whether a new stage grows. the page is a tool of development, so its names are plain ids and not texts of the app. any
 * address gives a picture: what is not one of the known names is taken for the usual.
 */

export const SITE_PAGE = {
  title: "castle-site",
  stage: "stage",
  annexes: "annexes",
  cameras: "camera",
  light: "light",
  day: "day",
  night: "night",
  still: "still",
  grow: "grow",
} as const;

/** the cameras of the site: the village's own, the castle's fly-round and walks (the castle's own page has them), and the site's: from above on the wood and the path, on foot in the wood, at the gate's posts, at the sign */
export const SITE_VIEW_NAMES = ["wood-top", "path", "posts", "sign", "site-top"] as const;
export type SiteViewName = (typeof SITE_VIEW_NAMES)[number];
export const SITE_CAMERAS = ["village", ...SITE_VIEW_NAMES, ...VIEW_NAMES, ...WALK_NAMES] as const;
export type SiteCamera = "village" | SiteViewName | OuterViewName | WalkName;

export type SiteSearch = { stage: number; annexes: string; night: boolean; camera: SiteCamera; still: boolean; grow: boolean };

const flag = (value: unknown, fallback: boolean): boolean => {
  if (value === true || value === "true" || value === "1" || value === 1) return true;
  if (value === false || value === "false" || value === "0" || value === 0) return false;
  return fallback;
};

export function siteSearch(search: Record<string, unknown>): SiteSearch {
  const stage = Math.round(Number(search.stage ?? 0));
  return {
    stage: Number.isFinite(stage) ? Math.max(0, Math.min(STAGE_IDS.length, stage)) : 0,
    annexes: annexesOf(search.annexes).join(","),
    night: flag(search.night, false),
    camera: SITE_CAMERAS.find((c) => c === search.camera) ?? "village",
    still: flag(search.still, false),
    grow: flag(search.grow, false),
  };
}

/** the annexes with this one added or taken away, as the text of an address */
export function toggledAnnex(annexes: string, id: (typeof ANNEX_IDS)[number]): string {
  const list = annexesOf(annexes);
  return (list.includes(id) ? list.filter((a) => a !== id) : [...list, id]).join(",");
}
