import { BUILD_VERSION, joinStock, keep, kept, keptStock, sameStock, versionOf, withPlot, type Built, type PlotSpec, type Stock } from "./plots";

/**
 * what the child built, in the record of the game (docs/KIDS-SAVE.md, section 11): the record `sandbox` of the progress, which the format of the save has carried from the start as it
 * finds it, holds a field `build`, the text of `keep` (src/lib/build/plots.ts) with its own number of form. all else in the record is left as it is found. this file is pure: reading,
 * writing into a record, and the two joins (two tabs of one browser; a save and a device)
 */

/** the name of the record in the progress (the same as `SANDBOX_NAME` of src/lib/save.ts) */
export const SANDBOX_RECORD = "sandbox";
/** the field of the record that holds what is built */
export const BUILD_FIELD = "build";

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** the text of the field, when the record has one */
const fieldOf = (record: unknown): string | null => (isRecord(record) && typeof record[BUILD_FIELD] === "string" ? record[BUILD_FIELD] : null);

/** whether the record says anything of the building at all: a record with no field is silent (an old save, a child who never built) */
export const hasBuild = (record: unknown): boolean => fieldOf(record) !== null;

/** whether what is built in the record was written by a later app than this one: it is read as empty plots and never written over */
export function isNewerBuild(record: unknown): boolean {
  const version = versionOf(fieldOf(record));
  return version !== null && version > BUILD_VERSION;
}

/** what the record says is built on these plots; empty plots when it has no field, or one that cannot be read. never throws */
export const builtOf = (record: unknown, plots: readonly PlotSpec[]): Built => kept(fieldOf(record), plots);

/** the stock of earned materials the record holds (step 2); none when it has no field, a field of step 1, or one that cannot be read. never throws */
export const stockOf = (record: unknown): Stock => keptStock(fieldOf(record));

/**
 * the record with what is built written into it; all else it holds stays. the stock is the one given, and the record's own when none is given: a move on a plot never loses what was
 * earned
 */
export const withBuilt = (record: unknown, built: Built, stock: Stock = stockOf(record)): Record<string, unknown> => ({ ...(isRecord(record) ? record : {}), [BUILD_FIELD]: keep(built, stock) });

/**
 * what the child was shown by the hand and has since done alone (step 2, item 10): the names of the things done, in a field of their own beside the building, so a hint is never shown a
 * second time. the text of the building is not touched by it
 */
export const LEARNT_FIELD = "buildLearnt";
export const learntOf = (record: unknown): readonly string[] => {
  const list = isRecord(record) ? record[LEARNT_FIELD] : null;
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
};
export const withLearnt = (record: unknown, what: string): Record<string, unknown> => ({ ...(isRecord(record) ? record : {}), [LEARNT_FIELD]: [...new Set([...learntOf(record), what])].sort() });

/**
 * two tabs of one browser: the record in the browser (`stored`) and the one a tab writes (`mine`). a block is taken off as well as put, so this is no union: the tab that writes says how
 * the plots are. a side with no field is silent, and a field of a later app is never written over
 */
export function joinTabs(stored: unknown, mine: unknown): unknown {
  if (!hasBuild(stored)) return mine;
  const theirs = (stored as Record<string, unknown>)[BUILD_FIELD];
  if (!hasBuild(mine)) return isRecord(mine) ? { ...mine, [BUILD_FIELD]: theirs } : stored;
  return isNewerBuild(stored) && !isNewerBuild(mine) ? { ...(mine as Record<string, unknown>), [BUILD_FIELD]: theirs } : mine;
}

/**
 * a save joined to a device ("merge" of the page of saving), nothing built lost where it can be kept: plot by plot, a plot the device has built on stays the device's, and a plot empty on
 * the device takes the save's. a side with no field is silent; a field of a later app on either side leaves the device's record as it is. the rest of the record is the device's, or the
 * save's when the device has none
 */
export function joinSaved(device: unknown, saved: unknown, plots: readonly PlotSpec[]): unknown {
  if (!isRecord(saved)) return device;
  if (!isRecord(device)) return saved;
  if (!hasBuild(saved) || isNewerBuild(saved) || isNewerBuild(device)) return device;
  if (!hasBuild(device)) return { ...device, [BUILD_FIELD]: saved[BUILD_FIELD] };
  const [mine, theirs] = [builtOf(device, plots), builtOf(saved, plots)];
  let built = mine;
  for (const plot of plots) if (!mine[plot.name]?.length && theirs[plot.name]?.length) built = withPlot(built, plot.name, theirs[plot.name]);
  // the stock of earned materials: of each the larger number of the two sides
  const [had, stock] = [stockOf(device), joinStock(stockOf(device), stockOf(saved))];
  return built === mine && sameStock(had, stock) ? device : withBuilt(device, built, stock);
}
