import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSoundEngine } from "./castleSound";

/** the browser's sound, as much of it as the engine asks: every node counts that it was made, and the state follows suspend and resume */
function fakeContext() {
  const made = { sources: 0, contexts: 0 };
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn() });
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn(), gain: param(), frequency: param(), Q: param(), type: "" });
  const source = () => {
    made.sources++;
    return { ...node(), buffer: null, loop: false, start: vi.fn(), stop: vi.fn(), onended: null };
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
  }
  return { Fake, made };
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

  it("is silent, and still counts, in a browser that has no sound", () => {
    vi.unstubAllGlobals();
    const engine = createSoundEngine({ volume: 0.7 });
    engine.allow();
    expect(engine.play("jump", "world")).toBe(false);
    expect(engine.counts()).toMatchObject({ called: { jump: 1 }, silent: { none: 1 }, context: "none" });
  });
});
