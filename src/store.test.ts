import { act, render } from "@testing-library/react";
import { createElement, useState, useSyncExternalStore } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyCastle } from "@/castle/state/shape";
import { useProgress } from "@/components/VillageProgress";
import { emptySave } from "@/game/save";
import { CASTLE_NAME, storedCastleStore } from "@/lib/castle";
import { GAME_NAME, gameSaves } from "@/lib/castleGame";
import { ACCOUNT_VERSION, PROGRESS_VERSION, mergeAccount, mergeProgress, parseProgress } from "@/lessons/engine";
import type { Account, Done, Progress, Run, Tally } from "@/lessons/engine";
import { ACCOUNT_NAME, PROGRESS_NAME, storedAccount, storedProgress } from "@/lib/lessons";
import { STORE_KEY, STORE_VERSION, emptyStored, loadStored, parseStored, sameContent, saveStored, useStore } from "@/lib/store";
import { FALLBACK_LANGUAGE, LANGUAGES, startLanguage } from "@/lib/site";
import { resolveMotion } from "@/lib/motion";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  useStore.setState(emptyStored());
});

const kept = (extra: object = {}) => JSON.stringify({ version: STORE_VERSION, settings: { lang: "en", reducedMotion: true }, progress: { "addition/lesson": { done: true } }, ...extra });

describe("The record of the reader", () => {
  it("lives under one key, and carries its version inside", () => {
    useStore.getState().setLang("fr");
    expect(Object.keys(window.localStorage)).toEqual([STORE_KEY]);
    expect(JSON.parse(window.localStorage.getItem(STORE_KEY) as string)).toEqual({ version: STORE_VERSION, settings: { lang: "fr", reducedMotion: null }, progress: {} });
  });

  it("reads back what was kept", () => {
    expect(parseStored(kept())).toEqual({ version: STORE_VERSION, settings: { lang: "en", reducedMotion: true }, progress: { "addition/lesson": { done: true } } });
  });

  it("reads nothing as an empty record", () => {
    expect(parseStored(null)).toEqual(emptyStored());
    expect(parseStored("")).toEqual(emptyStored());
  });

  it("reads a record of another version as empty: an old one, a future one, none", () => {
    for (const version of [0, 2, 99, "1", null]) expect(parseStored(kept({ version })), String(version)).toEqual(emptyStored());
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

/** a small seeded source of whole numbers, for the checks over 1000 shuffled records */
function source(seed: number) {
  let state = seed + 1;
  return (below: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % below;
  };
}

const finished = (day: string, seed = 1): Done => ({ form: "lesson", seed, day, examples: [{ key: "a", hinted: false }] });
const record = (done: Record<string, Done>, open: Record<string, Run> = {}): Progress => ({ version: PROGRESS_VERSION, open, done });
const tally = (seen: number, last: number): Tally => ({ seen, helped: 0, last, recent: [false] });
const account = (facts: Record<string, Tally>, lessons: number): Account => ({ version: ACCOUNT_VERSION, lessons, facts, splits: {} });
const run = (step: number, seed = 5): Run => ({ seed, step, phase: "asking", wrong: 0, hintShown: false, hinted: [], slipped: [], tasks: [], feedback: null });

describe("Two tabs on one device", () => {
  it("do not write over each other's finished lessons: a tab that has been open for long keeps what the other kept", () => {
    const { setProgress } = useStore.getState();
    setProgress(PROGRESS_NAME, record({ "addition/lesson": finished("2026-12-01") }));
    // the other tab started before that lesson was finished and knows only its own
    useStore.setState({ progress: {} });
    setProgress(PROGRESS_NAME, record({ "subtraction/lesson": finished("2026-12-02") }));
    const inBrowser = parseProgress(parseStored(window.localStorage.getItem(STORE_KEY)).progress[PROGRESS_NAME]);
    expect(Object.keys(inBrowser.done).sort()).toEqual(["addition/lesson", "subtraction/lesson"]);
    // and the tab itself now knows both
    expect(Object.keys(storedProgress().done).sort()).toEqual(["addition/lesson", "subtraction/lesson"]);
  });

  it("do not write over each other's account of examples: what was seen only goes up", () => {
    const { setProgress } = useStore.getState();
    setProgress(ACCOUNT_NAME, account({ "g:1": tally(3, 3), "g:2": tally(1, 1) }, 3));
    useStore.setState({ progress: {} });
    setProgress(ACCOUNT_NAME, account({ "g:2": tally(2, 2), "g:3": tally(1, 1) }, 2));
    const now = storedAccount();
    expect(now.facts["g:1"].seen).toBe(3);
    expect(now.facts["g:2"].seen).toBe(2);
    expect(now.facts["g:3"].seen).toBe(1);
    expect(now.lessons).toBe(3);
  });

  it("do not write over the progress when one of them only changes a setting", () => {
    useStore.getState().setProgress(PROGRESS_NAME, record({ "addition/lesson": finished("2026-12-01") }));
    useStore.setState({ progress: {} });
    useStore.getState().setLang("fr");
    expect(Object.keys(parseProgress(parseStored(window.localStorage.getItem(STORE_KEY)).progress[PROGRESS_NAME]).done)).toEqual(["addition/lesson"]);
    expect(parseStored(window.localStorage.getItem(STORE_KEY)).settings.lang).toBe("fr");
  });

  it("take up what the other wrote when the browser says the record changed", () => {
    useStore.getState().setProgress(PROGRESS_NAME, record({ "addition/lesson": finished("2026-12-01") }));
    const other = { version: STORE_VERSION, settings: { lang: "ko", reducedMotion: null }, progress: { [PROGRESS_NAME]: record({ "multiplication/lesson": finished("2026-12-03") }) } };
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: STORE_KEY, newValue: JSON.stringify(other) }));
    });
    expect(Object.keys(storedProgress().done).sort()).toEqual(["addition/lesson", "multiplication/lesson"]);
    expect(useStore.getState().settings.lang).toBe("ko");
  });

  it("let another key of the browser be, and take an emptied record as a reset", () => {
    useStore.getState().setProgress(PROGRESS_NAME, record({ "addition/lesson": finished("2026-12-01") }));
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "something-else", newValue: "{}" }));
    });
    expect(Object.keys(storedProgress().done)).toEqual(["addition/lesson"]);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: STORE_KEY, newValue: JSON.stringify(emptyStored()) }));
    });
    expect(storedProgress().done).toEqual({});
  });

  it("keep the run in hand, finish what was finished, and keep the later day of a lesson finished in both", () => {
    const stored = record({ x: finished("2026-12-05", 1), y: finished("2026-12-01", 2) }, { z: run(4), w: run(2) });
    const mine = record({ x: finished("2026-12-02", 3), y: finished("2026-12-09", 4), w: finished("2026-12-09", 6) }, { z: run(1, 9) });
    const merged = mergeProgress(stored, mine);
    // the later day stands
    expect(merged.done.x.seed).toBe(1);
    expect(merged.done.y.seed).toBe(4);
    // the run of the tab in hand stands over the other's run of the same occasion
    expect(merged.open.z).toEqual(run(1, 9));
    // a run that the writing tab has just finished is not brought back from the other record
    expect(merged.open.w).toBeUndefined();
  });

  it("only grow, whatever the two records are, on 1000 shuffled pairs: nothing finished or seen is lost, and a join of a record with itself is itself", () => {
    for (let n = 0; n < 1000; n++) {
      const pick = source(n);
      const keys = ["a", "b", "c", "d", "e"];
      const some = (flag: number) => keys.filter((_, i) => pick(flag) === 0 || i === pick(keys.length));
      const side = () => record(Object.fromEntries(some(2).map((key) => [key, finished(`2026-12-0${1 + pick(9)}`, pick(50))])), Object.fromEntries(some(3).map((key) => [key, run(pick(5), pick(50))])));
      const stored = side();
      const mine = side();
      const merged = mergeProgress(stored, mine);
      for (const key of [...Object.keys(stored.done), ...Object.keys(mine.done)]) expect(merged.done[key], `pair ${n} ${key}`).toBeDefined();
      for (const key of Object.keys(mine.open)) expect(merged.open[key], `pair ${n} ${key}`).toEqual(mine.open[key]);
      expect(mergeProgress(stored, stored)).toEqual(stored);

      const facts = () => Object.fromEntries(some(2).map((key) => [key, tally(1 + pick(9), pick(30))]));
      const one = account(facts(), pick(30));
      const two = account(facts(), pick(30));
      const both = mergeAccount(one, two);
      expect(both.lessons).toBeGreaterThanOrEqual(Math.max(one.lessons, two.lessons));
      for (const id of new Set([...Object.keys(one.facts), ...Object.keys(two.facts)])) {
        expect(both.facts[id].seen, `pair ${n} ${id}`).toBe(Math.max(one.facts[id]?.seen ?? 0, two.facts[id]?.seen ?? 0));
      }
      expect(mergeAccount(one, one)).toEqual(one);
    }
  });
});

describe("A write of one record", () => {
  const hero = (x: number) => ({ place: "world", by: "village", x, z: 2, floor: 0, yaw: 0, pitch: 0 });
  const save = (x: number) => gameSaves.save({ ...emptySave(), hero: hero(x) });
  const lessons = record({ "addition/lesson": finished("2026-12-01"), "addition/house-a": { ...finished("2026-12-02"), form: "house" } }, { "subtraction/lesson": run(2) });

  /** a tab that holds every record a player has: lessons, the account of examples, the castle, the homework, the game */
  const seed = () => {
    const { setProgress } = useStore.getState();
    setProgress(PROGRESS_NAME, lessons);
    setProgress(ACCOUNT_NAME, account({ "g:1": tally(3, 3) }, 3));
    setProgress(CASTLE_NAME, { ...emptyCastle(), built: ["moat"] });
    setProgress("homework", { version: 1, list: [1, 2, 3] });
    save(1);
  };

  it("leaves every other record the very object it was: the place of the hero kept again and again changes the record of the game only", () => {
    seed();
    const before = useStore.getState().progress;
    for (let x = 2; x < 6; x++) {
      save(x);
      const after = useStore.getState().progress;
      for (const name of Object.keys(before)) {
        if (name === GAME_NAME) expect(after[name], name).not.toBe(before[name]);
        else expect(after[name], name).toBe(before[name]);
      }
    }
    expect(gameSaves.load().hero?.x).toBe(5);
  });

  it("that says what the record said is no change at all: the progress is the very object, and nobody is told", () => {
    seed();
    const before = useStore.getState().progress;
    let told = 0;
    const off = useStore.subscribe(() => told++);
    save(1);
    useStore.getState().setProgress(PROGRESS_NAME, JSON.parse(JSON.stringify(lessons)));
    useStore.getState().setProgress(CASTLE_NAME, { ...emptyCastle(), built: ["moat"] });
    off();
    expect(useStore.getState().progress).toBe(before);
    expect(told).toBe(0);
  });

  it("does not draw the page of the castle again: what the page reads of the store (the lessons, the castle) is told of nothing when the place of the hero is kept", () => {
    seed();
    let drawn = 0;
    let castleTold = 0;
    function Page() {
      drawn++;
      const progress = useProgress();
      const [store] = useState(storedCastleStore);
      const state = useSyncExternalStore(store.subscribe, store.get);
      return createElement("p", null, `${Object.keys(progress.done).length} ${state.built.length}`);
    }
    const page = render(createElement(Page));
    const off = storedCastleStore().subscribe(() => castleTold++);
    const first = drawn;
    for (let x = 2; x < 6; x++) act(() => void save(x));
    off();
    expect(drawn).toBe(first);
    expect(castleTold).toBe(0);
    // and a change of the lessons is still told
    act(() => useStore.getState().setProgress(PROGRESS_NAME, record({ ...lessons.done, "multiplication/lesson": finished("2026-12-03") })));
    expect(drawn).toBe(first + 1);
    page.unmount();
  });

  it("from another tab leaves the records it did not change the very objects they were", () => {
    seed();
    const before = useStore.getState();
    const other = JSON.parse(window.localStorage.getItem(STORE_KEY) as string) as { progress: Record<string, unknown> };
    other.progress[GAME_NAME] = { ...(other.progress[GAME_NAME] as object), hero: hero(9) };
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: STORE_KEY, newValue: JSON.stringify(other) }));
    });
    const after = useStore.getState();
    expect(after.settings).toBe(before.settings);
    for (const name of Object.keys(before.progress)) {
      if (name === GAME_NAME) expect(gameSaves.load().hero?.x).toBe(9);
      else expect(after.progress[name], name).toBe(before.progress[name]);
    }
  });

  it("knows two values that say the same from two that do not", () => {
    expect(sameContent({ a: 1, b: [1, { c: "x" }], d: undefined }, { b: [1, { c: "x" }], a: 1 })).toBe(true);
    expect(sameContent({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(sameContent([1, 2], [1, 2, 3])).toBe(false);
    expect(sameContent({ 0: 1 }, [1])).toBe(false);
    expect(sameContent(null, {})).toBe(false);
    expect(sameContent(1, "1")).toBe(false);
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
