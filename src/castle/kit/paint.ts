import type { TextureSpec } from "../types";
import { hs } from "./hash";

/**
 * a texture painted by code, as arrays of bytes: the colour with the noise on it, and the normal map made from the relief the colour
 * is painted with (the prototype's `gen`). it has no canvas and no three.js, so a test can paint it. the rows run from the top.
 * a name is painted once for the life of the page: the second ask for the same name gets the same arrays.
 */

export type Painted = { width: number; height: number; color: Uint8ClampedArray; normal: Uint8ClampedArray | null };

const DEFAULT_STRENGTH = 2;
const DEFAULT_NOISE = 10;
const OPAQUE = 255;
const HALF = 0.5;

const cache = new Map<string, Painted>();
let paintings = 0;

/** how many textures have been painted since the page began (a test counts them) */
export function paintedCount(): number {
  return paintings;
}

/** lets the textures go, when the page of the castle is left */
export function forgetPainted(): void {
  cache.clear();
}

export function paintTexture(spec: TextureSpec): Painted {
  const known = cache.get(spec.id);
  if (known) return known;
  paintings++;
  const { width: w, height: h } = spec;
  const noise = spec.noise ?? DEFAULT_NOISE;
  const color = new Uint8ClampedArray(w * h * 4);
  const relief = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = spec.texel(x, y);
      const i = (y * w + x) * 4;
      const n = (hs(x, y) - HALF) * noise;
      color[i] = p[0] + n;
      color[i + 1] = p[1] + n;
      color[i + 2] = p[2] + n;
      color[i + 3] = p[4] == null ? OPAQUE : p[4] * OPAQUE;
      relief[y * w + x] = p[3];
    }
  }
  let normal: Uint8ClampedArray | null = null;
  if (!spec.flat) {
    normal = new Uint8ClampedArray(w * h * 4);
    const s = spec.strength ?? DEFAULT_STRENGTH;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // the relief wraps round, as the texture repeats
        const l = relief[y * w + ((x + w - 1) % w)];
        const r = relief[y * w + ((x + 1) % w)];
        const u = relief[((y + h - 1) % h) * w + x];
        const d = relief[((y + 1) % h) * w + x];
        const nx = (l - r) * s;
        const ny = (d - u) * s;
        const len = Math.hypot(nx, ny, 1);
        const i = (y * w + x) * 4;
        normal[i] = (nx / len * HALF + HALF) * OPAQUE;
        normal[i + 1] = (ny / len * HALF + HALF) * OPAQUE;
        normal[i + 2] = (1 / len * HALF + HALF) * OPAQUE;
        normal[i + 3] = OPAQUE;
      }
    }
  }
  const painted = { width: w, height: h, color, normal };
  cache.set(spec.id, painted);
  return painted;
}
