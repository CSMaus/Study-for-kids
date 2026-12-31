/**
 * which look the game is drawn in: the old one of pixels ("classic") or the new painted one ("new"). both live side by side: the engine is one, the look is a set of pictures.
 * the player chooses it in the menu (the setting `graphics`, src/game/settings.json); the page keeps the choice here, where the world reads it when it makes its pictures.
 * with no page (the tests) the look is the old one.
 */
export type LookMode = "classic" | "new";
const KEY = "look";
const TEST_PAGE = "jsdom";
const TEST_MODE = "test";
const MODES: readonly LookMode[] = ["classic", "new"];
const isMode = (v: string | null): v is LookMode => MODES.includes(v as LookMode);

/** a true page of a browser, and not a check, whose page has no true canvas and makes everything at once */
export function truePage(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  return import.meta.env?.MODE !== TEST_MODE && !(typeof navigator !== "undefined" && navigator.userAgent.includes(TEST_PAGE));
}

export function lookMode(): LookMode {
  // (the tests are run in the old look: their page has no true canvas to paint on, and their budgets are the old look's)
  if (!truePage()) return "classic";
  try {
    const kept = window.localStorage.getItem(KEY);
    return isMode(kept) ? kept : "new";
  } catch {
    return "new";
  }
}

/** the models the world of the new look stands at once when it is made (src/look/models.ts asks for them ahead, when the page starts) */
export const MODELS_AHEAD: readonly string[] = ["tree-round-leafy", "tree-blossom-leafy", "house-game-pink-mid", "house-game-blue-mid", "bush-leafy", "bush-berry-leafy", "rock", "tuft-0", "hero-parts", "whale", "serpent", "flower-0-far", "flower-1-far", "flower-2-far", "lantern-far"];

/** keeps the choice. the pictures of the world are made once, so the page is drawn in the chosen look after it is loaded again (the caller does that) */
export function setLookMode(mode: LookMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, mode);
  } catch {
    // the choice is not kept where the page may keep nothing
  }
}
