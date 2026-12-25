import type { HeroSave } from "@/game/save";
import { gameSaves } from "@/lib/castleGame";
import { leaveByCubes } from "@/lib/travelPages";
import { SANDBOX_STAND } from "@/lib/sandboxYard";

/**
 * the way back into the game from a page the game opened (a training, the sandbox): the game says where the child was (in the walk, or in the view from above) before it leaves for the page,
 * and the round button of the page that leads to the game takes the child back there, not to the main menu. the hero's place itself is the save's (src/lib/useCastleGame.ts keeps it when the
 * game is left), so the walk begins again where the hero stood; a page that is a place of the world says where the hero stands when it comes back (the sandbox: at its sign, the owner's word
 * of 24.12.2026), and that is written into the save as the way back is taken, so a reload after it brings the hero there too. it lives in the memory of the page only: a page loaded anew
 * goes to the main menu, where "continue" brings the same place.
 */

/** where the child was in the game: the walk, or the view from above */
export type BackTo = "walk" | "above";

let waiting: { to: BackTo; stand: HeroSave | null } | null = null;
/** the way back the browser's own "back" took (the address is the game's already): the game's page takes it when it comes, as it takes `?back=` */
let arriving: BackTo | null = null;

/** the game leaves for a page of its own: the way back is kept, and where the hero stands when it comes back by it (null: where it stood) */
export function leaveGame(to: BackTo, stand: HeroSave | null = null): void {
  waiting = { to, stand };
}

/** the way back, taken once: the page that leads to the game asks it when it is pressed. a way back into the walk with a place to stand at puts the hero there in the save */
export function takeBack(): BackTo | null {
  const was = waiting;
  waiting = null;
  if (!was) return null;
  if (was.to === "walk" && was.stand) gameSaves.save({ ...gameSaves.load(), hero: was.stand });
  return was.to;
}

/** where the hero stands when it comes back from the page of the sandbox: at its sign, looking away from it, over the road (src/lib/sandboxYard.ts) */
export const fromSandbox = (): HeroSave => ({ place: "world", by: "village", x: SANDBOX_STAND.x, z: SANDBOX_STAND.z, floor: 0, yaw: SANDBOX_STAND.fromSign, pitch: 0 });

/**
 * a page the game opened is left for the game (its round button, Escape, its link "to the village", the browser's "back"): the way back is taken, and when there is one the page's picture
 * falls apart into cubes and the game's is put together (world/travel/handoff.ts) before `go`; with none (the page was opened by its address) `go` is told null at once, for the main menu
 */
export function backToGame(still: boolean, go: (back: BackTo | null) => void): void {
  const back = takeBack();
  if (!back) {
    go(null);
    return;
  }
  leaveByCubes({ to: back === "walk" ? "walk" : "new", tint: back === "walk" ? "wood" : "moon", way: `page:back:${back}`, still }, () => go(back));
}

/** the browser's "back" left the page for the game: the way back it took is kept for the game's page, which comes next */
export function arriveBack(back: BackTo | null): void {
  arriving = back;
}

/** the way back the browser's "back" took, once: the game's page asks it when it comes up on its main menu */
export function takeArriving(): BackTo | null {
  const to = arriving;
  arriving = null;
  return to;
}

/** the address of the game's first page asks to go back into the walk or the view from above (`?back=walk`), as the round button of a page writes it */
export const backOf = (search: Record<string, unknown>): BackTo | null => (search.back === "walk" || search.back === "above" ? search.back : null);
