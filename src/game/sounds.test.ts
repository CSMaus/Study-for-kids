import { describe, expect, it } from "vitest";
import { SETTINGS } from "./settings";
import { SOUNDS, SOUND_ROWS, SURFACES, effectsGain, soundEvents, soundLength, soundRowOf } from "./sounds";

const of = (event: { type: string } & Record<string, unknown>): string | undefined => soundRowOf(event)?.sound;

describe("The table of the sounds", () => {
  it("names only sounds that are made, and every sound that is made is asked for by a line", () => {
    for (const row of SOUND_ROWS) expect(SOUNDS[row.sound], row.sound).toBeDefined();
    expect(new Set(SOUND_ROWS.map((r) => r.sound))).toEqual(new Set(Object.keys(SOUNDS)));
  });

  it("gives a step five different sounds, by what is underfoot (the tiles of the village's paths a sound of their own), and stone to a step that says nothing", () => {
    expect(SURFACES).toEqual(["stone", "carpet", "wood", "grass", "path"]);
    const steps = SURFACES.map((surface) => of({ type: "step", surface }));
    expect(new Set(steps).size).toBe(5);
    expect(of({ type: "step" })).toBe(of({ type: "step", surface: "stone" }));
    for (const name of steps) expect(SOUNDS[name as string].spread, name).toBeGreaterThan(0);
  });

  it("has a sound for every event of the description: the jump and the landing, the door three ways, the chest, sitting and standing, the telescope and the picture, the menu, the opening", () => {
    expect(of({ type: "jump" })).toBe("jump");
    expect(of({ type: "land" })).toBe("land");
    const doors = [of({ type: "door", id: "a", to: "throne" }), of({ type: "door", id: "a", closed: true }), of({ type: "door", id: "a", sealed: true })];
    expect(new Set(doors).size).toBe(3);
    expect(of({ type: "chest", room: "throne" })).toBe("chest.open");
    expect(of({ type: "action", what: "sit" })).not.toBe(of({ type: "action", what: "stand" }));
    expect(of({ type: "action", what: "telescope" })).toBe("telescope");
    expect(of({ type: "action", what: "picture" })).toBe("click");
    expect(of({ type: "menu.hover", id: "x" })).not.toBe(of({ type: "menu.press", id: "x" }));
    expect(of({ type: "opened", what: "x" })).toBe("opened");
    // the atlas, a book: a rustle of a leaf, the cover opened and shut, each its own
    const kinds = ["turn", "swish", "land", "open", "close", "slam", "clasp", "reveal", "beacon", "tab"];
    const book = kinds.map((what) => of({ type: "menu.book", what }));
    expect(book).toEqual(kinds.map((what) => `book.${what}`));
    // each sounds a little different each time
    for (const name of book) expect(SOUNDS[name as string].spread, name).toBeGreaterThan(0);
    expect(of({ type: "state", from: "a", to: "b" })).toBeUndefined();
    expect(soundEvents()).toEqual(expect.arrayContaining(["step", "jump", "land", "door", "chest", "action", "menu.hover", "menu.press", "opened"]));
  });

  it("keeps the sounds of the menu, of travel, of the pause, the settings and a training under a pause and silences those of the world", () => {
    // travel plays between screens (menu, atlas, top view), where the world is paused, so it rides the menu mix; so do the pause opening and shutting, a switch of the settings, a training and the
    // rune gate, whose riddle is a dialogue over the walk that stands
    const menu = (on: string) => on.startsWith("menu.") || on.startsWith("pause.") || ["travel", "setting", "training", "rune"].includes(on);
    for (const row of SOUND_ROWS) expect(row.mix, row.on).toBe(menu(row.on) ? "menu" : "world");
  });

  it("gives every sound a folder of files, and a sound made in code to every sound the game had before the files (the new ones wait for their files)", () => {
    for (const [name, spec] of Object.entries(SOUNDS)) expect(spec.folder, name).toMatch(/^[a-z]+\/[a-z-]+$/);
    for (const name of ["jump", "land", "chest.open", "menu.press", "opened", "travel.whirl", "block.pop", "step.grass"]) expect(SOUNDS[name].layers.length, name).toBeGreaterThan(0);
    for (const row of SOUND_ROWS) expect(SOUNDS[row.sound], row.on).toBeDefined();
  });

  it("makes every sound soft and short: a rise that does not click, a quiet layer, an end soon", () => {
    for (const [name, spec] of Object.entries(SOUNDS)) {
      expect(spec.gain, name).toBeLessThanOrEqual(0.6);
      expect(soundLength(spec), name).toBeLessThan(2.5);
      for (const layer of spec.layers) {
        expect(layer.attack, name).toBeGreaterThanOrEqual(0.004);
        expect(layer.decay, name).toBeGreaterThan(0);
        expect(layer.gain, name).toBeLessThanOrEqual(0.6);
        if (layer.wave !== "noise") expect(layer.freq, name).toBeGreaterThan(40);
      }
    }
  });

  it("makes the chest a creak and a soft chime, and the opening a short phrase that rises", () => {
    const chest = SOUNDS["chest.open"].layers;
    expect(chest.some((l) => l.wave === "triangle" && (l.freq ?? 0) < 400)).toBe(true);
    expect(chest.filter((l) => l.wave === "sine" && (l.freq ?? 0) > 900).length).toBeGreaterThanOrEqual(2);
    const phrase = SOUNDS.opened.layers.map((l) => [l.at ?? 0, l.freq ?? 0]);
    expect(phrase.length).toBeGreaterThanOrEqual(3);
    for (let n = 1; n < phrase.length; n++) {
      expect(phrase[n][0]).toBeGreaterThan(phrase[n - 1][0]);
      expect(phrase[n][1]).toBeGreaterThan(phrase[n - 1][1]);
    }
  });

  it("is silent at a loudness of zero and louder as the setting grows", () => {
    expect(effectsGain(0)).toBe(0);
    expect(effectsGain("loud")).toBe(0);
    expect(effectsGain(0.5)).toBeGreaterThan(0);
    expect(effectsGain(1)).toBeGreaterThan(effectsGain(0.5));
    expect(effectsGain(7)).toBe(effectsGain(1));
  });

  it("is switched on in the settings with the time of day and the music", () => {
    const on = Object.fromEntries(SETTINGS.map((s) => [s.id, s.enabled]));
    expect([on.time, on.cycle, on.effects, on.music]).toEqual([true, true, true, true]);
    expect(SETTINGS.find((s) => s.id === "cycle")?.help).toBe(true);
  });
});
