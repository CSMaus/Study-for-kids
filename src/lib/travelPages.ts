import type { GameEvent } from "@/game/bus";
import { soundRowOf } from "@/game/sounds";
import { travelTune } from "@/lib/castleAmbience";
import { gameSaves } from "@/lib/castleGame";
import { createSoundEngine, type SoundEngine } from "@/lib/castleSound";
import { HANDOFF_MOST, askDeparture, dropAsked, handOver, type HandPicture, type HandTo } from "@/world/travel/handoff";
import type { TravelEvent, TravelTint } from "@/world/travel/link";
import { seedOf } from "@/world/travel/plan";

/**
 * a change of page as a short soft passage (world/travel/handoff.ts): the picture shown goes into a warm light with a few petals and the next page's picture comes out of it, no blocks
 * (the owner, 25.12.2026: only the ways of the map are put together from cubes; a page, the sandbox's too, opens softly). the page goes on (`then`) when the light is whole; when no world
 * takes the asking in a moment (none is drawn) the page goes on at once, as before. the name `leaveByCubes` is kept for the pages that call it.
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

/** the page of the game (its sounds are the castle's ambience); any other page plays the sounds of the passage itself */
const onGamePage = (): boolean => typeof location === "undefined" || location.pathname === "/castle" || location.pathname === "/";
const page: { engine: SoundEngine | null } = { engine: null };

/** a sound of the passage on a page with no ambience of the game (the sandbox, a house): played by an engine of its own, at the loudness of the game's effects */
function pageSound(e: Extract<GameEvent, { type: "travel" }>): void {
  const row = soundRowOf(e);
  if (!row) return;
  if (!page.engine) {
    const volume = gameSaves.load().settings.effects;
    page.engine = createSoundEngine({ volume: typeof volume === "number" ? volume : 0 });
    if (import.meta.env.DEV) (window as unknown as { __pageSound?: () => unknown }).__pageSound = () => page.engine?.counts();
  }
  // development only: what the passages of the pages played, under a name of its own (the page of the sandbox keeps `__pageSound` for its own sounds and takes it away when it goes)
  if (import.meta.env.DEV) (window as unknown as { __passageSound?: () => unknown }).__passageSound = () => page.engine?.counts();
  // the press that left the game was the player's: the browser lets this page sound
  page.engine.allow();
  page.engine.play(row.sound, row.mix, ...travelTune(e));
}

export function leaveByCubes(leave: PageLeave, then: () => void): void {
  const event = (e: TravelEvent) => {
    const said: Extract<GameEvent, { type: "travel" }> = { type: "travel", what: e.what, n: e.n, step: e.step, pan: e.pan };
    // a page with no bus of the game (the way back from the sandbox) plays them itself too
    if (onGamePage() && leave.say) leave.say(said);
    else pageSound(said);
  };
  const done = () => leave.say?.({ type: "travel", what: "back" });
  const seed = seedOf(leave.way);
  leave.say?.({ type: "travel", what: "away" });
  if (leave.picture) {
    // the breath begins on the picture itself while the next world is made (game-backdrop.css): the root is marked as in a passage; the world that takes the blocks keeps the mark
    // and puts it away when it is done, and it goes by itself if no world took them
    if (typeof document !== "undefined") {
      const root = document.documentElement;
      root.setAttribute("data-passage", "");
      setTimeout(() => root.removeAttribute("data-passage"), HANDOFF_MOST + 1000);
    }
    handOver({ pace: "soft", tint: leave.tint, seed, still: true, to: leave.to, set: null, picture: leave.picture, event, done });
    then();
    return;
  }
  const asked = { pace: "soft" as const, tint: leave.tint, seed, still: true, to: leave.to, then, event, done, by: leave.by };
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
