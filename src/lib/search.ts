/**
 * the search part of the address of a lesson or a house: `?seed=<whole number>`, the number the engine's
 * generator starts from, so the same address gives the same tasks on any device. anything else in its place
 * (not a number, negative, fractional, too large to be exact) is read as no seed.
 * the answer always has the key `seed`, undefined when there is none: the router lays what a route validates over
 * what the address held, so a key left out would let the raw text of the address through.
 */
export type SeedSearch = { seed?: number };

export function seedSearch(search: Record<string, unknown>): SeedSearch {
  const raw = search.seed;
  const value = typeof raw === "string" && /^\d+$/.test(raw) ? Number(raw) : raw;
  return { seed: typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined };
}
