import { afterEach, describe, expect, it, vi } from "vitest";
import { STORE_KEY, STORE_VERSION, emptyStored, loadStored, parseStored, saveStored, useStore } from "@/lib/store";
import { FALLBACK_LANGUAGE, LANGUAGES, startLanguage } from "@/lib/site";
import { resolveMotion } from "@/lib/motion";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  useStore.setState(emptyStored());
});

const record = (extra: object = {}) => JSON.stringify({ version: STORE_VERSION, settings: { lang: "en", reducedMotion: true }, progress: { "addition/lesson": { done: true } }, ...extra });

describe("The record of the reader", () => {
  it("lives under one key, and carries its version inside", () => {
    useStore.getState().setLang("fr");
    expect(Object.keys(window.localStorage)).toEqual([STORE_KEY]);
    expect(JSON.parse(window.localStorage.getItem(STORE_KEY) as string)).toEqual({ version: STORE_VERSION, settings: { lang: "fr", reducedMotion: null }, progress: {} });
  });

  it("reads back what was kept", () => {
    expect(parseStored(record())).toEqual({ version: STORE_VERSION, settings: { lang: "en", reducedMotion: true }, progress: { "addition/lesson": { done: true } } });
  });

  it("reads nothing as an empty record", () => {
    expect(parseStored(null)).toEqual(emptyStored());
    expect(parseStored("")).toEqual(emptyStored());
  });

  it("reads a record of another version as empty: an old one, a future one, none", () => {
    for (const version of [0, 2, 99, "1", null]) expect(parseStored(record({ version })), String(version)).toEqual(emptyStored());
    expect(parseStored(JSON.stringify({ settings: { lang: "en" } }))).toEqual(emptyStored());
  });

  it("reads a broken record as empty, whatever it is", () => {
    for (const raw of ["{", "not json", "[]", "null", "42", '"text"', "true", '{"version":1,"settings":7,"progress":[]}']) {
      const read = parseStored(raw);
      expect(read.version, raw).toBe(STORE_VERSION);
      expect(read.settings, raw).toEqual(emptyStored().settings);
      expect(read.progress, raw).toEqual({});
    }
  });

  it("puts back the fields that are not as expected and keeps the rest", () => {
    const read = parseStored(JSON.stringify({ version: STORE_VERSION, settings: { lang: 5, reducedMotion: "yes" }, progress: { a: 1 } }));
    expect(read).toEqual({ version: STORE_VERSION, settings: { lang: null, reducedMotion: null }, progress: { a: 1 } });
  });

  it("is read on 1000 shuffled records without a throw", () => {
    let seed = 12345;
    const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648);
    const pieces = ['{"version":1', ',"settings":{"lang":"ru"}', ',"progress":{"a":[1,2]}', "}", "{", '"', "null", "[", "]", ":", ","];
    for (let i = 0; i < 1000; i++) {
      const raw = Array.from({ length: 1 + (next() % 8) }, () => pieces[next() % pieces.length]).join("");
      const read = parseStored(raw);
      expect(read.version).toBe(STORE_VERSION);
      expect(typeof read.progress).toBe("object");
    }
  });

  it("does not fail when the browser gives no storage", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("denied", "SecurityError");
    });
    expect(loadStored()).toEqual(emptyStored());
    expect(saveStored(emptyStored())).toBe(false);
    expect(() => useStore.getState().setLang("ko")).not.toThrow();
    expect(useStore.getState().settings.lang).toBe("ko");
  });

  it("does not fail when the storage is full", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(saveStored(emptyStored())).toBe(false);
    expect(() => useStore.getState().setReducedMotion(true)).not.toThrow();
    expect(useStore.getState().settings.reducedMotion).toBe(true);
  });
});

describe("The store of settings and progress", () => {
  it("keeps a setting, and loads it again from the browser", () => {
    useStore.getState().setReducedMotion(true);
    useStore.getState().setLang("ko");
    useStore.setState(emptyStored());
    useStore.setState(loadStored());
    expect(useStore.getState().settings).toEqual({ lang: "ko", reducedMotion: true });
  });

  it("keeps the progress of a lesson by its name, and drops all of it on a reset without touching the settings", () => {
    const { setProgress, setLang, resetProgress } = useStore.getState();
    setLang("fr");
    setProgress("addition/lesson", { done: true });
    setProgress("addition/house-a", { done: false, seed: 7 });
    expect(useStore.getState().progress).toEqual({ "addition/lesson": { done: true }, "addition/house-a": { done: false, seed: 7 } });
    expect(parseStored(window.localStorage.getItem(STORE_KEY)).progress).toEqual(useStore.getState().progress);
    resetProgress();
    expect(useStore.getState().progress).toEqual({});
    expect(useStore.getState().settings.lang).toBe("fr");
    expect(parseStored(window.localStorage.getItem(STORE_KEY)).progress).toEqual({});
  });
});

describe("The language to start in", () => {
  it("is the chosen one when the site offers it", () => {
    for (const { code } of LANGUAGES) expect(startLanguage(code, "xx-XX")).toBe(code);
  });

  it("is the browser's when none is chosen or the chosen one is not offered", () => {
    expect(startLanguage(null, "fr-CA")).toBe("fr");
    expect(startLanguage("de", "ko-KR")).toBe("ko");
  });

  it("is the fallback when neither is offered, and the fallback is Russian", () => {
    expect(startLanguage(null, "de-DE")).toBe(FALLBACK_LANGUAGE);
    expect(startLanguage(null, undefined)).toBe("ru");
    expect(FALLBACK_LANGUAGE).toBe("ru");
  });
});

describe("Less motion", () => {
  it("is the setting when there is one, else the system's", () => {
    for (const system of [true, false]) {
      expect(resolveMotion(true, system)).toBe(true);
      expect(resolveMotion(false, system)).toBe(false);
      expect(resolveMotion(null, system)).toBe(system);
    }
  });
});
