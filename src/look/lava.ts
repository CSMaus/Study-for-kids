/**
 * the lava in a rock, as text for a shader: thin veins counted from the place of a point, so they run on over every face of the rock. one text for the cave behind the mine and for the
 * depth of the mine's own shaft, so what is seen from outside is what one comes into. nothing here is drawn by itself.
 */

/** hash3 and noise3: a soft noise of a place, 0 to 1 */
export const NOISE_GLSL = /* glsl */ `
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}`;

/**
 * withLava(c, own, at, vein, time): the lit colour `c` of a rock whose own colour is `own`, with the veins over it. `vein` is how much lava the place may have (1: rock, 2 and more: hot
 * ground). it needs NOISE_GLSL before it and the uniforms uRim, uBody and uHeart
 */
export const LAVA_GLSL = /* glsl */ `
vec3 withLava(vec3 c, vec3 own, vec3 at, float vein, float time) {
  // a vein is where a soft noise crosses its middle: a thin line that wanders through the rock and never ends in a corner
  vec3 p = at * vec3(0.85, 0.85, 0.7);
  p += 0.45 * vec3(noise3(at * 1.9), noise3(at * 1.9 + 17.0), noise3(at * 1.9 + 31.0));
  float a = abs(noise3(p) - 0.5);
  float b = abs(noise3(p * 1.9 + 9.0) - 0.5);
  float here = smoothstep(0.62, 0.36, noise3(at * 0.42 + 5.0) - 0.16 * (vein - 1.0));
  float wide = (0.012 + 0.014 * min(vein, 2.6)) * here;
  float breath = 0.82 + 0.18 * sin(time * 1.1 + at.z * 0.7 + 5.0 * noise3(at * 0.6));
  float line = 1.0 - smoothstep(wide * 0.75, wide + fwidth(a) + 0.004, a);
  float fine = 1.0 - smoothstep(wide * 0.45, wide * 0.6 + fwidth(b) + 0.004, b);
  // (where the lava thins out the vein cools and goes dark by degrees: it is never cut off)
  float lava = max(line, fine * 0.8) * smoothstep(0.0, 0.45, here);
  float halo = here * (exp(-a * 26.0) + 0.5 * exp(-b * 30.0));
  c += (own * 1.3 + 0.06) * uBody * halo * breath * (0.5 + 0.3 * vein);
  vec3 hot = mix(uRim, uBody, smoothstep(0.1, 0.6, lava));
  // (its heart runs slowly along the vein)
  hot = mix(hot, uHeart, (1.0 - smoothstep(0.0, max(wide, 0.001) * 0.7, a)) * (0.35 + 0.65 * noise3(at * 2.2 + vec3(0.0, 0.0, time * 0.35))));
  return mix(c, hot * (0.9 + 0.25 * breath), clamp(lava, 0.0, 1.0));
}`;

/** the end of a shader of the world outside whose colours are the ones shown (the places under the ground convert no colours and need none of this) */
export const SHOWN_GLSL = /* glsl */ `
  gl_FragColor = sRGBTransferEOTF(vec4(max(shown, 0.0), 1.0));
  #include <colorspace_fragment>`;
