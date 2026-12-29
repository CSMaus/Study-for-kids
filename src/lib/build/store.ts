import { registerJoin, useStore } from "@/lib/store";
import type { Built, Stock } from "./plots";
import { SANDBOX_RECORD, isNewerBuild, joinTabs, learntOf, withBuilt, withLearnt } from "./record";

/**
 * what the child built, in the store of the app (docs/KIDS-SAVE.md, section 11): the record `sandbox` of the progress, beside `lessons`, `tally` and `castle`. this file is light (no
 * village, no three), so the first file of the build can hold it: the join of two tabs is registered here for every page (src/boot.tsx)
 */

registerJoin(SANDBOX_RECORD, joinTabs);

/** the record as the store holds it now */
export const storedSandbox = (): unknown => useStore.getState().progress[SANDBOX_RECORD];

/**
 * keeps what is built in the store, and so in the browser. nothing is written until the child makes a move, so the record of a child who never built is as it was; a record a later app
 * wrote is left alone (false)
 */
export function storeBuilt(built: Built, stock?: Stock): boolean {
  const record = storedSandbox();
  if (isNewerBuild(record)) return false;
  useStore.getState().setProgress(SANDBOX_RECORD, withBuilt(record, built, stock));
  return true;
}

/** keeps that the child has done a thing alone which the hand showed (src/lib/build/record.ts, `withLearnt`); written once for each thing */
export function storeLearnt(what: string): void {
  const record = storedSandbox();
  if (isNewerBuild(record) || learntOf(record).includes(what)) return;
  useStore.getState().setProgress(SANDBOX_RECORD, withLearnt(record, what));
}
