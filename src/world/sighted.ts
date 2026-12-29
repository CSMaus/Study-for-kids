/**
 * the great beasts the child has in its sight: the view tells that one is in the picture and near enough to be known, and the page shows its name over the walk (CastleGroundTitle in
 * components/CastleMiniMap.tsx). nothing is kept here: who listens decides how often the name is said.
 */
export const SIGHTED = ["whale"] as const;
export type Sighted = (typeof SIGHTED)[number];

const listeners = new Set<(beast: Sighted) => void>();

export const sight = (beast: Sighted): void => listeners.forEach((l) => l(beast));

export function onSight(listener: (beast: Sighted) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
