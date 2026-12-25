import { makeRng, seedOf } from "./rng";

/**
 * the wind of the world outside (23.12.2026): one small picture of soft noise that slides over the ground, and the blades of grass and the bushes lean by what lies under them, so the
 * gusts run over the lawn in waves. the picture is painted here in code; the time it slides by is the world's own (the loop's clock), so nothing moves while the story stands.
 */

/** the side of the picture of the wind, in points; it repeats over the ground */
export const WIND_SIDE = 32;
/**
 * how much of the picture a block of the ground is (it repeats every fifty blocks, a gust is some six across), how fast the picture slides (points a second, along x and z: a gust
 * runs some two blocks a second), the way the wind blows (x, z, a length of one), how far the top of a blade leans in the strongest gust and in still air (blocks for a block of
 * height), how far the top of a bush sways, and the points to a block the lean is stepped in (the world is drawn in points of a sixteenth of a block)
 */
export const WIND = { scale: 0.02, drift: [1.6, 0.7], way: [0.8, 0.6], gust: 0.55, calm: 0.08, bush: 0.08, pixel: 16 } as const;
/** the points of the noise before it is smoothed: a coarse grid of random levels, made soft between them */
const WIND_GRID = 8;

/** the noise of the wind: rows from the top, four numbers to a point, one level in the three colours (0 still, 255 the strongest gust), the same every time */
export function windPixels(): Uint8Array {
  const rng = makeRng(seedOf("wind"));
  const grid = Array.from({ length: WIND_GRID * WIND_GRID }, () => rng());
  const at = (i: number, j: number) => grid[((j + WIND_GRID) % WIND_GRID) * WIND_GRID + ((i + WIND_GRID) % WIND_GRID)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const px = new Uint8Array(WIND_SIDE * WIND_SIDE * 4);
  const step = WIND_SIDE / WIND_GRID;
  for (let y = 0; y < WIND_SIDE; y++) {
    for (let x = 0; x < WIND_SIDE; x++) {
      const gx = Math.floor(x / step);
      const gy = Math.floor(y / step);
      const fx = smooth((x % step) / step);
      const fy = smooth((y % step) / step);
      const top = at(gx, gy) * (1 - fx) + at(gx + 1, gy) * fx;
      const low = at(gx, gy + 1) * (1 - fx) + at(gx + 1, gy + 1) * fx;
      const v = Math.round((top * (1 - fy) + low * fy) * 255);
      const i = (y * WIND_SIDE + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = v;
      px[i + 3] = 255;
    }
  }
  return px;
}

/** the time the wind slides by, one for the page: the world's loop sets it each frame from its own clock, and every material that leans in the wind reads it */
export const WIND_TIME = { value: 0 };

/**
 * the shader text that gives the lean of the wind at a point of the ground: `windLean(xz)` is how far a top leans, in blocks for a block of height, along `windWay`. it reads the
 * uniforms `windMap` (the picture) and `windTime`; a material that uses it gives both
 */
export const WIND_GLSL = /* glsl */ `
uniform sampler2D windMap;
uniform float windTime;
const vec2 windWay = vec2(${WIND.way[0].toFixed(3)}, ${WIND.way[1].toFixed(3)});
float windLean(vec2 xz) {
  vec2 at = xz * ${WIND.scale.toFixed(4)} + windTime * vec2(${(WIND.drift[0] / WIND_SIDE).toFixed(5)}, ${(WIND.drift[1] / WIND_SIDE).toFixed(5)});
  float gust = texture(windMap, at).r;
  return ${WIND.calm.toFixed(3)} + gust * gust * ${WIND.gust.toFixed(3)};
}
`;
