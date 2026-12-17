/**
 * the world's own seeded random numbers: the same seed gives the same trees, the same animals, the same textures,
 * so a picture can be tested and a sheet compared with another. nothing in the world calls Math.random.
 */

const GOLDEN = 0x9e3779b9;

/** a function that gives the next number in [0, 1) of the sequence a seed starts (mulberry32) */
export function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + GOLDEN) >>> 0;
    let t = state ^ (state >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t ^= t >>> 15;
    t = Math.imul(t, 0x735a2d97);
    t ^= t >>> 15;
    return (t >>> 0) / 4294967296;
  };
}

/** a whole seed for a text, so a name can start a sequence */
export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** a number in [lo, hi) from a source */
export function between(rng: () => number, lo: number, hi: number): number {
  return lo + rng() * (hi - lo);
}
