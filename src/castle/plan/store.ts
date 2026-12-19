import type { CastleState } from "../types";

/**
 * the one entry to the state of the castle that a page reads and writes (docs: B1's report). the page of the castle knows only this: read the state, write a new one, hear
 * when it changed. in the view of the owner the state lives here, in the memory of the page, and is written nowhere; the child's own state is the same entry with the store of the
 * app behind it (`src/lib/castleEntry.ts` is the place that gives the page one or the other).
 */

export type CastleStore = {
  get(): CastleState;
  set(next: CastleState): void;
  /** `listener` is called after each change; the call that is returned stops it */
  subscribe(listener: () => void): () => void;
};

/** a state kept in memory: it lives as long as the store does */
export function memoryStore(initial: CastleState): CastleStore {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => state,
    set(next) {
      if (next === state) return;
      state = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
