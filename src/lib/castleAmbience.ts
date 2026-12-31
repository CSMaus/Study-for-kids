import { useEffect, useState } from "react";
import type { GameEvent } from "@/game/bus";
import { DAYTIME, clockAt, phaseAt, shownNight, timeOf, turnedTo, withRunning, type Clock, type TimeOfDay } from "@/game/daytime";
import type { Game } from "@/game/game";
import { isPlaying } from "@/game/machine";
import { soundRowOf } from "@/game/sounds";
import { stingOf } from "@/game/soundscape";
import { useGameSnapshot } from "@/lib/castleGame";
import { createSoundEngine, warmSound, type SoundCounts, type SoundEngine } from "@/lib/castleSound";
import type { PlaceSurfaces } from "@/lib/castleSurface";
import { useReducedMotion } from "@/lib/motion";
import type { PlaceSources } from "@/lib/soundPlaces";
import { createSoundscape, type Listener, type SoundscapeCounts } from "@/lib/soundscape";
import { setCreatureEar } from "@/world/creatureEar";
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
/** the notes of the old stump's three mushrooms (the tallest the lowest: do, mi, sol) and the step its five rootlets rise by as they crack one after another, in semitones */
const MUSHROOM_NOTES: readonly number[] = [0, 4, 7];
const CREAK_STEP = 2;
/** the breath of the stump is this loud far from it, and full at it */
const BREATH_LEAST = 0.3;
/**
 * how a sound of the old stump is played (.local/sound/labyrinth-sounds.md): its breath louder the nearer the hero is, a mushroom's note and its squash at the mushroom's own pitch, a
 * crack of a rootlet higher for each next rootlet
 */
export function stumpTune(e: Extract<GameEvent, { type: "stump" }>): [number, { rate?: number; pan?: number }] {
  const n = e.n ?? 0;
  if (e.what === "breath") return [BREATH_LEAST + (1 - BREATH_LEAST) * Math.max(0, Math.min(1, e.near ?? 1)), {}];
  if (e.what === "note" || e.what === "squash") return [1, { rate: Math.pow(2, (MUSHROOM_NOTES[n] ?? 0) / SEMITONES) }];
  if (e.what === "creak") return [1, { rate: Math.pow(2, (n * CREAK_STEP) / SEMITONES) }];
  return [1, {}];
}
/** how often the clock is looked at to see whether the day has become the night, in milliseconds */
const WATCH_EVERY = 1000;
/** the browser's sound is made ahead of the first press in a free moment of the page: no later than this, and after this where the browser tells of no free moment; in milliseconds */
const WARM_WITHIN = 3000;
const WARM_AFTER = 1200;
/** how often the sound picture of the place goes on (the beds, the accents, the sources, the music), in milliseconds */
const SCAPE_EVERY = 250;
/** how far ahead of the hero the part of the world it walks into is looked for, so its bed is loaded before it gets there, in blocks */
const AHEAD = 14;

/** what a check may ask of the light and the sound (development only): `window.__ambience` */
export type AmbienceDebug = {
  time(): { phase: number; night: number; time: TimeOfDay; cycle: boolean; running: boolean; cycleSeconds: number };
  sounds(): number;
  soundCounts(): SoundCounts;
  /** what the sound picture plays now: the place, the beds, the sources, the accents and the creatures heard, the music */
  scape(): SoundscapeCounts & { scene: string; listener: Listener | null; most: number };
  /** short sounds made in code are given to these folders (a check before the owner's files are there) */
  probe(folders: readonly string[]): Promise<void>;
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
  /** the sound picture of the place, where the hero is, the part of the world outside it is in (brought with the data of the world), a passage of cubes going on */
  let scape: ReturnType<typeof createSoundscape> | null = null;
  let sources: PlaceSources | null = null;
  let zoneAt: ((x: number, z: number) => string) | null = null;
  let listener: Listener | null = null;
  let travelling = false;

  /** the place of the table of sounds the game is in now: the main menu, the atlas, the pause, the view from above, a room, or the part of the world outside the hero is in */
  const sceneOf = (): string => {
    const st = game.get().state;
    if (st.id === "start" || (st.id === "loading" && st.to === "start")) return "menu";
    if (st.id === "pause") return st.page === "map" ? "atlas" : "menu";
    if (st.id === "overview") return "overview";
    if (place && place !== "world") return place;
    return listener && zoneAt ? zoneAt(listener.x, listener.z) : "village";
  };
  /** the place the hero is likely to come into next: outside, the part of the world some blocks ahead of it; in a room, the vestibule it goes out by */
  const aheadOf = (scene: string): string | null => {
    if (place && place !== "world") return scene === "vestibule" ? "castle-outside" : "vestibule";
    if (!listener || !zoneAt) return null;
    return zoneAt(listener.x + Math.sin(listener.yaw) * AHEAD, listener.z + Math.cos(listener.yaw) * AHEAD);
  };
  /** the longest one turn of the sound picture held the page, in milliseconds (a check reads it) */
  let scapeMost = 0;
  const scapeTick = () => {
    if (!scape) return;
    const from = performance.now();
    const scene = sceneOf();
    scape.update(nowSeconds(), { place: scene, night: night(), listener, travelling, ahead: aheadOf(scene) });
    scapeMost = Math.max(scapeMost, performance.now() - from);
  };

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
    // the points the sources sound from, and the parts of the world outside: the data of the world, brought as the surfaces are
    import("@/lib/soundPlaces").then(
      (m) => {
        sources = m.createPlaceSources();
        zoneAt = m.zoneAt;
        if (place) void sources.prepare(place).catch(() => {});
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
      else if (e.id === "music" && typeof e.value === "number") engine?.setMusicVolume(e.value);
      sync();
      // a switch of the settings clicks
      const toggled = soundRowOf(e);
      if (toggled && engine) engine.play(toggled.sound, toggled.mix);
      return;
    }
    if (e.type === "ear") {
      listener = { place: e.place, x: e.x, z: e.z, yaw: e.yaw };
      scape?.dragon(e.dragon ?? null, nowSeconds());
      return;
    }
    if (e.type === "travel") {
      if (e.what === "away") travelling = true;
      if (e.what === "back") travelling = false;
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
    // a press of an item of the menu is the player's own press too: the sound is let in, so the music of the main menu is heard from the first press there, not only from Play
    if (e.type === "audio.allowed" || e.type === "menu.press") {
      engine?.allow();
      bringSurfaces();
    }
    if (e.type === "place.enter") {
      place = e.place;
      surfaces?.enter(e.place);
      void sources?.prepare(e.place).catch(() => {});
      // the hero is at the door it came in by: where it stands is said again by the walk
      if (listener && listener.place !== e.place) listener = null;
    }
    if (e.type === "chest") surfaces?.enter(e.room);
    if (!engine) return;
    const sting = stingOf(e);
    if (sting) engine.sting(sting);
    let said: { readonly type: string } & Readonly<Record<string, unknown>> = e;
    // a step that does not say what is underfoot: the castle's data is asked, by the place and the point
    if ((e.type === "step" || e.type === "land") && e.surface === undefined) {
      const at = e.place ?? place;
      if (surfaces && at && e.x !== undefined && e.z !== undefined) said = { ...e, surface: surfaces.at(at, e.x, e.z, e.floor) };
    }
    const row = soundRowOf(said);
    if (row && e.type === "travel") engine.play(row.sound, row.mix, ...travelTune(e));
    else if (row && e.type === "stump") engine.play(row.sound, row.mix, ...stumpTune(e));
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
      const music = settings().music;
      const made = createSoundEngine({ volume: typeof volume === "number" ? volume : 0, music: typeof music === "number" ? music : 0 });
      engine = made;
      const picture = createSoundscape(made, { points: (at, name, x, z) => sources?.points(at, name, x, z) ?? [] });
      scape = picture;
      sync();
      setNightSource(night);
      setCreatureEar((seen) => picture.creature(seen));
      const off = game.bus.on("*", hear);
      // the browser's sound is made ahead, in a free moment of the page, so the first press does not wait for it (castleSound.ts, warmSound)
      const idle = (window as unknown as { requestIdleCallback?: (run: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
      const warm = idle ? idle(() => warmSound(), { timeout: WARM_WITHIN }) : window.setTimeout(warmSound, WARM_AFTER);
      const timer = window.setInterval(watch, WATCH_EVERY);
      const scapeTimer = window.setInterval(scapeTick, SCAPE_EVERY);
      document.addEventListener("visibilitychange", sync);
      // any press or key wakes a sound that has fallen asleep, before the step it leads to: Safari wakes it only in a press, and the walk is led by keys, not by the menu
      const rouse = () => made.rouse();
      window.addEventListener("pointerdown", rouse, true);
      window.addEventListener("keydown", rouse, true);
      const hook = window as unknown as { __ambience?: AmbienceDebug };
      if (import.meta.env.DEV) {
        hook.__ambience = {
          time: () => ({ phase: phaseAt(clock, nowSeconds()), night: night(), time: timeNow(), cycle: settings().cycle === true, running: clock.running, cycleSeconds: DAYTIME.cycleSeconds }),
          sounds: () => made.total(),
          soundCounts: () => made.counts(),
          scape: () => ({ ...picture.counts(), scene: sceneOf(), listener, most: scapeMost }),
          probe: (folders) =>
            import("@/lib/soundProbe").then((m) => m.probeFiles(folders, (folder, urls) => made.addFiles(folder, urls))),
          surface: (at, x, z, floor) => surfaces?.at(at, x, z, floor) ?? null,
        };
      }
      return () => {
        off();
        if (idle) (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(warm);
        else window.clearTimeout(warm);
        window.clearInterval(timer);
        window.clearInterval(scapeTimer);
        document.removeEventListener("visibilitychange", sync);
        window.removeEventListener("pointerdown", rouse, true);
        window.removeEventListener("keydown", rouse, true);
        setNightSource(null);
        setCreatureEar(null);
        made.dispose();
        engine = null;
        scape = null;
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
