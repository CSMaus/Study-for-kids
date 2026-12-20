import { useEffect } from "react";
import { gameSaves } from "@/lib/castleGame";

/**
 * the look of the game on every page (docs/story-pack-k2-cas-fix/30-GAME-SCREEN.md, section 3): the app is a game, so the document always says so (data-theme="game") with the two choices
 * of the player (the look of the buttons, the set of icons), and the kit's sheet (ui-kit/src/components/game-menu.css) draws every part of every page by it: no bar of a site, no panel at
 * the side. the shell sets the look once from what the game keeps (`useGameLook`); the page of the game sets the two choices again when the player changes them (`useGameTheme`).
 */
function wear(buttons: "leaf" | "frame", icons: "silhouette" | "pixel"): void {
  const root = document.documentElement;
  root.dataset.theme = "game";
  root.dataset.buttons = buttons;
  root.dataset.icons = icons;
}

/** the shell: every page wears the look of the game, with the choices that were kept */
export function useGameLook(): void {
  useEffect(() => {
    const kept = gameSaves.load().settings;
    wear(kept.buttons === "frame" ? "frame" : "leaf", kept.icons === "pixel" ? "pixel" : "silhouette");
  }, []);
}

/** the page of the game: the two choices of the player as they are now */
export function useGameTheme(buttons: "leaf" | "frame", icons: "silhouette" | "pixel"): void {
  useEffect(() => wear(buttons, icons), [buttons, icons]);
}
