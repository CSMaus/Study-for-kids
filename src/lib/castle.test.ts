import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryStore } from "@/castle/plan/store";
import idsSource from "@/castle/ids.ts?raw";
import { joinRecords } from "@/castle/state/join";
import joinSource from "@/castle/state/join.ts?raw";
import { layersOf, openChest } from "@/castle/state/rules";
import { mapOf } from "@/castle/state/map";
import { emptyCastle, parseCastle } from "@/castle/state/shape";
import shapeSource from "@/castle/state/shape.ts?raw";
import type { CastleState } from "@/castle/types";
import { textsOf } from "@/explain/texts";
import bootSource from "@/boot.tsx?raw";
import { CASTLE_NAME, castleNewer, storedCastle, storedCastleRead, storedCastleStore, storeCastle } from "@/lib/castle";
import castleSource from "@/lib/castle.ts?raw";
import { useCastleStore } from "@/lib/castleEntry";
import { PROGRESS_NAME, storedProgress } from "@/lib/lessons";
import { STORE_KEY, emptyStored, loadStored, parseStored, takeStored, useStore } from "@/lib/store";

/**
 * the castle in the store of the app: kept in the one record `castle`, coming back after a reload, joined between two tabs, never stopping a page on a record that cannot be read, and gone with a
 * reset of the progress. the browser is the jsdom's; each test begins with it empty.
 */

beforeEach(() => {
  window.localStorage.clear();
  useStore.setState(emptyStored());
});
afterEach(() => {
  window.localStorage.clear();
  useStore.setState(emptyStored());
});

const kept = (): unknown => parseStored(window.localStorage.getItem(STORE_KEY)).progress[CASTLE_NAME];
/** a reload of the page: the store is read from the browser again */
const reload = (): void => useStore.setState(loadStored());
const built = (...stages: CastleState["built"]): CastleState => ({ ...emptyCastle(), built: stages });

describe("The castle in the store", () => {
  it("is empty when nothing was kept", () => {
    expect(storedCastle()).toEqual(emptyCastle());
    expect(kept()).toBeUndefined();
  });

  it("keeps the chest opened in the library after the page is closed and opened another day, and the layer and the map are the same (the question of the task)", () => {
    const written = openChest({ ...emptyCastle(), built: ["moat", "vestibule", "library"], unsealed: ["niche-east"] }, "library");
    storeCastle(written);
    expect(kept()).toEqual(written);
    // the tab is closed, the memory is gone, the page is opened again
    useStore.setState(emptyStored());
    reload();
    const read = storedCastle();
    expect(read).toEqual(written);
    expect(layersOf(read, "library")).toEqual({ always: true, set: true, finds: false });
    expect(layersOf(read, "library")).toEqual(layersOf(written, "library"));
    expect(mapOf(read, null, () => false)).toEqual(mapOf(written, null, () => false));
    // the library is open (its seal is off), and its chest has the mark of an open one
    const library = mapOf(read, null, () => false).find((r) => r.room === "library");
    expect(library?.status).toBe("open");
    expect(library?.chest).toBe("done");
  });

  it("is in the record of its own, beside the lessons, and a write of the castle touches nothing else", () => {
    const before = storedProgress();
    storeCastle(built("moat"));
    expect(storedProgress()).toEqual(before);
    expect(Object.keys(parseStored(window.localStorage.getItem(STORE_KEY)).progress)).toEqual([CASTLE_NAME]);
  });

  it("is dropped by the reset of the progress, which the page for grown-ups makes, and the settings stay", () => {
    useStore.getState().setLang("fr");
    storeCastle(built("moat", "walls"));
    useStore.getState().resetProgress();
    expect(storedCastle()).toEqual(emptyCastle());
    expect(kept()).toBeUndefined();
    expect(parseStored(window.localStorage.getItem(STORE_KEY)).settings.lang).toBe("fr");
  });

  it("is read as no castle when the record is broken or of another version, and the page goes on and the lessons are not spoiled", () => {
    const lessons = { version: 1, open: {}, done: {} };
    for (const castle of ["broken", 5, [], { version: 1 }, { version: 2, built: ["moat"] }, { ...emptyCastle(), built: "moat" }]) {
      window.localStorage.setItem(STORE_KEY, JSON.stringify({ version: 1, settings: { lang: null, reducedMotion: null }, progress: { [CASTLE_NAME]: castle, [PROGRESS_NAME]: lessons } }));
      reload();
      expect(() => storedCastle()).not.toThrow();
      expect(storedCastle(), JSON.stringify(castle)).toEqual(emptyCastle());
      expect(storedProgress().done).toEqual({});
      const entry = storedCastleStore();
      expect(entry.get()).toEqual(emptyCastle());
    }
  });

  it("joins two tabs: a tab that has been open for long and writes less than the other kept does not take back what the other opened", () => {
    storeCastle({ ...built("moat", "walls", "hall-roof", "vestibule"), chests: ["throne"] });
    // the other tab started before that and knows only the moat, and the library that it found things in
    useStore.setState({ progress: {} });
    storeCastle({ ...built("moat", "library"), finds: ["library"] });
    const inBrowser = parseCastle(kept()) as CastleState;
    expect(inBrowser.built).toEqual(["moat", "walls", "hall-roof", "vestibule", "library"]);
    expect(inBrowser.chests).toEqual(["throne"]);
    expect(inBrowser.finds).toEqual(["library"]);
    // and the tab itself now knows all of it
    expect(storedCastle()).toEqual(inBrowser);
  });

  it("joins two tabs when one of them only changes a setting", () => {
    storeCastle(built("moat", "walls"));
    useStore.setState({ progress: {} });
    useStore.getState().setLang("ko");
    expect((parseCastle(kept()) as CastleState).built).toEqual(["moat", "walls"]);
  });

  it("does not write over a record of a later version, which an older app of this device wrote", () => {
    const newer = { version: 2, built: ["moat"], sky: true };
    window.localStorage.setItem(STORE_KEY, JSON.stringify({ version: 1, settings: { lang: null, reducedMotion: null }, progress: { [CASTLE_NAME]: newer } }));
    useStore.setState({ progress: {} });
    storeCastle(built("walls"));
    expect(kept()).toEqual(newer);
  });
});

describe("The join of the record in every tab", () => {
  it("is put in the store by the entry of the app (src/boot.tsx), by the one module that holds the pure join and nothing of the plan, the rooms or the scene", () => {
    expect(bootSource).toMatch(/import "@\/lib\/castle";/);
    for (const [name, source] of Object.entries({ castle: castleSource, join: joinSource, shape: shapeSource, ids: idsSource })) {
      const imports = [...source.matchAll(/^import (?!type)[^\n]*from "([^"]+)"/gm)].map((m) => m[1]);
      for (const from of imports) expect(from, `${name} imports ${from}`).not.toMatch(/three|castle\/plan|castle\/rooms|castle\/walk|castle\/outer|castle\/kit|world\/|react/);
    }
  });

  it("joins a record that a frozen tab writes with the newer one that is in the browser, by the join that the app registered", () => {
    storeCastle(built("moat", "walls"));
    useStore.setState({ progress: { [CASTLE_NAME]: emptyCastle() } });
    useStore.getState().setLang("fr");
    expect((parseCastle(kept()) as CastleState).built).toEqual(["moat", "walls"]);
  });
});

describe("The identity of the record between tabs", () => {
  it("is kept: the join of two records that give a castle that is one of them is that record itself, whichever side it is on", () => {
    const a = JSON.parse(JSON.stringify(built("moat", "walls")));
    const same = JSON.parse(JSON.stringify(a));
    const less = JSON.parse(JSON.stringify(built("moat")));
    expect(joinRecords(a, same)).toBe(same);
    expect(joinRecords(a, less)).toBe(a);
    expect(joinRecords(less, a)).toBe(a);
    // a record that has what this app drops (an id it does not know) is not the castle that the join gives: the join is a new object then
    const odd = { ...a, built: [...a.built, "no-such-stage"] };
    expect(joinRecords(odd, less)).toEqual(a);
    expect(joinRecords(odd, less)).not.toBe(odd);
    // a record that cannot be read gives way to the one that can, and that one is itself when it is already as it is read
    expect(joinRecords("broken", a)).toBe(a);
    expect(joinRecords(a, "broken")).toBe(a);
  });

  it("is no change of the castle when a write of a lesson in another tab brings the record in again: the listener is not called, the state is the same object", () => {
    const entry = storedCastleStore();
    entry.set(built("moat", "walls"));
    const now = entry.get();
    const heard = vi.fn();
    entry.subscribe(heard);
    const { progress, settings } = useStore.getState();
    // what another tab wrote: the castle as it has it (a copy read from the browser), and a lesson of its own
    takeStored({ version: 1, settings, progress: { ...JSON.parse(JSON.stringify(progress)), [PROGRESS_NAME]: { version: 1, open: {}, done: { "addition/lesson?1": { form: "lesson", seed: 1 } } } } });
    expect(storedProgress().done["addition/lesson?1"]).toBeDefined();
    expect(heard).not.toHaveBeenCalled();
    expect(entry.get()).toBe(now);
    // and a castle that did change in the other tab is heard
    takeStored({ version: 1, settings, progress: { [CASTLE_NAME]: built("moat", "walls", "vestibule") } });
    expect(heard).toHaveBeenCalledTimes(1);
    expect(entry.get().built).toEqual(["moat", "walls", "vestibule"]);
  });
});

describe("A record of a later version on the device", () => {
  const newer = { version: 2, built: ["moat"], sky: true };

  it("is told by the read of the state, as the empty castle with the mark, so that the page can say so instead of showing an empty castle that nothing changes", () => {
    expect(storedCastleRead()).toEqual({ state: emptyCastle(), newer: false });
    window.localStorage.setItem(STORE_KEY, JSON.stringify({ version: 1, settings: { lang: null, reducedMotion: null }, progress: { [CASTLE_NAME]: newer } }));
    reload();
    expect(storedCastleRead()).toEqual({ state: emptyCastle(), newer: true });
    expect(castleNewer()).toBe(true);
    const entry = storedCastleStore();
    entry.set(built("moat", "walls"));
    // the page changes nothing: the record stays as the later app wrote it, and still says "newer"
    expect(kept()).toEqual(newer);
    expect(castleNewer()).toBe(true);
  });

  it("has its text in the four languages, in the file of the words of the castle, short and without the words of a version of a program", () => {
    for (const code of ["ru", "en", "ko", "fr"]) {
      const line = textsOf("castle/store", code)?.lines["store.newer"] ?? "";
      expect(line.length, code).toBeGreaterThan(10);
      expect(line.length, code).toBeLessThan(130);
    }
    expect(textsOf("castle/store", "ru")?.lines["store.newer"]).not.toMatch(/версия программы/i);
  });
});

describe("The view of the owner", () => {
  it("starts from an empty castle of its own, reads nothing of the child's, and writes nowhere", () => {
    storeCastle(built("moat", "walls"));
    const { result } = renderHook(() => useCastleStore("view"));
    expect(result.current.get()).toEqual(emptyCastle());
    result.current.set(built("moat"));
    expect(result.current.get().built).toEqual(["moat"]);
    expect(storedCastle().built).toEqual(["moat", "walls"]);
    expect((parseCastle(kept()) as CastleState).built).toEqual(["moat", "walls"]);
    // the child's own entry in the same page still gives the child's castle
    const play = renderHook(() => useCastleStore("play"));
    expect(play.result.current.get().built).toEqual(["moat", "walls"]);
  });
});

describe("The entry that the page of the castle reads and writes", () => {
  it("gives the same state while the record is the same, so that a page draws once", () => {
    const entry = storedCastleStore();
    expect(entry.get()).toBe(entry.get());
    entry.set(built("moat"));
    const now = entry.get();
    expect(now).toBe(entry.get());
    expect(now.built).toEqual(["moat"]);
    // another record in the store of the app does not change what the entry gives
    useStore.getState().setLang("fr");
    expect(entry.get()).toBe(now);
  });

  it("tells a listener of each change of the castle, and of no other, until it is stopped", () => {
    const entry = storedCastleStore();
    const heard = vi.fn();
    const stop = entry.subscribe(heard);
    entry.set(built("moat"));
    expect(heard).toHaveBeenCalledTimes(1);
    useStore.getState().setLang("ru");
    expect(heard).toHaveBeenCalledTimes(1);
    entry.set(entry.get());
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    entry.set(built("moat", "walls"));
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("shows the state of the other tab when the other tab wrote it, and never goes back to less than the browser holds", () => {
    const entry = storedCastleStore();
    entry.set(built("moat", "walls"));
    // a write of less (the owner's view has a store of its own, so only a faulty page does this) reads back as the union
    entry.set(built("moat"));
    expect(entry.get().built).toEqual(["moat", "walls"]);
  });

  it("is of the same kind as the entry kept in memory: the page changes one line to use one for the other", () => {
    const store = memoryStore(emptyCastle());
    const stored = storedCastleStore();
    expect(Object.keys(store).sort()).toEqual(Object.keys(stored).sort());
    // the owner's view starts from what the child has and writes nowhere
    const view = memoryStore(stored.get());
    view.set(built("moat", "walls"));
    expect(kept()).toBeUndefined();
  });
});
