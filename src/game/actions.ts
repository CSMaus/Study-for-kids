import data from "./actions.json";

/**
 * the actions of the game and what they are bound to (docs/story-pack-k2-cas-fix/21-CONTROLS.md, 96-PORTABILITY.md): the game knows "move", "look", "interact", "pause", and the keys, the
 * mouse and the touches are bound to them in one file of data, actions.json. the controls, the screen "controls" and the hints are all made from it. a key is named by its place on the
 * keyboard (`code`), never by its letter, so a Russian layout walks as well; `label` is what the screen shows for it. an action that is not in the game yet is `enabled: false`: it is not
 * heard and not shown, and the task that makes it sets it true. nothing here reads the page.
 */

export type ActionId = "move" | "run" | "jump" | "look" | "turn" | "interact" | "view" | "zoom" | "pause" | "wheel" | "free" | "map" | "fullscreen" | "bare";
export type Axis = "forward" | "right" | "turn";
export type KeyBinding = { code: string; label: string; axis?: Axis; sign?: number };
export type GameAction = {
  id: ActionId;
  enabled: boolean;
  keys: KeyBinding[];
  /** how a mouse does it: the id of the text `how.<pointer>`, or null */
  pointer: string | null;
  /** how a finger does it: the id of the text `how.<touch>`, or null when a phone has no way */
  touch: string | null;
};

export const ACTIONS: readonly GameAction[] = (data as { actions: GameAction[] }).actions;

/** the actions that are in the game now */
export function enabledActions(list: readonly GameAction[] = ACTIONS): GameAction[] {
  return list.filter((a) => a.enabled);
}

/** the action a key does, with the binding, among the actions that are in the game; null for any other key */
export function actionOfKey(code: string, list: readonly GameAction[] = ACTIONS): { action: GameAction; key: KeyBinding } | null {
  for (const action of list) {
    if (!action.enabled) continue;
    const key = action.keys.find((k) => k.code === code);
    if (key) return { action, key };
  }
  return null;
}

/** whether an action is in the game */
export function isEnabled(id: ActionId, list: readonly GameAction[] = ACTIONS): boolean {
  return list.some((a) => a.id === id && a.enabled);
}

/** the sum of the keys held on each axis, each from -1 to 1 */
export function axesOf(held: Iterable<string>, list: readonly GameAction[] = ACTIONS): Record<Axis, number> {
  const sum: Record<Axis, number> = { forward: 0, right: 0, turn: 0 };
  for (const code of held) {
    const found = actionOfKey(code, list);
    if (found?.key.axis) sum[found.key.axis] += found.key.sign ?? 0;
  }
  const clamp = (v: number): number => Math.max(-1, Math.min(1, v));
  return { forward: clamp(sum.forward), right: clamp(sum.right), turn: clamp(sum.turn) };
}

/** what the screen shows for the keys of an action: each label once, in the order of the file */
export function labelsOf(action: GameAction): string[] {
  return [...new Set(action.keys.map((k) => k.label))];
}

/** the label of the first key of an action that is in the game, for a hint ("F"); null when it has no key or is not in the game */
export function keyLabel(id: ActionId, list: readonly GameAction[] = ACTIONS): string | null {
  const action = list.find((a) => a.id === id && a.enabled);
  return action?.keys[0]?.label ?? null;
}

/** the actions a device shows on the screen "controls": those in the game that the device has a way to do */
export function shownActions(touch: boolean, list: readonly GameAction[] = ACTIONS): GameAction[] {
  return enabledActions(list).filter((a) => (touch ? a.touch !== null : a.keys.length > 0 || a.pointer !== null));
}
