import { ACCENT_GAIN, ACCENT_PAN, BED, CREATURES, PLACES, POINTS, heardFolder, type Accent } from "@/game/soundscape";
import { soundRowOf } from "@/game/sounds";
import type { SoundEngine } from "@/lib/castleSound";
import type { Point } from "@/lib/soundPlaces";
import type { CreatureSeen } from "@/world/creatureEar";

/**
 * the sound picture of a place (.local/sound/sound-pack.md, sections 4 to 7 and 12), by the table of data (src/game/soundscape.json), played by the engine (src/lib/castleSound.ts):
 *  - the bed of the place: its day and its night sound together, each as loud as the night says (0 the day, 1 the night), so the one goes over into the other as the light does; a place
 *    left fades out while the next fades in; a bed whose folder has no file is the next of its chain (a room's is the vestibule's); under a passage of cubes the bed sinks;
 *  - the accents: each comes by itself after a pause drawn between the bounds of its row, from a side and at a loudness drawn anew, only at its time of day;
 *  - the sources: louder as the hero comes nearer, nothing beyond their reach (and not loaded there), heard from the side the hero has them on;
 *  - the creatures near the hero: a rabbit that hops, now and then a squeak and a mew, a cat that purrs beside the hero, the dragon's breath, its rumble and its wings, a fish in the river;
 *  - the music of the place by day or by night.
 * it is told the time (seconds), the place, the night, where the hero is, and asked for nothing; what it did is counted for a check.
 */

export type Listener = { place: string; x: number; z: number; yaw: number };

export type SceneNow = {
  /** the place of the table (src/game/soundscape.json, `places`) */
  place: string;
  /** 0 the day, 1 the night, between while the light turns */
  night: number;
  /** where the hero is, when it walks (the sources and the creatures need it) */
  listener: Listener | null;
  /** a passage of cubes goes on: the bed and the sources sink */
  travelling: boolean;
  /** the place the hero is likely to come into next (the part of the world ahead of it, the vestibule from a room): its bed is loaded before it is needed */
  ahead?: string | null;
};

export type SoundscapeCounts = {
  place: string | null;
  beds: Record<string, number>;
  points: Record<string, { level: number; pan: number; distance: number }>;
  accents: Record<string, number>;
  creatures: Record<string, number>;
  music: string | null;
};

export type Soundscape = {
  update(now: number, scene: SceneNow): void;
  /** a creature of the world was seen (src/world/creatureEar.ts) */
  creature(seen: CreatureSeen): void;
  /** where the dragon is, with the time it was seen at */
  dragon(at: { x: number; z: number } | null, now: number): void;
  counts(): SoundscapeCounts;
};

export type SoundscapeOptions = {
  random?: () => number;
  /** the points a source sounds from in a place, near a point (src/lib/soundPlaces.ts) */
  points?: (place: string, name: string, x: number, z: number) => Point[];
};

/** how loud a source is at a distance: full nearer than `near`, nothing beyond `radius`, softening as the square between */
export function falloff(distance: number, near: number, radius: number): number {
  if (distance <= near) return 1;
  if (distance >= radius) return 0;
  const t = (radius - distance) / (radius - near);
  return t * t;
}

/** the share of the pan a source is given at most (never wholly in one ear), and how near it is heard from the middle */
const PAN_MOST = 0.85;
const PAN_NEAR = 0.6;
/** which side a point is on for a hero at a point facing `yaw` (0 south): -1 left to 1 right */
export function panOf(listener: { x: number; z: number; yaw: number }, px: number, pz: number): number {
  const dx = px - listener.x;
  const dz = pz - listener.z;
  const length = Math.hypot(dx, dz);
  if (length < PAN_NEAR) return 0;
  const right = [-Math.cos(listener.yaw), Math.sin(listener.yaw)];
  return Math.max(-1, Math.min(1, ((dx * right[0] + dz * right[1]) / length) * PAN_MOST));
}

/** a source's files are brought this much beyond its reach already, so it is ready when the hero comes into it */
const WANT_BEYOND = 1.4;
/** the night is the night from half of it on (the accents and the music of the night) */
const NIGHT_FROM = 0.5;
/** the creatures that hop are "hop" or "dash"; a cat that walks does not purr */
const HOPPING = new Set(["hop", "dash"]);

export function createSoundscape(engine: SoundEngine, o: SoundscapeOptions = {}): Soundscape {
  const random = o.random ?? Math.random;
  const pointsOf = o.points ?? (() => []);
  const between = (r: readonly [number, number]) => r[0] + random() * (r[1] - r[0]);
  let place: string | null = null;
  /** the beds that sound, by their folder; when each accent of the place comes next; the sources that sound */
  const beds = new Map<string, number>();
  const accentAt = new Map<string, number>();
  const pointsNow = new Map<string, { level: number; pan: number; distance: number }>();
  const accentsPlayed: Record<string, number> = {};
  const creaturesPlayed: Record<string, number> = {};
  let musicNow: string | null = null;
  const seen = new Map<string, CreatureSeen & { at: number; hopped: number }>();
  let dragonAt: { x: number; z: number; t: number; speed: number } | null = null;
  const due = new Map<string, number>();
  let purring = false;
  let breathing = false;
  let nowSeen = 0;

  const say = (what: string, gain: number, pan: number) => {
    const row = soundRowOf({ type: "creature", what });
    if (row && engine.play(row.sound, row.mix, gain, { pan })) creaturesPlayed[what] = (creaturesPlayed[what] ?? 0) + 1;
  };
  /** a sound that comes every so often: true when its time has come (and its next time is drawn) */
  const ready = (key: string, now: number, every: readonly [number, number]): boolean => {
    const at = due.get(key);
    if (at === undefined) {
      due.set(key, now + between(every));
      return false;
    }
    if (now < at) return false;
    due.set(key, now + between(every));
    return true;
  };

  const updateBeds = (scene: SceneNow, want: string[]) => {
    const p = PLACES[scene.place];
    const level = new Map<string, number>();
    if (p?.amb) {
      const day = heardFolder(p.amb.day, engine.filled);
      const night = heardFolder(p.amb.night, engine.filled);
      const n = Math.max(0, Math.min(1, scene.night));
      // as loud together as one alone (the power of the two adds up to one)
      if (day) level.set(day, (level.get(day) ?? 0) + Math.sqrt(1 - n));
      if (night) level.set(night, (level.get(night) ?? 0) + Math.sqrt(n));
    }
    const sink = scene.travelling ? BED.travelDuck : 1;
    const mix = p?.mix ?? "world";
    for (const [folder, l] of level) {
      const v = Math.min(1, l) * BED.gain * sink;
      want.push(folder);
      engine.loop(`bed:${folder}`, folder, v, 0, mix);
      beds.set(folder, v);
    }
    for (const folder of [...beds.keys()]) {
      if (level.has(folder)) continue;
      engine.loop(`bed:${folder}`, folder, 0);
      beds.delete(folder);
    }
  };

  const updateAccents = (now: number, scene: SceneNow, want: string[]) => {
    const p = PLACES[scene.place];
    const night = scene.night >= NIGHT_FROM;
    const ofTime = (a: Accent) => a.time === "any" || (a.time === "night") === night;
    for (const a of p?.accents ?? []) {
      if (!ofTime(a)) continue;
      want.push(a.folder);
      const key = `${scene.place}|${a.folder}`;
      const at = accentAt.get(key);
      if (at === undefined) {
        accentAt.set(key, now + between(a.every));
        continue;
      }
      if (now < at) continue;
      accentAt.set(key, now + between(a.every));
      if (scene.travelling) continue;
      const pan = (random() * 2 - 1) * ACCENT_PAN;
      if (engine.shot(a.folder, (a.gain ?? 1) * between(ACCENT_GAIN), pan, p?.mix ?? "world")) accentsPlayed[a.folder] = (accentsPlayed[a.folder] ?? 0) + 1;
    }
  };

  const updatePoints = (scene: SceneNow, want: string[]) => {
    const p = PLACES[scene.place];
    const l = scene.listener;
    const sink = scene.travelling ? BED.travelDuck : 1;
    const live = new Set<string>();
    for (const id of p?.points ?? []) {
      const def = POINTS[id];
      if (!def || !l) continue;
      const pts = pointsOf(l.place, id, l.x, l.z);
      let best: Point | null = null;
      let least = Infinity;
      for (const pt of pts) {
        const d = Math.hypot(pt[0] - l.x, pt[1] - l.z);
        if (d < least) {
          least = d;
          best = pt;
        }
      }
      if (!best) continue;
      if (least <= def.radius * WANT_BEYOND) want.push(def.folder);
      // a source of the night (the fireflies at the old stump) is as loud as the night is
      const level = falloff(least, def.near, def.radius) * def.gain * sink * (def.time === "night" ? Math.max(0, Math.min(1, scene.night)) : 1);
      const pan = panOf(l, best[0], best[1]);
      if (level > 0) {
        live.add(id);
        engine.loop(`point:${id}`, def.folder, level, pan);
        pointsNow.set(id, { level, pan, distance: least });
      }
    }
    for (const id of [...pointsNow.keys()]) {
      if (live.has(id)) continue;
      const def = POINTS[id];
      if (def) engine.loop(`point:${id}`, def.folder, 0);
      pointsNow.delete(id);
    }
  };

  const updateCreatures = (now: number, scene: SceneNow, want: string[]) => {
    const l = scene.listener;
    const outside = l !== null && l.place === "world";
    const fresh = [...seen.values()].filter((c) => now - c.at < 2);
    // the rabbits: a hop of one that is near, now and then a squeak
    const hop = CREATURES.bunnyHop;
    const squeak = CREATURES.bunnySqueak;
    const meow = CREATURES.catMeow;
    const purr = CREATURES.catPurr;
    let purrLevel = 0;
    let purrPan = 0;
    if (outside && l) {
      want.push("creatures/bunny-hop", "creatures/bunny-squeak", "creatures/cat-meow");
      let squeakNear = false;
      let meowNear: { d: number; pan: number } | null = null;
      for (const c of fresh) {
        const d = Math.hypot(c.x - l.x, c.z - l.z);
        const pan = panOf(l, c.x, c.z);
        if (c.kind === "bunny") {
          if (d <= hop.radius && HOPPING.has(c.mode) && now - c.hopped >= (hop.gap ?? 0.45)) {
            c.hopped = now;
            say("bunny-hop", falloff(d, 1, hop.radius), pan);
          }
          if (d <= squeak.radius) squeakNear = true;
        } else {
          if (d <= meow.radius && (!meowNear || d < meowNear.d)) meowNear = { d, pan };
          if (d <= purr.radius && c.mode !== "walk") {
            const level = falloff(d, purr.near ?? 1, purr.radius) * (purr.gain ?? 1);
            if (level > purrLevel) {
              purrLevel = level;
              purrPan = pan;
            }
          }
        }
      }
      if (squeakNear && ready("squeak", now, squeak.every ?? [10, 20])) say("bunny-squeak", 0.8, (random() * 2 - 1) * 0.5);
      if (meowNear && ready("meow", now, meow.every ?? [10, 20])) say("cat-meow", falloff(meowNear.d, 1, meow.radius), meowNear.pan);
      // a fish splashes in the river near the hero, now and then, from the river's side
      const fish = CREATURES.fishSplash;
      const river = pointsOf("world", "river", l.x, l.z)[0];
      if (river) {
        const d = Math.hypot(river[0] - l.x, river[1] - l.z);
        if (d <= fish.radius) {
          want.push("creatures/fish-splash");
          if (ready("fish", now, fish.every ?? [10, 28])) say("fish-splash", falloff(d, 1, fish.radius), panOf(l, river[0], river[1]));
        }
      }
    }
    if (purrLevel > 0) want.push(purr.folder as string);
    if (purrLevel > 0 || purring) engine.loop("creature:purr", purr.folder as string, purrLevel, purrPan);
    purring = purrLevel > 0;
    // the dragon: its breath while it rests near, a rumble now and then, its wings while it flies
    const breath = CREATURES.dragonBreath;
    let breathLevel = 0;
    let breathPan = 0;
    if (l && dragonAt && now - dragonAt.t < 2) {
      const d = Math.hypot(dragonAt.x - l.x, dragonAt.z - l.z);
      const pan = panOf(l, dragonAt.x, dragonAt.z);
      const wings = CREATURES.dragonWings;
      const flying = dragonAt.speed >= (wings.flying ?? 3);
      if (!flying && d <= breath.radius) {
        breathLevel = falloff(d, breath.near ?? 3, breath.radius) * (breath.gain ?? 1);
        breathPan = pan;
      }
      const rumble = CREATURES.dragonRumble;
      if (d <= breath.radius * WANT_BEYOND) want.push(breath.folder as string, "creatures/dragon-rumble");
      if (!flying && d <= rumble.radius && ready("rumble", now, rumble.every ?? [12, 30])) say("dragon-rumble", falloff(d, 2, rumble.radius), pan);
      if (flying && d <= wings.radius) {
        want.push("creatures/dragon-wings");
        if (now - (due.get("wings") ?? -Infinity) >= (wings.gap ?? 0.9)) {
          due.set("wings", now);
          say("dragon-wings", falloff(d, 3, wings.radius), pan);
        }
      }
    }
    if (breathLevel > 0 || breathing) engine.loop("creature:breath", breath.folder as string, breathLevel, breathPan);
    breathing = breathLevel > 0;
  };

  return {
    update(now, scene) {
      nowSeen = now;
      if (scene.place !== place) {
        place = scene.place;
        // a place come into begins its accents afresh
        accentAt.clear();
      }
      const want: string[] = [];
      updateBeds(scene, want);
      updateAccents(now, scene, want);
      updatePoints(scene, want);
      updateCreatures(now, scene, want);
      // the bed of the place ahead, of this time of day, is brought before the hero is there
      const next = scene.ahead && scene.ahead !== scene.place ? PLACES[scene.ahead]?.amb : undefined;
      if (next) {
        const folder = heardFolder(scene.night >= NIGHT_FROM ? next.night : next.day, engine.filled);
        if (folder) want.push(folder);
      }
      const p = PLACES[scene.place];
      const music = p?.music ? heardFolder(scene.night >= NIGHT_FROM ? p.music.night : p.music.day, engine.filled) : null;
      if (music !== musicNow || p?.music) engine.music(music);
      musicNow = music;
      engine.want(want);
      engine.tick();
    },
    creature(c) {
      const key = `${c.kind}:${c.id}`;
      const was = seen.get(key);
      seen.set(key, { ...c, at: nowSeen, hopped: was?.hopped ?? -Infinity });
    },
    dragon(at, now) {
      if (!at) {
        dragonAt = null;
        return;
      }
      const speed = dragonAt && now > dragonAt.t ? Math.hypot(at.x - dragonAt.x, at.z - dragonAt.z) / (now - dragonAt.t) : 0;
      dragonAt = { x: at.x, z: at.z, t: now, speed: dragonAt ? dragonAt.speed + (speed - dragonAt.speed) * 0.5 : 0 };
    },
    counts: () => ({
      place,
      beds: Object.fromEntries(beds),
      points: Object.fromEntries(pointsNow),
      accents: { ...accentsPlayed },
      creatures: { ...creaturesPlayed },
      music: musicNow,
    }),
  };
}
