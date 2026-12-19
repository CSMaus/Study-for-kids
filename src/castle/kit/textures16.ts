import { TEXTURE16 as T } from "../palette";
import type { TextureSpec } from "../types";
import { ch, type Rgb } from "./color";

/**
 * the three small wall textures of the prototype, 16 by 16: a base colour with noise, lines of mortar and light laid over it, and a dark and a light edge.
 * the prototype took the noise of each texel from one running generator, so the noise of the second texture goes on where the first ended; here each
 * texture takes its stretch of the same sequence, so it is the same texture. they have no relief.
 */

const SEED = 11;
const MULTIPLIER = 16807;
const MODULUS = 2147483647;
const SIDE = 16;
const PER_TEXTURE = SIDE * SIDE;

/** the numbers of the prototype's generator for the three textures, in the order it made them: wall, base, trim */
const SEQUENCE: readonly number[] = (() => {
  const out: number[] = [];
  let seed = SEED;
  for (let i = 0; i < PER_TEXTURE * 3; i++) {
    seed = (seed * MULTIPLIER) % MODULUS;
    out.push((seed - 1) / (MODULUS - 1));
  }
  return out;
})();

type Layer = { x: number; y: number; w: number; h: number; color: Rgb; alpha: number };

/** the lines of mortar of a brick wall, and the light on the bricks */
const MORTAR: readonly (readonly [number, number, number, number])[] = [
  [0, 4, 16, 1],
  [0, 9, 16, 1],
  [0, 14, 16, 1],
  [7, 0, 1, 4],
  [3, 5, 1, 4],
  [11, 5, 1, 4],
  [7, 10, 1, 4],
];
const BRIGHT: readonly (readonly [number, number, number])[] = [
  [1, 1, 5],
  [9, 1, 5],
  [5, 6, 5],
  [1, 11, 5],
  [9, 11, 5],
];

function edgeLayers(a: number): Layer[] {
  const shade = ch(T.shadow);
  const light = ch(T.light);
  return [
    { x: 0, y: 15, w: 16, h: 1, color: shade, alpha: a },
    { x: 15, y: 0, w: 1, h: 16, color: shade, alpha: a },
    { x: 0, y: 0, w: 16, h: 1, color: light, alpha: a * T.lightShare },
    { x: 0, y: 0, w: 1, h: 16, color: light, alpha: a * T.lightShare },
  ];
}

function small(id: string, start: number, base: number, noise: number, layers: readonly Layer[]): TextureSpec {
  const b = ch(base);
  return {
    id,
    width: SIDE,
    height: SIDE,
    flat: true,
    noise: 0,
    texel: (x, y) => {
      const n = (SEQUENCE[start + y * SIDE + x] - 0.5) * noise;
      const c = [b[0] + n, b[1] + n, b[2] + n];
      for (const l of layers) {
        if (x >= l.x && x < l.x + l.w && y >= l.y && y < l.y + l.h) for (let k = 0; k < 3; k++) c[k] = c[k] * (1 - l.alpha) + l.color[k] * l.alpha;
      }
      return [c[0], c[1], c[2], 0];
    },
  };
}

function brickLayers(c: { seam: number; seamAlpha: number; high: number; highAlpha: number; edge: number }): Layer[] {
  const seam = ch(c.seam);
  const high = ch(c.high);
  return [
    ...MORTAR.map(([x, y, w, h]): Layer => ({ x, y, w, h, color: seam, alpha: c.seamAlpha })),
    ...BRIGHT.map(([x, y, s]): Layer => ({ x, y, w: s, h: 1, color: high, alpha: c.highAlpha })),
    ...edgeLayers(c.edge),
  ];
}

export const TX16 = {
  wall: small("kit.wall16", 0, T.wall.base, T.wall.noise, brickLayers(T.wall)),
  base: small("kit.base16", PER_TEXTURE, T.base.base, T.base.noise, brickLayers(T.base)),
  trim: small("kit.trim16", PER_TEXTURE * 2, T.trim.base, T.trim.noise, edgeLayers(T.trim.edge)),
} as const;
