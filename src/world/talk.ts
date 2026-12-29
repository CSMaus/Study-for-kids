/**
 * what a villager says now, for the page: the walk tells the line and where over the picture its cloud stands (from -1 at the left and the bottom to 1 at the right and the top), on every
 * frame while it is said, and null once when it is over or its place is not in the picture (components/CastleVillagerSay.tsx). nothing is kept here.
 */
export type Talk = { line: string; x: number; y: number };

const listeners = new Set<(talk: Talk | null) => void>();

export const tellTalk = (talk: Talk | null): void => listeners.forEach((l) => l(talk));

export function onTalk(listener: (talk: Talk | null) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
