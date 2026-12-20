import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { actionOfKey } from "@/game/actions";
import { createGame } from "@/game/game";
import { initialState, isPlaying, nameOf, takesPointer, type GameInput, type GameState } from "@/game/machine";
import { SAVE_VERSION, type HeroSave } from "@/game/save";
import { cleanValues, storedValues, type SettingValues } from "@/game/settings";
import { changeSetting, createWalkPort, gameSaves, isFullscreen, isLocked, lockPointer, unlockPointer, useGameSnapshot, type GameHold } from "@/lib/castleGame";

/**
 * the game of the castle held by its page: the hook makes the game (src/game/game.ts) and does for it what only a page can. it hears the keys of the game itself on the window, in every state
 * (Escape goes a step back or opens the pause, the key of the full screen); takes the mouse on a press that leads into the walk and lets it go under a menu; opens the pause when the mouse is
 * let go, the tab is hidden or the window loses the focus; keeps where the hero is and the settings through the save (src/lib/castleGame.ts), so a reload brings the child back. what comes
 * after what is the machine's (src/game/machine.ts): nothing here decides a state.
 */

/** how often the place of the hero is kept while it walks, in milliseconds */
const KEEP_EVERY = 1500;
/** a browser lets the mouse go on Escape and may give the page the key as well: an Escape that comes this soon after the mouse was let go is the same press, and is not taken twice */
const SAME_PRESS = 300;

/** whether a key was pressed in a field where text is typed: the game leaves it alone (a slider is not such a field) */
const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || (target instanceof HTMLInputElement && target.type !== "range"));

export type CastleGame = {
  hold: GameHold;
  state: GameState;
  settings: SettingValues;
  /** what was pressed: the game is told, the mouse is taken or let go, and what the game asks besides is done */
  press: (input: GameInput) => void;
  /** where the walk begins when it is entered now: where it was left, or nowhere yet */
  hero: () => HeroSave | null;
  /** the child has a walk to continue */
  hasSave: boolean;
  /** the mouse is taken for the look now */
  locked: boolean;
};

/**
 * the game of the page. `owner` opens it in the view of a grown-up (no start screen: the fly-round at once); `kept` says the walk is the child's own and its place is saved (the view of a
 * grown-up keeps nothing of the walk); `onExit` leaves for the village.
 */
export function useCastleGame({ owner, kept, onExit }: { owner: boolean; kept: boolean; onExit: () => void }): CastleGame {
  const [made] = useState(() => {
    const saved = gameSaves.load();
    const game = createGame({ state: initialState(owner), settings: { ...cleanValues(saved.settings), fullscreen: isFullscreen() } });
    return { game, port: createWalkPort(), saved };
  });
  const { game, port } = made;
  const snap = useGameSnapshot(game) ?? game.get();
  const [locked, setLocked] = useState(false);
  /** where the hero was last seen: the child's own (it is saved) and the one of the view of a grown-up (it is not) */
  const heroes = useRef<{ play: HeroSave | null; view: HeroSave | null }>({ play: made.saved.hero, view: null });
  const [hasSave, setHasSave] = useState(made.saved.hero !== null);
  const written = useRef(JSON.stringify({ hero: made.saved.hero, settings: storedValues(made.saved.settings) }));
  const live = useRef({ kept, onExit });
  const lostAt = useRef(-Infinity);

  useEffect(() => {
    live.current = { kept, onExit };
  });

  /** the document is written when it differs from what was written last */
  const persist = useCallback(() => {
    const doc = { version: SAVE_VERSION, hero: heroes.current.play, settings: game.get().settings } as const;
    const text = JSON.stringify({ hero: doc.hero, settings: storedValues(doc.settings) });
    if (text === written.current) return;
    if (gameSaves.save(doc)) written.current = text;
  }, [game]);

  /** where the hero is now is remembered, and kept when the walk is the child's own */
  const capture = useCallback(() => {
    const pose = port.pose();
    if (!pose) return;
    if (live.current.kept) {
      heroes.current.play = pose;
      setHasSave(true);
      persist();
    } else heroes.current.view = pose;
  }, [port, persist]);

  const press = useCallback(
    (input: GameInput) => {
      const before = game.get().state;
      if (isPlaying(before) || before.id === "pause") capture();
      const effects = game.send(input);
      const after = game.get().state;
      // the mouse is asked for by the press that leads into the walk (a browser gives it only to a press); when the walk has come, nothing was pressed, and it is not asked for again
      if (!takesPointer(after)) unlockPointer();
      else if (input.type !== "ready") lockPointer();
      // a browser lets a page sound only after a press: the press that leads into the walk is that press
      if (!isPlaying(before) && takesPointer(after)) game.bus.emit({ type: "audio.allowed" });
      for (const effect of effects) {
        if (effect === "stand") port.stand();
        else live.current.onExit();
      }
    },
    [game, port, capture],
  );

  /* the keys of the game itself, heard on the window in every state: Escape goes back or opens the pause, and the key of the full screen */
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      const found = actionOfKey(e.code);
      if (found?.action.id === "pause") {
        if (performance.now() - lostAt.current < SAME_PRESS) return;
        e.preventDefault();
        press({ type: "back" });
      } else if (found?.action.id === "fullscreen") {
        e.preventDefault();
        changeSetting(game, "fullscreen", !isFullscreen());
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [game, press]);

  /* the mouse that was taken is let go (by Escape, by another window): the pause; the tab is hidden or the window loses the focus: the pause; the page is left: the place is kept */
  useEffect(() => {
    const lock = () => {
      const now = isLocked();
      setLocked(now);
      if (!now) {
        lostAt.current = performance.now();
        press({ type: "pause" });
      }
    };
    const hide = () => {
      if (document.hidden) press({ type: "pause" });
    };
    // the window lost the focus (another window was chosen): the keys no longer come here
    const blur = () => press({ type: "pause" });
    const leave = () => capture();
    const screen = () => game.set("fullscreen", isFullscreen());
    document.addEventListener("pointerlockchange", lock);
    document.addEventListener("visibilitychange", hide);
    document.addEventListener("fullscreenchange", screen);
    window.addEventListener("blur", blur);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("pointerlockchange", lock);
      document.removeEventListener("visibilitychange", hide);
      document.removeEventListener("fullscreenchange", screen);
      window.removeEventListener("blur", blur);
      window.removeEventListener("pagehide", leave);
      leave();
      unlockPointer();
    };
  }, [game, press, capture]);

  /* while the hero walks its place is kept every little while, so a reload brings it back there */
  const playing = isPlaying(snap.state);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(capture, KEEP_EVERY);
    return () => window.clearInterval(timer);
  }, [playing, capture]);

  /* a setting was changed: it is kept at once */
  useEffect(() => game.bus.on("setting", () => persist()), [game, persist]);

  /* development only: what the game is in, for the crawler (scripts/browser/castle-crawl.mjs). it only reads; a built page has no such hook */
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const hook = window as unknown as { __game?: unknown };
    hook.__game = {
      state: () => nameOf(game.get().state),
      settings: () => game.get().settings,
      events: () => game.bus.counts(),
      eventCount: () => game.bus.count(),
      locked: () => isLocked(),
      saved: () => gameSaves.load(),
    };
    return () => {
      delete hook.__game;
    };
  }, [game]);

  const hold = useMemo<GameHold>(() => ({ game, port, kept }), [game, port, kept]);
  const hero = useCallback(() => (live.current.kept ? heroes.current.play : heroes.current.view), []);
  return { hold, state: snap.state, settings: snap.settings, press, hero, hasSave, locked };
}
