import { useEffect, useState } from "react";
import type { GameEvent } from "@/game/bus";
import { DAYTIME, clockAt, phaseAt, shownNight, timeOf, turnedTo, withRunning, type Clock, type TimeOfDay } from "@/game/daytime";
import type { Game } from "@/game/game";
import { isPlaying } from "@/game/machine";
import { soundRowOf } from "@/game/sounds";
import { useGameSnapshot } from "@/lib/castleGame";
import { createSoundEngine, type SoundCounts, type SoundEngine } from "@/lib/castleSound";
import type { PlaceSurfaces } from "@/lib/castleSurface";
import { useReducedMotion } from "@/lib/motion";
import { setNightSource } from "@/world/daylight";
import { PENTATONIC } from "@/world/travel/plan";

/**
 * the light and the sound of the game of the castle, as the page asks for them: one hook the page calls once, with the game, and is told whether it is night. the page gives the night to the
 * walk and the fly-round and knows nothing else of where it comes from.
 *
 * the time of day (docs/story-pack-k2-cas-fix/23-WORLD-SOUND.md) is a clock of the game's rules (src/game/daytime.ts). it runs by itself while the setting "cycle" is on and the hero is led
 * (under a pause, a menu or a hidden tab it stands); the buttons "day" and "night" of the settings put it at their point, and what is shown comes there over a couple of seconds; with the
 * cycle off it stands where it was put. the pictures of the world are given the night as a number each frame (src/world/daylight.ts, `setNightSource`), so nothing is made again when the
 * time moves. when the clock passes from the day into the night or back, the setting of the time is set to follow it: it is kept with the settings, so a reload comes back to the same
 * time of day. the owner's own switch (`base.night`) holds the night whatever the clock says.
 *
 * the sound hears the bus of the game (src/game/bus.ts): the table of data says which event asks for which sound (src/game/sounds.json), the browser makes it (src/lib/castleSound.ts)
 * after the first "play". a step that does not say what is underfoot is asked of the castle's own data (src/lib/castleSurface.ts). the setting of the loudness acts at once, a pause and a
 * hidden tab silence the world.
 */

const nowSeconds = (): number => performance.now() / 1000;

/** the crackle of the blocks that tore off, and the click of those that landed, is louder for more blocks in one frame, up to the loudest (more come as one click, never a mash) */
const TEAR_LEAST = 0.4;
const TEAR_MORE = 0.15;
const CLICK_LEAST = 0.6;
const CLICK_MORE = 0.12;
/**
 * how a sound of the passage of cubes is played: its loudness by how many blocks, the click's pitch by the step of the scale it climbs (world/travel/plan.ts), and where it is heard
 */
export function travelTune(e: Extract<GameEvent, { type: "travel" }>): [number, { rate?: number; pan?: number }] {
  const n = Math.max(1, e.n ?? 1);
  const pan = e.pan ?? 0;
  if (e.what === "tear") return [Math.min(1, TEAR_LEAST + TEAR_MORE * Math.sqrt(n)), { pan }];
  if (e.what === "click") return [Math.min(1, CLICK_LEAST + CLICK_MORE * Math.sqrt(n)), { rate: Math.pow(2, (PENTATONIC[e.step ?? 0] ?? 0) / SEMITONES), pan }];
  return [1, { pan }];
}
const SEMITONES = 12;
/** how often the clock is looked at to see whether the day has become the night, in milliseconds */
const WATCH_EVERY = 1000;

/** what a check may ask of the light and the sound (development only): `window.__ambience` */
export type AmbienceDebug = {
  time(): { phase: number; night: number; time: TimeOfDay; cycle: boolean; running: boolean; cycleSeconds: number };
  sounds(): number;
  soundCounts(): SoundCounts;
  surface(place: string, x: number, z: number, floor?: number): string | null;
};

type Ambience = {
  attach(): () => void;
  setForced(night: boolean): void;
  setStill(still: boolean): void;
};

function createAmbience(game: Game): Ambience {
  const settings = () => game.get().settings;
  const timeNow = (): TimeOfDay => (settings().time === "night" ? "night" : "day");
  let clock: Clock = clockAt(timeNow(), nowSeconds());
  let still = false;
  /** the owner's switch: the night is held, come to and left over the same couple of seconds */
  let forced = false;
  let forcedAt = -Infinity;
  /** the setting of the time is being set here, to follow the clock: it is no press of a button */
  let following = false;
  let timePressed = false;
  let engine: SoundEngine | null = null;
  let surfaces: PlaceSurfaces | null = null;
  let surfacesAsked = false;
  let place: string | null = null;

  const turn = (): number => (still ? 0 : DAYTIME.turnSeconds);
  const hiddenNow = (): boolean => typeof document !== "undefined" && document.hidden;
  const sync = () => {
    const playing = isPlaying(game.get().state);
    clock = withRunning(clock, settings().cycle === true && playing && !hiddenNow(), nowSeconds());
    engine?.setWorld(playing);
    engine?.setHidden(hiddenNow());
  };
  const night = (): number => {
    const now = nowSeconds();
    const own = shownNight(clock, now, turn());
    const k = turn() <= 0 ? 1 : Math.max(0, Math.min(1, (now - forcedAt) / turn()));
    const held = forced ? k : 1 - k;
    return own + (1 - own) * held * held * (3 - 2 * held);
  };
  const turnTo = (time: TimeOfDay) => {
    clock = turnedTo(clock, time, nowSeconds(), turn());
  };
  /** the clock has passed into the other half of the round: the setting follows it, and is kept */
  const watch = () => {
    if (!clock.running) return;
    const time = timeOf(phaseAt(clock, nowSeconds()));
    if (time === timeNow()) return;
    following = true;
    game.set("time", time);
    following = false;
  };

  const bringSurfaces = () => {
    if (surfacesAsked) return;
    surfacesAsked = true;
    import("@/lib/castleSurface").then(
      (m) => {
        surfaces = m.createPlaceSurfaces();
        if (place) surfaces.enter(place);
      },
      () => {},
    );
  };

  const hear = (e: GameEvent) => {
    if (e.type === "setting") {
      if (e.id === "time" && !following) {
        timePressed = false;
        turnTo(e.value === "night" ? "night" : "day");
      } else if (e.id === "effects" && typeof e.value === "number") engine?.setVolume(e.value);
      sync();
      return;
    }
    if (e.type === "state") sync();
    if (e.type === "menu.press" && e.id === "settings.time") {
      // the button of the time that is chosen already changes no setting, and still puts the clock back at its point
      timePressed = true;
      queueMicrotask(() => {
        if (!timePressed) return;
        timePressed = false;
        turnTo(timeNow());
      });
    }
    if (e.type === "audio.allowed") {
      engine?.allow();
      bringSurfaces();
    }
    if (e.type === "place.enter") {
      place = e.place;
      surfaces?.enter(e.place);
    }
    if (e.type === "chest") surfaces?.enter(e.room);
    if (!engine) return;
    let said: { readonly type: string } & Readonly<Record<string, unknown>> = e;
    // a step that does not say what is underfoot: the castle's data is asked, by the place and the point
    if ((e.type === "step" || e.type === "land") && e.surface === undefined) {
      const at = e.place ?? place;
      if (surfaces && at && e.x !== undefined && e.z !== undefined) said = { ...e, surface: surfaces.at(at, e.x, e.z, e.floor) };
    }
    const row = soundRowOf(said);
    if (row && e.type === "travel") engine.play(row.sound, row.mix, ...travelTune(e));
    else if (row) engine.play(row.sound, row.mix);
  };

  return {
    setForced(next) {
      if (next === forced) return;
      forced = next;
      forcedAt = nowSeconds();
    },
    setStill(next) {
      still = next;
    },
    attach() {
      const volume = settings().effects;
      engine = createSoundEngine({ volume: typeof volume === "number" ? volume : 0 });
      sync();
      setNightSource(night);
      const off = game.bus.on("*", hear);
      const timer = window.setInterval(watch, WATCH_EVERY);
      document.addEventListener("visibilitychange", sync);
      const hook = window as unknown as { __ambience?: AmbienceDebug };
      if (import.meta.env.DEV) {
        hook.__ambience = {
          time: () => ({ phase: phaseAt(clock, nowSeconds()), night: night(), time: timeNow(), cycle: settings().cycle === true, running: clock.running, cycleSeconds: DAYTIME.cycleSeconds }),
          sounds: () => engine?.total() ?? 0,
          soundCounts: () => engine?.counts() ?? { called: {}, played: {}, silent: {}, context: "none", volume: 0, world: false },
          surface: (at, x, z, floor) => surfaces?.at(at, x, z, floor) ?? null,
        };
      }
      return () => {
        off();
        window.clearInterval(timer);
        document.removeEventListener("visibilitychange", sync);
        setNightSource(null);
        engine?.dispose();
        engine = null;
        if (import.meta.env.DEV) delete hook.__ambience;
      };
    },
  };
}

export function useCastleAmbience(game: Game, base: { night: boolean }): { night: boolean } {
  const snap = useGameSnapshot(game);
  const still = useReducedMotion();
  const [ambience] = useState(() => createAmbience(game));
  useEffect(() => ambience.attach(), [ambience]);
  useEffect(() => ambience.setForced(base.night), [ambience, base.night]);
  useEffect(() => ambience.setStill(still), [ambience, still]);
  return { night: base.night || snap?.settings.time === "night" };
}
