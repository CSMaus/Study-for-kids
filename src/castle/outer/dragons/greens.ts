import { FALL, PADS, WAYS, besideWay, hash, mountainHigh, outside, walkedHigh } from "./mountain";

/**
 * what grows and lies about in the dwelling of the dragons: grass, flowers and mushrooms where it is warm and wet (round the hot springs, in the nooks, by the gate), bushes at the foot of
 * the rock, stones by the sides. all of it stands on level ground, off the ways, and out of everything that stands there (`taken`)
 */
export type Green = { model: string; u: number; z: number; high: number; scale: number; turn: number; body: { half: number; high: number } | null };
/** a round of the ground where something stands */
export type Taken = { u: number; z: number; round: number };

/** the small green things: the model, how large, how far one keeps from others, and how many times the count of a place is taken */
const SMALL = [
  // (the flowers are the bunches of the village, whole: a single light flower made large looks like cut paper near the hero)
  { model: "bunch-0", scale: 0.95, round: 0.6, share: 0.2 },
  { model: "bunch-1", scale: 0.95, round: 0.6, share: 0.2 },
  { model: "bunch-2", scale: 0.95, round: 0.6, share: 0.2 },
  { model: "mushroom-far", scale: 0.65, round: 0.35, share: 0.5 },
  { model: "tuft-0", scale: 1.3, round: 0.2, share: 0.9 },
  { model: "tuft-1", scale: 1.3, round: 0.2, share: 0.9 },
  { model: "tuft-2", scale: 1.3, round: 0.2, share: 0.9 },
] as const;
/** how deep the stems of a bunch go into the ground, in blocks */
export const STEMS_IN = 0.06;
export const isBunch = (model: string): boolean => model.startsWith("bunch-");
/** the places where they grow: the middle, how far round, how many */
const WARM = [
  { u: 46, z: 37, round: 7.6, many: 14 },
  { u: 16.5, z: -28, round: 4.6, many: 7 },
  { u: 22, z: 41, round: 3.3, many: 5 },
  { u: 11, z: 0, round: 13, many: 9 },
  { u: 62, z: -37, round: 7.1, many: 6 },
  { u: 32, z: 0, round: 22, many: 8 },
] as const;
/** the bushes and the stones have bodies: half of what they take, and how high (before they are made larger) */
const BUSH = { model: "bush-leafy", scale: 1, spread: 0.35, round: 0.95, body: { half: 0.5, high: 0.75 } } as const;
const STONE = { model: "rock", scale: 0.7, spread: 0.8, round: 0.55, many: 34, tries: 500, body: { half: 0.4, high: 0.48 } } as const;
/** the stone in the middle of the pool of the springs: it stands on the bottom and comes out of the water */
const BATHER = { off: [0.4, -0.3], scale: 2.7, turn: 0 } as const;
const BUSHES = [[28, -22.5], [27.5, 21.5], [47.5, 18.5], [47.5, -16.8], [52.6, 31.2], [14, -24.6], [24, 39.6], [4.5, -12.6], [18.6, 12.6], [18.6, -12.6], [72, 12.6], [36.8, 12]] as const;
/** how far a thing keeps from the side of a way, and from the edge of its flat place */
const CLEAR = { way: 0.7, edge: 0.45 } as const;
const ROUND = Math.PI * 2;
/** how many places are tried for each small green thing */
const TRIES = 8;

export function greens(standing: readonly Taken[]): Green[] {
  const taken: Taken[] = [...standing];
  const out: Green[] = [];
  const pool = PADS.find((p) => p.name === "pool");
  const free = (u: number, z: number, round: number): boolean => {
    const high = walkedHigh(u, z);
    if (high === null || (pool && outside(pool, u, z) < round)) return false;
    // (level all round it: it hangs over no edge, and goes into no wall)
    for (let k = 0; k < 8; k++) if (walkedHigh(u + Math.cos((k / 8) * ROUND) * (round + CLEAR.edge), z + Math.sin((k / 8) * ROUND) * (round + CLEAR.edge)) !== high) return false;
    // (the brook of the springs runs from the cliff to the pool)
    if (Math.abs(z - FALL.z) < FALL.bed.half + round && u > 48 && u < FALL.u + 1) return false;
    return WAYS.every((w) => besideWay(w, u, z).off > w.wide / 2 + round + CLEAR.way) && taken.every((t) => Math.hypot(u - t.u, z - t.z) > t.round + round);
  };
  const put = (model: string, u: number, z: number, scale: number, round: number, turn: number, body: Green["body"]): void => {
    if (!free(u, z, round)) return;
    taken.push({ u, z, round });
    out.push({ model, u, z, high: mountainHigh(u, z), scale, turn, body: body && { half: body.half * scale, high: body.high * scale } });
  };
  if (pool && "round" in pool) {
    const [u, z, k] = [pool.u + BATHER.off[0], pool.z + BATHER.off[1], BATHER.scale];
    out.push({ model: STONE.model, u, z, high: mountainHigh(u, z), scale: k, turn: BATHER.turn, body: { half: STONE.body.half * k, high: STONE.body.high * k } });
  }
  BUSHES.forEach(([u, z], n) => {
    const scale = BUSH.scale + BUSH.spread * (hash(n, 6) - 0.5);
    put(BUSH.model, u, z, scale, BUSH.round * scale, n * 1.7, BUSH.body);
  });
  for (let n = 0, laid = 0; n < STONE.tries && laid < STONE.many; n++) {
    const before = out.length;
    const scale = STONE.scale + STONE.spread * hash(n, 13);
    put(STONE.model, 4 + hash(n, 11) * 86, -44 + hash(n, 12) * 88, scale, STONE.round * scale, 0, STONE.body);
    laid += out.length - before;
  }
  SMALL.forEach((s, k) => {
    for (const at of WARM) {
      // (a place that is taken, or lies on a way, is tried again elsewhere: as many grow as are meant to, where there is room)
      const until = out.length + Math.round(at.many * s.share);
      for (let n = 0; n < at.many * TRIES && out.length < until; n++) {
        const [a, d] = [hash(n, 21 + k, at.u) * ROUND, at.round * (0.5 + 0.5 * hash(n, 31 + k, at.u))];
        put(s.model, at.u + Math.cos(a) * d, at.z + Math.sin(a) * d, s.scale * (0.8 + 0.4 * hash(n, 41 + k)), s.round, n * 2.4 + k, null);
      }
    }
  });
  return out;
}
