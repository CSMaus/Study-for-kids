import { VIEW_NAMES, type ViewName } from "../types";
import type { StateName } from "./states";

/**
 * what the dragon's page asks of its address, for the sheets that are looked at: the state of the dragon, the second of that state to hold it at (a moment of a
 * flight, a moment of the fire), the camera (the four of the nest, and three round the dragon: from the side, from the front, from above), the evening, whether
 * the picture is still (less motion, a clock that stands). the page is a tool of development, so its names are plain ids and not texts of the app. every part is
 * kept when it is one of the known ones and dropped when it is not, so any address gives a picture.
 */

export const DRAGON_PAGE = {
  title: "dragon",
  states: "states",
  flights: "flights",
  views: "views",
  light: "light",
  motion: "motion",
  day: "day",
  evening: "evening",
  still: "still",
  auto: "auto",
  world: "world",
  nest: "nest",
  hop: "hop",
  mode: "mode",
} as const;

export const ROUND_VIEWS = ["side", "front", "above", "wide"] as const;
export type RoundView = (typeof ROUND_VIEWS)[number];
export type PageView = ViewName | RoundView;
export const PAGE_VIEWS: readonly PageView[] = [...VIEW_NAMES, ...ROUND_VIEWS];

/** the states a sheet asks for by name: those of rest and the flights of the nest (leaving; the way back by the edge, with the moment in it) */
export const PAGE_STATES: readonly StateName[] = ["alert", "stand", "look", "lie", "sleep", "stretch", "fire", "fire2"];
export const PAGE_FLIGHTS: readonly StateName[] = ["leave", "arrive", "circle"];

/** the radius of the half circle of the way in on the page, in units of the body: 40 blocks of the world at the size of the dragon on the tower (0.36) */
export const CIRCLE_RADIUS = 111;

export type PageMode = "nest" | "world";
/**
 * `from` is the state the dragon rests in before `state`, so that a change (lying to sleep, sleep to stretch) is shown from its beginning; `t` is the second of the
 * change to hold the dragon at, counted from its beginning; `play` lets the change run in the time of the frames from the second `t` (0 when left out) instead of
 * holding it; `back` is the flight in the world from the meadow to the tower instead of from the tower to the meadow.
 */
export type DragonSearch = { mode: PageMode; state: StateName | "auto"; from?: StateName; t?: number; play: boolean; back: boolean; view: PageView; evening: boolean; still: boolean };

const flag = (value: unknown, fallback: boolean): boolean => {
  if (value === true || value === "true" || value === "1" || value === 1) return true;
  if (value === false || value === "false" || value === "0" || value === 0) return false;
  return fallback;
};

export function dragonSearch(search: Record<string, unknown>): DragonSearch {
  const known: readonly (StateName | "auto")[] = ["auto", ...PAGE_STATES, ...PAGE_FLIGHTS];
  const t = Number(search.t);
  const held = search.t !== undefined && search.t !== null && search.t !== "" && Number.isFinite(t) && t >= 0;
  const from = PAGE_STATES.find((s) => s === search.from);
  return {
    mode: search.mode === "world" ? "world" : "nest",
    state: known.find((s) => s === search.state) ?? "auto",
    ...(from ? { from } : {}),
    ...(held ? { t } : {}),
    play: flag(search.play, false),
    back: flag(search.back, false),
    view: PAGE_VIEWS.find((v) => v === search.view) ?? "main",
    evening: flag(search.evening, false),
    still: flag(search.still, false),
  };
}

/** the angle of the wide view (the driver of the page holds it, with the planes), and how much higher the camera stands over a picture that is taller than it is wide, so that the width is held as well as the height */
export const WIDE_FOV = 50;
export const wideLift = (aspect: number): number => Math.max(1, 1.05 / aspect);

/** a camera round the dragon, where `at` is the middle of its body: how far, how high, and which way it looks from */
export function roundView(name: RoundView, at: readonly [number, number, number]): { position: [number, number, number]; target: [number, number, number] } {
  const [x, y, z] = at;
  const FAR = 48;
  const UP = 4;
  const HIGH = 64;
  const EDGE = 0.1;
  // straight down from high above the middle of the half circle of the way in, which lies 118 to 229 west of the nest and 0 to 222 south of the line of the landing (the dragon is not in the middle
  // of it: the camera stands where the circle is). at this height the picture holds, with the dragon's wings, the circle, the straight way in and the edge of the tower, whatever the shape of the page
  if (name === "wide") return { position: [-120, 440, 125], target: [-120, 0, 115] };
  if (name === "side") return { position: [x, y + UP, z + FAR], target: [x, y, z] };
  if (name === "front") return { position: [x + FAR, y + UP, z], target: [x, y, z] };
  return { position: [x, y + HIGH, z + EDGE], target: [x, y, z] };
}
