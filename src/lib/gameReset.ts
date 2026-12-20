import { CASTLE_NAME } from "@/castle/state/shape";
import { GAME_NAME } from "@/lib/castleGame";
import { PROGRESS_NAME } from "@/lib/lessons";
import { useStore } from "@/lib/store";

/**
 * starting over (the page "saves" of the start screen): the houses of the village, the castle, or the whole game. what the app keeps only grows when it is written (two tabs are joined, lib/store.ts),
 * so a start over is the one write that takes the record as it is given: the records that begin again are left out of it, the rest and the settings stay. the settings of the game (the look
 * of the buttons, the sound) are kept; the place of the hero goes with the castle, because it may stand in a room that is no longer there. the account of examples seen stays: it is what the
 * device has shown, not what was built.
 */
export type StartOver = "all" | "houses" | "castle";

export function startOver(what: StartOver): boolean {
  const { progress, settings, restore } = useStore.getState();
  const next: Record<string, unknown> = { ...progress };
  if (what !== "castle") delete next[PROGRESS_NAME];
  if (what !== "houses") {
    delete next[CASTLE_NAME];
    const game = next[GAME_NAME];
    if (typeof game === "object" && game !== null) next[GAME_NAME] = { ...game, hero: null };
  }
  return restore(next, settings);
}
