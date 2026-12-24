import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SOUNDS, type SoundSpec } from "@/game/sounds";
import { createSoundEngine } from "./castleSound";

const TABLE = SOUNDS as Record<string, SoundSpec>;

/** the browser's sound, as much of it as the engine asks: every node counts that it was made, and the state follows suspend and resume */
function fakeContext() {
  const made = { sources: 0, contexts: 0 };
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn() });
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn(), gain: param(), frequency: param(), Q: param(), type: "" });
  const made2 = { files: [] as unknown[] };
  const source = () => {
    made.sources++;
    const s = { ...node(), buffer: null as unknown, loop: false, playbackRate: param(), start: vi.fn(), stop: vi.fn(), onended: null };
    s.start = vi.fn(() => {
      if (s.buffer && (s.buffer as { recorded?: boolean }).recorded) made2.files.push(s.buffer);
    });
    return s;
  };
  class Fake {
    state = "running";
    currentTime = 0;
    sampleRate = 8000;
    destination = {};
    constructor() {
      made.contexts++;
    }
    createGain = node;
    createBiquadFilter = node;
    createOscillator = source;
    createBufferSource = source;
    createBuffer = (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) });
    resume = () => {
      this.state = "running";
      return Promise.resolve();
    };
    suspend = () => {
      this.state = "suspended";
      return Promise.resolve();
    };
    close = () => Promise.resolve();
    /** a decoded file: a mark of which file it was */
    decodeAudioData = (data: ArrayBuffer) => Promise.resolve({ recorded: true, bytes: data.byteLength });
  }
  return { Fake, made, played: made2 };
}

describe("The sound of the game", () => {
  let fake: ReturnType<typeof fakeContext>;
  beforeEach(() => {
    fake = fakeContext();
    vi.stubGlobal("AudioContext", fake.Fake);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("makes nothing before the first press, and counts what was asked for all the same", () => {
    const engine = createSoundEngine({ volume: 0.7 });
    expect(engine.play("menu.press", "menu")).toBe(false);
    expect(fake.made.contexts).toBe(0);
    expect(engine.counts()).toMatchObject({ called: { "menu.press": 1 }, played: {}, silent: { locked: 1 }, context: "none" });
    engine.allow();
    engine.allow();
    expect(fake.made.contexts).toBe(1);
    expect(engine.play("menu.press", "menu")).toBe(true);
    expect(engine.total()).toBe(1);
    expect(fake.made.sources).toBeGreaterThan(0);
  });

  it("plays nothing at a loudness of zero, and plays at once when the loudness is back", () => {
    const engine = createSoundEngine({ volume: 0 });
    engine.allow();
    expect(engine.play("chest.open", "world")).toBe(false);
    expect(fake.made.sources).toBe(0);
    expect(engine.counts().silent).toEqual({ volume: 1 });
    engine.setVolume(0.5);
    expect(engine.play("chest.open", "world")).toBe(true);
    expect(engine.counts().played).toEqual({ "chest.open": 1 });
  });

  it("silences the world under a pause and keeps the menu; a hidden tab silences both", () => {
    const engine = createSoundEngine({ volume: 0.7 });
    engine.allow();
    engine.setWorld(false);
    expect(engine.play("sit", "world")).toBe(false);
    expect(engine.play("menu.press", "menu")).toBe(true);
    engine.setHidden(true);
    expect(engine.counts().context).toBe("suspended");
    expect(engine.play("menu.hover", "menu")).toBe(false);
    engine.setHidden(false);
    engine.setWorld(true);
    expect(engine.counts().context).toBe("running");
    expect(engine.play("sit", "world")).toBe(true);
    expect(engine.counts().silent).toEqual({ paused: 1, hidden: 1 });
  });

  it("does not play the same sound twice in one moment, and knows no sound the table does not have", () => {
    const engine = createSoundEngine({ volume: 0.7 });
    engine.allow();
    expect(engine.play("step.stone", "world")).toBe(true);
    expect(engine.play("step.stone", "world")).toBe(false);
    expect(engine.play("step.grass", "world")).toBe(true);
    expect(engine.play("no.such", "world")).toBe(false);
    expect(engine.counts().called).toEqual({ "step.stone": 2, "step.grass": 1 });
    expect(engine.counts().silent).toEqual({ gap: 1 });
  });

  it("plays a sound's recorded files once they are loaded, never the same twice in a row, and its layers before that or when a file is missing", async () => {
    const asked: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        asked.push(url);
        // the second file of the step is missing on the site
        return Promise.resolve(url.endsWith("missing.mp3") ? { ok: false, arrayBuffer: () => Promise.reject(new Error("no")) } : { ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(url.length)) });
      }),
    );
    TABLE["test.recorded"] = { gain: 0.5, spread: 0, gapMs: 0, files: ["sfx/a.mp3", "sfx/bb.mp3", "sfx/missing.mp3"], layers: [{ wave: "sine", freq: 440, attack: 0.004, decay: 0.05, gain: 0.2 }] };
    try {
      const engine = createSoundEngine({ volume: 0.7, random: () => 0 });
      engine.allow();
      // asked at once, not yet decoded: the layers play
      expect(engine.play("test.recorded", "menu")).toBe(true);
      expect(fake.played.files).toHaveLength(0);
      expect(asked).toEqual(["/sounds/sfx/a.mp3", "/sounds/sfx/bb.mp3", "/sounds/sfx/missing.mp3"]);
      await new Promise((r) => setTimeout(r, 0));
      await new Promise((r) => setTimeout(r, 0));
      for (let i = 0; i < 4; i++) expect(engine.play("test.recorded", "menu")).toBe(true);
      const sizes = fake.played.files.map((b) => (b as { bytes: number }).bytes);
      expect(sizes).toHaveLength(4);
      // the two files that are there, in turn; the missing one never
      for (let i = 1; i < sizes.length; i++) expect(sizes[i]).not.toBe(sizes[i - 1]);
      expect(new Set(sizes)).toEqual(new Set(["/sounds/sfx/a.mp3".length, "/sounds/sfx/bb.mp3".length]));
    } finally {
      delete TABLE["test.recorded"];
    }
  });

  it("is silent, and still counts, in a browser that has no sound", () => {
    vi.unstubAllGlobals();
    const engine = createSoundEngine({ volume: 0.7 });
    engine.allow();
    expect(engine.play("jump", "world")).toBe(false);
    expect(engine.counts()).toMatchObject({ called: { jump: 1 }, silent: { none: 1 }, context: "none" });
  });
});
