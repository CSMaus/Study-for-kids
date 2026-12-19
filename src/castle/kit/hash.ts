/**
 * the prototype's hash of two whole numbers, a number in [0, 1): the same pair always gives the same number, so a painted
 * texture is the same on every page. it is a pure function, not a source of random numbers (those come from world/rng.ts).
 */
export function hs(a: number, b: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
