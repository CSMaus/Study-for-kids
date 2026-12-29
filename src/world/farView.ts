import * as THREE from "three";
import { lookMode } from "@/look/mode";
import { model, stand, type Stood } from "@/look/models";
import { ridgeGeometry, ridgeMaterial, rocksMap } from "@/look/ridge";
import { beachStuff, seaStuff } from "@/look/water";
import { createBeasts } from "./farBeasts";
import { createFlyers } from "./farFlyers";
import { SAND_LEVEL, SEA, SEA_COVER, SEA_LEVEL, farCount, farLand, farLife, whaleSpot, type Eye, type Flat } from "./far";
import { BACK, backFields, backFirs, backdrop, columnAt, spreadAt, turnTo } from "./farBack";
import { SKINS, TILE, TILES, fieldFaces, mountainFields, ridgeLook, rockTiles } from "./farRock";
import * as P from "./palette";
import { skyBodyAt } from "./sky";
import { GROUND_TOP } from "./vocabulary";

/**
 * the picture of what is far beyond the fence (far.ts) in five calls to the screen: the sheet of the sea, its cover, the land (the dry sand, the stones, the tufts, the rocks of the
 * ridge and the mountains, one geometry, with the fine picture of the stone over its colours: farRock.ts), the boxes of the whale, the serpent and the dragons that the sun lights (one batch), and those that shine by themselves, by day and by
 * night alike (the eyes, the spout, the flames: one batch with no light on it).
 *
 * the sea lies at the level of the river's water, under the plain of grass the world lays everywhere; so, as the river's channel does (castle/outer/water.ts), it is drawn before the
 * rest of the scene and then covered at the ground's height by a sheet that only the depth of the picture knows of: the plain, drawn after, is not drawn over it.
 *
 * the sea is the world's water (water.ts), painted by its fragment shader with the very waves of the river's pictures: sixteen points to a block near the camera, each of one of four
 * shades by the height of three waves and its own grain, the pictures changing five times a second; far off the points are larger whole ones (never smaller than a point of the
 * screen, so it does not shimmer) and the waves calmer. the four shades are the sea's by its depth: pale turquoise over the sand, the river's blues toward the ridge, the dark of the
 * deep beyond; where the river comes out its own blues go into the sea. from the shore out: wet dark sand that the water runs up and leaves (a round of three seconds), a thin line of
 * foam at the water's edge with a broken row behind it, and the same thin foam round every rock of the ridge (the rocks are told by a small map of the blocks they stand on) and round
 * the whale's back; long lines of waves come to the shore; the tops of the waves glint, in gold by day, and by night the tops and the foam are lit by the moon. with less motion the
 * time stands and so does all of it.
 */

/** the order in which the sea is drawn before everything else of the scene: the water, then its cover (the river's channel has the same) */
const ORDER = { water: -20, cover: -10 } as const;
/** the bounds of what lives far off, wherever it is in its rounds: one ball round the whole of the world a camera sees, so the batches are left out only when all of it is behind */
const BOUNDS = { at: [20, 15, 20] as const, radius: 280 } as const;
const GONE = 0.0001;
/** how much lighter the top of a box of the land is than its colour, and how much darker the foot of its sides */
const TOP_LIGHT = 1.45;
const FOOT_DARK = 0.62;
const ISLES = 4;
const QUAD = [0, 1, 2, 0, 2, 3] as const;
const CORNERS = 4;
/** the faces of a box by their normal and their four corners (signs of the half sizes), counter-clockwise seen from outside */
const FACES: readonly (readonly [readonly [number, number, number], readonly (readonly [number, number, number])[]])[] = [
  [[1, 0, 0], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]]],
  [[-1, 0, 0], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]]],
  [[0, 1, 0], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]]],
  [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]],
  [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]],
];

/**
 * the shore in the sea's picture: the water's edge runs up the wet sand and back round `wet` blocks from the sheet's edge, `run` either way, `rate` radians a second (a round of
 * about three seconds, so it is seen to move in under a second); the foam is `thin` blocks at the edge with a broken row to `lace` behind it, and `ring` (more or less by
 * `breath`) round a rock; the water is pale to `pale` blocks out and the dark of the deep from `deepFrom` over `deep` blocks; the bed's sand is seen through the first `through`
 */
const SHORE = { wet: SEA.wet, run: 0.55, rate: 1.96, thin: 0.13, lace: 0.5, ring: 0.17, breath: 0.09, pale: 16, deepFrom: 30, deep: 90, through: 1.2 } as const;
/**
 * the light of the moon by night: on the sea's foam, on its glints, on the tops of its waves and on their sides; on the tops of the rocks and the mountains; on the dry sand of the
 * beach (cold, added to its colour); on the snow of the peaks. `snowDay`: by day the snow shines this much by itself, so it is white on a side the sun does not light too
 */
const MOONLIT = { foam: 0.6, glint: 0.7, top: 0.3, side: 0.1, rim: 0.6, sand: 0.4, snow: 0.55, snowDay: 0.3 } as const;
/**
 * the sand of the beach is damp and darker for `wide` blocks before the water (the water runs up to there and leaves it): `dark` of the dry sand's colour. by night the dry sand is
 * pale and cold under the moon, and toward the water it goes into shade: `moon` of the moon's light on the damp strip, and `shade` of it on the `shadeWide` blocks before that
 */
const DAMP = { wide: 1.3, dark: 0.74, moon: 0.3, shade: 0.62, shadeWide: 2.2 } as const;
/**
 * the fine picture of the stone on the land (farRock.ts, rockTiles): it is seen whole where a point of it is `near` points of the screen or larger, and is gone (the face is its
 * one colour) where it is `gone` of a point; the moss of the picture is a little darker on a side (`mossSide`) than on a top (`mossTop`); the byte `one` of a tile leaves the colour as it is
 */
const FINE = { near: 0.6, gone: 1.8, mossSide: 0.8, mossTop: 1.1, one: 128 } as const;
/** far off the sea is calm and even: its waves, its grain and its long lines fade from where a point of it is `from` of the way to the largest, and are `left` of themselves at `till` */
const CALM = { from: 0.5, till: 0.9, left: 0.15 } as const;
/**
 * the backdrop of the mountains on the land's picture: a point of it is clear under `clear` of its mark and of the lit edge under `edge`; by night a band is `dark` of the night's
 * colour and `pale` more by how pale the point is, and `rim` of the moon's light is on its lit edge; the haze takes it as if it stood `haze` of its way off; the top of a piece is
 * `inset` of a point under the top of its picture (no point of the next band's foot is taken)
 */
const BACK_LOOK = { clear: 0.25, edge: 0.75, dark: 0.55, pale: 1.5, rim: 0.7, haze: 0.3, inset: 0.5 } as const;
/** a face of a mountain that is a body: how light its picture is on a top, on a side that looks to the sun and on one that looks from it */
const BODY_LIGHT = { top: 1.1, lit: 1.04, dark: 0.74 } as const;
const MASK_BYTES = 4;
const BYTE = 255;

const glsl = (n: number): string => (Number.isInteger(n) ? n.toFixed(1) : String(n));
const SEA_VERTEX_DECLARE = "varying vec3 vFar;\n";
const SEA_VERTEX = "#include <begin_vertex>\nvFar = (modelMatrix * vec4(transformed, 1.0)).xyz;";
const SEA_FRAGMENT_DECLARE = `uniform float farTime;
uniform float farNight;
uniform vec3 farShade[4];
uniform vec3 farShallow;
uniform vec3 farDeep;
uniform vec3 farSand;
uniform vec3 farFoam;
uniform vec3 farSunGlint;
uniform vec3 farMoonGlint;
uniform vec3 farSun;
uniform vec4 farIsles[${ISLES}];
uniform sampler2D farMask;
uniform vec4 farMaskAt;
uniform vec4 farWhale;
varying vec3 vFar;
float farHash(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
float farBox(vec2 p, vec4 b) { vec2 d = abs(p - b.xy) - b.zw; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float farRockAt(vec2 p) { return texture2D(farMask, (p - farMaskAt.xy) / farMaskAt.zw).r; }
`;
const SEA_FRAGMENT = `#include <emissivemap_fragment>
{
  // a point of the water: a sixteenth of a block, or the least power of two of that which is not smaller than a point of the screen
  float farWide = max(fwidth(vFar.x), fwidth(vFar.z));
  float farCell = max(0.0625, exp2(ceil(log2(farWide))));
  vec2 farI = floor(vFar.xz / farCell);
  vec2 farP = (farI + 0.5) * farCell;
  // how far off the point is seen from: 0 where the points are sixteen to a block, 1 where a point is two blocks
  float farFar = clamp(log2(farCell * 16.0) / 5.0, 0.0, 1.0);
  float farTick = floor(farTime * 3.0);
  // how far out from the water's line the point is: from the shore of the west and of the north, and from every island
  float farOut = min(farP.x - ${glsl(SEA.west)}, farP.y - ${glsl(SEA.north)});
  for (int i = 0; i < ${ISLES}; i++) farOut = min(farOut, farBox(farP, farIsles[i]));
  // off the river's mouth the river's own water goes out into the sea: no wet sand there, and the blue of the river, paling into the sea's
  float farMouth = clamp(1.0 - length((farP - vec2(${glsl(SEA.west)}, ${glsl((SEA.mouth[0] + SEA.mouth[1]) / 2)})) / vec2(9.0, 3.2)), 0.0, 1.0);
  farOut += 4.0 * farMouth;
  float farAlong = farP.x + farP.y;
  // the water's edge runs up the wet sand and back, each stretch of the shore a little after the next
  float farTheta = farTime * ${glsl(SHORE.rate)} + farAlong * 0.16 + 0.9 * sin(farAlong * 0.043);
  float farRun = ${glsl(SHORE.run)} * (sin(farTheta) + 0.28 * sin(2.0 * farTheta + 0.7));
  float farEdge = farOut - ${glsl(SHORE.wet)} - farRun;
  vec3 farColour;
  float farWhite = 0.0;
  float farGlitter = 0.0;
  float farS = 0.0;
  if (farEdge < 0.0) {
    // wet sand: dark where the water has just been and paler in steps toward the dry, with specks, and a film of water at the very edge
    float farSpeck = farHash(floor(vFar.xz * 16.0));
    float farDry = floor(clamp(-farEdge / 1.6, 0.0, 1.0) * 4.0 + 0.5) / 4.0;
    farColour = farSand * (0.54 + 0.2 * farDry + 0.07 * step(0.8, farSpeck));
    farColour = mix(farColour, farShallow, 0.3 * step(-farEdge, 0.18));
  } else {
    float farDepth = max(farOut - ${glsl(SHORE.wet)}, 0.0);
    // the waves of the river's pictures (water.ts): three waves over a block of sixteen points and the grain of each point, five pictures a second
    vec2 farQ = mod(farI, 16.0);
    float farF = mod(floor(farTime * 5.0), 16.0);
    // (far off, where a point of the water is a thin long streak on the screen, the sea is calm and of an even colour: no bands of ripples at the horizon)
    float farStill = mix(1.0, ${glsl(CALM.left)}, smoothstep(${glsl(CALM.from)}, ${glsl(CALM.till)}, farFar));
    float farV = farStill * ((sin(0.3927 * (farQ.x + 2.0 * farQ.y + farF)) + sin(0.3927 * (3.0 * farQ.x - farQ.y - farF) + 1.3) + sin(0.3927 * (2.0 * farQ.y - farQ.x + 2.0 * farF) + 2.1)) / 3.0 + (farHash(farQ) - 0.5) * 0.44);
    // long lines of waves that come to the shore, bent along it
    farV += farStill * 0.32 * (1.0 - 0.5 * farFar) * sin(farDepth * 0.9 + farTime * 1.1 + 1.5 * sin(farAlong * 0.11));
    float farCalm = 0.25 * farFar;
    farS = step(-0.28 - farCalm, farV) + step(0.18 + farCalm, farV) + step(0.52 + farCalm, farV);
    // the four shades by the depth: pale over the sand, the river's toward the ridge, dark in the deep; the bounds between them are uneven, point by point
    vec3 farBlue = farS < 0.5 ? farShade[0] : farS < 1.5 ? farShade[1] : farS < 2.5 ? farShade[2] : farShade[3];
    vec3 farPale = mix(farShallow * 0.82, mix(farShallow, vec3(1.0), 0.62), farS / 3.0);
    vec3 farDark = mix(farDeep * 0.8, mix(farDeep, farShade[3], 0.6), farS / 3.0);
    float farJit = (farHash(farI + 3.0) - 0.5) * 0.14 * farStill;
    float farT1 = floor(clamp(farDepth / ${glsl(SHORE.pale)} + farJit, 0.0, 1.0) * 6.0 + 0.5) / 6.0;
    float farT3 = floor(clamp((farDepth - ${glsl(SHORE.deepFrom)}) / ${glsl(SHORE.deep)} + farJit, 0.0, 1.0) * 6.0 + 0.5) / 6.0;
    farT1 = max(farT1, floor(min(1.0, farMouth * 2.0) * 4.0 + 0.5) / 4.0);
    farColour = mix(mix(farPale, farBlue, farT1), farDark, farT3);
    farColour = mix(farColour, farSand, (0.3 * step(farDepth, ${glsl(SHORE.through)}) + 0.14 * step(farDepth, ${glsl(SHORE.through * 2)})) * (1.0 - step(0.2, farMouth)));
    // the foam: a thin line at the water's edge and a broken row behind it, and the same round a rock of the ridge and round the whale
    float farBit = farHash(floor(farP * 8.0) + farTick);
    float farLine = step(farEdge, max(${glsl(SHORE.thin)}, farCell * 0.75));
    float farLace = step(farEdge, ${glsl(SHORE.lace)}) * step(0.6, farBit) * (1.0 - farFar);
    float farReach = max(${glsl(SHORE.ring)} + ${glsl(SHORE.breath)} * sin(farTime * 2.1 + farAlong * 1.7), farCell * 0.75);
    float farBy = max(max(farRockAt(farP + vec2(farReach, 0.0)), farRockAt(farP - vec2(farReach, 0.0))), max(farRockAt(farP + vec2(0.0, farReach)), farRockAt(farP - vec2(0.0, farReach))));
    float farRing = farBy * step(0.22, farBit);
    float farRound = length((farP - farWhale.xy) / vec2(0.42, 1.0)) - farWhale.z;
    float farWake = step(abs(farRound - 0.2), 0.45) * step(0.35, farBit) * step(0.5, farWhale.w);
    farWhite = clamp(farLine + farLace + farRing + farWake, 0.0, 1.0);
    // the glints: a few on the tops of the waves, that change, and many where the sun or the moon is mirrored to the eye
    vec3 farEye = normalize(cameraPosition - vFar);
    float farMirror = pow(max(dot(reflect(-farEye, vec3(0.0, 1.0, 0.0)), farSun), 0.0), 40.0);
    float farLuck = farHash(farI + floor(farTime * 2.5));
    farGlitter = step(0.99 - 0.6 * farMirror, farLuck) * step(1.5, farS);
    farColour = mix(farColour, farFoam, farWhite);
    farColour = mix(farColour, farSunGlint, farGlitter * 0.85 * (1.0 - farNight));
  }
  diffuseColor.rgb = farColour;
  totalEmissiveRadiance += farMoonGlint * farNight * (farGlitter * ${glsl(MOONLIT.glint)} + farWhite * ${glsl(MOONLIT.foam)} + ${glsl(MOONLIT.top)} * step(2.5, farS) + ${glsl(MOONLIT.side)} * step(1.5, farS));
}`;
/** the land by night: the tops of its rocks and its mountains take the light of the moon, so each stands as a dark shape with a lit rim */
const LAND_VERTEX_DECLARE = "attribute vec2 farUv;\nattribute vec3 farTile;\nvarying float vFarUp;\nvarying vec2 vFarUv;\nvarying vec3 vFarTile;\n";
const LAND_VERTEX = "#include <begin_vertex>\nvFarUp = normal.y;\nvFarUv = farUv;\nvFarTile = farTile;";
const LAND_FRAGMENT_DECLARE = `uniform float farNight;
uniform sampler2D farBack;
uniform vec3 farBackNight;
uniform vec3 farRim;
uniform vec3 farMoonSand;
uniform vec3 farMoss[2];
uniform sampler2D farRock;
varying float vFarUp;
varying vec2 vFarUv;
varying vec3 vFarTile;
float farLuck(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
// the picture of the backdrop with a seam one point of the screen wide between its points: read point by point, its points sprang from one point of the screen to the next while the hero
// crept or turned slowly. (the mark of its edge stays that of the point itself, and what is clear gives no colour. \`farThere\` is how much of the point of the screen is not clear)
float farThere = 1.0;
vec4 farPainted(vec2 at) {
  vec2 size = vec2(textureSize(farBack, 0));
  vec2 p = at * size - 0.5;
  vec2 low = floor(p);
  vec2 f = clamp((p - low - 0.5) / max(fwidth(p), vec2(0.0001)) + 0.5, 0.0, 1.0);
  ivec2 last = ivec2(size) - 1;
  vec4 own = texelFetch(farBack, clamp(ivec2(floor(p + 0.5)), ivec2(0), last), 0);
  vec4 sum = vec4(0.0);
  float edge = 0.0;
  for (int n = 0; n < 4; n++) {
    ivec2 aside = ivec2(n & 1, n >> 1);
    vec4 t = texelFetch(farBack, clamp(ivec2(low) + aside, ivec2(0), last), 0);
    float part = step(${glsl(BACK_LOOK.clear)}, t.a) * (aside.x == 1 ? f.x : 1.0 - f.x) * (aside.y == 1 ? f.y : 1.0 - f.y);
    sum += vec4(t.rgb, 1.0) * part;
    edge = max(edge, t.a * step(0.001, part));
  }
  farThere = sum.a;
  // (just over the outline the point itself is clear: it has the mark of what stands beside it)
  if (own.a < ${glsl(BACK_LOOK.clear)}) own.a = edge;
  return vec4(sum.a > 0.001 ? sum.rgb / sum.a : own.rgb, own.a);
}
`;
/**
 * the fine picture of the stone over the colour of a face: the block the point is in takes one of the face's tiles by its place (and turns it about or not), the point of the tile
 * makes the colour lighter or darker, and its moss lies over the colour
 */
const LAND_COLOUR = `#include <color_fragment>
{
  vec2 farBlock = floor(vFarUv);
  float farFirst = floor(vFarTile.x + 0.5);
  float farCount = floor(vFarTile.y + 0.5);
  float farPick = min(floor(farLuck(farBlock + farFirst) * farCount), farCount - 1.0);
  vec2 farIn = fract(vFarUv);
  if (farLuck(farBlock.yx + 3.7) > 0.5) farIn.x = 1.0 - farIn.x;
  vec2 farPoint = (min(floor(farIn * ${glsl(TILE)}), ${glsl(TILE - 1)}) + 0.5) / ${glsl(TILE)};
  vec4 farTexel = texture2D(farRock, vec2((farFirst + farPick + farPoint.x) / ${glsl(TILES)}, farPoint.y));
  float farSeen = 1.0 - smoothstep(${glsl(FINE.near)}, ${glsl(FINE.gone)}, max(fwidth(vFarUv.x), fwidth(vFarUv.y)) * ${glsl(TILE)});
  vec3 farGreen = (farTexel.a > 0.75 ? farMoss[0] : farMoss[1]) * mix(${glsl(FINE.mossSide)}, ${glsl(FINE.mossTop)}, max(vFarUp, 0.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, farGreen, step(0.25, farTexel.a) * farSeen);
  diffuseColor.rgb *= mix(1.0, farTexel.r * ${glsl(BYTE / FINE.one)}, farSeen);
}
// a piece of the backdrop of the mountains (farBack.ts; its first tile is told under zero): its picture point by point, clear over the outline; no light of the scene falls on it,
// it shines with its own colours by day, and by night it is a dark shape (a pale point a little paler) with the moon on the marked edge
float farIsBack = step(vFarTile.x, -0.5);
vec4 farPaint = farPainted(vFarUv);
if (farIsBack < 0.5) farThere = 1.0;
if (farThere < 0.02) discard;
vec3 farShape = farBackNight * (${glsl(BACK_LOOK.dark)} + ${glsl(BACK_LOOK.pale)} * dot(farPaint.rgb, vec3(0.3, 0.5, 0.2)));
farShape = mix(farShape, farRim, ${glsl(BACK_LOOK.rim)} * step(farPaint.a, ${glsl(BACK_LOOK.edge)}));
vec3 farGlow = farIsBack * vColor.rgb * mix(farPaint.rgb, farShape, farNight);
diffuseColor.rgb *= 1.0 - farIsBack;`;
/** (where the second number of a tile is under one, the thing stands that much farther than the haze is to know: the west of the backdrop and its firs, farBack.ts, `spreadAt`.) the haze of the scene takes the backdrop as if it stood `BACK_LOOK.haze` of its way off: by day it is clear (its own air is painted), and in a passage, when the haze closes in, it goes into it with the rest */
const LAND_FOG = `gl_FragColor.a = farThere;
#ifdef USE_FOG
gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFogDepth * min(vFarTile.y, 1.0) * mix(1.0, ${glsl(BACK_LOOK.haze)}, farIsBack)));
#endif`;
const LAND_FRAGMENT = `#include <emissivemap_fragment>
totalEmissiveRadiance += farGlow;
totalEmissiveRadiance += farRim * farNight * ${glsl(MOONLIT.rim)} * max(vFarUp, 0.0) * diffuseColor.rgb;
totalEmissiveRadiance += farMoonSand * farNight * ${glsl(MOONLIT.sand)} * max(vFarTile.z, 0.0);
totalEmissiveRadiance += diffuseColor.rgb * max(-vFarTile.z, 0.0) * mix(vec3(${glsl(MOONLIT.snowDay)}), farMoonSand * ${glsl(MOONLIT.snow)}, farNight);`;

export type FarView = {
  object: THREE.Group;
  /** the one the serpent turns its head to stands here on the ground (the hero of the walk); null when there is no one */
  watch(eye: Eye | null): void;
  /** the frame: the time of the world's loop, whether nothing is to move, the depth of the night (0 the day, 1 the night) */
  update(time: number, still: boolean, night: number): void;
  /** the calls to the screen and the triangles of all of it */
  stats(): { draws: number; triangles: number };
  dispose(): void;
};

/**
 * the sea of the new look: open to the edge of the world, with no island in it and no land behind it. north of the walked beach the shore stands `out` blocks farther to the east (the
 * woods and the foot of the mountains lie before it), and the sheet begins `before` that shore; the sand comes out of the grass over `over` blocks. the stones and the tufts of the
 * beach are models: a stone is `stone` of the side told for it
 */
const OPEN = { out: 16, before: 3, over: 6, stone: 1.1, tuft: 1.5 } as const;
/** the ridge of rock in the sea in the new look: how long a piece of it is, and from how far it is laid of plain blocks */
const RIDGE_PIECES = { long: 24, plain: 45, hold: 0.05 } as const;
/** the sheet of the open sea: the lagoon's side to the headland, and the north */
const OPEN_SEA: readonly Flat[] = [
  { x0: SEA.west, x1: SEA.head, z0: SEA.north, z1: SEA.south },
  { x0: SEA.head, x1: SEA.far, z0: SEA.north, z1: SEA.far },
  { x0: SEA.west + OPEN.out - OPEN.before, x1: SEA.far, z0: -SEA.far, z1: SEA.north },
];

/** a flat on the ground as the shader takes it: its middle and its half sizes */
const boxOf = (f: Flat | undefined): THREE.Vector4 => (f ? new THREE.Vector4((f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, (f.x1 - f.x0) / 2, (f.z1 - f.z0) / 2) : new THREE.Vector4(SEA.far * 2, SEA.far * 2, 0, 0));

export function createFar(seed: number): FarView {
  const object = new THREE.Group();
  object.name = "far";
  const land = farLand(seed);
  const fresh = lookMode() === "new";
  const ridge = ridgeLook(land.ridge, seed);
  const tint = new THREE.Color();
  const air = new THREE.Color(P.PEAK_AIR);

  /* the sheet of the sea, and the same sheet again at the ground's height as its cover */
  const seaPosition: number[] = [];
  const seaIndex: number[] = [];
  for (const f of fresh ? OPEN_SEA : land.sea) {
    const first = seaPosition.length / 3;
    seaPosition.push(f.x0, 0, f.z1, f.x1, 0, f.z1, f.x1, 0, f.z0, f.x0, 0, f.z0);
    seaIndex.push(...QUAD.map((q) => first + q));
  }
  const seaGeometry = new THREE.BufferGeometry();
  seaGeometry.setAttribute("position", new THREE.Float32BufferAttribute(seaPosition, 3));
  seaGeometry.setAttribute("normal", new THREE.Float32BufferAttribute(seaPosition.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  seaGeometry.setIndex(seaIndex);
  // the map of the blocks the rocks of the ridge stand on, for the foam round them: a point of it for a block of the ridge's field
  const F = ridge.field;
  const maskData = new Uint8Array(F.w * F.h * MASK_BYTES);
  ridge.taken.forEach((taken, n) => maskData.fill(taken * BYTE, n * MASK_BYTES, (n + 1) * MASK_BYTES));
  const mask = new THREE.DataTexture(maskData, F.w, F.h, THREE.RGBAFormat);
  mask.magFilter = THREE.NearestFilter;
  mask.minFilter = THREE.NearestFilter;
  mask.needsUpdate = true;
  const night = { value: 0 };
  const uniforms = {
    farTime: { value: 0 },
    farNight: night,
    farShade: { value: P.WATER_SHADES.map((hex) => new THREE.Color(hex)) },
    farShallow: { value: new THREE.Color(P.FAR_SEA_SHALLOW) },
    farDeep: { value: new THREE.Color(P.FAR_SEA_DEEP) },
    farSand: { value: new THREE.Color(P.SAND) },
    farFoam: { value: new THREE.Color(P.FAR_FOAM) },
    farSunGlint: { value: new THREE.Color(P.FAR_SUN_GLINT) },
    farMoonGlint: { value: new THREE.Color(P.FAR_MOON_GLINT) },
    farSun: { value: new THREE.Vector3(...skyBodyAt()).normalize() },
    farIsles: { value: Array.from({ length: ISLES }, (_, i) => boxOf(land.isles[i])) },
    farMask: { value: mask },
    farMaskAt: { value: new THREE.Vector4(F.x0, F.z0, F.w * F.cell, F.h * F.cell) },
    farWhale: { value: new THREE.Vector4(...whaleSpot(seed, 0, true)) },
  };
  const rocks = fresh ? rocksMap(land.ridge) : null;
  const open = rocks
    ? seaStuff({ west: SEA.west, north: SEA.north, out: OPEN.out, head: boxOf({ x0: SEA.west, x1: SEA.head, z0: SEA.south, z1: SEA.far }), mouth: SEA.mouth, rocks: rocks.texture, rocksAt: rocks.at })
    : null;
  const seaMaterial = open?.material ?? new THREE.MeshLambertMaterial({ depthWrite: false });
  if (!open) {
    seaMaterial.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = SEA_VERTEX_DECLARE + shader.vertexShader.replace("#include <begin_vertex>", SEA_VERTEX);
      shader.fragmentShader = SEA_FRAGMENT_DECLARE + shader.fragmentShader.replace("#include <emissivemap_fragment>", SEA_FRAGMENT);
    };
  }
  const coverMaterial = new THREE.MeshBasicMaterial({ colorWrite: false });
  const sea = new THREE.Mesh(seaGeometry, seaMaterial);
  sea.name = "far.sea";
  sea.position.y = SEA_LEVEL;
  sea.renderOrder = ORDER.water;
  const cover = new THREE.Mesh(seaGeometry, coverMaterial);
  cover.name = "far.cover";
  cover.position.y = SEA_COVER;
  cover.renderOrder = ORDER.cover;
  object.add(sea, cover);

  /* the land: the dry sand, every box, and the faces of the ridge and of the mountains in one geometry, coloured at its corners */
  // (with each corner go its place on the fine picture of the stone and the picture's tiles, farRock.ts; what is no rock has the plain tile. the third number of the tiles is how
  // much of the moon's light the sand takes by night)
  const [position, normal, colour, fine, tile, index]: number[][] = [[], [], [], [], [], []];
  const corner = (x: number, y: number, z: number, n: readonly [number, number, number], hex: number, moon = 0, nearer = 1): void => {
    tint.set(hex);
    position.push(x, y, z);
    normal.push(...n);
    colour.push(tint.r, tint.g, tint.b);
    fine.push(0, 0);
    tile.push(SKINS.plain[0], SKINS.plain[1] * nearer, moon);
  };
  const quad = (): void => {
    const first = position.length / 3 - CORNERS;
    index.push(...QUAD.map((q) => first + q));
  };
  const sandOf = (f: Flat, light: number, moon: number): void => {
    if (f.x1 <= f.x0) return;
    for (const [x, z] of [[f.x0, f.z1], [f.x1, f.z1], [f.x1, f.z0], [f.x0, f.z0]] as const) {
      corner(x, SAND_LEVEL, z, [0, 1, 0], P.SAND, moon);
      for (let k = 1; k <= 3; k++) colour[colour.length - k] *= light;
    }
    quad();
  };
  if (!fresh) land.sand.forEach((f) => {
    // a piece of the beach that ends at the water has a damp strip along it, and before that a strip that by night is in shade
    const shore = f.x1 === SEA.west && f.x1 - f.x0 > DAMP.wide + DAMP.shadeWide;
    const damp = shore ? f.x1 - DAMP.wide : f.x1;
    const shade = shore ? damp - DAMP.shadeWide : f.x1;
    sandOf({ ...f, x1: shade }, 1, 1);
    sandOf({ ...f, x0: shade, x1: damp }, 1, DAMP.shade);
    sandOf({ ...f, x0: damp }, DAMP.dark, DAMP.moon);
  });
  for (const b of [...(fresh ? [] : [...land.boxes, ...ridge.bushes]), ...backFirs(seed)]) {
    const nearer = 1 / spreadAt(turnTo(b.at[0], b.at[2])[0]);
    for (const [n, corners] of FACES) {
      for (const c of corners) {
        corner(b.at[0] + (c[0] * b.size[0]) / 2, b.at[1] + (c[1] * b.size[1]) / 2, b.at[2] + (c[2] * b.size[2]) / 2, n, b.colour, 0, nearer);
        // the top of a box is lighter than its sides, and a side is darker toward its foot: a rock is not one flat colour
        const shade = n[1] > 0 ? TOP_LIGHT : c[1] < 0 ? FOOT_DARK : 1;
        for (let k = 1; k <= 3; k++) colour[colour.length - k] *= shade;
      }
      quad();
    }
  }
  // (a face of a field is of one colour, so the rock is in clean points: the colour of its layer, with the air it stands in, as light as the way it looks)
  for (const field of fresh ? [] : [ridge.field, ...mountainFields(seed)]) {
    fieldFaces(field, (corners, n, hex, light, thin, uv, skin, glow) => {
      tint.set(hex).lerp(air, thin).multiplyScalar(light);
      for (let c = 0; c < CORNERS; c++) {
        position.push(corners[c * 3], corners[c * 3 + 1], corners[c * 3 + 2]);
        normal.push(...n);
        colour.push(tint.r, tint.g, tint.b);
        fine.push(uv[c * 2], uv[c * 2 + 1]);
        // (what shines by itself, the snow, is told under zero: over zero is the moon's light on the sand)
        tile.push(...skin, -glow);
      }
      quad();
    });
  }
  // the backdrop of the mountains: every band a row of flat pieces round the middle of the world, facing it; a piece with nothing drawn on it (the east) is not told
  const back = backdrop(seed);
  const foot = GROUND_TOP - BACK.sink;
  const bodies = backFields(seed);
  // a band that is a body (farBack.ts, `backFields`): the faces of its columns, the band's picture laid on each by the turn and the height of its corners; a side is as light as it
  // looks to the sun, a top a little lighter
  const [sunX, , sunZ] = skyBodyAt();
  const sunFar = Math.hypot(sunX - BACK.centre[0], sunZ - BACK.centre[1]);
  for (const { band: n, field } of bodies) {
    const band = back.bands[n];
    const point = band.radius * BACK.point;
    fieldFaces(field, (corners, facing) => {
      const toSun = (facing[0] * (sunX - BACK.centre[0]) + facing[2] * (sunZ - BACK.centre[1])) / sunFar;
      const light = facing[1] > 0 ? BODY_LIGHT.top : BODY_LIGHT.dark + (BODY_LIGHT.lit - BODY_LIGHT.dark) * (1 + toSun) / 2;
      for (let c = 0; c < CORNERS; c++) {
        const [x, y, z] = [corners[c * 3], corners[c * 3 + 1], corners[c * 3 + 2]];
        const turn = turnTo(x, z)[0];
        const spread = spreadAt(turn);
        const row = Math.max(0, Math.min(band.rows - BACK_LOOK.inset, (y - foot) / (point * spread) - (facing[1] > 0 ? 1 / 2 : 0)));
        position.push(x, y, z);
        normal.push(...facing);
        colour.push(light, light, light);
        fine.push(columnAt(turn) / back.wide, (band.row0 + row) / back.tall);
        // (the second number of a piece of the backdrop: how much nearer the haze takes it to be, so what stands farther is as clear as it was)
        tile.push(-1, 1 / spread, 0);
      }
      quad();
    });
  }
  for (const [n, band] of back.bands.entries()) {
    if (bodies.some((b) => b.band === n)) continue;
    const tall = band.rows * band.radius * BACK.point;
    for (let n = 0; n < BACK.segments; n++) {
      const [c0, c1] = [Math.round((n * back.wide) / BACK.segments), Math.round(((n + 1) * back.wide) / BACK.segments)];
      if (!band.high.subarray(c0, c1).some((rows) => rows > 0)) continue;
      const [v0, v1] = [band.row0 / back.tall, (band.row0 + band.rows - BACK_LOOK.inset) / back.tall];
      // (seen from the middle the round goes on to the left: the corners go counter-clockwise from the lower left)
      for (const [c, up, v] of [[c1, 0, v0], [c0, 0, v0], [c0, tall, v1], [c1, tall, v1]] as const) {
        const turn = BACK.from + c * BACK.point;
        const spread = spreadAt(turn);
        position.push(BACK.centre[0] - Math.sin(turn) * band.radius * spread, foot + up * spread, BACK.centre[1] - Math.cos(turn) * band.radius * spread);
        normal.push(Math.sin(turn), 0, Math.cos(turn));
        colour.push(1, 1, 1);
        fine.push(c / back.wide, v);
        tile.push(-1, 1 / spread, 0);
      }
      quad();
    }
  }
  const landGeometry = new THREE.BufferGeometry();
  landGeometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  landGeometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  landGeometry.setAttribute("color", new THREE.Float32BufferAttribute(colour, 3));
  landGeometry.setAttribute("farUv", new THREE.Float32BufferAttribute(fine, 2));
  landGeometry.setAttribute("farTile", new THREE.Float32BufferAttribute(tile, 3));
  landGeometry.setIndex(index);
  // the cut outlines of the backdrop have a soft edge: a point of the screen is covered as much as the outline covers it (the blending only keeps that number out of the picture itself)
  const landMaterial = new THREE.MeshLambertMaterial({
    vertexColors: true,
    alphaToCoverage: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.ZeroFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const rock = new THREE.DataTexture(rockTiles(seed), TILES * TILE, TILE, THREE.RGBAFormat);
  rock.magFilter = THREE.NearestFilter;
  rock.minFilter = THREE.NearestFilter;
  rock.needsUpdate = true;
  const painted = new THREE.DataTexture(back.data, back.wide, back.tall, THREE.RGBAFormat);
  painted.magFilter = THREE.NearestFilter;
  painted.minFilter = THREE.NearestFilter;
  painted.colorSpace = THREE.SRGBColorSpace;
  painted.needsUpdate = true;
  const rim = {
    farBack: { value: painted },
    farBackNight: { value: new THREE.Color(P.BACK_NIGHT) },
    farNight: night,
    farRim: { value: new THREE.Color(P.FAR_MOON_RIM) },
    farMoonSand: { value: new THREE.Color(P.FAR_MOON_SAND) },
    farMoss: { value: P.FAR_ROCK_MOSS.map((hex) => new THREE.Color(hex)) },
    farRock: { value: rock },
  };
  landMaterial.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, rim);
    shader.vertexShader = LAND_VERTEX_DECLARE + shader.vertexShader.replace("#include <begin_vertex>", LAND_VERTEX);
    shader.fragmentShader = LAND_FRAGMENT_DECLARE + shader.fragmentShader.replace("#include <color_fragment>", LAND_COLOUR).replace("#include <emissivemap_fragment>", LAND_FRAGMENT).replace("#include <fog_fragment>", LAND_FOG);
  };
  const landMesh = new THREE.Mesh(landGeometry, landMaterial);
  landMesh.name = "far.land";
  object.add(landMesh);

  /* the new look: the sand that comes out of the grass, the rocks of the ridge as stacks of stones, the stones and the tufts of the beach, the beasts of the sea */
  const owned: { dispose(): void }[] = [];
  const beasts = fresh ? createBeasts(seed) : null;
  const flyers = fresh ? createFlyers() : null;
  if (flyers) object.add(flyers.object);
  if (rocks && beasts) {
    const sandMesh = (from: number, sea: number, pieces: readonly (readonly [number, number])[]): void => {
      const material = beachStuff(from, OPEN.over, sea);
      for (const [z0, z1] of pieces) {
        const g = new THREE.PlaneGeometry(sea - from, z1 - z0).rotateX(-Math.PI / 2).translate((from + sea) / 2, 0, (z0 + z1) / 2);
        const m = new THREE.Mesh(g, material);
        m.name = "far.beach";
        m.position.y = SAND_LEVEL;
        m.receiveShadow = true;
        owned.push(g);
        object.add(m);
      }
      owned.push(material);
    };
    // (it lies over the river too: the cover of the river's channel is higher, so there it is not drawn, and it ends right at the banks)
    const from = SEA.west - SEA.beach;
    sandMesh(from, SEA.west, [[SEA.north - SEA.sand, SEA.south]]);
    const north = SEA.west + OPEN.out - OPEN.before;
    sandMesh(north - SEA.beach, north, [[-SEA.far / 4, SEA.north]]);
    // (the ridge stands by pieces: one out of the picture is not drawn, and one far off is laid of plain blocks)
    const stuff = ridgeMaterial();
    owned.push(stuff, rocks.texture);
    const pieceOf = (r: { z0: number }): number => Math.floor(r.z0 / RIDGE_PIECES.long);
    for (const piece of new Set(land.ridge.map(pieceOf))) {
      const lod = new THREE.LOD();
      for (const plain of [false, true]) {
        const stones = ridgeGeometry(land.ridge, GROUND_TOP, GROUND_TOP - SEA_LEVEL + 0.4, plain, (r) => pieceOf(r) === piece);
        stones.computeBoundingSphere();
        if (!plain && stones.boundingSphere) lod.position.copy(stones.boundingSphere.center);
        const rockMesh = new THREE.Mesh(stones.translate(-lod.position.x, -lod.position.y, -lod.position.z), stuff);
        rockMesh.name = "far.ridge";
        owned.push(stones);
        lod.addLevel(rockMesh, plain ? RIDGE_PIECES.plain : 0, RIDGE_PIECES.hold);
      }
      object.add(lod);
    }
    object.add(beasts.object);
    // (a stone and a tuft of the old look were boxes: a stone is a model where the box stood, a tuft of three blades is one model where its first blade stood)
    const isTuft = (hex: number): boolean => P.MOUNTAIN_HILL.some((h) => h === hex);
    const placeOf = (list: typeof land.boxes, scaleOf: (b: (typeof land.boxes)[number]) => number): Stood[] =>
      list.map((b, n) => ({ at: [b.at[0], SAND_LEVEL, b.at[2]], scale: scaleOf(b), turn: n * 1.7 }));
    const [tufts, pebbles] = [land.boxes.filter((b) => isTuft(b.colour)).filter((_, n) => n % 3 === 0), land.boxes.filter((b) => !isTuft(b.colour))];
    const put = (name: string, places: Stood[]): void => model(name, (m) => object.add(...stand(m, places, SEA.far)));
    put("rock", placeOf(pebbles, (b) => b.size[0] * OPEN.stone));
    put("tuft-0", placeOf(tufts, () => OPEN.tuft));
  }

  /* what lives: two batches of boxes, placed anew every frame; their colours are told once, for every call tells the same boxes in the same order */
  const count = farCount(seed, !fresh);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const plainMaterial = new THREE.MeshLambertMaterial();
  const litMaterial = new THREE.MeshBasicMaterial();
  const plain = new THREE.InstancedMesh(box, plainMaterial, count.plain);
  const lit = new THREE.InstancedMesh(box, litMaterial, count.lit);
  plain.name = "far.life";
  lit.name = "far.lights";
  for (const batch of [plain, lit]) {
    batch.boundingSphere = new THREE.Sphere(new THREE.Vector3(...BOUNDS.at), BOUNDS.radius);
    object.add(batch);
  }
  const dummy = new THREE.Object3D();
  dummy.rotation.order = "YXZ";
  const watched: { eye: Eye | null } = { eye: null };
  const place = (time: number, still: boolean, paint: boolean): void => {
    const at = { plain: 0, lit: 0 };
    farLife(
      seed,
      time,
      still,
      (shines, hex, x, y, z, w, h, d, yaw, pitch, roll) => {
        const batch = shines ? lit : plain;
        const i = shines ? at.lit++ : at.plain++;
        dummy.position.set(x, y, z);
        dummy.rotation.set(pitch, yaw, roll);
        dummy.scale.set(Math.max(GONE, w), Math.max(GONE, h), Math.max(GONE, d));
        dummy.updateMatrix();
        batch.setMatrixAt(i, dummy.matrix);
        if (paint) batch.setColorAt(i, tint.set(hex));
      },
      watched.eye,
      !fresh,
    );
    plain.instanceMatrix.needsUpdate = true;
    lit.instanceMatrix.needsUpdate = true;
  };
  // (in the new look nothing that lives is of boxes)
  plain.visible = lit.visible = !fresh;
  if (!fresh) place(0, true, true);

  return {
    object,
    watch(eye) {
      watched.eye = eye;
    },
    update(time, still, dark) {
      uniforms.farTime.value = still ? 0 : time;
      night.value = dark;
      uniforms.farWhale.value.set(...whaleSpot(seed, time, still));
      if (open && beasts) {
        open.uniforms.lwTime.value = still ? 0 : time;
        open.uniforms.lwNight.value = dark;
        beasts.update(time, still, dark, watched.eye, open.beasts, open.lies);
      }
      flyers?.update(time, still);
      if (!fresh) place(time, still, false);
    },
    stats: () => ({ draws: object.children.length, triangles: (seaIndex.length * 2 + index.length) / 3 + ((count.plain + count.lit) * (box.index?.count ?? 0)) / 3 }),
    dispose() {
      beasts?.dispose();
      flyers?.dispose();
      owned.forEach((o) => o.dispose());
      for (const thing of [seaGeometry, seaMaterial, coverMaterial, mask, landGeometry, landMaterial, rock, painted, box, plainMaterial, litMaterial, plain, lit]) thing.dispose();
    },
  };
}
