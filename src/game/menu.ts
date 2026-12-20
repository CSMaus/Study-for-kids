import data from "./menu.json";

/**
 * the items of the one menu of the game, from menu.json: the same list stands on the start screen and over the game (Escape opens it), so there is one menu to learn. the menu draws the list
 * and has no item of its own, so the look can be changed without the rules and an item is added by a line of data. nothing here reads the page.
 */

export type MenuDo = "play" | "page" | "overview" | "menu" | "toggle";
export type MenuItem = {
  id: string;
  do: MenuDo;
  page?: string;
  main?: boolean;
  /** where the item is shown: on the start screen only, over the game only; left out, in both */
  in?: "start" | "game";
  /** the setting an item of the circle turns to its next value, and the icon of an item of the circle */
  setting?: string;
  icon?: string;
};

const lists = data as unknown as { menu: MenuItem[]; wheel: MenuItem[] };

/** the quick menu, a circle round the hero: the things done most, one press away, in the order they stand round it (the first at the top) */
export const WHEEL_MENU: readonly MenuItem[] = lists.wheel;

export const MENU: readonly MenuItem[] = lists.menu;
/** the menu as the start screen shows it, and as it is shown over the game */
export const START_MENU: readonly MenuItem[] = MENU.filter((item) => item.in !== "game");
export const PAUSE_MENU: readonly MenuItem[] = MENU.filter((item) => item.in !== "start");

/** the pages a list of the menu opens, in the order of its items */
export function pagesOf(list: readonly MenuItem[] = PAUSE_MENU): string[] {
  return list.flatMap((item) => (item.do === "page" && item.page ? [item.page] : []));
}
