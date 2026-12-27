import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CREATURES, FALLBACK, PLACES, POINTS, SOUND_FOLDERS, STINGS, heardFolder, musicGain, placeFolders, stingOf } from "./soundscape";
import { SOUNDS } from "./sounds";
import { folderTable } from "@/lib/soundFiles";

const ROOT = join(process.cwd(), "src/assets/sounds");
const onDisk = (): string[] =>
  readdirSync(ROOT)
    .filter((g) => statSync(join(ROOT, g)).isDirectory())
    .flatMap((g) =>
      readdirSync(join(ROOT, g))
        .filter((f) => statSync(join(ROOT, g, f)).isDirectory())
        .map((f) => `${g}/${f}`),
    )
    .sort();

describe("The folders of sound files", () => {
  // 145 since the chip, the fire and the mend of the dragon by the field of a house (25.12.2026, work A subtask 4); 142 since its four touches (poke, bite, shift, back); 138 before
  // 152 since the number that comes in its block and the six sounds of the floe and of the stone of heat (26.12.2026, .local/sound/ice-fire-sounds.md)
  // 166 since the fourteen sounds of the old stump by the river (27.12.2026, .local/sound/labyrinth-sounds.md, numbers 1 to 13 and 15)
  // 173 since the seven sounds of the boards of the bridge in the burrow (27.12.2026, .local/sound/labyrinth-sounds.md, of numbers 39 to 53)
  it("has on the disk exactly the folders of the table, 173 of them", () => {
    const ids = SOUND_FOLDERS.map((f) => f.id).sort();
    expect(ids).toHaveLength(173);
    expect(new Set(ids).size).toBe(ids.length);
    expect(onDisk()).toEqual(ids);
  });

  it("binds every folder to something that plays it: a sound of an event, a place, a source, a creature, a tune of a reward or the music", () => {
    const bound = new Set<string>();
    for (const spec of Object.values(SOUNDS)) if (spec.folder) bound.add(spec.folder);
    for (const p of Object.values(PLACES)) {
      if (p.amb) [p.amb.day, p.amb.night].forEach((f) => bound.add(f));
      if (p.music) [p.music.day, p.music.night].forEach((f) => bound.add(f));
      for (const a of p.accents ?? []) bound.add(a.folder);
    }
    for (const p of Object.values(POINTS)) bound.add(p.folder);
    for (const c of Object.values(CREATURES)) {
      if (c.folder) bound.add(c.folder);
      if (c.sound) expect(SOUNDS[c.sound], c.sound).toBeDefined();
    }
    for (const s of STINGS) bound.add(s.folder);
    for (const f of [...Object.keys(FALLBACK), ...Object.values(FALLBACK)]) expect(SOUND_FOLDERS.some((x) => x.id === f), f).toBe(true);
    const unbound = SOUND_FOLDERS.map((f) => f.id).filter((f) => !bound.has(f));
    expect(unbound).toEqual([]);
    for (const f of bound) expect(SOUND_FOLDERS.some((x) => x.id === f), f).toBe(true);
    // every source a place names is in the table
    for (const [id, p] of Object.entries(PLACES)) for (const point of p.points ?? []) expect(POINTS[point], `${id} ${point}`).toBeDefined();
  });

  it("sorts the files the build finds into their folders, whatever their names", () => {
    const table = folderTable({ "/src/assets/sounds/amb/house/b.mp3": "/b.mp3", "/src/assets/sounds/amb/house/a.ogg": "/a.ogg", "/src/assets/sounds/hero/jump/one.WAV": "/one.wav" });
    expect(table).toEqual({ "amb/house": ["/a.ogg", "/b.mp3"], "hero/jump": ["/one.wav"] });
  });

  it("takes the next of the chain for a folder with no file, a tune of a reward by its event, and a music as soft as its setting", () => {
    expect(heardFolder("amb/library", (f) => f === "amb/vestibule")).toBe("amb/vestibule");
    expect(heardFolder("music/castle-night", (f) => f === "music/menu")).toBe("music/menu");
    expect(heardFolder("amb/house", () => false)).toBeNull();
    expect(stingOf({ type: "chest", room: "throne" })).toBe("music/sting-reward");
    expect(stingOf({ type: "training", what: "done" })).toBe("music/sting-training");
    expect(stingOf({ type: "training", what: "right" })).toBeNull();
    expect(musicGain(0)).toBe(0);
    expect(musicGain(0.5)).toBeLessThan(musicGain(1) / 2);
    expect(placeFolders("library")).toEqual(expect.arrayContaining(["amb/library", "amb/vestibule", "accent/page", "point/fireplace", "point/clock"]));
  });
});
