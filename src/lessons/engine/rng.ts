import type { Rng } from "./types";

// the engine's one source of numbers. the page never calls the browser's own random function: what a child
// sees is a pure function of the seed, so an address, a reload and a test all see the same lesson.

const WORD = 4294967296;
const HASH_START = 0x811c9dc5;
const HASH_PRIME = 0x01000193;
const HASH_SPREAD = 0x2c1b3c6d;
const STEP = 0x6d2b79f5;

/** one 32-bit number from a seed (any whole number up to 2^53) and an index, so each task of a lesson has a stream of its own */
export function mixSeed(seed: number, index: number): number {
  const low = Math.abs(seed) % WORD;
  const high = Math.floor(Math.abs(seed) / WORD);
  let h = HASH_START;
  for (const part of [low, high, index]) {
    h ^= part;
    h = Math.imul(h, HASH_PRIME);
    h ^= h >>> 15;
    h = Math.imul(h, HASH_SPREAD);
    h ^= h >>> 12;
  }
  return h >>> 0;
}

/** a stream of numbers from a 32-bit seed (mulberry32) */
export function makeRng(seed: number): Rng {
  let state = seed | 0;
  const next = () => {
    state = (state + STEP) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / WORD;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const pick = <T>(items: readonly T[]): T => {
    if (!items.length) throw new Error("nothing to pick from");
    return items[Math.floor(next() * items.length)];
  };
  return { next, int, pick };
}
