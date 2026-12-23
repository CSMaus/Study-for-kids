import { WATER_SHADES, WATER_THROUGH, channels } from "./palette";
import { makeRng } from "./rng";

/**
 * the picture of water, one look for all the water of the world (the river and the moat of the castle, the fountains of the castle and of the village's square): whole blocks of water as a
 * game of blocks has them, sixteen points to a block, blue and seen through, never smoothed when near. it shimmers: a few pictures of the same waves follow one another slowly. the pictures
 * are painted here; which of them is shown is counted from the time of the world's loop, so the water has no clock of its own, and it stands at its first picture when less motion is asked.
 * the castle draws its channels with these pictures (src/castle/outer/water.ts), the world its blocks of water (materials.ts, view.ts).
 */

/** the points of a block along a side, the pictures of the shimmer, and how many of them pass in a second */
export const WATER_TILE = 16;
export const WATER_FRAMES = 16;
export const WATER_RATE = 5;
const BYTES = 4;
const BYTE = 255;
const TURN = Math.PI * 2;
/** a wave of the shimmer: how many times it crosses a block along x and along z, which way it goes round in a turn of the pictures, and where it begins */
const WAVES: readonly (readonly [number, number, number, number])[] = [
  [1, 2, 1, 0],
  [3, -1, -1, 1.3],
  [-1, 2, 2, 2.1],
];
/** how much each point of the water differs from its neighbours for good, and the heights of a wave at which the water is of the next shade */
const GRAIN = 0.22;
const LEVELS = [-0.28, 0.18, 0.52] as const;
const GRAIN_SEED = 17;

/** the grain of the water: one number for each point of a block, the same at every picture */
const grain: readonly number[] = (() => {
  const rng = makeRng(GRAIN_SEED);
  return Array.from({ length: WATER_TILE * WATER_TILE }, () => (rng() - 0.5) * 2 * GRAIN);
})();

/** which of the shades a point of the water has in a picture: 0 is the deep of a wave, the last is its glint. the waves go round once in all the pictures, so the last is followed by the first */
export function waterShade(x: number, z: number, frame: number): number {
  let high = 0;
  for (const [kx, kz, turns, from] of WAVES) high += Math.sin((TURN * (kx * x + kz * z)) / WATER_TILE + (TURN * turns * frame) / WATER_FRAMES + from);
  const value = high / WAVES.length + grain[(z % WATER_TILE) * WATER_TILE + (x % WATER_TILE)];
  return LEVELS.filter((level) => value > level).length;
}

/** a picture of the water: sixteen by sixteen points, four numbers each (red, green, blue, and how much of it is seen) */
export function waterFrame(frame: number): Uint8Array {
  const out = new Uint8Array(WATER_TILE * WATER_TILE * BYTES);
  for (let z = 0; z < WATER_TILE; z++) {
    for (let x = 0; x < WATER_TILE; x++) {
      const shade = waterShade(x, z, frame);
      const [r, g, b] = channels(WATER_SHADES[shade]);
      out.set([r, g, b, Math.round(WATER_THROUGH[shade] * BYTE)], (z * WATER_TILE + x) * BYTES);
    }
  }
  return out;
}

/** the picture that is shown at a time of the world's loop; the first when nothing is to move */
export function waterFrameAt(time: number, still: boolean): number {
  if (still) return 0;
  const n = Math.floor(time * WATER_RATE) % WATER_FRAMES;
  return n < 0 ? n + WATER_FRAMES : n;
}
