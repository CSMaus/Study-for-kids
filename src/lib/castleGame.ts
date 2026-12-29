import { createContext, useContext, useSyncExternalStore } from "react";
import type { Game, GameSnapshot } from "@/game/game";
import { createSaves, type HeroSave, type Saves } from "@/game/save";
import { isPhoneScreen, type SettingValue } from "@/game/settings";
import { useStore } from "@/lib/store";

/**
 * the game of the castle on the page: where its save lies, how a component reaches the game, and the few things only a browser can do for it (take the mouse, fill the screen). the rules are in
 * src/game/ and read nothing of the page; this file is the side of them that does.
 *
 * the save is one record, `game`, in the progress of the store of the app, beside `castle` (what is built and opened, kept as before and not touched here): on the device and nowhere else.
 * the game reaches it only through `gameSaves` (save and load), so another place to keep it is another backend given here.
 */

export const GAME_NAME = "game";

export const gameSaves: Saves = createSaves({
  read: () => useStore.getState().progress[GAME_NAME],
  write: (doc) => {
    useStore.getState().setProgress(GAME_NAME, doc);
    return true;
  },
});

/** what the walk gives the game while it is on the screen: where the hero is (for the save) and the standing up. the walk attaches its own when it is made and detaches them when it goes */
export type WalkPort = {
  pose(): HeroSave | null;
  /** where the hero is this moment, also in a place that is not kept (under the ground, where `pose` is the way out above) */
  here(): HeroSave | null;
  stand(): void;
  attach(walk: WalkOfPort): void;
  detach(): void;
};
type WalkOfPort = { pose: () => HeroSave | null; here: () => HeroSave | null; stand: () => void };

export function createWalkPort(): WalkPort {
  let walk: WalkOfPort | null = null;
  return {
    pose: () => walk?.pose() ?? null,
    here: () => walk?.here() ?? null,
    stand: () => walk?.stand(),
    attach(next) {
      walk = next;
    },
    detach() {
      walk = null;
    },
  };
}

export type GameHold = { game: Game; port: WalkPort; /** the walk is the child's own and is kept (the view of a grown-up keeps nothing) */ kept: boolean };

/** the game of the page, for the parts that lie deep in it (the controls over the picture of the walk); null on a page that has no game (the pages of development) */
export const GameContext = createContext<GameHold | null>(null);

export function useGameHold(): GameHold | null {
  return useContext(GameContext);
}

const NOTHING: GameSnapshot | null = null;

/** the state and the settings of the game, drawn again when they change; null on a page that has no game */
export function useGameSnapshot(game: Game | null | undefined): GameSnapshot | null {
  return useSyncExternalStore(
    (listener) => (game ? game.subscribe(listener) : () => {}),
    () => (game ? game.get() : NOTHING),
  );
}

/* ---------- what only a browser can do ---------- */

/** whether the screen is touched (a coarse pointer): the game then shows its buttons for a finger, and takes no mouse */
export const isTouch = (): boolean => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;

/** whether the device is a phone (a finger, and the short side of the screen is a phone's): only there is the game held sideways, and only there is the setting of it shown */
export const isPhone = (): boolean => typeof window !== "undefined" && isPhoneScreen(isTouch(), window.screen?.width ?? 0, window.screen?.height ?? 0);

/** whether the screen is held upright (taller than wide) now */
export const isUpright = (): boolean => typeof window !== "undefined" && window.matchMedia?.("(orientation: portrait)").matches === true;

/** the turning of the screen, as a browser may let a page fix it (Chrome on Android, and only while the page fills the screen; Safari on the iPhone has none) */
type Turning = { lock?: (to: string) => Promise<void>; unlock?: () => void };
const turningOf = (): Turning | null => (typeof screen !== "undefined" ? ((screen as unknown as { orientation?: Turning }).orientation ?? null) : null);

/**
 * holds a phone sideways (the setting "orientation" is "landscape"): the page fills the screen and the screen is fixed sideways. a browser does both only in answer to a press (Play), and
 * may do neither (Safari on the iPhone; a refusal): nothing is said to the child then, and the game shows the hint to turn the phone while it is held upright (CastleTurnHint).
 */
export function holdLandscape(): void {
  if (!isPhone()) return;
  const turning = turningOf();
  if (!turning?.lock) return;
  const fix = () => {
    try {
      turning.lock?.("landscape").catch(() => {});
    } catch {
      // refused: the hint asks the child to turn the phone
    }
  };
  if (isFullscreen() || !canFullscreen()) {
    fix();
    return;
  }
  try {
    const asked = document.documentElement.requestFullscreen() as unknown;
    if (asked instanceof Promise) asked.then(fix, () => {});
    else fix();
  } catch {
    // refused: the screen turns as the phone is held
  }
}

/** lets the screen turn as the phone is held again (the full screen is left as it is) */
export function freeOrientation(): void {
  try {
    turningOf()?.unlock?.();
  } catch {
    // nothing was fixed
  }
}

/** whether the hint to turn the phone stands over the walk: a phone, held upright, while the game asks for it sideways (when the screen could be fixed sideways, it is not upright) */
export const needsTurn = (phone: boolean, upright: boolean, orientation: unknown): boolean => phone && upright && orientation === "landscape";

/** whether the device can fill its screen with a page (a phone of one maker cannot) */
export const canFullscreen = (): boolean => typeof document !== "undefined" && document.fullscreenEnabled === true;

/** whether the page was opened from the home screen of the device (it has no bars of a browser then): the iPhone says so by `navigator.standalone`, the others by the way the page is shown */
export const isStandalone = (): boolean =>
  typeof window !== "undefined" &&
  ((navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.("(display-mode: standalone)").matches === true || window.matchMedia?.("(display-mode: fullscreen)").matches === true);

/**
 * whether the settings say, where the setting of the full screen would stand, that the game opens in full screen from the home screen: a screen that is touched, a browser that cannot
 * fill the screen with a page (Safari on the iPhone has no such thing), and a page not opened from the home screen yet
 */
export const homeScreenHint = (touch: boolean, fullscreen: boolean, standalone: boolean): boolean => touch && !fullscreen && !standalone;

export const isFullscreen = (): boolean => typeof document !== "undefined" && document.fullscreenElement !== null && document.fullscreenElement !== undefined;

/** whether the mouse is taken for the look now */
export const isLocked = (): boolean => typeof document !== "undefined" && document.pointerLockElement !== null && document.pointerLockElement !== undefined;

/**
 * takes the mouse for the look: the pointer is hidden and the camera turns with no button held. a browser gives it only in answer to a press, and may refuse (too soon after it was let go, or
 * a browser that has none): the walk then goes on with the look dragged, and the next press on the picture asks again. a screen that is touched has no mouse to take.
 */
export function lockPointer(): void {
  if (isTouch() || isLocked() || typeof document === "undefined") return;
  try {
    const asked = document.body.requestPointerLock?.() as unknown;
    if (asked instanceof Promise) asked.catch(() => {});
  } catch {
    // refused: the look is dragged
  }
}

export function unlockPointer(): void {
  if (!isLocked()) return;
  try {
    document.exitPointerLock();
  } catch {
    // nothing was taken
  }
}

/** fills the screen with the page, or gives it back; a browser that refuses changes nothing, and the setting shows what the screen really is */
export function setFullscreen(on: boolean): void {
  if (!canFullscreen() || on === isFullscreen()) return;
  try {
    const asked = (on ? document.documentElement.requestFullscreen() : document.exitFullscreen()) as unknown;
    if (asked instanceof Promise) asked.catch(() => {});
  } catch {
    // refused
  }
}

/**
 * the settings whose value is the browser's and not the game's: a change of one asks the browser, and the game is told the value when the browser has changed it (the page hears the
 * browser's own event and sets it). every other setting is set in the game at once, and whoever acts on it reads it there.
 */
export const SYSTEM_SETTINGS: Readonly<Record<string, (value: SettingValue) => void>> = {
  fullscreen: (value) => setFullscreen(value === true),
};

/** changes a setting from the menu: a setting of the browser asks the browser, any other is set in the game */
export function changeSetting(game: Game, id: string, value: SettingValue): void {
  const system = SYSTEM_SETTINGS[id];
  if (system) system(value);
  else game.set(id, value);
  // the turning of a phone is the game's setting and the browser's doing: "landscape" holds it sideways again (the press in the menu lets the browser), "any" lets it turn
  if (id === "orientation") {
    if (value === "landscape") holdLandscape();
    else freeOrientation();
  }
}
