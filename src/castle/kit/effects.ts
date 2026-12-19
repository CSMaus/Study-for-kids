import { GLINT, HALO_CORE, HALO_EDGE, HALO_MIDDLE, DAY_PATCH, SOFT_WHITE } from "../palette";
import { ch } from "./color";
import { Raster } from "./raster";

/**
 * the small pictures of light that the kit lays over a room, painted as the prototype painted them: the glints of glass, the patch of daylight on the floor,
 * the halo of a candle, the soft glow round a chest, the fog of an open door. each is a name, a size and a function that paints it on a raster.
 */

export type Painter = { id: string; width: number; height: number; paint: (r: Raster) => void };

const STRONG = 0.8;
const WEAK = 0.45;
const PANE = 0.26;
const PATCH_ALPHA = 0.6;

/** glass as in Minecraft: an almost clear tile with a light edge and slanting glints, one tile to a block */
export const GLASS: Painter = {
  id: "kit.glass",
  width: 24,
  height: 8,
  paint: (r) => {
    for (const [x, y] of [[1, 5], [2, 4], [3, 3], [4, 2], [5, 1], [11, 6], [12, 5], [13, 4], [14, 3]]) r.dot(x, y, GLINT, STRONG);
    for (const [x, y] of [[4, 5], [5, 4], [6, 3], [9, 4], [10, 3]]) r.dot(x, y, GLINT, WEAK);
    r.rect(16, 0, 8, 8, GLINT, PANE);
  },
};

/** the warm patch of daylight on the floor: strong at the window and gone at the far end, with the bars of the frame cut out of it */
export const PATCH: Painter = {
  id: "kit.patch",
  width: 32,
  height: 64,
  paint: (r) => {
    for (let y = 0; y < 64; y++) {
      const a = PATCH_ALPHA * (1 - (y + 0.5) / 64);
      for (let x = 0; x < 32; x++) {
        // the frame's upright and cross-bar: no light falls through them
        if (x === 15 || x === 16 || y === 24 || y === 25) continue;
        r.dot(x, y, DAY_PATCH, a);
      }
    }
  },
};

/** the halo of a candle: bright at the middle, orange, then nothing */
export const HALO: Painter = {
  id: "kit.halo",
  width: 64,
  height: 64,
  paint: (r) => {
    const core = ch(HALO_CORE);
    const mid = ch(HALO_MIDDLE);
    const edge = ch(HALO_EDGE);
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const t = Math.min(1, Math.hypot(x + 0.5 - 32, y + 0.5 - 32) / 32);
        const k = t < 0.3 ? t / 0.3 : (t - 0.3) / 0.7;
        const from = t < 0.3 ? core : mid;
        const to = t < 0.3 ? mid : edge;
        const alpha = t < 0.3 ? 1 + (0.4 - 1) * k : 0.4 * (1 - k);
        r.mixedAlpha(x, y, from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k, from[2] + (to[2] - from[2]) * k, alpha);
      }
    }
  },
};

/** a white glow that fades to the edge, tinted by the material that uses it: round the chest and over the lid */
export const SOFT: Painter = {
  id: "kit.soft",
  width: 64,
  height: 64,
  paint: (r) => {
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const t = Math.min(1, Math.hypot(x + 0.5 - 32, y + 0.5 - 32) / 32);
        const alpha = t < 0.35 ? 1 + (0.35 - 1) * (t / 0.35) : 0.35 * (1 - (t - 0.35) / 0.65);
        r.dot(x, y, SOFT_WHITE, alpha);
      }
    }
  },
};

/** the fog of an open door: a light haze tinted with the colour of the room beyond, thin at the middle and thick at the edge */
export function fogPainter(tint: number): Painter {
  const t3 = ch(tint);
  return {
    id: `kit.fog.${tint}`,
    width: 32,
    height: 64,
    paint: (r) => {
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 32; x++) {
          const u = (x - 15.5) / 16;
          const v = (y - 34) / 34;
          const d = Math.min(1, Math.sqrt(u * u * 0.9 + v * v * 0.7));
          const n = 0.5 + 0.25 * Math.sin(x * 0.5 + y * 0.21) + 0.25 * Math.sin(y * 0.37 - x * 0.23 + 2);
          const k = (1 - d * d * 0.55) * (0.86 + 0.14 * n);
          const w = 0.35 + 0.3 * n * (1 - d);
          r.mixed(x, y, (t3[0] * (1 - w) + 255 * w) * k, (t3[1] * (1 - w) + 255 * w) * k, (t3[2] * (1 - w) + 255 * w) * k);
        }
      }
    },
  };
}
