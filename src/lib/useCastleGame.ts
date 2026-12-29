import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { actionOfKey } from "@/game/actions";
import { createGame } from "@/game/game";
import type { Look } from "@/game/look";
import { WHEEL, initialState, isPlaying, nameOf, takesPointer, type GameInput, type GameState } from "@/game/machine";
import { SAVE_VERSION, type HeroSave } from "@/game/save";
import { cleanValues, storedValues, type SettingValues } from "@/game/settings";
import { changeSetting, createWalkPort, freeOrientation, gameSaves, isFullscreen, isLocked, lockPointer, unlockPointer, useGameSnapshot, type GameHold } from "@/lib/castleGame";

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

/** development only: the last things that the keys and the mouse lock did, in order, to see what a browser really sends (`__game.trace()` in the console) */
const TRACE_KEEP = 40;
const traced: string[] = [];
const note = (line: string): void => {
  if (!import.meta.env.DEV) return;
  traced.push(`${Math.round(performance.now())} ${line}`);
  if (traced.length > TRACE_KEEP) traced.shift();
};

/** whether a key was pressed in a field where text is typed: the game leaves it alone (a slider is not such a field) */
export const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.isContentEditable || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || (target instanceof HTMLInputElement && target.type !== "range"));

export type CastleGame = {
  hold: GameHold;
  state: GameState;
  settings: SettingValues;
  /** how the player chose the hero to look */
  look?: Look;
  /** what was pressed: the game is told, the mouse is taken or let go, and what the game asks besides is done */
  press: (input: GameInput) => void;
  /** where the walk begins when it is entered now: where it was left, or nowhere yet */
  hero: () => HeroSave | null;
  /** the child has a walk to continue */
  hasSave: boolean;
  /** the mouse is taken for the look now */
  locked: boolean;
  /** the key that frees the mouse is held: the pointer is seen over the walk and presses what is on the screen */
  free: boolean;
};

/**
 * the game of the page. `owner` opens it in the view of a grown-up (no start screen: the fly-round at once); `kept` says the walk is the child's own and its place is saved (the view of a
 * grown-up keeps nothing of the walk); `onExit` leaves for the village.
 */
export function useCastleGame({ owner, kept, onExit }: { owner: boolean; kept: boolean; onExit: () => void }): CastleGame {
  const [made] = useState(() => {
    const saved = gameSaves.load();
    const game = createGame({ state: initialState(owner), settings: { ...cleanValues(saved.settings), fullscreen: isFullscreen() }, look: saved.look });
    return { game, port: createWalkPort(), saved };
  });
  const { game, port } = made;
  const snap = useGameSnapshot(game) ?? game.get();
  const [locked, setLocked] = useState(false);
  /** where the hero was last seen: the child's own (it is saved) and the one of the view of a grown-up (it is not) */
  const heroes = useRef<{ play: HeroSave | null; view: HeroSave | null }>({ play: made.saved.hero, view: null });
  const [hasSave, setHasSave] = useState(made.saved.hero !== null);
  const written = useRef(JSON.stringify({ hero: made.saved.hero, settings: storedValues(made.saved.settings), look: made.saved.look }));
  const live = useRef({ kept, onExit });
  const lostAt = useRef(-Infinity);
  /** the browser let the mouse go (Escape) and the menu opened: the same Escape, if the page is given it too, is not taken as a second press */
  const escapeUsed = useRef(false);
  /** the mouse was taken when its lock last changed */
  const held = useRef(false);
  /** the key that frees the mouse is held */
  const freed = useRef(false);
  const [free, setFree] = useState(false);

  useEffect(() => {
    live.current = { kept, onExit };
  });

  /** the document is written when it differs from what was written last */
  const persist = useCallback(() => {
    const doc = { version: SAVE_VERSION, hero: heroes.current.play, settings: game.get().settings, look: game.get().look } as const;
    const text = JSON.stringify({ hero: doc.hero, settings: storedValues(doc.settings), look: doc.look });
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
        // the Escape that let the mouse go has opened the menu already; the browser may hand the page that same press later, at any delay: it is not a second press until the key was let up
        note(`keydown Escape locked=${isLocked()} used=${escapeUsed.current} state=${nameOf(game.get().state)}`);
        if (escapeUsed.current) return;
        if (performance.now() - lostAt.current < SAME_PRESS) return;
        e.preventDefault();
        // Safari gives the page the Escape first, while the mouse is still taken, and may give it again: this press has opened the menu, and nothing more of it is taken until the key comes up
        const taken = isLocked();
        press({ type: "back" });
        if (taken) escapeUsed.current = true;
        note(`  -> ${nameOf(game.get().state)}`);
      } else if (found?.action.id === "wheel") {
        // the key of the quick menu opens the circle round the hero over the walk, and shuts it
        const now = game.get().state;
        if (isPlaying(now) || (now.id === "pause" && now.page === WHEEL)) {
          e.preventDefault();
          press({ type: "wheel" });
        }
      } else if (found?.action.id === "map") {
        // the key of the map: from the walk it opens the pause on the map, and on the map it goes back to the walk
        const now = game.get().state;
        if (isPlaying(now)) {
          e.preventDefault();
          press({ type: "pause" });
          press({ type: "open", page: "map" });
        } else if (now.id === "pause" && now.page === "map") {
          e.preventDefault();
          press({ type: "resume" });
        }
      } else if (found?.action.id === "fullscreen") {
        e.preventDefault();
        changeSetting(game, "fullscreen", !isFullscreen());
      }
    };
    // the press that let the mouse go ends when its key comes up (or when the mouse is pressed, or the window goes): a later Escape is a press of its own
    const up = (e: KeyboardEvent) => {
      if (actionOfKey(e.code)?.action.id !== "pause") return;
      note(`keyup Escape state=${nameOf(game.get().state)}`);
      escapeUsed.current = false;
    };
    const clear = () => {
      escapeUsed.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("pointerdown", clear);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("pointerdown", clear);
      window.removeEventListener("blur", clear);
    };
  }, [game, press]);

  /* the key that frees the mouse (Alt, Option on a Mac): while it is held in the walk the mouse is let go and the pointer is seen, so a button on the screen can be pressed; when it is
     let go the mouse is taken again. the walk goes on under it: this is no pause */
  useEffect(() => {
    const isFree = (e: KeyboardEvent) => actionOfKey(e.code)?.action.id === "free";
    const down = (e: KeyboardEvent) => {
      if (!isFree(e) || !isPlaying(game.get().state)) return;
      // a browser on Windows gives Alt to its own menu
      e.preventDefault();
      if (e.repeat || freed.current) return;
      freed.current = true;
      setFree(true);
      unlockPointer();
    };
    const up = (e: KeyboardEvent) => {
      if (!isFree(e) || !freed.current) return;
      e.preventDefault();
      freed.current = false;
      setFree(false);
      if (isPlaying(game.get().state)) lockPointer();
    };
    const lost = () => {
      freed.current = false;
      setFree(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", lost);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", lost);
    };
  }, [game]);

  /* the walk is on and the mouse is not taken (the browser refused the asking of the press that led here, as it may on the very first "play"): the next key that is pressed, and the next
     button of the mouse that is let go, ask again, so the look never has to be dragged with a button held. a browser gives the mouse to either */
  useEffect(() => {
    const again = (e: Event) => {
      if (freed.current || isLocked() || !isPlaying(game.get().state)) return;
      if (e instanceof KeyboardEvent && (["pause", "free", "wheel", "map"].includes(actionOfKey(e.code)?.action.id ?? "") || typing(e.target))) return;
      if (e instanceof PointerEvent && (e.pointerType !== "mouse" || e.altKey)) return;
      // a press on a button of the screen is that button's own
      if (e instanceof PointerEvent && e.target instanceof Element && e.target.closest("button, a, input, [role='dialog']")) return;
      lockPointer();
    };
    window.addEventListener("keydown", again);
    window.addEventListener("pointerup", again);
    return () => {
      window.removeEventListener("keydown", again);
      window.removeEventListener("pointerup", again);
    };
  }, [game]);

  /* the mouse that was taken is let go (by Escape, by another window): the pause; the tab is hidden or the window loses the focus: the pause; the page is left: the place is kept */
  useEffect(() => {
    const lock = () => {
      const now = isLocked();
      note(`pointerlockchange locked=${now} state=${nameOf(game.get().state)}`);
      setLocked(now);
      // an asking that the browser refused may tell of a change with nothing taken: that is no letting go, and no pause
      const had = held.current;
      held.current = now;
      if (!now && !had) return;
      if (now) escapeUsed.current = false;
      // let go by the key that frees it: the walk goes on
      if (!now && freed.current) return;
      if (!now) {
        lostAt.current = performance.now();
        // only the walk is paused by this: the menu was opened by our own letting go (a menu, the quick menu) and Escape was not what did it
        // and a mark set by the key itself (Safari gives the key first, then lets the mouse go) is kept, never taken away here
        escapeUsed.current = escapeUsed.current || isPlaying(game.get().state);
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
      // the page of the game is left: the screen of a phone turns freely again
      freeOrientation();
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
  /* how the hero looks was changed (the editor of the hero): it is kept at once, as a setting is */
  useEffect(() => game.bus.on("look", () => persist()), [game, persist]);

  /* development only: what the game is in, for the crawler (scripts/browser/castle-crawl.mjs). it reads, and sets a setting (`set`); a built page has no such hook */
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const hook = window as unknown as { __game?: unknown };
    hook.__game = {
      state: () => nameOf(game.get().state),
      trace: () => traced.join("\n"),
      settings: () => game.get().settings,
      // the one thing the hook changes: a setting, as the menu does it, so the check of the layout sees every look of the buttons and every set of icons in every state
      set: (id: string, value: string | number | boolean) => changeSetting(game, id, value),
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
  return { hold, state: snap.state, settings: snap.settings, look: snap.look, press, hero, hasSave, locked, free };
}
