import { useCallback, useEffect, useRef } from "react";
import { gameBus, type GameEvent } from "@/game/bus";
import { soundRowOf } from "@/game/sounds";
import { stingOf } from "@/game/soundscape";
import { gameSaves } from "@/lib/castleGame";
import { createSoundEngine, type SoundEngine } from "@/lib/castleSound";
import { createSoundscape } from "@/lib/soundscape";

/**
 * the sounds of a page of its own, out of the walk of the game: the sandbox, a training, a house built at its sign (.local/sound/sound-pack.md, sections 4, 8 and 9). its bed by day or
 * by night (as the game's settings keep the time) with its accents and its music, played by the same engine as the game's (src/lib/castleSound.ts) at the loudness of the effects and of
 * the music the settings keep; the answers of a training (the event "training" of the game's bus) and the things of the sandbox (the event "block") sound over it. a browser lets a page
 * sound only after a press, so the engine is woken by the first press or key on the page; it is silent in a hidden tab.
 */
export type BlockSound = Extract<GameEvent, { type: "block" }>["what"];

/** how often the picture of the page goes on, in milliseconds */
const PAGE_EVERY = 250;

/** a sound of a thing that comes in a row, a little higher each time (the crunch of the snow as a snowball takes cell after cell): the pitch it is played at, 1 as it is */
export type BlockPlay = (what: BlockSound, rate?: number) => void;

/** the sound of a page: `place` is its row of the table of places (src/game/soundscape.json); the answer plays a sound of the sandbox */
export function usePageSound(place: "sandbox" | "house"): BlockPlay {
  const engine = useRef<SoundEngine | null>(null);
  useEffect(() => {
    const settings = gameSaves.load().settings;
    const made = createSoundEngine({ volume: typeof settings.effects === "number" ? settings.effects : 0, music: typeof settings.music === "number" ? settings.music : 0 });
    engine.current = made;
    const picture = createSoundscape(made);
    const started = performance.now();
    const tick = () => picture.update((performance.now() - started) / 1000, { place, night: gameSaves.load().settings.time === "night" ? 1 : 0, listener: null, travelling: false });
    const allow = () => {
      made.allow();
      tick();
    };
    const sync = () => made.setHidden(document.visibilityState === "hidden");
    const off = gameBus.on("*", (e) => {
      // the page plays the sounds of a training, and on a house's page the touches of the dragon by its field (src/components/HouseWorld.tsx)
      if (e.type !== "training" && !(place === "house" && e.type === "creature" && e.what.startsWith("dragon-"))) return;
      const row = soundRowOf(e);
      if (row) made.play(row.sound, row.mix);
      const sting = stingOf(e);
      if (sting) made.sting(sting);
    });
    const timer = window.setInterval(tick, PAGE_EVERY);
    window.addEventListener("pointerdown", allow);
    window.addEventListener("keydown", allow);
    document.addEventListener("visibilitychange", sync);
    // development only: a check reads what the page plays and gives it short sounds made in code, as `window.__ambience` does in the game
    const hook = window as unknown as { __pageSound?: unknown };
    if (import.meta.env.DEV)
      hook.__pageSound = {
        place,
        soundCounts: () => made.counts(),
        scape: () => picture.counts(),
        probe: (folders: readonly string[]) =>
          import("@/lib/soundProbe").then((m) => m.probeFiles(folders, (folder, urls) => made.addFiles(folder, urls))),
      };
    return () => {
      if (import.meta.env.DEV) delete hook.__pageSound;
      off();
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", allow);
      window.removeEventListener("keydown", allow);
      document.removeEventListener("visibilitychange", sync);
      made.dispose();
      engine.current = null;
    };
  }, [place]);
  return useCallback((what: BlockSound, rate?: number) => {
    const row = soundRowOf({ type: "block", what });
    if (row) engine.current?.play(row.sound, row.mix, 1, rate !== undefined ? { rate } : {});
  }, []);
}

/** the sounds of the sandbox */
export function useSandboxSound(): BlockPlay {
  return usePageSound("sandbox");
}
