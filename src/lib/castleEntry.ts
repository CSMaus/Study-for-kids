import { useState } from "react";
import { memoryStore, type CastleStore } from "@/castle/plan/store";
import { emptyCastle } from "@/castle/state/shape";
import { storedCastleStore } from "@/lib/castle";

/**
 * the one entry by which the page of the castle gets the state of the castle (read, write, hear a change: `CastleStore`). the page knows nothing else about where the state lives.
 *
 * `play` is the child's own state. today it is kept in the memory of the page and is lost when the page is left; the task U1 puts the store of the app behind it (the record `castle`,
 * `src/lib/castle.ts`) by changing `playStore` below and nothing of the page. `view` is the state of the owner's view: it starts from an empty castle, reads nothing of what the child has,
 * lives in the memory of the page and is written nowhere (50-UNLOCK.md, section 5.7).
 */

export type CastleMode = "play" | "view";

/** the store of the child's state: the record `castle` of the store of the app, kept across reloads and joined between tabs */
function playStore(): CastleStore {
  return storedCastleStore();
}

export function useCastleStore(mode: CastleMode): CastleStore {
  const [play] = useState(playStore);
  const [viewing, setViewing] = useState<CastleStore | null>(null);
  if (mode === "play") return play;
  if (viewing) return viewing;
  const made = memoryStore(emptyCastle());
  setViewing(made);
  return made;
}
