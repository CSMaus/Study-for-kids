/**
 * a piece of the app that is no longer on the site. the app is brought in pieces (the editor of the hero, the walk, the world, each page), each when it is first needed, and each under a
 * name that changes with every publishing. a page that was opened before the site was published again (a tab left open, the game on the home screen of a phone) still asks for the pieces
 * by their old names, and the site has none of them: the piece fails, and the page showed "something went wrong" for good. the cure is the page brought again, which takes the new names;
 * once only, so a piece that fails for another reason (no network) ends in the notice and not in a page that is brought again for ever.
 */

export const PIECE_KEY = "kids_piece_reload";
/** a second failure within this time of the first is not answered by bringing the page again, ms */
export const PIECE_GAP = 60000;

/** whether the error says that a piece of the app could not be brought: the words of Chrome, of Firefox and of Safari, and of the sheet of a piece */
export function isMissingPiece(error: unknown): boolean {
  const text = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(text);
}

type Doing = { store?: Pick<Storage, "getItem" | "setItem"> | null; now?: number; reload?: () => void };

/** brings the page again for a piece that is missing, when it was not done just now; says whether it did. a browser that gives no storage cannot remember that it did, so there it does not */
export function reloadForPiece(error: unknown, doing: Doing = {}): boolean {
  if (!isMissingPiece(error)) return false;
  try {
    const store = doing.store === undefined ? window.sessionStorage : doing.store;
    if (!store) return false;
    const now = doing.now ?? Date.now();
    const last = Number(store.getItem(PIECE_KEY));
    if (Number.isFinite(last) && last > 0 && now - last < PIECE_GAP) return false;
    store.setItem(PIECE_KEY, String(now));
    // the write is read back: a storage that keeps nothing would bring the page again without end
    if (store.getItem(PIECE_KEY) !== String(now)) return false;
    (doing.reload ?? (() => window.location.reload()))();
    return true;
  } catch {
    return false;
  }
}
