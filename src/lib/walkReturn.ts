/**
 * the way back into the game from a page the game opened (a training, the sandbox): the game says where the child was (in the walk, or in the view from above) before it leaves for the page,
 * and the round button of the page that leads to the game takes the child back there, not to the main menu. the hero's place itself is the save's (src/lib/useCastleGame.ts keeps it when the
 * game is left), so the walk begins again where the hero stood. it lives in the memory of the page only: a page loaded anew goes to the main menu, where "continue" brings the same place.
 */

/** where the child was in the game: the walk, or the view from above */
export type BackTo = "walk" | "above";

let waiting: BackTo | null = null;

/** the game leaves for a page of its own: the way back is kept */
export function leaveGame(to: BackTo): void {
  waiting = to;
}

/** the way back, taken once: the page that leads to the game asks it when it is pressed */
export function takeBack(): BackTo | null {
  const to = waiting;
  waiting = null;
  return to;
}

/** the address of the game's first page asks to go back into the walk or the view from above (`?back=walk`), as the round button of a page writes it */
export const backOf = (search: Record<string, unknown>): BackTo | null => (search.back === "walk" || search.back === "above" ? search.back : null);
