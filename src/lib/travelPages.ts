import type { GameEvent } from "@/game/bus";
import { askDeparture, dropAsked, handOver, type HandPicture, type HandTo } from "@/world/travel/handoff";
import type { TravelEvent, TravelTint } from "@/world/travel/link";
import { seedOf } from "@/world/travel/plan";

/**
 * a change of page as a passage of cubes (world/travel/handoff.ts): the picture shown falls apart into its blocks and the next page's picture is put together from its own. the world shown
 * reads its place and the page goes on (`then`) when it is in blocks; a page with no world drawn (the menu's still picture) gives the picture itself. when no world takes the asking in a
 * moment (none is drawn) the page goes on at once, as before.
 */

/** the page goes on by itself when no world took its asking in this long (ms) */
const UNTAKEN_MS = 400;

export type PageLeave = {
  /** the world that plays the passage: the walk that is there or comes, or the next world made */
  to: HandTo;
  tint: TravelTint;
  /** the name of the way (`page:walk:sandbox`): what it plays is its own */
  way: string;
  still: boolean;
  /** the bus of the game, for the sounds of the passage (none on a page with no game) */
  say?: (e: GameEvent) => void;
  /** the still picture of the page left (the menu's), when no world draws it */
  picture?: HandPicture | null;
  /** which world reads the place left: the walk, or a world with no walk; any when not said */
  by?: "walk" | "other";
};

export function leaveByCubes(leave: PageLeave, then: () => void): void {
  const event = (e: TravelEvent) => leave.say?.({ type: "travel", what: e.what, n: e.n, step: e.step, pan: e.pan });
  const done = () => leave.say?.({ type: "travel", what: "back" });
  const seed = seedOf(leave.way);
  leave.say?.({ type: "travel", what: "away" });
  if (leave.picture) {
    handOver({ pace: "far", tint: leave.tint, seed, still: leave.still, to: leave.to, set: null, picture: leave.picture, event, done });
    then();
    return;
  }
  const asked = { pace: "far" as const, tint: leave.tint, seed, still: leave.still, to: leave.to, then, event, done, by: leave.by };
  askDeparture(asked);
  setTimeout(() => {
    if (dropAsked(asked)) then();
  }, UNTAKEN_MS);
}

/** the menu's picture as it is on the screen: the kept image of the start screen (CastleBackdrop) when it is the one shown */
export function backdropPicture(): HandPicture | null {
  if (typeof document === "undefined") return null;
  const img = document.querySelector<HTMLImageElement>('[data-slot="game-backdrop"] img');
  if (!img || !img.complete || img.naturalWidth === 0) return null;
  return { source: img, width: img.naturalWidth, height: img.naturalHeight };
}

/** whether the menu's picture is drawn live (a world of its own), which then reads itself */
export function backdropDrawn(): boolean {
  if (typeof document === "undefined") return false;
  return document.querySelector('[data-slot="game-backdrop"] canvas') !== null;
}
