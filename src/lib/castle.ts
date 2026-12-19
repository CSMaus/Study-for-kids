import type { CastleStore } from "@/castle/plan/store";
import { joinRecords } from "@/castle/state/join";
import { CASTLE_NAME, castleOf, isNewerRecord } from "@/castle/state/shape";
import type { CastleState } from "@/castle/types";
import { registerJoin, useStore } from "@/lib/store";

export { CASTLE_NAME } from "@/castle/state/shape";

/**
 * the state of the child's castle in the store of the app: one record, `castle`, in the progress, beside `lessons` and `tally` (docs/KIDS-SAVE.md, section 8). what is built, open and found only grows, so
 * the two tabs of a device that both write it are joined by the union of what each holds (`registerJoin`); a record that cannot be read is no castle yet and never stops a page.
 */

registerJoin(CASTLE_NAME, joinRecords);

/** the state of the castle as the store holds it now; the empty one when there is none, or the record is broken or of another version */
export function storedCastle(): CastleState {
  return castleOf(useStore.getState().progress[CASTLE_NAME]);
}

/**
 * the state of the castle as the store holds it, and whether the record is of a later version than this app reads. when it is, the state is the empty one, nothing the page does is kept over the
 * record, and the page can say so to a grown-up instead of showing an empty castle that nothing changes (the words: file `castle/store`, line `store.newer`).
 */
export function storedCastleRead(): { readonly state: CastleState; readonly newer: boolean } {
  const raw = useStore.getState().progress[CASTLE_NAME];
  return { state: castleOf(raw), newer: isNewerRecord(raw) };
}

/** whether the record of the castle in the store is of a later version than this app reads (see `storedCastleRead`) */
export const castleNewer = (): boolean => isNewerRecord(useStore.getState().progress[CASTLE_NAME]);

/** keeps a state of the castle in the store, and so in the browser, joined to what the browser holds under the name */
export function storeCastle(state: CastleState): void {
  useStore.getState().setProgress(CASTLE_NAME, state);
}

/**
 * the state of the castle as an entry that a page reads, writes and hears (`CastleStore` of the page of the castle), with the store of the app behind it. the state it gives is the same
 * object while the record is the same, so that a page that reads it does not draw again for nothing. a write is joined to the record in the browser, so a state that has less than the browser
 * holds reads back as the union (the child's castle does not go back; the view of the owner has a store of its own in memory and never comes here).
 */
export function storedCastleStore(): CastleStore {
  let record: unknown = useStore.getState().progress[CASTLE_NAME];
  let state = castleOf(record);
  const now = (): CastleState => {
    const raw = useStore.getState().progress[CASTLE_NAME];
    if (raw !== record) {
      record = raw;
      // a record that is another object of the same castle gives the same state, the very object, so that a page that reads it does not draw again
      const read = castleOf(raw);
      if (JSON.stringify(read) !== JSON.stringify(state)) state = read;
    }
    return state;
  };
  return {
    get: now,
    set(next) {
      if (next === now()) return;
      storeCastle(next);
    },
    subscribe(listener) {
      // a record that is another object of the same castle is no change of it: the write of a lesson in this tab or in another brings the record of the castle in again, equal to what it was
      return useStore.subscribe((after, before) => {
        const was = before.progress[CASTLE_NAME];
        const now = after.progress[CASTLE_NAME];
        if (now !== was && JSON.stringify(castleOf(now)) !== JSON.stringify(castleOf(was))) listener();
      });
    },
  };
}
