import { beforeEach, describe, expect, it } from "vitest";
import { SANDBOX_NAME, buildSave, mergeSave, readSave, replaceSave, saveText, type Save } from "@/lib/save";
import { STORE_KEY, emptyStored, joinProgress, parseStored, useStore, type Stored } from "@/lib/store";
import { PLOT_SPECS } from "./ground";
import { BUILD_VERSION, keep, place, type Block, type Built } from "./plots";
import { BUILD_FIELD, LEARNT_FIELD, SANDBOX_RECORD, builtOf, hasBuild, isNewerBuild, joinSaved, joinTabs, learntOf, stockOf, withBuilt, withLearnt } from "./record";
import { storeBuilt, storeLearnt, storedSandbox } from "./store";

/**
 * what the child built, in the record of the game and in the save (docs/KIDS-SAVE.md, section 11; 28.12.2026: no save may be broken by it): an old record
 * with no field reads as empty plots and is not changed until the child builds; rubbish reads as empty plots; what is built comes back after the record is written and read; two tabs and
 * a save with a device are joined with nothing built lost
 */

const column = (x: number, z: number, high: number, material: Block["material"]): readonly Block[] => {
  let blocks: readonly Block[] = [];
  for (let y = 0; y < high; y++) blocks = place(PLOT_SPECS[0], blocks, { x, y, z, material })!;
  return blocks;
};
const TOWER: Built = { "plot.1": column(4, 4, 3, "cobble") };
const HUT: Built = { "plot.2": column(1, 1, 2, "planks") };
const OTHER_TOWER: Built = { "plot.1": column(0, 0, 1, "sand") };
/** what an app before the building kept under the name, when it kept anything (src/lib/villageMap.test.ts) */
const OLD_SANDBOX = { supply: 16, blocks: [{ cell: [0, 1, 0], material: "stone" }], flowers: [[3, 1]] };
const newer = { [BUILD_FIELD]: JSON.stringify({ version: BUILD_VERSION + 1, plots: { "plot.1": "000s", "plot.7": "000q" } }) };
const stored = (sandbox?: unknown): Stored => ({ ...emptyStored(), progress: sandbox === undefined ? {} : { [SANDBOX_NAME]: sandbox } });
const saveOf = (sandbox?: unknown): Save => buildSave(stored(sandbox), "0123456789abcdef", "2026-12-28");

describe("What the child built, in the record of the game", () => {
  it("is kept under the name the save has always carried, in a field of its own with its own version", () => {
    expect(SANDBOX_RECORD).toBe(SANDBOX_NAME);
    const record = withBuilt(undefined, TOWER);
    expect(Object.keys(record)).toEqual([BUILD_FIELD]);
    // letter for letter what step 1 wrote: nothing earned, so the first form
    expect(record[BUILD_FIELD]).toBe('{"version":1,"plots":{"plot.1":"404c414c424c"}}');
    expect(builtOf(record, PLOT_SPECS)).toEqual(TOWER);
    // through the text of the browser's record and back
    const back = parseStored(JSON.stringify(stored(record))).progress[SANDBOX_NAME];
    expect(builtOf(back, PLOT_SPECS)).toEqual(TOWER);
  });

  it("reads an old record (none, or what an old app kept there) as empty plots, and writing into it keeps all else it holds", () => {
    for (const old of [undefined, null, OLD_SANDBOX, {}, "text", 5, []]) {
      expect(builtOf(old, PLOT_SPECS), JSON.stringify(old)).toEqual({});
      expect(hasBuild(old)).toBe(false);
      expect(isNewerBuild(old)).toBe(false);
    }
    const written = withBuilt(OLD_SANDBOX, TOWER);
    expect(written).toEqual({ ...OLD_SANDBOX, [BUILD_FIELD]: keep(TOWER) });
    expect(builtOf(written, PLOT_SPECS)).toEqual(TOWER);
  });

  it("reads a broken field and a field of another version as empty plots, and knows a later app's field", () => {
    for (const field of [5, null, {}, "", "rubbish", "{", JSON.stringify({ version: 0, plots: { "plot.1": "000s" } })]) {
      expect(builtOf({ [BUILD_FIELD]: field }, PLOT_SPECS), String(field)).toEqual({});
      expect(isNewerBuild({ [BUILD_FIELD]: field })).toBe(false);
    }
    expect(builtOf(newer, PLOT_SPECS)).toEqual({});
    expect(isNewerBuild(newer)).toBe(true);
  });
});

describe("Two tabs of one browser", () => {
  it("leave what is built as the tab that writes says: a block taken off stays off, and a side with no field is silent", () => {
    const [tower, less] = [withBuilt(undefined, TOWER), withBuilt(undefined, { "plot.1": column(4, 4, 2, "cobble") })];
    expect(joinTabs(tower, less)).toBe(less);
    expect(joinTabs(less, tower)).toBe(tower);
    // a tab that holds no field (it has only what an old app kept) does not take the building of the other off
    expect(joinTabs(tower, OLD_SANDBOX)).toEqual({ ...OLD_SANDBOX, [BUILD_FIELD]: keep(TOWER) });
    expect(joinTabs(tower, undefined)).toBe(tower);
    expect(joinTabs(OLD_SANDBOX, tower)).toBe(tower);
    expect(joinTabs(undefined, tower)).toBe(tower);
    // what a later app wrote is not written over by this one
    expect(builtOf(joinTabs(newer, tower), PLOT_SPECS)).toEqual({});
    expect(isNewerBuild(joinTabs(newer, tower))).toBe(true);
    expect(joinTabs(tower, newer)).toBe(newer);
  });

  it("go through the store: the join of the record is registered, and another record written does not touch what is built", () => {
    const tower = withBuilt(undefined, TOWER);
    // the browser holds the tower; this tab writes a lesson and holds no sandbox
    const joined = joinProgress({ [SANDBOX_NAME]: tower, lessons: { a: 1 } }, { lessons: { a: 2 } });
    expect(joined[SANDBOX_NAME]).toBe(tower);
    // the browser holds a tower of a later app; this tab writes its own: the later one stays
    expect(isNewerBuild(joinProgress({ [SANDBOX_NAME]: newer }, { [SANDBOX_NAME]: tower })[SANDBOX_NAME])).toBe(true);
  });
});

describe("The store of the app", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useStore.setState({ ...emptyStored() });
  });

  it("writes nothing until the child builds, then keeps what is built in the browser, and reads it back after the page is loaded again", () => {
    expect(storedSandbox()).toBeUndefined();
    expect(window.localStorage.getItem(STORE_KEY)).toBeNull();
    expect(storeBuilt(TOWER)).toBe(true);
    const inBrowser = parseStored(window.localStorage.getItem(STORE_KEY));
    expect(builtOf(inBrowser.progress[SANDBOX_NAME], PLOT_SPECS)).toEqual(TOWER);
    // a block taken off is off in the browser too
    const less: Built = { "plot.1": column(4, 4, 2, "cobble") };
    storeBuilt(less);
    expect(builtOf(parseStored(window.localStorage.getItem(STORE_KEY)).progress[SANDBOX_NAME], PLOT_SPECS)).toEqual(less);
    expect(builtOf(storedSandbox(), PLOT_SPECS)).toEqual(less);
  });

  it("does not write over what a later app built", () => {
    useStore.setState({ progress: { [SANDBOX_NAME]: newer } });
    expect(storeBuilt(TOWER)).toBe(false);
    expect(storedSandbox()).toBe(newer);
  });
});

describe("A save and a device", () => {
  it("carry what is built in the file and in a code, and an old save with no field loads as before", () => {
    const save = saveOf(withBuilt(undefined, TOWER));
    expect(builtOf(save.world.sandbox, PLOT_SPECS)).toEqual(TOWER);
    const read = readSave(saveText(save));
    expect(read.kind).toBe("ok");
    if (read.kind === "ok") expect(builtOf(read.save.world.sandbox, PLOT_SPECS)).toEqual(TOWER);
    // the save of a child who never built has no sandbox at all, as before the building
    expect("sandbox" in saveOf().world).toBe(false);
    expect(saveOf(OLD_SANDBOX).world.sandbox).toEqual(OLD_SANDBOX);
  });

  it("merge plot by plot: a plot built on the device stays the device's, a plot empty on it takes the save's, and a silent side changes nothing", () => {
    const device = withBuilt(OLD_SANDBOX, TOWER);
    // the save has another plot built: both stand after
    const both = mergeSave(stored(device), saveOf(withBuilt(undefined, HUT))).progress[SANDBOX_NAME];
    expect(builtOf(both, PLOT_SPECS)).toEqual({ ...TOWER, ...HUT });
    expect(both).toMatchObject(OLD_SANDBOX);
    // the save has the same plot built otherwise: the device's stands, and the record is the very one it was
    expect(mergeSave(stored(device), saveOf(withBuilt(undefined, OTHER_TOWER))).progress[SANDBOX_NAME]).toBe(device);
    // an old save (no sandbox, or one with no field) leaves the device's building
    expect(mergeSave(stored(device), saveOf()).progress[SANDBOX_NAME]).toBe(device);
    expect(mergeSave(stored(device), saveOf(OLD_SANDBOX)).progress[SANDBOX_NAME]).toBe(device);
    // a device that never built takes the save's, and keeps what an old app left it
    expect(builtOf(mergeSave(stored(), saveOf(withBuilt(undefined, HUT))).progress[SANDBOX_NAME], PLOT_SPECS)).toEqual(HUT);
    const taken = mergeSave(stored(OLD_SANDBOX), saveOf(withBuilt(undefined, HUT))).progress[SANDBOX_NAME];
    expect(taken).toEqual({ ...OLD_SANDBOX, [BUILD_FIELD]: keep(HUT) });
    // neither has anything: nothing is written
    expect(SANDBOX_NAME in mergeSave(stored(), saveOf()).progress).toBe(false);
    // a later app's building on either side leaves the device as it is
    expect(mergeSave(stored(newer), saveOf(withBuilt(undefined, HUT))).progress[SANDBOX_NAME]).toBe(newer);
    expect(mergeSave(stored(device), saveOf(newer)).progress[SANDBOX_NAME]).toBe(device);
    expect(joinSaved(device, "rubbish", PLOT_SPECS)).toBe(device);
  });

  it("replace all: the save's building becomes the device's; a save that is silent about building leaves the device's standing", () => {
    const device = withBuilt(undefined, TOWER);
    expect(builtOf(replaceSave(stored(device), saveOf(withBuilt(undefined, HUT))).progress[SANDBOX_NAME], PLOT_SPECS)).toEqual(HUT);
    // an old file, or the file of a child who never built: the tower is not lost
    expect(builtOf(replaceSave(stored(device), saveOf()).progress[SANDBOX_NAME], PLOT_SPECS)).toEqual(TOWER);
    const old = replaceSave(stored(device), saveOf(OLD_SANDBOX)).progress[SANDBOX_NAME];
    expect(old).toEqual({ ...OLD_SANDBOX, [BUILD_FIELD]: keep(TOWER) });
    // a device with nothing built is given the save as before
    expect(replaceSave(stored(OLD_SANDBOX), saveOf()).progress[SANDBOX_NAME]).toBeUndefined();
    // a later app's building on the device is not replaced
    expect(isNewerBuild(replaceSave(stored(newer), saveOf(withBuilt(undefined, HUT))).progress[SANDBOX_NAME])).toBe(true);
  });
});

/** the record of step 1, letter for letter as that app wrote it: a tower of cobble on the first plot, no stock */
const STEP_ONE = { [BUILD_FIELD]: '{"version":1,"plots":{"plot.1":"404c414c424c"}}' };

describe("The stock of earned materials, in the record (step 2)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useStore.setState({ ...emptyStored() });
  });

  it("reads a record of step 1 as its plots with no stock, and writes it back unchanged while nothing is earned", () => {
    expect(builtOf(STEP_ONE, PLOT_SPECS)).toEqual(TOWER);
    expect(stockOf(STEP_ONE)).toEqual({});
    expect(isNewerBuild(STEP_ONE)).toBe(false);
    // a move with the free materials leaves the form as it was: the record of a child who earned nothing is not changed
    expect(withBuilt(STEP_ONE, TOWER)).toEqual(STEP_ONE);
    expect(JSON.parse(withBuilt(STEP_ONE, { ...TOWER, ...HUT })[BUILD_FIELD] as string).version).toBe(1);
    for (const old of [undefined, null, OLD_SANDBOX, {}, "text", { [BUILD_FIELD]: "rubbish" }, newer]) expect(stockOf(old), JSON.stringify(old)).toEqual({});
  });

  it("keeps the stock beside the plots, and a move on a plot does not lose it", () => {
    const earned = withBuilt(STEP_ONE, TOWER, { brick: 5 });
    expect(JSON.parse(earned[BUILD_FIELD] as string)).toEqual({ version: BUILD_VERSION, plots: { "plot.1": "404c414c424c" }, stock: { b: 5 } });
    expect(stockOf(earned)).toEqual({ brick: 5 });
    expect(builtOf(earned, PLOT_SPECS)).toEqual(TOWER);
    // a move that says nothing of the stock keeps the record's own
    const moved = withBuilt(earned, { ...TOWER, ...HUT });
    expect(stockOf(moved)).toEqual({ brick: 5 });
    expect(builtOf(moved, PLOT_SPECS)).toEqual({ ...TOWER, ...HUT });
    // through the text of the browser's record, and through a file of the save, and back
    expect(stockOf(parseStored(JSON.stringify(stored(earned))).progress[SANDBOX_NAME])).toEqual({ brick: 5 });
    const read = readSave(saveText(saveOf(earned)));
    expect(read.kind).toBe("ok");
    if (read.kind === "ok") {
      expect(stockOf(read.save.world.sandbox)).toEqual({ brick: 5 });
      expect(builtOf(read.save.world.sandbox, PLOT_SPECS)).toEqual(TOWER);
    }
  });

  it("goes through the store: a crate is kept at once, a block put is one less, and the page loaded again reads both", () => {
    expect(storeBuilt(TOWER)).toBe(true);
    expect(stockOf(storedSandbox())).toEqual({});
    expect(storeBuilt(TOWER, { brick: 5 })).toBe(true);
    const wall: Built = { ...TOWER, "plot.2": column(2, 2, 1, "brick") };
    expect(storeBuilt(wall, { brick: 4 })).toBe(true);
    const inBrowser = parseStored(window.localStorage.getItem(STORE_KEY)).progress[SANDBOX_NAME];
    expect(stockOf(inBrowser)).toEqual({ brick: 4 });
    expect(builtOf(inBrowser, PLOT_SPECS)).toEqual(wall);
    // a later move that gives no stock keeps the stock
    storeBuilt(TOWER);
    expect(stockOf(storedSandbox())).toEqual({ brick: 4 });
  });

  it("is merged by the larger number of each material, with the plots merged as before; a save of step 1 takes nothing away", () => {
    const device = withBuilt(OLD_SANDBOX, TOWER, { brick: 5, glass: 1 });
    const merged = mergeSave(stored(device), saveOf(withBuilt(undefined, HUT, { brick: 2, glass: 4, amber: 6 }))).progress[SANDBOX_NAME];
    expect(stockOf(merged)).toEqual({ brick: 5, glass: 4, amber: 6 });
    expect(builtOf(merged, PLOT_SPECS)).toEqual({ ...TOWER, ...HUT });
    expect(merged).toMatchObject(OLD_SANDBOX);
    // the save is of step 1 (no stock), or silent: the device keeps what it earned, and the record is the very one it was
    expect(mergeSave(stored(device), saveOf(STEP_ONE)).progress[SANDBOX_NAME]).toBe(device);
    expect(mergeSave(stored(device), saveOf()).progress[SANDBOX_NAME]).toBe(device);
    expect(mergeSave(stored(device), saveOf(withBuilt(undefined, OTHER_TOWER, { brick: 5 }))).progress[SANDBOX_NAME]).toBe(device);
    // the device is of step 1 and the save earned: the device takes the stock and keeps its own tower
    const grown = mergeSave(stored(STEP_ONE), saveOf(withBuilt(undefined, OTHER_TOWER, { tile: 3 }))).progress[SANDBOX_NAME];
    expect(stockOf(grown)).toEqual({ tile: 3 });
    expect(builtOf(grown, PLOT_SPECS)).toEqual(TOWER);
    // a device that never built takes the save's plots and stock whole
    const taken = mergeSave(stored(), saveOf(withBuilt(undefined, HUT, { lantern: 2 }))).progress[SANDBOX_NAME];
    expect(stockOf(taken)).toEqual({ lantern: 2 });
    expect(builtOf(taken, PLOT_SPECS)).toEqual(HUT);
    // a later app's record on either side leaves the device as it is
    expect(mergeSave(stored(newer), saveOf(withBuilt(undefined, HUT, { brick: 9 }))).progress[SANDBOX_NAME]).toBe(newer);
    expect(mergeSave(stored(device), saveOf(newer)).progress[SANDBOX_NAME]).toBe(device);
  });

  it("is the save's on replace all, and the device's when the save is silent; two tabs leave it as the tab that writes says", () => {
    const device = withBuilt(undefined, TOWER, { brick: 5 });
    const replaced = replaceSave(stored(device), saveOf(withBuilt(undefined, HUT, { glass: 2 }))).progress[SANDBOX_NAME];
    expect(stockOf(replaced)).toEqual({ glass: 2 });
    expect(stockOf(replaceSave(stored(device), saveOf()).progress[SANDBOX_NAME])).toEqual({ brick: 5 });
    const spentOne = withBuilt(undefined, TOWER, { brick: 4 });
    expect(joinTabs(device, spentOne)).toBe(spentOne);
    expect(stockOf(joinTabs(device, OLD_SANDBOX))).toEqual({ brick: 5 });
  });

  it("keeps what the hand has shown in a field of its own, each thing once, and the text of the building is not touched by it", () => {
    expect(learntOf(undefined)).toEqual([]);
    expect(learntOf({ [LEARNT_FIELD]: "put" })).toEqual([]);
    expect(learntOf({ [LEARNT_FIELD]: ["put", 5, null] })).toEqual(["put"]);
    const one = withLearnt(STEP_ONE, "put");
    expect(one).toEqual({ ...STEP_ONE, [LEARNT_FIELD]: ["put"] });
    expect(withLearnt(withLearnt(one, "board"), "put")[LEARNT_FIELD]).toEqual(["board", "put"]);
    storeBuilt(TOWER);
    const before = (storedSandbox() as Record<string, unknown>)[BUILD_FIELD];
    storeLearnt("put");
    storeLearnt("put");
    expect(storedSandbox()).toEqual({ [BUILD_FIELD]: before, [LEARNT_FIELD]: ["put"] });
    // a move after it keeps it
    storeBuilt({ ...TOWER, ...HUT });
    expect(learntOf(storedSandbox())).toEqual(["put"]);
    // and a later app's record is left alone
    useStore.setState({ progress: { [SANDBOX_NAME]: newer } });
    storeLearnt("board");
    expect(storedSandbox()).toBe(newer);
  });
});
