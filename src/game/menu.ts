import data from "./menu.json";

/**
 * the items of the start screen and of the pause (docs/story-pack-k2-cas-fix/20-MENU.md), from menu.json: the menu draws the list and has no item of its own, so the look can be changed
 * without the rules and an item is added by a line of data. nothing here reads the page.
 */

export type MenuDo = "play" | "resume" | "page" | "overview" | "exit";
export type MenuItem = { id: string; do: MenuDo; page?: string; main?: boolean };

const lists = data as unknown as { start: MenuItem[]; pause: MenuItem[] };

export const START_MENU: readonly MenuItem[] = lists.start;
export const PAUSE_MENU: readonly MenuItem[] = lists.pause;

/** the pages the pause has, in the order of its items */
export function pagesOf(list: readonly MenuItem[] = PAUSE_MENU): string[] {
  return list.flatMap((item) => (item.do === "page" && item.page ? [item.page] : []));
}
