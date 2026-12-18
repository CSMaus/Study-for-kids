import { mergeAccount, mergeProgress, parseAccount, parseProgress } from "@/lessons/engine";
import type { Account, Progress } from "@/lessons/engine";
import { registerJoin, useStore } from "@/lib/store";

/** the name under which the engine's record of lessons and houses is kept in the browser's store */
export const PROGRESS_NAME = "lessons";

/** the name under which the account of examples (what this device has seen of each) is kept, beside the progress */
export const ACCOUNT_NAME = "tally";

// two tabs on one device each hold the records and write them: the store joins what the browser holds to what the tab
// writes by these, so that neither tab writes over the other (the finished lessons and the seen examples only grow)
registerJoin(PROGRESS_NAME, (stored, mine) => mergeProgress(parseProgress(stored), parseProgress(mine)));
registerJoin(ACCOUNT_NAME, (stored, mine) => mergeAccount(parseAccount(stored), parseAccount(mine)));

/** the account of examples as the store holds it now; an account that is not one reads as empty */
export function storedAccount(): Account {
  return parseAccount(useStore.getState().progress[ACCOUNT_NAME]);
}

/** keeps a new account of examples in the store, and so in the browser */
export function storeAccount(account: Account): void {
  useStore.getState().setProgress(ACCOUNT_NAME, account);
}

/** today as year-month-day in the reader's own calendar, with no time: the day a lesson was finished */
export function today(): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

/** a seed for a lesson that has none in its address: made anew at every entry and at "Сначала", from the browser's own source */
export function browserSeed(): number {
  return window.crypto.getRandomValues(new Uint32Array(1))[0];
}

/** the record of lessons and houses as the store holds it now, with whatever is wrong in it dropped */
export function storedProgress(): Progress {
  return parseProgress(useStore.getState().progress[PROGRESS_NAME]);
}

/** keeps a new record of lessons and houses in the store, and so in the browser */
export function storeProgress(progress: Progress): void {
  useStore.getState().setProgress(PROGRESS_NAME, progress);
}
