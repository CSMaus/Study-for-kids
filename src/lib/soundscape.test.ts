import { describe, expect, it } from "vitest";
import { PLACES, POINTS } from "@/game/soundscape";
import type { SoundEngine } from "./castleSound";
import { createSoundscape, falloff, panOf } from "./soundscape";

/** an engine that only writes down what it is asked: the loops at their levels and sides, the accents, the sounds, the music; the folders that have files are given */
function fakeEngine(filled: readonly string[]) {
  const loops = new Map<string, { folder: string; level: number; pan: number }>();
  const shots: { folder: string; level: number; pan: number }[] = [];
  const played: { name: string; gain: number; pan: number }[] = [];
  const music: (string | null)[] = [];
  const wanted = new Set<string>();
  const engine = {
    loop: (key: string, folder: string, level: number, pan = 0) => {
      loops.set(key, { folder, level, pan });
    },
    shot: (folder: string, level: number, pan: number) => {
      shots.push({ folder, level, pan });
      return true;
    },
    play: (name: string, _mix: string, gain = 1, tune: { pan?: number } = {}) => {
      played.push({ name, gain, pan: tune.pan ?? 0 });
      return true;
    },
    music: (folder: string | null) => {
      music.push(folder);
    },
    want: (folders: readonly string[]) => folders.forEach((f) => wanted.add(f)),
    filled: (folder: string) => filled.includes(folder),
    tick: () => {},
  } as unknown as SoundEngine;
  return { engine, loops, shots, played, music, wanted };
}

const level = (f: ReturnType<typeof fakeEngine>, key: string) => f.loops.get(key)?.level ?? 0;

describe("The sound picture of a place", () => {
  it("mixes the day and the night bed by the light, as loud together as one alone, and takes the next of the chain for a bed with no file", () => {
    const f = fakeEngine(["amb/village-day", "amb/village-night", "amb/vestibule"]);
    const scape = createSoundscape(f.engine, { random: () => 0.5 });
    scape.update(0, { place: "village", night: 0, listener: null, travelling: false });
    expect(level(f, "bed:amb/village-day")).toBeCloseTo(1);
    expect(level(f, "bed:amb/village-night")).toBe(0);
    scape.update(1, { place: "village", night: 0.5, listener: null, travelling: false });
    const day = level(f, "bed:amb/village-day");
    const night = level(f, "bed:amb/village-night");
    expect(day).toBeCloseTo(Math.SQRT1_2);
    expect(day * day + night * night).toBeCloseTo(1);
    // under a passage of cubes the bed sinks
    scape.update(2, { place: "village", night: 1, listener: null, travelling: true });
    expect(level(f, "bed:amb/village-night")).toBeCloseTo(0.3);
    // the library has no bed of its own yet: the vestibule's is heard, and the village fades out
    scape.update(3, { place: "library", night: 1, listener: null, travelling: false });
    expect(level(f, "bed:amb/vestibule")).toBeCloseTo(1);
    expect(level(f, "bed:amb/village-night")).toBe(0);
    expect(scape.counts().beds).toEqual({ "amb/vestibule": 1 });
  });

  it("brings the bed of the place ahead before the hero is there, without playing it", () => {
    const f = fakeEngine(["amb/village-day", "amb/wood-day", "amb/wood-night"]);
    const scape = createSoundscape(f.engine);
    scape.update(0, { place: "village", night: 0, listener: null, travelling: false, ahead: "wood" });
    expect(f.wanted.has("amb/wood-day")).toBe(true);
    expect(f.wanted.has("amb/wood-night")).toBe(false);
    expect(f.loops.has("bed:amb/wood-day")).toBe(false);
  });

  it("plays the accents of a place by themselves, between the bounds of their pause, only at their time of day", () => {
    const f = fakeEngine(["amb/village-day"]);
    let r = 0;
    const scape = createSoundscape(f.engine, { random: () => (r = (r + 0.37) % 1) });
    for (let t = 0; t <= 600; t += 0.25) scape.update(t, { place: "village", night: 0, listener: null, travelling: false });
    const birds = f.shots.filter((s) => s.folder === "accent/bird").length;
    // a bird every 4 to 12 seconds: between 50 and 150 in ten minutes
    expect(birds).toBeGreaterThanOrEqual(50);
    expect(birds).toBeLessThanOrEqual(150);
    // no owl, no cricket by day
    expect(f.shots.some((s) => s.folder === "accent/owl" || s.folder === "accent/cricket")).toBe(false);
    for (const s of f.shots) {
      expect(Math.abs(s.pan)).toBeLessThanOrEqual(0.8);
      expect(s.level).toBeGreaterThan(0);
    }
    f.shots.length = 0;
    for (let t = 601; t <= 900; t += 0.25) scape.update(t, { place: "village", night: 1, listener: null, travelling: false });
    expect(f.shots.some((s) => s.folder === "accent/owl")).toBe(true);
    expect(f.shots.some((s) => s.folder === "accent/bird")).toBe(false);
  });

  it("makes a source louder as the hero comes nearer, silent beyond its reach, from the side it is on", () => {
    const f = fakeEngine([]);
    const fountain = [0, 11] as const;
    const scape = createSoundscape(f.engine, { points: (_place, name) => (name === "fountain" ? [fountain] : []) });
    const at = (z: number, yaw = 0) => scape.update(0, { place: "village", night: 0, listener: { place: "world", x: 0, z, yaw }, travelling: false });
    const { radius, near, gain } = POINTS.fountain;
    at(11 + radius * 1.5);
    expect(f.loops.get("point:fountain")).toBeUndefined();
    expect(f.wanted.has("point/fountain")).toBe(false);
    at(11 + radius - 4);
    const far = level(f, "point:fountain");
    at(11 + radius / 2);
    const mid = level(f, "point:fountain");
    at(11 + near / 2);
    expect(level(f, "point:fountain")).toBeCloseTo(gain);
    expect(0 < far && far < mid && mid < gain).toBe(true);
    // going away it fades out
    at(11 + radius + 2);
    expect(level(f, "point:fountain")).toBe(0);
    // facing south (yaw 0) with the fountain to the east (+x) it is on the left; facing north on the right
    expect(panOf({ x: -5, z: 11, yaw: 0 }, 0, 11)).toBeLessThan(0);
    expect(panOf({ x: -5, z: 11, yaw: Math.PI }, 0, 11)).toBeGreaterThan(0);
    expect(falloff(1, 2, 10)).toBe(1);
    expect(falloff(10, 2, 10)).toBe(0);
  });

  it("hears a rabbit hop and a cat purr near the hero, the dragon's wings while it flies, and plays the music of the place by day and by night", () => {
    const f = fakeEngine(["music/village-day", "music/village-night"]);
    const scape = createSoundscape(f.engine, { random: () => 0.5 });
    const hero = { place: "world", x: 0, z: 0, yaw: 0 };
    scape.update(0, { place: "village", night: 0, listener: hero, travelling: false });
    scape.creature({ kind: "bunny", id: 0, x: 2, z: 0, mode: "hop" });
    scape.creature({ kind: "cat", id: 0, x: 1, z: 0, mode: "sit" });
    scape.update(0.25, { place: "village", night: 0, listener: hero, travelling: false });
    expect(f.played.some((p) => p.name === "bunny.hop")).toBe(true);
    expect(level(f, "creature:purr")).toBeGreaterThan(0);
    // the dragon flies by fast
    scape.dragon({ x: 10, z: 0 }, 1);
    scape.dragon({ x: 20, z: 0 }, 2);
    scape.dragon({ x: 30, z: 0 }, 3);
    scape.update(3, { place: "village", night: 0, listener: hero, travelling: false });
    expect(f.played.some((p) => p.name === "dragon.wings")).toBe(true);
    expect(f.music.at(-1)).toBe("music/village-day");
    scape.update(4, { place: "village", night: 1, listener: hero, travelling: false });
    expect(f.music.at(-1)).toBe("music/village-night");
    // every place of the table has its music
    for (const [id, p] of Object.entries(PLACES)) expect(p.music, id).toBeDefined();
  });
});
