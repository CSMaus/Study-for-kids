import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MUSIC, UNLOAD_AFTER } from "@/game/soundscape";
import { SOUNDS, type SoundSpec } from "@/game/sounds";
import { createSoundEngine, measure, targetOf, type MusicElement } from "./castleSound";

const TABLE = SOUNDS as Record<string, SoundSpec>;

/** how long the files of the fake are, in seconds, and how loud each of their samples */
const FILE_SECONDS = 6;
const SAMPLE = 0.1;

/** the browser's sound, as much of it as the engine asks: every node counts that it was made, and the state follows suspend and resume */
function fakeContext() {
  const made = { sources: 0, contexts: 0 };
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() });
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn(), gain: param(), frequency: param(), Q: param(), pan: param(), type: "" });
  const played = { files: [] as { bytes: number; at: number; offset: number; rate: number }[], gains: [] as ReturnType<typeof node>[] };
  const contexts: Fake[] = [];
  const source = () => {
    made.sources++;
    const s = { ...node(), buffer: null as unknown, loop: false, playbackRate: param(), start: vi.fn(), stop: vi.fn(), onended: null };
    s.start = vi.fn((at: number, offset = 0) => {
      if (s.buffer && (s.buffer as { recorded?: boolean }).recorded) played.files.push({ bytes: (s.buffer as { bytes: number }).bytes, at, offset, rate: s.playbackRate.value });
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
      contexts.push(this);
    }
    createGain = () => {
      const g = node();
      played.gains.push(g);
      return g;
    };
    createBiquadFilter = node;
    createStereoPanner = node;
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
    /** a decoded file: a mark of which file it was (its size), six seconds of samples as loud as SAMPLE */
    decodeAudioData = (data: ArrayBuffer) => {
      const length = FILE_SECONDS * 100;
      return Promise.resolve({ recorded: true, bytes: data.byteLength, duration: FILE_SECONDS, length, sampleRate: 100, numberOfChannels: 1, getChannelData: () => new Float32Array(length).fill(SAMPLE) });
    };
  }
  return { Fake, made, played, contexts };
}

/** the site: every file is there but those whose name says missing; each answer is as long as its address, so a file is known by its size */
function fakeSite() {
  const asked: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      asked.push(url);
      return Promise.resolve(url.includes("missing") ? { ok: false, arrayBuffer: () => Promise.reject(new Error("no")) } : { ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(url.length)) });
    }),
  );
  return asked;
}

/** the files are loaded one after another: so many turns of the page's work let them all come */
async function settle() {
  for (let i = 0; i < 40; i++) await new Promise((r) => setTimeout(r, 0));
}

function fakeElement() {
  const made: (MusicElement & { played: number })[] = [];
  const element = (url: string) => {
    const el = {
      src: url,
      preload: "",
      loop: false,
      currentTime: 0,
      duration: 30,
      ended: false,
      played: 0,
      play() {
        el.played++;
      },
      pause: vi.fn(),
    };
    made.push(el);
    return el;
  };
  return { made, element };
}

describe("The sound of the game", () => {
  let fake: ReturnType<typeof fakeContext>;
  beforeEach(() => {
    fake = fakeContext();
    vi.stubGlobal("AudioContext", fake.Fake);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("makes nothing before the first press, and counts what was asked for all the same", () => {
    const engine = createSoundEngine({ volume: 0.7, files: {} });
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
    const engine = createSoundEngine({ volume: 0, files: {} });
    engine.allow();
    expect(engine.play("chest.open", "world")).toBe(false);
    expect(fake.made.sources).toBe(0);
    expect(engine.counts().silent).toEqual({ volume: 1 });
    engine.setVolume(0.5);
    expect(engine.play("chest.open", "world")).toBe(true);
    expect(engine.counts().played).toEqual({ "chest.open": 1 });
  });

  it("silences the world under a pause and keeps the menu; a hidden tab silences both", () => {
    const engine = createSoundEngine({ volume: 0.7, files: {} });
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

  it("wakes a sound that fell asleep, plays what was asked for when it wakes soon, and never seconds late", async () => {
    const engine = createSoundEngine({ volume: 0.7, files: {} });
    engine.allow();
    const ctx = fake.contexts[0];
    // Safari's own state of a sound that was taken away
    ctx.state = "interrupted";
    engine.rouse();
    expect(ctx.state).toBe("running");
    ctx.state = "suspended";
    expect(engine.play("step.grass", "world")).toBe(false);
    await settle();
    expect(engine.counts()).toMatchObject({ called: { "step.grass": 1 }, played: { "step.grass": 1 }, silent: {} });
    // it wakes long after the step: the step is not heard then
    let woken = () => {};
    ctx.state = "suspended";
    ctx.currentTime = 5;
    ctx.resume = () =>
      new Promise<void>((done) => {
        woken = () => {
          ctx.state = "running";
          done();
        };
      });
    engine.play("step.grass", "world");
    await new Promise((r) => setTimeout(r, 260));
    woken();
    await settle();
    expect(engine.counts()).toMatchObject({ called: { "step.grass": 2 }, played: { "step.grass": 1 }, silent: { late: 1 } });
  });

  it("keeps the output awake with a hum while any loudness is set, and lets it go at nothing", () => {
    const engine = createSoundEngine({ volume: 0.7, files: {} });
    engine.allow();
    expect(fake.made.sources).toBe(1);
    engine.setVolume(0);
    engine.setVolume(0.5);
    expect(fake.made.sources).toBe(2);
    engine.setVolume(0.6);
    expect(fake.made.sources).toBe(2);
  });

  it("does not play the same sound twice in one moment, and knows no sound the table does not have", () => {
    const engine = createSoundEngine({ volume: 0.7, files: {} });
    engine.allow();
    expect(engine.play("step.stone", "world")).toBe(true);
    expect(engine.play("step.stone", "world")).toBe(false);
    expect(engine.play("step.grass", "world")).toBe(true);
    expect(engine.play("no.such", "world")).toBe(false);
    expect(engine.counts().called).toEqual({ "step.stone": 2, "step.grass": 1 });
    expect(engine.counts().silent).toEqual({ gap: 1 });
  });

  it("plays a sound's recorded files once they are loaded, never the same twice in a row, and its layers before that or when a file is missing", async () => {
    const asked = fakeSite();
    TABLE["test.recorded"] = { gain: 0.5, spread: 0, gapMs: 0, folder: "test/recorded", layers: [{ wave: "sine", freq: 440, attack: 0.004, decay: 0.05, gain: 0.2 }] };
    try {
      const engine = createSoundEngine({ volume: 0.7, random: () => 0, files: { "test/recorded": ["/f/a.mp3", "/f/bb.mp3", "/f/missing.mp3"] } });
      engine.allow();
      // asked at once, not yet decoded: the layers play
      expect(engine.play("test.recorded", "menu")).toBe(true);
      expect(fake.played.files).toHaveLength(0);
      await settle();
      // the folders of the sounds of events are loaded as soon as the sound is allowed, one file at a time
      expect(asked).toEqual(["/f/a.mp3", "/f/bb.mp3", "/f/missing.mp3"]);
      for (let i = 0; i < 4; i++) expect(engine.play("test.recorded", "menu")).toBe(true);
      const sizes = fake.played.files.map((f) => f.bytes);
      expect(sizes).toHaveLength(4);
      // the two files that are there, in turn; the missing one never
      for (let i = 1; i < sizes.length; i++) expect(sizes[i]).not.toBe(sizes[i - 1]);
      expect(new Set(sizes)).toEqual(new Set(["/f/a.mp3".length, "/f/bb.mp3".length]));
      expect(engine.counts().files["test.recorded"]).toBe(4);
    } finally {
      delete TABLE["test.recorded"];
    }
  });

  it("plays a frequent sound a little higher or lower each time, and a file from where its sound begins", async () => {
    fakeSite();
    let r = 0;
    const engine = createSoundEngine({ volume: 0.7, random: () => (r = (r + 0.37) % 1), files: { "hero/step-grass": ["/s/one.mp3"] } });
    engine.allow();
    await settle();
    const ctx = fake.contexts[0];
    for (let i = 0; i < 4; i++) {
      ctx.currentTime += 1;
      expect(engine.play("step.grass", "world")).toBe(true);
    }
    const rates = fake.played.files.map((f) => f.rate);
    expect(rates).toHaveLength(4);
    expect(new Set(rates).size).toBeGreaterThan(1);
    const spread = SOUNDS["step.grass"].spread;
    expect(spread).toBeGreaterThan(0);
    for (const rate of rates) expect(Math.abs(rate - 1)).toBeLessThanOrEqual(spread + 1e-9);
    // the fake's samples have no silence before them: they begin at their start
    expect(fake.played.files.every((f) => f.offset === 0)).toBe(true);
  });

  it("is silent, and says so, for a sound with neither a file nor a sound made in code", () => {
    const engine = createSoundEngine({ volume: 0.7, files: {} });
    engine.allow();
    expect(SOUNDS["cat.meow"].layers).toHaveLength(0);
    expect(engine.play("cat.meow", "world")).toBe(false);
    expect(engine.counts().silent).toEqual({ empty: 1 });
  });

  it("brings a file to the loudness of its kind and skips the silence it begins with", () => {
    const rate = 1000;
    const samples = new Float32Array(rate);
    // a quarter of a second of nothing, then a steady sound as loud as 0.2
    for (let i = 250; i < rate; i++) samples[i] = i % 2 ? 0.2 : -0.2;
    const file = { length: rate, sampleRate: rate, numberOfChannels: 1, getChannelData: () => samples };
    const target = targetOf("amb/village-day");
    const { norm, offset } = measure(file, target);
    expect(norm * 0.2).toBeCloseTo(target, 4);
    expect(offset).toBeGreaterThan(0.24);
    expect(offset).toBeLessThan(0.25);
    // a bed is softer than a step
    expect(targetOf("amb/village-day")).toBeLessThan(targetOf("hero/step-grass"));
    // a file that is all silence is left as it is
    expect(measure({ ...file, getChannelData: () => new Float32Array(rate) }, target)).toEqual({ norm: 1, offset: 0 });
  });

  it("goes round a loop with a cross-fade into another file of its folder, and lets a loop at nothing go", async () => {
    fakeSite();
    let now = 0;
    const engine = createSoundEngine({ volume: 0.7, random: () => 0, clock: () => now, files: { "amb/test": ["/l/one.mp3", "/l/second.mp3"] } });
    engine.allow();
    engine.want(["amb/test"]);
    await settle();
    engine.loop("bed:test", "amb/test", 1);
    expect(engine.loops()).toEqual(["bed:test"]);
    expect(fake.played.files).toHaveLength(1);
    const ctx = fake.contexts[0];
    // not yet near the end: nothing new
    ctx.currentTime = 1;
    engine.tick();
    expect(fake.played.files).toHaveLength(1);
    // near the end, the next file is laid to begin before the first ends, and it is the other one
    ctx.currentTime = FILE_SECONDS - 2.5;
    engine.tick();
    expect(fake.played.files).toHaveLength(2);
    const [a, b] = fake.played.files;
    expect(b.bytes).not.toBe(a.bytes);
    expect(b.at).toBeLessThan(a.at + FILE_SECONDS);
    expect(b.at).toBeGreaterThan(a.at + FILE_SECONDS - 2.5);
    expect(engine.counts().loops["bed:test"]).toMatchObject({ folder: "amb/test", level: 1 });
    // at nothing it fades, and a few seconds later it is gone
    engine.loop("bed:test", "amb/test", 0);
    now = 1;
    engine.tick();
    expect(engine.loops()).toEqual(["bed:test"]);
    now = 6;
    engine.tick();
    expect(engine.loops()).toEqual([]);
  });

  it("lets go of the files of a place not asked for in a minute, and keeps those of the sounds of events", async () => {
    fakeSite();
    let now = 0;
    TABLE["test.kept"] = { gain: 0.5, spread: 0, gapMs: 0, folder: "test/kept", layers: [] };
    try {
      const engine = createSoundEngine({ volume: 0.7, clock: () => now, files: { "amb/test": ["/u/bed.mp3"], "test/kept": ["/u/kept.mp3"] } });
      engine.allow();
      engine.want(["amb/test"]);
      await settle();
      expect(engine.counts().folders).toEqual(["amb/test", "test/kept"]);
      now = UNLOAD_AFTER - 1;
      engine.tick();
      expect(engine.counts().loaded).toBe(2);
      now = UNLOAD_AFTER + 1;
      engine.tick();
      expect(engine.counts().folders).toEqual(["test/kept"]);
    } finally {
      delete TABLE["test.kept"];
    }
  });

  it("streams the music of a folder, goes over into the next track before the end, and plays none at a setting of zero", () => {
    const { made, element } = fakeElement();
    const engine = createSoundEngine({ volume: 0.7, music: 0.6, random: () => 0, element, files: { "music/menu": ["/m/one.mp3", "/m/two.mp3"] } });
    engine.allow();
    engine.music("music/menu");
    expect(engine.counts().music).toMatchObject({ folder: "music/menu", file: "/m/one.mp3" });
    expect(made[0].played).toBe(1);
    // the next track is brought before it is needed
    expect(made.map((m) => m.src)).toEqual(["/m/one.mp3", "/m/two.mp3"]);
    made[0].currentTime = 30 - MUSIC.crossfade + 0.1;
    engine.tick();
    expect(engine.counts().music.file).toBe("/m/two.mp3");
    expect(made[1].played).toBe(1);
    // a hidden tab holds the music still, and it goes on when the tab is shown
    engine.setHidden(true);
    expect(made[1].pause).toHaveBeenCalled();
    engine.setHidden(false);
    expect(made[1].played).toBe(2);
    engine.setMusicVolume(0);
    expect(engine.counts().music.file).toBeNull();
    // one track alone goes round by itself
    const single = fakeElement();
    const one = createSoundEngine({ volume: 0.7, music: 0.6, element: single.element, files: { "music/camp": ["/m/camp.mp3"] } });
    one.allow();
    one.music("music/camp");
    expect(single.made[0].loop).toBe(true);
  });

  it("plays a tune of a reward over the music, the music sinking under it", async () => {
    fakeSite();
    const { element } = fakeElement();
    const engine = createSoundEngine({ volume: 0.7, music: 0.6, element, files: { "music/menu": ["/m/one.mp3"], "music/sting-reward": ["/s/reward.mp3"] } });
    engine.allow();
    engine.music("music/menu");
    await settle();
    expect(engine.sting("music/sting-reward")).toBe(true);
    expect(engine.counts().music.stings).toBe(1);
    expect(engine.counts().music.level).toBeCloseTo(0.36 * MUSIC.master * MUSIC.gain * MUSIC.duck, 5);
    const ducked = fake.played.gains.some((g) => g.gain.setTargetAtTime.mock.calls.some((c) => c[0] === MUSIC.duck));
    expect(ducked).toBe(true);
  });

  it("is silent, and still counts, in a browser that has no sound", () => {
    vi.unstubAllGlobals();
    const engine = createSoundEngine({ volume: 0.7, files: {} });
    engine.allow();
    expect(engine.play("jump", "world")).toBe(false);
    expect(engine.counts()).toMatchObject({ called: { jump: 1 }, silent: { none: 1 }, context: "none" });
  });
});
