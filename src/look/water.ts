import * as THREE from "three";
import { SUN_FROM } from "./light";

/**
 * the water and the sand of the new look, as the owner approved them on the page of prototypes: clear turquoise over the sand, deep blue farther out, soft waves with glints, a living
 * white ribbon of foam along every shore and round every rock. one water for all of the world: the sea (world/farView.ts), the river and the moat (castle/outer/water.ts). it is painted
 * by the shader from the place of a point, with no picture and no points: smooth from near and calm from afar.
 */

/** the colours of the water by its depth, of its foam and its glints, of the sky it mirrors, and of the sand (dry, wet, under the water) */
const TONES = { pale: 0x9fe6cf, shallow: 0x3cc7c9, middle: 0x1690cf, deep: 0x0c5fb4, foam: 0xffffff, sky: 0xbfe6ff, sand: 0xf0dba6, sandDark: 0xdcc083, sandWet: 0xc4a263, moon: 0x9fb6ff } as const;
const colour = (hex: number): { value: THREE.Color } => ({ value: new THREE.Color(hex) });
const sun = new THREE.Vector3(...SUN_FROM).normalize();

export type WaterUniforms = Record<string, { value: unknown }> & { lwTime: { value: number }; lwNight: { value: number } };
const tones = (): Record<string, { value: unknown }> => ({
  lwPale: colour(TONES.pale),
  lwShallow: colour(TONES.shallow),
  lwMiddle: colour(TONES.middle),
  lwDeep: colour(TONES.deep),
  lwFoam: colour(TONES.foam),
  lwSky: colour(TONES.sky),
  lwSand: colour(TONES.sand),
  lwSandDark: colour(TONES.sandDark),
  lwSandWet: colour(TONES.sandWet),
  lwMoon: colour(TONES.moon),
  lwSun: { value: sun },
});
const newUniforms = (more: Record<string, { value: unknown }>): WaterUniforms => ({ ...tones(), ...more, lwTime: { value: 0 }, lwNight: { value: 0 } });

const NOISE = /* glsl */ `
float lwHash(vec2 c) { c = fract(c * vec2(0.1031, 0.1130)); c += dot(c, c.yx + 33.33); return fract((c.x + c.y) * c.x * 7.13); }
float lwNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lwHash(i), lwHash(i + vec2(1.0, 0.0)), f.x), mix(lwHash(i + vec2(0.0, 1.0)), lwHash(i + 1.0), f.x), f.y);
}
`;
const SAND = /* glsl */ `
uniform vec3 lwSand;
uniform vec3 lwSandDark;
uniform vec3 lwSandWet;
/** the sand of a point: soft patches, ripples the wind has laid, single grains near the eye */
vec3 lwSandAt(vec2 p) {
  float patches = lwNoise(p * 0.45) * 0.6 + lwNoise(p * 1.3 + 7.0) * 0.4;
  float wind = sin(p.x * 4.2 + 1.6 * sin(p.y * 0.55) + 2.4 * lwNoise(p * 0.5));
  float near = 1.0 - smoothstep(0.02, 0.12, max(fwidth(p.x), fwidth(p.y)));
  vec3 c = mix(lwSand, lwSandDark, 0.42 * smoothstep(0.35, 0.8, patches) + 0.2 * smoothstep(0.35, 1.0, wind) * near);
  float grain = lwHash(floor(p * 22.0));
  return c * (1.0 + near * (0.06 * step(0.93, grain) - 0.1 * step(grain, 0.05)));
}
`;
const WATER = /* glsl */ `
uniform float lwTime;
uniform float lwNight;
uniform vec3 lwPale;
uniform vec3 lwShallow;
uniform vec3 lwMiddle;
uniform vec3 lwDeep;
uniform vec3 lwFoam;
uniform vec3 lwSky;
uniform vec3 lwMoon;
uniform vec3 lwSun;
/** the slope of the waves at a point: four trains of waves; a train finer than a point of the screen is left out, so nothing shimmers far off */
vec2 lwSlope(vec2 p) {
  float wide = max(fwidth(p.x), fwidth(p.y));
  p += 0.7 * vec2(lwNoise(p * 0.23 + lwTime * 0.05), lwNoise(p * 0.23 + 9.0 - lwTime * 0.05));
  vec2 g = vec2(0.94, 0.34) * 0.085 * cos(dot(p, vec2(0.94, 0.34)) * 0.9 + lwTime * 0.9);
  g += vec2(-0.42, 0.91) * 0.08 * cos(dot(p, vec2(-0.42, 0.91)) * 1.7 - lwTime * 1.15) * (1.0 - smoothstep(0.5, 1.6, wide));
  g += vec2(0.62, -0.78) * 0.075 * cos(dot(p, vec2(0.62, -0.78)) * 3.3 + lwTime * 1.6) * (1.0 - smoothstep(0.25, 0.8, wide));
  g += vec2(0.2, 0.98) * 0.06 * cos(dot(p, vec2(0.2, 0.98)) * 6.1 + lwTime * 2.3) * (1.0 - smoothstep(0.12, 0.4, wide));
  return g;
}
/** the colour of the water at a point \`depth\` from its shore (in blocks), \`reach\` how fast it grows deep; \`glint\` is the light that is mirrored to the eye */
vec3 lwWaterAt(vec2 p, vec3 world, float depth, float reach, out float glint) {
  float d = depth / reach;
  vec3 c = mix(lwPale, lwShallow, smoothstep(0.0, 0.22, d));
  c = mix(c, lwMiddle, smoothstep(0.16, 0.62, d));
  c = mix(c, lwDeep, smoothstep(0.55, 1.9, d));
  vec3 n = normalize(vec3(-lwSlope(p), 1.0).xzy);
  vec3 eye = normalize(cameraPosition - world);
  c *= 1.0 + 1.5 * (dot(n, lwSun) - lwSun.y);
  // light that dances on the bed where the water is thin
  float web = 1.0 - abs(2.0 * lwNoise(p * 1.5 + vec2(lwTime * 0.35, -lwTime * 0.22)) - 1.0);
  c += 0.16 * pow(web, 7.0) * exp(-d * 5.0);
  float graze = pow(1.0 - max(dot(eye, n), 0.0), 4.0);
  c = mix(c, lwSky, 0.5 * graze * (1.0 - 0.75 * lwNight));
  glint = smoothstep(0.86, 0.985, dot(reflect(-eye, n), lwSun)) * 0.7;
  return c;
}
/** a ribbon of foam that begins at \`edge\` 0 and is uneven along the shore; \`edge\` in blocks into the water */
float lwRibbon(vec2 p, float edge, float wide) {
  float w = wide * (0.45 + 1.1 * lwNoise(p * 0.9 + lwTime * 0.12)) + 0.05 * sin(p.x * 3.1 + p.y * 2.7 + lwTime * 0.8);
  float soft = max(fwidth(edge), 0.03);
  return smoothstep(-soft, 0.0, edge) * (1.0 - smoothstep(w - soft, w + soft, edge));
}
`;

const VERTEX_DECLARE = "varying vec2 lwAt;\nvarying vec3 lwWorld;\n";
const VERTEX = "#include <begin_vertex>\nlwAt = transformed.xz;\nlwWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;";
const GLOW = "totalEmissiveRadiance += (lwGlint * mix(vec3(1.0), lwMoon * 0.8, lwNight) + lwNight * lwWhite * 0.16 * lwMoon);";

/** what a stuff of the water is told to be: its own words of the shader, put where the light has not yet come to the colour */
function dress(material: THREE.MeshLambertMaterial, key: string, uniforms: WaterUniforms, declare: string, body: string): void {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_DECLARE + shader.vertexShader.replace("#include <begin_vertex>", VERTEX);
    shader.fragmentShader = VERTEX_DECLARE + NOISE + SAND + WATER + declare + shader.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${body}`);
  };
  material.customProgramCacheKey = () => key;
}

/* ---------- the sea ---------- */

export type SeaShape = {
  /** the line of the shore: the west edge of the sheet; the north end of the walked beach, beyond which the shore stands `out` farther to the east */
  west: number;
  north: number;
  out: number;
  /** the land the sea washes round: middle and half sizes */
  head: THREE.Vector4;
  /** the mouth of the river: from and to */
  mouth: readonly [number, number];
  /** the map of the rocks, and where it lies (corner and size) */
  rocks: THREE.Texture;
  rocksAt: THREE.Vector4;
};
export type SeaStuff = { material: THREE.MeshLambertMaterial; uniforms: WaterUniforms; beasts: THREE.Vector4[]; lies: THREE.Vector3[] };

const glsl = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
/** the deep blue is this far from the shore, in blocks */
const SEA_REACH = 24;

export function seaStuff(o: SeaShape): SeaStuff {
  // the great creatures that break the water: the middle, how far round, how much of it is up
  const beasts = [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)];
  // the way each lies (its long axis on the ground) and how wide it is against its length
  const lies = [new THREE.Vector3(1, 0, 1), new THREE.Vector3(1, 0, 1)];
  const uniforms = newUniforms({ lwHead: { value: o.head }, lwRocks: { value: o.rocks }, lwRocksAt: { value: o.rocksAt }, lwBeasts: { value: beasts }, lwLie: { value: lies } });
  const material = new THREE.MeshLambertMaterial({ depthWrite: false });
  dress(
    material,
    "look-sea",
    uniforms,
    /* glsl */ `
uniform vec4 lwHead;
uniform sampler2D lwRocks;
uniform vec4 lwRocksAt;
uniform vec4 lwBeasts[2];
uniform vec3 lwLie[2];
`,
    /* glsl */ `
float lwGlint = 0.0, lwWhite = 0.0;
{
  vec2 p = lwAt;
  float beyond = smoothstep(${glsl(o.north)}, ${glsl(o.north - 7)}, p.y);
  float bend = 0.4 + 0.26 * sin(p.y * 0.21) + 0.14 * sin(p.y * 0.53 + 1.0);
  float shore = p.x - ${glsl(o.west)} - bend - beyond * (${glsl(o.out)} + 1.2 * sin(p.y * 0.13));
  vec2 off = abs(p - lwHead.xy) - lwHead.zw;
  float round = length(max(off, 0.0)) + min(max(off.x, off.y), 0.0) - 1.4 - 0.7 * sin(p.x * 0.3 + p.y * 0.2);
  // before the mouth of the river there is no sand: its water goes out into the sea's
  float mouth = clamp(1.0 - length((p - vec2(${glsl(o.west)}, ${glsl((o.mouth[0] + o.mouth[1]) / 2)})) / vec2(7.0, 2.6)), 0.0, 1.0);
  float outward = min(shore, round) + 4.0 * mouth;
  float swash = 0.17 * sin(lwTime * 1.1 + p.y * 0.7) + 0.07 * sin(lwTime * 0.7 + p.y * 1.9);
  float edge = outward + swash;
  // the sand the sea has run over: dark where it has just been, dry again farther up
  vec3 sand = mix(lwSandAt(p), lwSandWet * (0.94 + 0.1 * lwNoise(p * 2.0)), smoothstep(-1.1, -0.1, edge));
  float depth = max(edge, 0.0);
  vec3 water = lwWaterAt(p, lwWorld, depth, ${glsl(SEA_REACH)}, lwGlint);
  // the bed shows through the thin water at the shore
  water = mix(mix(sand, water, 0.35), water, smoothstep(0.0, 2.6, depth + 3.0 * mouth));
  float wet = smoothstep(-0.02, 0.02, edge);
  vec3 c = mix(sand, water, wet);
  float far = smoothstep(0.3, 1.5, max(fwidth(p.x), fwidth(p.y)));
  lwWhite = max(lwRibbon(p, edge, 0.34), max(0.6 * lwRibbon(p, edge - 1.5 - 1.3 * swash, 0.13), 0.35 * lwRibbon(p, edge - 3.3 - 2.0 * swash, 0.1)) * smoothstep(0.35, 0.6, lwNoise(p * 0.5 + lwTime * 0.1)));
  lwWhite *= 1.0 - smoothstep(0.0, 0.3, mouth);
  float rock = texture2D(lwRocks, (p - lwRocksAt.xy) / lwRocksAt.zw).r;
  float ring = rock + 0.1 * (lwNoise(p * 2.2 + lwTime * 0.3) - 0.5) + 0.03 * sin(lwTime * 1.4 + p.x + p.y);
  lwWhite = max(lwWhite, 0.92 * smoothstep(0.26, 0.32, ring));
  for (int i = 0; i < 2; i++) {
    vec2 to = p - lwBeasts[i].xy;
    // (the ring is long where the beast is: along the way it swims, and narrow across it)
    vec2 lie = vec2(to.x * lwLie[i].x + to.y * lwLie[i].y, (to.x * lwLie[i].y - to.y * lwLie[i].x) / lwLie[i].z);
    float by = length(lie) / max(lwBeasts[i].z, 0.01) + 0.16 * (lwNoise(p * 0.9 + lwTime * 0.25) - 0.5);
    lwWhite = max(lwWhite, 0.55 * lwBeasts[i].w * smoothstep(0.74, 0.8, by) * (1.0 - smoothstep(0.86, 0.94, by)));
  }
  c = mix(c, lwFoam, lwWhite);
  lwGlint *= wet * (1.0 - 0.6 * far);
  diffuseColor.rgb = c;
}
${GLOW}`,
  );
  return { material, uniforms, beasts, lies };
}

/* ---------- the river and the moat ---------- */

type Flat = { x0: number; x1: number; z0: number; z1: number };
/** the points of the map of the banks for a block, and the farthest a bank is told of, in blocks */
const BANK_POINTS = 4;
const BANK_FAR = 3;
const DIAGONAL = Math.SQRT2;

/** how far every point of a water made of rectangles is from its bank: a small picture (a byte: `BANK_FAR` blocks), counted there and back over the points */
export function bankMap(rects: readonly Flat[]): { data: Uint8Array; wide: number; tall: number; at: readonly [number, number, number, number] } {
  const [x0, x1] = [Math.min(...rects.map((r) => r.x0)), Math.max(...rects.map((r) => r.x1))];
  const [z0, z1] = [Math.min(...rects.map((r) => r.z0)), Math.max(...rects.map((r) => r.z1))];
  const [wide, tall] = [Math.max(1, Math.round((x1 - x0) * BANK_POINTS)), Math.max(1, Math.round((z1 - z0) * BANK_POINTS))];
  const far = new Float32Array(wide * tall);
  for (const r of rects) {
    const [a, b] = [Math.round((r.x0 - x0) * BANK_POINTS), Math.round((r.x1 - x0) * BANK_POINTS)];
    for (let j = Math.round((r.z0 - z0) * BANK_POINTS); j < Math.round((r.z1 - z0) * BANK_POINTS); j++) far.fill(BANK_FAR * BANK_POINTS, j * wide + a, j * wide + b);
  }
  // (over the edge of the picture the water goes on: the river flows out of it into the sea, and into the woods)
  const near = (i: number, j: number): number => (i < 0 || j < 0 || i >= wide || j >= tall ? BANK_FAR * BANK_POINTS : far[j * wide + i]);
  const pass = (i: number, j: number, s: number): void => {
    const n = j * wide + i;
    if (far[n] === 0) return;
    far[n] = Math.min(far[n], near(i - s, j) + 1, near(i, j - s) + 1, near(i - s, j - s) + DIAGONAL, near(i + s, j - s) + DIAGONAL);
  };
  for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) pass(i, j, 1);
  for (let j = tall - 1; j >= 0; j--) for (let i = wide - 1; i >= 0; i--) pass(i, j, -1);
  const data = new Uint8Array(wide * tall * 4);
  far.forEach((v, n) => data.fill(Math.min(255, Math.round((v / BANK_POINTS / BANK_FAR) * 255)), n * 4, n * 4 + 4));
  return { data, wide, tall, at: [x0, z0, x1 - x0, z1 - z0] };
}

export type RiverStuff = { material: THREE.MeshLambertMaterial; uniforms: WaterUniforms; dispose(): void };

/** the water of a channel of these rectangles, laid over its bed as glass is */
export function riverStuff(rects: readonly Flat[]): RiverStuff {
  const map = bankMap(rects);
  const banks = new THREE.DataTexture(map.data, map.wide, map.tall, THREE.RGBAFormat);
  banks.magFilter = THREE.LinearFilter;
  banks.minFilter = THREE.LinearFilter;
  banks.needsUpdate = true;
  const uniforms = newUniforms({ lwBanks: { value: banks }, lwBanksAt: { value: new THREE.Vector4(...map.at) } });
  const material = new THREE.MeshLambertMaterial({ blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false });
  dress(
    material,
    "look-river",
    uniforms,
    "uniform sampler2D lwBanks;\nuniform vec4 lwBanksAt;\n",
    /* glsl */ `
float lwGlint = 0.0, lwWhite = 0.0;
{
  float bank = texture2D(lwBanks, (lwAt - lwBanksAt.xy) / lwBanksAt.zw).r * ${glsl(BANK_FAR)};
  vec3 c = lwWaterAt(lwAt, lwWorld, bank + 0.25, 3.4, lwGlint);
  float edge = bank - 0.06 - 0.05 * sin(lwTime * 1.2 + lwAt.x * 1.3 + lwAt.y * 1.7);
  lwWhite = 0.85 * lwRibbon(lwAt, edge, 0.13);
  // long thin lines of foam that go with the stream
  float line = lwNoise(vec2(lwAt.x * 0.55 - lwTime * 0.45, lwAt.y * 2.4)) * lwNoise(vec2(lwAt.x * 0.8 - lwTime * 0.3, lwAt.y * 0.7 + 4.0));
  lwWhite = max(lwWhite, 0.4 * smoothstep(0.5, 0.62, line));
  diffuseColor = vec4(mix(c, lwFoam, lwWhite), mix(0.62, 0.86, smoothstep(0.2, 1.6, bank)) + 0.14 * lwWhite);
}
${GLOW}`,
  );
  return {
    material,
    uniforms,
    dispose() {
      material.dispose();
      banks.dispose();
    },
  };
}

/**
 * the water of a fountain: a stuff that stood for blocks of water is dressed as the one water of the world. a level face is the water of a basin with rings that run from the falling
 * streams; an upright face is a stream: long pale threads that run down
 */
export function fountainStuff(material: THREE.MeshLambertMaterial): WaterUniforms {
  const uniforms = newUniforms({});
  material.map = null;
  material.transparent = true;
  material.opacity = 1;
  material.needsUpdate = true;
  dress(
    material,
    "look-fountain",
    uniforms,
    "",
    /* glsl */ `
float lwGlint = 0.0, lwWhite = 0.0;
{
  vec3 facing = normalize(cross(dFdx(lwWorld), dFdy(lwWorld)));
  if (abs(facing.y) > 0.5) {
    vec3 c = lwWaterAt(lwWorld.xz, lwWorld, 1.5, 3.4, lwGlint);
    float lace = lwNoise(lwWorld.xz * 2.6 + vec2(lwTime * 0.35, -lwTime * 0.28)) * lwNoise(lwWorld.xz * 1.7 - lwTime * 0.2);
    lwWhite = 0.55 * smoothstep(0.42, 0.56, lace);
    diffuseColor = vec4(mix(c, lwFoam, lwWhite), 0.88);
  } else {
    float across = (lwWorld.x + lwWorld.z) * 9.0;
    float thread = lwNoise(vec2(across, lwWorld.y * 1.3 + lwTime * 4.2)) * 0.65 + lwNoise(vec2(across * 2.3, lwWorld.y * 2.6 + lwTime * 6.5)) * 0.35;
    lwWhite = smoothstep(0.55, 0.8, thread);
    diffuseColor = vec4(mix(mix(lwMiddle, lwShallow, smoothstep(0.25, 0.6, thread)), lwFoam, lwWhite), 0.62 + 0.3 * lwWhite);
  }
}
${GLOW}`,
  );
  return uniforms;
}

/** the streams that fall from the bowl of a fountain in arcs: pale water seen through, with white drops that run down it */
export function streamStuff(): { material: THREE.MeshLambertMaterial; uniforms: WaterUniforms } {
  const uniforms = newUniforms({});
  const material = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
  dress(
    material,
    "look-stream",
    uniforms,
    "",
    /* glsl */ `
float lwGlint = 0.0, lwWhite = 0.0;
{
  float across = (lwWorld.x - lwWorld.z) * 7.0;
  float drops = lwNoise(vec2(across, lwWorld.y * 3.2 + lwTime * 6.0)) * 0.6 + lwNoise(vec2(across * 1.9, lwWorld.y * 6.0 + lwTime * 9.0)) * 0.4;
  lwWhite = smoothstep(0.42, 0.7, drops);
  diffuseColor = vec4(mix(mix(lwShallow, lwFoam, 0.6), lwFoam, lwWhite) * 1.25, 0.5 + 0.4 * lwWhite);
}
${GLOW}`,
  );
  return { material, uniforms };
}

/** the bed of a channel and its banks (told by the darker corners of its shape): sand with round pebbles, and earth in soft layers; from `beach` (x) on the banks are damp sand */
export function bedStuff(beach: number): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  dress(
    material,
    "look-bed",
    newUniforms({ lwEarth: colour(0xb98a5e), lwEarthDark: colour(0x9a6d47), lwPebble: colour(0xb7bccb) }),
    "uniform vec3 lwEarth;\nuniform vec3 lwEarthDark;\nuniform vec3 lwPebble;\n",
    /* glsl */ `
{
  float along = lwAt.x + lwAt.y;
  float layer = lwWorld.y * 5.0 + 0.8 * lwNoise(vec2(along * 1.1, 3.0));
  vec3 earth = mix(lwEarth, lwEarthDark, smoothstep(0.3, 0.7, 0.5 + 0.5 * sin(layer * 3.0)) * 0.55 + 0.3 * lwNoise(vec2(along * 3.0, lwWorld.y * 6.0)));
  earth = mix(earth, lwSandAt(lwAt) * (0.86 + 0.08 * sin(layer * 3.0)), smoothstep(${glsl(beach)}, ${glsl(beach + 2.5)}, lwAt.x + 1.5 * (lwNoise(lwAt * 0.9) - 0.5)));
  vec2 cell = floor(lwAt * 1.6);
  vec2 stone = (cell + 0.5 + 0.3 * vec2(lwHash(cell) - 0.5, lwHash(cell + 5.0) - 0.5)) / 1.6;
  float size = 0.1 + 0.12 * lwHash(cell + 11.0);
  float pebble = step(0.62, lwHash(cell + 17.0)) * (1.0 - smoothstep(size - 0.03, size, length((lwAt - stone) * vec2(1.0, 1.25))));
  vec3 bed = mix(lwSandAt(lwAt) * 0.86, lwPebble * (0.75 + 0.35 * lwHash(cell + 23.0)), pebble);
  diffuseColor.rgb = vColor.r > 0.99 ? bed : earth;
}`,
  );
  return material;
}

/* ---------- the beach ---------- */

/** the sand of the beach as a bed things stand on (the examples of the sandbox): the same sand, with a soft furrow between two blocks; far off, where a furrow is thinner than a point, there is none */
export function sandBedStuff(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial();
  dress(
    material,
    "look-sand-bed",
    newUniforms({}),
    "",
    /* glsl */ `
{
  // (a block stands with its middle on a whole number, so its edges are at the halves)
  vec2 off = abs(fract(lwAt + 0.5) - 0.5);
  float furrow = smoothstep(0.44, 0.5, max(off.x, off.y)) * (1.0 - smoothstep(0.03, 0.12, max(fwidth(lwAt.x), fwidth(lwAt.y))));
  diffuseColor.rgb = mix(lwSandAt(lwAt), lwSandDark, 0.45 * furrow);
}`,
  );
  return material;
}

/** the sand of the beach, laid over the meadow: from `from` (x) it comes out of the grass in patches and is whole sand `over` blocks on; damp before the water at `sea` */
export function beachStuff(from: number, over: number, sea: number): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false });
  dress(
    material,
    "look-beach",
    newUniforms({}),
    "",
    /* glsl */ `
{
  float part = (lwAt.x - ${glsl(from)}) / ${glsl(over)};
  float spots = 0.62 * lwNoise(lwAt * 0.55) + 0.28 * lwNoise(lwAt * 1.7 + 3.0) + 0.1 * lwNoise(lwAt * 5.0);
  float a = smoothstep(-0.13, 0.13, part * 1.35 - 0.16 - spots);
  vec3 c = lwSandAt(lwAt);
  c = mix(c, lwSandWet, 0.9 * smoothstep(${glsl(sea - 1.1)}, ${glsl(sea + 0.4)}, lwAt.x + 0.5 * (lwNoise(lwAt * 0.8) - 0.5)));
  // (at the rim of a patch the sand is a little in the shade of the grass)
  c *= 0.86 + 0.14 * smoothstep(0.4, 1.0, a);
  diffuseColor = vec4(c, a);
}`,
  );
  return material;
}
