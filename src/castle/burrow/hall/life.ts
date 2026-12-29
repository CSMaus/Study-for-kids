import type * as THREE from "three";
import { lookMode } from "@/look/mode";
import * as W from "@/world/palette";
import { pixelTexture } from "@/world/shared";
import { raw } from "../../kit/library";
import type { Live } from "../../types";
import { makeRng } from "@/world/rng";
import { BANK, BEAM_SPOT, CUSHION, EDGE, HALL, LEVELS, OUT, PLATFORM, PLATFORM_TOP, RIVER, RIVER_ZONE, ROOT, SHOAL, SLIT } from "./data";
import { DECK, deckSkin, flutedSkin, joinSkins, trunkSkin, type Deck, type FluteFace } from "./wood";
import { barkPixels } from "./bark";
import { GROUND_FACES, type Stuff } from "./ground";
import * as P from "./palette";
import { ROOT_UP_BLOCK, pillarTrunks, type RootBlock } from "./roots";
import { ROOT_SKIN, rootBodies, type Skin } from "./tubes";
import { mossSkin } from "./moss";
import { BARK_BLOCKS, netPixels } from "./sheets";
import { SOFT_UNIT, softCounted, softMaps, type HallSoft } from "./softHall";
import { softLights, softStuff, stoneStuff, woodStuff, type SoftAsk } from "./softStuff";
import { stoneSkin } from "./stones";
import { reliefSkins, screeSkin } from "./relief";
import { VEINS, type VeinWall } from "./veins";
import { druseSkin } from "./crystals";
import { pebbleSkin } from "./pebbles";
import { BUILT_LIGHT, stage } from "./bridgeStage";
import { MUSHROOM, POLES } from "./things";
import { AIR, glowInto, hallGlow, hallQuality, shadowed, shown } from "./glow";
import { hallField } from "./shade";

/** where the bridge is along the river, and the wave of light that runs from it when it is built: blocks a second, and how far it runs before it is gone (the far wall is 16 away) */
const BRIDGE_X = (POLES.west + POLES.east) / 2;
const WAVE = { speed: 9, reach: 20 } as const;

/**
 * what lives in the hall of the burrow, and its light (.local/labyrinth/v2/pieces/03-hall.md, section 4). the little river is the main light of the hall, and it is no lamp: its water
 * is one sheet with a picture of its own (a glow lighter in the middle, threads of the current that go east a block in two seconds), and what it throws on the walls, the vault and the
 * banks' sides is one set of clear sheets laid on them by addition (an even glow near the water, and a net of glints that drifts against the current). the beam out of the slit of the
 * vault, its patch on the near bank, the light of the three veins of crystal are sheets laid by addition too. the big roots are one shape with a painted bark; the root one goes up by
 * shines amber and breathes as the old stump above does. the lamps that light the hero and the painted sheets are three: one with no place (the dim earth from above, the water from
 * below), one in the beam, one at the root.
 *
 * it lives by the frames of the room only (`frame`: the time of the frame). with less motion the water, the glints and the beam stand, and the root's light is even.
 * by night above only the beam changes: silver, and half as strong.
 */

/** the current: blocks a second, to the east; the glints drift west, the two layers of their net a little slower and a little faster than that, so the net changes as it goes */
const CURRENT = 0.5;
/** the net of glints: how far from the water it reaches on a wall, in blocks; and how fast its two layers drift west, blocks a second (a cell of it, about 2 blocks, goes by in 7 to 8 seconds) */
const GLINT_REACH = 5;
const GLINT_DRIFT = [0.3, 0.2] as const;
/** how long a breath of the light of a vein of crystal is, in seconds (each vein breathes at its own time) */
const VEIN_BREATH = 5;
const TURN = Math.PI * 2;
/** the breath of the root's light: how long one is, in seconds, and its lowest (the stump's: outer/site/data.ts) */
const BREATH = { long: 4, low: 0.55, even: 0.8 } as const;
/**
 * the lamps: the one with no place, the even one, the one in the beam (by day; by night half), the one at the root. the first two are low: the hall is dark, and what lights it is
 * the beam, the lantern, the river and the veins (the lamps of the stage of a room do not burn here: kit/roomStage.ts)
 */
const LAMPS = { hall: 2.2, even: 0.9, beam: 45, beamReach: 13, root: 7, rootReach: 11, decay: 1.4 } as const;
/**
 * the lamp of the beam shines down and throws shadows (.local/tasks/hall-light.md): how wide its cone is (radians from straight down) and how soft its edge, the side of its map of
 * shadows in points, how soft the edge of a shadow is (points of the map), from how near the lamp the map is made, and how far a face is taken off itself against stripes of its own
 * shadow (`bias` in depth, `normal` along the face's own way)
 */
const SHADE = { cone: 1.2, edge: 0.7, map: 1024, soft: 2.5, near: 0.5, bias: -0.0015, normal: 0.05 } as const;
/** how far a sheet of light hangs before the face it lights (it is no paint on the face: nearer than 0.03 it would flicker against it) */
const OFF = 0.04;

/** the water is drawn in pixels of the world: so many to a block, as the painted sheets have */
const PIXEL = 16;
/** the swell: how high a corner of the water's sheet rises and sinks at the most (the lowest step out of the water is 0.06 over it, and there the swell is none) */
const SWELL = { high: 0.04 } as const;
/**
 * the ripple: two layers of one sheet of small waves. a wave of the first is 0.6 of a block and goes east 0.35 of a block a second, of the second 1.4 and 0.22, and the second goes
 * 35 degrees aside of the first. the sheet is `size` pixels with `cells` waves across it. `bend`: how far (blocks) the ripple takes the glow and the threads aside, `shade` how much
 * lighter and darker the sides of a wave are, `steep` how steep a wave is to a glint
 */
const RIPPLE_TURN = (35 * Math.PI) / 180;
const RIPPLE = { cell: [0.6, 1.4], speed: [0.35, 0.22], cos: Math.cos(RIPPLE_TURN), sin: Math.sin(RIPPLE_TURN), size: 64, cells: 8, seed: 4107, bend: 0.14, shade: 0.34, steep: 0.85 } as const;
/** the glint of the beam and of the mushroom lantern on the ripple: how sharp, how strong each, how fast the lantern's fades with the distance; how high over its foot the lantern burns */
const GLINT = { sharp: 280, beam: 0.8, amber: 1.1, fade: 0.004, lantern: 2 } as const;
/** the foam of a bank and of what stands in the water: its rim is from `thin` to `wide` blocks and breathes once in `breath` seconds; how white it is */
const FOAM = { thin: 0.15, wide: 0.35, breath: 3.5, strong: 0.78 } as const;
/** the water round what stands in it: how many such things the water knows, how far their arcs go, how much they are drawn out to the east (a third as near there), how long a wake is */
const PROPS = 8;
const FLOW = { arcs: 1.8, drawn: 0.4, wake: 3 } as const;
/** the depth: the bed is seen this far from a bank; how much of it is seen at the bank itself; how far under the water the bed and the shoal seem to lie; how thick the water is in the middle and at a bank */
const DEPTH = { shore: 1.6, seen: 0.8, bed: 0.75, shoal: 0.33, deep: 0.86, clear: 0.6 } as const;
/** how much of its own colour the water is shown with (its glow is strong: the full of it would be the brightest thing of the hall) */
const WATER_LEVEL = 0.68;
/** one who wades: a ring every `every` seconds while it goes, each grows to `reach` blocks in `life` seconds, 3 of them live at once; a ring's line is `thick` to each side */
const RINGS = { count: 3, reach: 1.5, life: 1.2, every: 0.4, thick: 0.06 } as const;
/** the wake behind one who wades: how long, how fast one must go for it (blocks a second), how fast it comes and goes (a second to the power of minus one) */
const TRAIL = { long: 2, goes: 0.6, ease: 5 } as const;

/**
 * the sheet of small waves, painted by the code: a field of heights that repeats (`cells` waves across, and a finer one over it at half the strength). a pixel holds the slope of
 * the field along the sheet and down it (128 is level) and its height, so the water reads a wave's slope in one look
 */
function ripplePixels(size: number, cells: number, seed: number): Uint8Array {
  const rng = makeRng(seed);
  const octave = (n: number): ((x: number, y: number) => number) => {
    const knots = Array.from({ length: n * n }, () => rng());
    const knot = (i: number, j: number): number => knots[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
    const ease = (t: number): number => t * t * (3 - 2 * t);
    return (x, y) => {
      const [u, v] = [(x / size) * n, (y / size) * n];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const [a, b] = [ease(u - i), ease(v - j)];
      return (knot(i, j) * (1 - a) + knot(i + 1, j) * a) * (1 - b) + (knot(i, j + 1) * (1 - a) + knot(i + 1, j + 1) * a) * b;
    };
  };
  const [low, high] = [octave(cells), octave(cells * 2)];
  const height = (x: number, y: number): number => (low(x, y) * 2 + high(x, y)) / 3;
  const slopes: number[] = [];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) slopes.push(height(x + 1, y) - height(x - 1, y), height(x, y + 1) - height(x, y - 1), height(x, y));
  const most = slopes.reduce((m, s, k) => (k % 3 === 2 ? m : Math.max(m, Math.abs(s))), 0) || 1;
  const bytes = new Uint8Array(size * size * 4);
  for (let k = 0; k < size * size; k++) {
    // (the sheet is laid with its first row at the top, so the slope down the sheet is turned over)
    bytes.set([128 + (slopes[k * 3] / most) * 127, 128 - (slopes[k * 3 + 1] / most) * 127, slopes[k * 3 + 2] * 255, 255], k * 4);
  }
  return bytes;
}

/** what stands in the water and parts it: the roots that go down into the river (tubes.ts gives their bodies), the thickest first; each is the middle of it and half its width */
function waterProps(): { x: number; z: number; half: number }[] {
  return rootBodies()
    .flatMap((b) => (b.shape === "box" && b.min[1] < RIVER.top && b.max[1] > RIVER.top && b.max[2] > RIVER_ZONE.z0 && b.min[2] < RIVER_ZONE.z1 ? [b] : []))
    .map((b) => ({ x: (b.min[0] + b.max[0]) / 2, z: Math.min(RIVER_ZONE.z1, Math.max(RIVER_ZONE.z0, (b.min[2] + b.max[2]) / 2)), half: Math.max(b.max[0] - b.min[0], b.max[2] - b.min[2]) / 2 }))
    .sort((a, b) => b.half - a.half)
    .slice(0, PROPS);
}

/** how thick the walls and the vault are (build.ts gives the walk their bodies): a sheet of a wall is as long as the wall with its corners */
export const SHELL = 1;
/** the names of the faces of the shell as they are drawn */
const SHELL_NAMES = { n: "hall-wall-north", s: "hall-wall-south", w: "hall-wall-west", e: "hall-wall-east", v: "hall-vault" } as const;
/**
 * the root one goes up by glows from inside: its bark is amber, and its furrows are the darker amber (`dark` of the body's light) from the height `low` of the sheet of bark
 * down, its ridges a little lighter (by `light`) from the height `ridge` up
 */
const ROOT_GLOW = { low: [0.08, 0.5], dark: 0.62, ridge: [0.5, 0.72], light: 0.5 } as const;
/** the cushion of moss under the stair: how much of its height its wide low part is, and how far aside (west and south) its heap lies on it */
const CUSHION_LOW = 0.55;
/** the moss gives back this share of the light: it lies in the dark of a wall's foot and is no lamp */
const MOSS_TONE = 0.55;
const HEAP_ASIDE = 0.2;
/** the crack of a vein of crystal: half its width for a link as wide as 1 (in blocks), how far it wanders aside of its link, and how bright it is */
const CRACK = { half: 0.16, least: 0.028, wander: 0.045, bright: 0.85, sheet: 0.25, off: 0.05 } as const;
const glsl = (n: number): string => n.toFixed(3);

type Three = typeof THREE;
/** (`own`: three numbers of its own in place of a colour: the crack of a vein has them) */
type Quad = { at: readonly (readonly [number, number, number])[]; uv?: readonly (readonly [number, number])[]; kind?: number; tint?: number; warm?: number; own?: readonly [number, number, number] };
const CRACK_KIND = 4;

/** flat four-cornered pieces as one shape: each has its corners (counter-clockwise as it is seen), and may have its own place on a picture, a kind, a colour and whether it is the beam's */
function quads(three: Three, list: readonly Quad[]): THREE.BufferGeometry {
  const [position, uv, kind, tint, index]: number[][] = [[], [], [], [], []];
  const plain: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (const q of list) {
    const first = position.length / 3;
    q.at.forEach((p, n) => {
      position.push(...p);
      uv.push(...(q.uv ?? plain)[n]);
      kind.push(q.kind ?? 0, q.warm ?? 0);
      if (q.own) tint.push(...q.own);
      else {
        const c = raw(q.tint ?? 0);
        tint.push(c.r, c.g, c.b);
      }
    });
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geometry = new three.BufferGeometry();
  geometry.setAttribute("position", new three.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("kind", new three.Float32BufferAttribute(kind, 2));
  geometry.setAttribute("tint", new three.Float32BufferAttribute(tint, 3));
  geometry.setIndex(index);
  return geometry;
}

/**
 * the boxes of the roots as one shape (as the blocks of the old stump are, outer/site/stumpView.ts, `barkGeometry`): the sheet of bark lies on every face by the place of the face in
 * the hall, its furrows along the root, so a block of the hall is a tile of the sheet
 */
export function rootGeometry(three: Three, blocks: readonly RootBlock[]): THREE.BufferGeometry {
  const [position, normal, uv, index]: number[][] = [[], [], [], []];
  for (const b of blocks) {
    for (const axis of [0, 1, 2] as const) {
      for (const side of [1, -1] as const) {
        if (b.only && !b.only.some(([a, s]) => a === axis && s === side)) continue;
        const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
        // the furrows of the sheet run along its first way: the grain of the root is that way on a face that holds it
        const [along, across] = v === b.grain ? [v, u] : [u, v];
        const first = position.length / 3;
        const corners = side > 0 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [0, 1], [1, 1], [1, 0]];
        for (const [cu, cv] of corners) {
          const p = [0, 0, 0];
          p[axis] = side > 0 ? b.max[axis] : b.min[axis];
          p[u] = cu ? b.max[u] : b.min[u];
          p[v] = cv ? b.max[v] : b.min[v];
          position.push(p[0], p[1], p[2]);
          normal.push(axis === 0 ? side : 0, axis === 1 ? side : 0, axis === 2 ? side : 0);
          // (each side has the sheet from another place of it, so no two sides of a root are one painting)
          uv.push(p[along] / BARK_BLOCKS, (p[across] + axis * 1.3 + side * 0.4) / BARK_BLOCKS);
        }
        index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      }
    }
  }
  const geometry = new three.BufferGeometry();
  geometry.setAttribute("position", new three.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new three.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** how far a deck keeps off a wall it lies at (its boards are no faces in the plane of the wall), and how far over the near bank a top is a deck's */
const DECK_OFF = 0.012;
const DECKED = BANK.top + 0.1;

/** the sides of the root the platform and the stair are (ground.ts: the faces of bark): under a deck a side ends where the boards begin */
function groundFlutes(): FluteFace[] {
  return GROUND_FACES.flatMap((f): FluteFace[] => {
    if (f.stuff !== "bark") return [];
    const axis = f.n[0] !== 0 ? 0 : 2;
    const across = axis === 0 ? 2 : 0;
    const [as, ys] = [f.at.map((p) => p[across]), f.at.map((p) => p[1])];
    const high = Math.max(...ys);
    return [{ axis, side: f.n[axis] > 0 ? 1 : -1, at: f.at[0][axis], a0: Math.min(...as), a1: Math.max(...as), y0: Math.min(...ys), y1: high > DECKED ? high - DECK.thick : high }];
  });
}
/** the decks of the hall's ground: the platform (a board along its two open edges) and every tread of the stair (its boards across the way up) */
function hallDecks(): Deck[] {
  return LEVELS.flatMap((l, n): Deck[] => {
    const [x0, z1] = [l.x0 === EDGE.west ? l.x0 + DECK_OFF : l.x0, l.z1 === EDGE.south ? l.z1 - DECK_OFF : l.z1];
    if (l.name === "platform") return [{ x0, x1: l.x1, z0: l.z0, z1, top: l.top, along: 0, seed: DECK_SEED + n, rims: [[2, -1], [0, 1]] }];
    if (l.name.startsWith("stair.")) return [{ x0, x1: l.x1, z0: l.z0, z1, top: l.top, along: 2, seed: DECK_SEED + n }];
    return [];
  });
}
const DECK_SEED = 5200;

/** the ribs of the vault and the roots of the walls as one shape (tubes.ts counts it): the bark lies along each root, and each corner has its tone */
function skinGeometry(three: Three, skin: Skin): THREE.BufferGeometry {
  const geometry = new three.BufferGeometry();
  geometry.setAttribute("position", new three.Float32BufferAttribute(skin.position, 3));
  geometry.setAttribute("normal", new three.Float32BufferAttribute(skin.normal, 3));
  geometry.setAttribute("uv", new three.Float32BufferAttribute(skin.uv, 2));
  geometry.setAttribute("color", new three.Float32BufferAttribute(skin.colour, 3));
  geometry.setIndex(skin.index);
  return geometry;
}

const WORLD = /* glsl */ `
varying vec3 vAt;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 at = modelMatrix * vec4(position, 1.0);
  vAt = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

/** the swell of the water: its sheet is a net of cells a block wide, and its corners rise and sink by `SWELL.high` at the most; none at a bank (the last block to it) and none over the shoal, whose lowest step out of the water is 0.06 over the water */
const WATER_VERTEX = /* glsl */ `
uniform float uTime;
uniform float uLive;
uniform vec2 uAcross;
uniform vec4 uShoal;
varying vec3 vAt;
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  float open = smoothstep(0.0, 1.0, at.z - uAcross.x) * smoothstep(0.0, 1.0, uAcross.y - at.z);
  open *= 1.0 - smoothstep(uShoal.x - 2.0, uShoal.x - 1.0, at.x) * smoothstep(uShoal.y - 2.0, uShoal.y - 1.0, at.z);
  float swell = 0.6 * sin(at.x * 0.55 + at.z * 0.3 - uTime * 0.9) + 0.4 * sin(at.x * 0.23 + at.z * 0.7 + uTime * 0.6);
  at.y += swell * ${SWELL.high.toFixed(3)} * open * uLive;
  vAt = at.xyz;
  gl_Position = projectionMatrix * viewMatrix * at;
}`;

/**
 * the water: lighter in the middle and darker at the banks, the threads of the current over it, lighter over the shoal. it ripples (two layers of small waves that go east at an
 * angle to one another: they shade it, bend its glow and its threads, and break the glint of the beam and of the mushroom lantern); it parts round what stands in it (arcs before a
 * root, a wake behind it); a thin foam lies at the banks and breathes; near a bank and over the shoal it is clearer and its bed with pebbles is seen; one who wades in it sends rings
 * and leaves a wake. all of it is drawn in pixels of the world, 16 to a block, as the painted sheets are
 */
const WATER = /* glsl */ `
#define PROPS ${PROPS}
#define RINGS ${RINGS.count}
uniform float uTime;
uniform vec3 uEdge;
uniform vec3 uBank;
uniform vec3 uMiddle;
uniform vec3 uBright;
uniform vec3 uThread;
uniform vec3 uFoam;
uniform vec3 uBed;
uniform vec3 uPebble;
uniform vec2 uAcross;
uniform vec4 uShoal;
uniform vec4 uWave;
uniform vec2 uSteps;
uniform sampler2D uRipple;
uniform vec4 uProps[PROPS];
uniform vec4 uRings[RINGS];
uniform vec4 uHero;
uniform vec2 uWade;
uniform vec3 uBeam;
uniform float uBeamStrength;
uniform vec3 uBeamAt;
uniform vec3 uAmber;
uniform vec3 uAmberAt;
uniform vec3 uAir;
varying vec3 vAt;
const float PIXEL = ${PIXEL.toFixed(1)};
const float TURN = 6.2832;
void main() {
  // the pixel of the world this is: everything below is counted for it, so the water is of the same grain as the sheets
  vec2 p = (floor(vAt.xz * PIXEL) + 0.5) / PIXEL;
  // the ripple: two layers of one sheet of small waves, each going east its own way and at its own speed; the sheet holds the slope of a wave (and its height)
  vec2 q = vec2(${RIPPLE.cos.toFixed(4)} * p.x + ${RIPPLE.sin.toFixed(4)} * p.y, ${RIPPLE.cos.toFixed(4)} * p.y - ${RIPPLE.sin.toFixed(4)} * p.x);
  vec4 fine = texture2D(uRipple, (p - vec2(uTime * ${RIPPLE.speed[0].toFixed(2)}, 0.0)) / ${(RIPPLE.cell[0] * RIPPLE.cells).toFixed(2)});
  vec4 broad = texture2D(uRipple, (q - vec2(uTime * ${RIPPLE.speed[1].toFixed(2)}, 0.0)) / ${(RIPPLE.cell[1] * RIPPLE.cells).toFixed(2)});
  vec2 lean = broad.xy - 0.5;
  vec2 slope = (fine.xy - 0.5) * 1.1 + vec2(${RIPPLE.cos.toFixed(4)} * lean.x - ${RIPPLE.sin.toFixed(4)} * lean.y, ${RIPPLE.sin.toFixed(4)} * lean.x + ${RIPPLE.cos.toFixed(4)} * lean.y) * 1.5;
  // (the ripple bends what is seen in the water: its glow and its threads are taken a little aside)
  vec2 w = p + slope * ${RIPPLE.bend.toFixed(2)};
  float across = clamp((w.y - uAcross.x) / (uAcross.y - uAcross.x), 0.0, 1.0);
  float middle = 1.0 - abs(across * 2.0 - 1.0);
  float glow = smoothstep(0.0, 0.85, middle);
  // an even deep glow: the bank's colour to the middle's, a little of the brightest along the middle, a dark rim half a block wide at each bank
  vec3 colour = mix(uBank, uMiddle, glow);
  colour = mix(colour, uBright, pow(glow, 5.0) * 0.2);
  colour = mix(uEdge, colour, smoothstep(0.0, 0.09, middle));
  float shoal = smoothstep(uShoal.x - 0.6, uShoal.x + 0.6, p.x) * smoothstep(uShoal.y - 0.6, uShoal.y + 0.6, p.y);
  colour = mix(colour, uBright, shoal * 0.22);
  // a side of a small wave that looks up the river is lighter, the other darker
  colour *= 1.0 + (slope.x * 0.55 + slope.y * 0.85) * ${RIPPLE.shade.toFixed(2)};

  // how far the nearest bank is (the steps out of the water are a bank too); near it and over the shoal the water is clear, and its bed with pebbles is seen through it
  float shore = max(min(min(p.y - uAcross.x, uAcross.y - p.y), max(uSteps.x - p.x, uSteps.y - p.y)), 0.0);
  float clear = clamp(max(1.0 - shore / ${DEPTH.shore.toFixed(1)}, shoal), 0.0, 1.0);
  vec3 eye = cameraPosition - vAt;
  vec2 slip = -eye.xz / max(eye.y, 0.5) * mix(${DEPTH.bed.toFixed(2)}, ${DEPTH.shoal.toFixed(2)}, shoal);
  slip *= min(1.0, 1.2 / max(length(slip), 0.001));
  vec2 under = floor((vAt.xz + slip + slope * 0.08) * PIXEL) / PIXEL;
  vec2 stone = floor(under * 2.0);
  float chance = fract(sin(dot(stone, vec2(127.1, 311.7))) * 43758.5453);
  vec2 off = under * 2.0 - stone - 0.5 - (vec2(chance, fract(chance * 57.3)) - 0.5) * 0.45;
  float girth = 0.16 + 0.22 * fract(chance * 13.7);
  float pebble = step(length(off * vec2(1.0, 1.35)), girth) * step(0.3, chance);
  vec3 bed = mix(uBed, uPebble * (0.62 + 0.38 * step(off.x + off.y, -girth * 0.25)), pebble);
  colour = mix(colour, bed, clear * clear * ${DEPTH.seen.toFixed(2)});

  // eight thin threads of the current: each winds slowly about its own line across the river, and light runs along it to the east
  float wide = uAcross.y - uAcross.x;
  float threads = 0.0;
  for (int i = 0; i < 8; i++) {
    float k = float(i);
    float home = uAcross.x + wide * (k + 0.5 + 0.35 * sin(k * 2.1)) / 8.0;
    // it winds: a long slow wave and a shorter one along it, each thread its own
    float line = home + sin(w.x * (0.36 + 0.05 * k) + uTime * 0.21 + k * 1.7) * 0.75 + sin(w.x * 0.93 - uTime * 0.17 + k * 3.3) * 0.28;
    // the threads part round what stands in the water: the root of the platform at the near bank's west end pushes them toward the middle, the shoal at its east end too
    float near = smoothstep(wide * 0.45, wide, line - uAcross.x);
    line -= near * (exp(-pow((w.x - uShoal.z) / 3.5, 2.0)) * 1.6 + smoothstep(uShoal.x - 5.0, uShoal.x + 1.0, w.x) * 2.6);
    line = clamp(line, uAcross.x + 0.7, uAcross.y - 0.7);
    float thin = 1.0 - smoothstep(0.02, 0.07 + 0.03 * sin(k * 5.1), abs(w.y - line));
    // it is lit in lengths that go east, some long and some short, some bright and some faint
    float runs = smoothstep(0.25 + 0.2 * sin(k * 3.1), 0.9, 0.5 + 0.5 * sin((w.x - uTime * ${CURRENT.toFixed(2)}) * (0.4 + 0.11 * k) + k * 2.4));
    threads += thin * runs * (0.55 + 0.45 * sin(k * 4.3 + 1.0));
  }
  colour += uThread * threads * 0.42 * (0.35 + 0.65 * glow);
  // rare sparkles toward the banks
  float spark = pow(max(0.0, sin(p.x * 5.3 + uTime * 0.9) * sin(p.y * 7.1 - uTime * 0.6) * sin((p.x + p.y) * 2.9 + uTime * 0.5)), 14.0);
  colour += uBright * spark * (1.0 - glow) * 0.8;

  // the glint of the beam and of the mushroom lantern, broken by the ripple into a path of sparks (in two steps of brightness, no soft blot)
  vec3 up = normalize(vec3(-slope.x * ${RIPPLE.steep.toFixed(2)}, 1.0, -slope.y * ${RIPPLE.steep.toFixed(2)}));
  vec3 toEye = normalize(eye);
  vec3 here = vec3(p.x, vAt.y, p.y);
  float warm = pow(max(dot(up, normalize(normalize(uBeamAt - here) + toEye)), 0.0), ${GLINT.sharp.toFixed(1)});
  vec3 toAmber = uAmberAt - here;
  float amber = pow(max(dot(up, normalize(normalize(toAmber) + toEye)), 0.0), ${GLINT.sharp.toFixed(1)}) / (1.0 + dot(toAmber, toAmber) * ${GLINT.fade.toFixed(3)});
  colour += uBeam * (0.5 * step(0.3, warm) + 0.5 * step(0.65, warm)) * uBeamStrength * ${GLINT.beam.toFixed(2)} + uAmber * (0.5 * step(0.3, amber) + 0.5 * step(0.65, amber)) * ${GLINT.amber.toFixed(2)};

  // the foam of a bank: a thin rim that breathes, wider and narrower, each length of the bank at its own time, its edge ragged; and a broken line of it a little off the rim
  float rag = texture2D(uRipple, p / 3.1 + vec2(uTime * 0.02, 0.0)).z;
  float breath = 0.5 + 0.5 * sin(uTime * TURN / ${FOAM.breath.toFixed(1)} + p.x * 0.8);
  float rim = mix(${FOAM.thin.toFixed(2)}, ${FOAM.wide.toFixed(2)}, breath) * (0.55 + 0.9 * rag);
  float foam = step(shore, rim) + 0.6 * step(abs(shore - rim - 0.2), 0.035) * step(0.56, rag);
  // what goes by on the water, drawn out along the current: the wakes are made of it
  float streak = texture2D(uRipple, vec2(p.x - uTime * ${CURRENT.toFixed(2)}, p.y * 3.0) / 4.0).z;
  // the water parts round what stands in it: arcs go out from it, drawn out to the east as the current takes them, a rim of foam breathes at it, and a wake 3 blocks long lies behind it
  for (int i = 0; i < PROPS; i++) {
    vec4 prop = uProps[i];
    if (prop.w > 0.0) {
      vec2 d = p - prop.xy;
      float away = length(vec2(d.x > 0.0 ? d.x * ${FLOW.drawn.toFixed(2)} : d.x, d.y)) - prop.z;
      float beyond = max(away, 0.0);
      float arcs = step(0.6, sin(beyond * 9.0 - uTime * 2.2 + float(i))) * step(0.001, away) * pow(max(1.0 - beyond / ${FLOW.arcs.toFixed(1)}, 0.0), 2.0);
      float at = mix(${FOAM.thin.toFixed(2)}, ${FOAM.wide.toFixed(2)}, 0.5 + 0.5 * sin(uTime * TURN / ${FOAM.breath.toFixed(1)} + float(i) * 1.9)) * (0.6 + 0.8 * rag);
      float behind = d.x - prop.z * 0.5;
      float left = 1.0 - behind / ${FLOW.wake.toFixed(1)};
      float sway = sin(behind * 2.2 - uTime * 1.8 + float(i) * 2.3) * 0.14 * (1.0 - left);
      float wake = step(0.0, behind) * step(0.0, left) * step(abs(d.y - sway), prop.z * (0.35 + 0.65 * left) + 0.06) * step(0.5 + 0.3 * (1.0 - left), streak) * left;
      foam += step(away, at) + arcs * 0.7 + wake * 0.8;
    }
  }
  // one who wades: rings go out from where it stepped and fade, a rim of foam is at its legs, and behind it a wake opens as a wedge
  for (int i = 0; i < RINGS; i++) {
    vec4 ring = uRings[i];
    if (ring.z >= 0.0) {
      float grown = ring.z / ${RINGS.life.toFixed(1)};
      foam += step(abs(length(p - ring.xy) - ${RINGS.reach.toFixed(1)} * grown), ${RINGS.thick.toFixed(3)}) * floor((1.0 - grown) * 4.0 + 0.999) / 4.0;
    }
  }
  vec2 fromHero = p - uHero.xy;
  float back = -dot(fromHero, uHero.zw);
  float aside = abs(fromHero.x * uHero.w - fromHero.y * uHero.z);
  float open = 0.14 + back * 0.3;
  float fades = clamp(1.0 - back / ${TRAIL.long.toFixed(1)}, 0.0, 1.0);
  float trail = (step(abs(aside - open), ${RINGS.thick.toFixed(3)}) + 0.7 * step(aside, open * 0.75) * step(0.55, streak)) * step(0.3, back) * fades * uWade.x;
  foam += trail + step(abs(length(fromHero) - 0.4), ${RINGS.thick.toFixed(3)}) * uWade.y * (0.45 + 0.4 * uWade.x);
  float white = clamp(foam, 0.0, 1.0);
  colour = mix(colour, uFoam, white * ${FOAM.strong.toFixed(2)});

  // the bridge is built: a wave of light runs along the river from the bridge to both walls, a bright front with a fading wake, and the water stays a little lighter
  float gone = abs(p.x - uWave.z);
  float front = exp(-pow((gone - uWave.x) / 1.3, 2.0)) + 0.35 * smoothstep(uWave.x - 7.0, uWave.x, gone) * step(gone, uWave.x);
  colour += (uBright * 0.75 + uThread * 0.35) * front * uWave.y * (0.45 + 0.55 * glow);
  colour *= 1.0 + uWave.w;
  // (the water is the third light of the hall, after the boards in the beam and the lantern: it is shown a little under its own colour, through the air and by the curve of the hall)
  gl_FragColor = vec4(colour * ${WATER_LEVEL.toFixed(2)}, max(mix(${DEPTH.deep.toFixed(2)}, ${DEPTH.clear.toFixed(2)}, clear * clear), white * 0.95));
  ${shown("vAt", "uAir", AIR.water)}
}`;

/** what the water throws on what is round it: an even glow that is gone a few blocks from the water, and the net of glints, two layers of one picture that drift west */
const GLINTS = /* glsl */ `
uniform sampler2D uNet;
uniform float uTime;
uniform vec3 uGlow;
uniform vec3 uNetColour;
uniform vec4 uWater;
uniform vec2 uPlatform;
varying vec3 vAt;
varying vec2 vUv;
void main() {
  // (on the vault there is no net within 3 blocks of the platform: it is right over the eye of one who has just come in)
  float aside = max(max(uWater.x - vAt.z, vAt.z - uWater.y), 0.0);
  float away = length(vec2(aside, max(vAt.y - uWater.z, 0.0)));
  // on the vault the net lies over the river only; on a wall, a bank's side, it is gone ${GLINT_REACH} blocks from the water, and past that the wall is in the half dark
  float vault = step(uWater.w, vAt.y);
  float reach = mix(1.0 - smoothstep(0.5, ${GLINT_REACH.toFixed(1)}, away), (1.0 - smoothstep(0.0, 3.0, aside)) * 0.42 * smoothstep(3.0, 9.0, length(max(vec2(vAt.x - uPlatform.x, uPlatform.y - vAt.z), 0.0))), vault);
  float a = texture2D(uNet, vec2(vUv.x + uTime * ${GLINT_DRIFT[0].toFixed(2)}, vUv.y + uTime * 0.02) / 8.0).r;
  float b = texture2D(uNet, vec2(vUv.x + uTime * ${GLINT_DRIFT[1].toFixed(2)}, vUv.y - uTime * 0.03) / 11.3 + 0.31).r;
  float net = min(a, b) * 0.55 + a * b * 0.25;
  vec3 colour = uGlow * 0.7 * exp(-away / 2.6) * (1.0 - vault) + uNetColour * net * reach;
  gl_FragColor = vec4(colour, 1.0);
}`;

const GLOW_VERTEX = /* glsl */ `
attribute vec2 kind;
attribute vec3 tint;
varying vec2 vUv;
varying vec2 vKind;
varying vec3 vTint;
void main() {
  vUv = uv;
  vKind = kind;
  vTint = tint;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/**
 * the sheets of light: a curtain of the beam (0), its patch on the ground (1), the sky in the slit (2), the light of a vein of crystal (3), and the vein itself (4): a thin crack
 * of light with a soft edge that wanders a little aside of its link (its `tint` is no colour: how long the link is, half the width of the crack, the time of its breath)
 */
const GLOW = /* glsl */ `
uniform float uTime;
uniform vec3 uBeam;
uniform float uBeamStrength;
uniform vec3 uCrack;
varying vec2 vUv;
varying vec2 vKind;
varying vec3 vTint;
float soft(float t, float edge) { return smoothstep(0.0, edge, t) * smoothstep(1.0, 1.0 - edge, t); }
void main() {
  float a = 1.0;
  vec3 colour = mix(vTint, uBeam, vKind.y) * mix(1.0, uBeamStrength, vKind.y);
  if (vKind.x < 0.5) a = (0.16 + 0.84 * pow(vUv.y, 1.4)) * soft(vUv.x, 0.3) * (0.7 + 0.3 * sin(vUv.x * 31.0 + sin(vUv.x * 9.0 + uTime * 0.25) * 2.0)) * 0.55;
  else if (vKind.x < 1.5) a = soft(vUv.x, 0.3) * soft(vUv.y, 0.34) * 0.85;
  else if (vKind.x < 2.5) a = 1.0;
  else if (vKind.x < 3.95) a = exp(-pow((vUv.y - 0.5) * 5.0, 2.0)) * soft(vUv.x, 0.2) * (0.7 + 0.3 * sin(uTime * ${(TURN / VEIN_BREATH).toFixed(4)} + (vKind.x - 3.0) * 6.98)) * 0.25;
  else {
    float along = vUv.x * vTint.x;
    // (it wanders in the middle of a link and not at its ends, so two links meet)
    float aside = (vUv.y - 0.5) * ${(CRACK.sheet * 2).toFixed(3)} + (sin(along * 7.0 + vTint.z * 9.0) + 0.5 * sin(along * 17.0 + vTint.z * 5.0)) * ${CRACK.wander.toFixed(3)} * sin(vUv.x * 3.1416);
    a = (exp(-pow(aside / vTint.y, 2.0)) + 0.3 * exp(-pow(aside / (vTint.y * 3.5), 2.0))) * (0.75 + 0.25 * sin(uTime * ${(TURN / VEIN_BREATH).toFixed(4)} + vTint.z * 6.98)) * ${CRACK.bright.toFixed(2)};
    colour = uCrack;
  }
  gl_FragColor = vec4(colour * a, 1.0);
}`;

/** the sheets the water's light lies on: the vault, the four walls, the sides of the two banks and of the platform over the water. the net goes over them as over one sheet unfolded */
function glintQuads(): Quad[] {
  const [w, e, n, s, top] = [EDGE.west, EDGE.east, EDGE.north, EDGE.south, HALL.vault];
  const low = RIVER.top;
  const [z0, z1] = [RIVER_ZONE.z0, RIVER_ZONE.z1];
  const up = (y: number): number => top - y;
  return [
    // the vault, seen from below
    { at: [[w, top - OFF, n], [e, top - OFF, n], [e, top - OFF, s], [w, top - OFF, s]], uv: [[w, n], [e, n], [e, s], [w, s]] },
    // the north and the south walls
    { at: [[e, BANK.top, s - OFF], [w, BANK.top, s - OFF], [w, top, s - OFF], [e, top, s - OFF]], uv: [[e, s + up(BANK.top)], [w, s + up(BANK.top)], [w, s], [e, s]] },
    // the west and the east walls
    { at: [[w + OFF, low, s], [w + OFF, low, n], [w + OFF, top, n], [w + OFF, top, s]], uv: [[w - up(low), s], [w - up(low), n], [w, n], [w, s]] },
    { at: [[e - OFF, low, n], [e - OFF, low, s], [e - OFF, top, s], [e - OFF, top, n]], uv: [[e + up(low), n], [e + up(low), s], [e, s], [e, n]] },
    // the sides of the banks over the water, and the side of the platform
    { at: [[e, low, z1 - OFF], [w, low, z1 - OFF], [w, BANK.top, z1 - OFF], [e, BANK.top, z1 - OFF]], uv: [[e, z1 + 3], [w, z1 + 3], [w, z1], [e, z1]] },
    { at: [[w, low, z0 + OFF], [e, low, z0 + OFF], [e, 0, z0 + OFF], [w, 0, z0 + OFF]], uv: [[w, z0 - 2], [e, z0 - 2], [e, z0], [w, z0]] },
    {
      at: [[w + PLATFORM.wide, low, s - PLATFORM.deep - OFF], [w, low, s - PLATFORM.deep - OFF], [w, PLATFORM_TOP, s - PLATFORM.deep - OFF], [w + PLATFORM.wide, PLATFORM_TOP, s - PLATFORM.deep - OFF]],
      uv: [[w + PLATFORM.wide, 20], [w, 20], [w, 31], [w + PLATFORM.wide, 31]],
    },
  ];
}

/** the sheets of light of the beam and of the veins */
function glowQuads(): Quad[] {
  const out: Quad[] = [];
  const [top, ground] = [HALL.vault - 0.05, BANK.top + 0.03];
  const [sx, sz] = [(SLIT.x0 + SLIT.x1) / 2, (SLIT.z0 + SLIT.z1) / 2];
  const [bx, bz] = [(BEAM_SPOT.x0 + BEAM_SPOT.x1) / 2, (BEAM_SPOT.z0 + BEAM_SPOT.z1) / 2];
  // four curtains from the slit down to the patch: two along the bank, two across it
  for (const k of [-0.3, 0.3]) {
    const [zt, zb] = [sz + k, bz + k * 3.2];
    out.push({ at: [[BEAM_SPOT.x0, ground, zb], [BEAM_SPOT.x1, ground, zb], [SLIT.x1, top, zt], [SLIT.x0, top, zt]], warm: 1 });
  }
  for (const k of [-0.5, 0.5]) {
    const [xt, xb] = [sx + k * 2, bx + k * 3.4];
    out.push({ at: [[xb, ground, BEAM_SPOT.z0], [xb, ground, BEAM_SPOT.z1], [xt, top, SLIT.z1], [xt, top, SLIT.z0]], warm: 1 });
  }
  out.push({ at: [[BEAM_SPOT.x0, ground, BEAM_SPOT.z1], [BEAM_SPOT.x1, ground, BEAM_SPOT.z1], [BEAM_SPOT.x1, ground, BEAM_SPOT.z0], [BEAM_SPOT.x0, ground, BEAM_SPOT.z0]], kind: 1, warm: 1 });
  out.push({ at: [[SLIT.x0, top, SLIT.z0], [SLIT.x1, top, SLIT.z0], [SLIT.x1, top, SLIT.z1], [SLIT.x0, top, SLIT.z1]], kind: 2, warm: 1 });
  // the light of a vein: a strip along each of its links, a little off its wall and a little longer than the link, so the light is whole at a bend. each vein breathes at its own time
  for (const v of VEINS) {
    for (const link of [...v.links, ...v.offshoots]) {
      const [da, dy] = [link.to[0] - link.from[0], link.to[1] - link.from[1]];
      const long = Math.hypot(da, dy);
      const [ua, uy] = [(da / long) * 0.3, (dy / long) * 0.3];
      const half = 0.3 + link.wide;
      const [na, ny] = [(-dy / long) * half, (da / long) * half];
      const flat: readonly (readonly [number, number])[] = [
        [link.from[0] - ua - na, link.from[1] - uy - ny],
        [link.to[0] + ua - na, link.to[1] + uy - ny],
        [link.to[0] + ua + na, link.to[1] + uy + ny],
        [link.from[0] - ua + na, link.from[1] - uy + ny],
      ];
      const breath = (v.phase % TURN) / TURN;
      out.push({ at: flat.map(([a, y]) => onWall(v.wall, a, y, 0.04)), kind: 3 + breath * 0.9, tint: P.CRYSTAL_GLOW });
      // the vein itself: a sheet along the link from end to end, the crack of light in its middle (`CRACK.sheet` to each side of the link is the room it wanders in)
      const [ca, cy] = [(-dy / long) * CRACK.sheet, (da / long) * CRACK.sheet];
      const crack: readonly (readonly [number, number])[] = [
        [link.from[0] - ca, link.from[1] - cy],
        [link.to[0] - ca, link.to[1] - cy],
        [link.to[0] + ca, link.to[1] + cy],
        [link.from[0] + ca, link.from[1] + cy],
      ];
      out.push({ at: crack.map(([a, y]) => onWall(v.wall, a, y, CRACK.off)), kind: CRACK_KIND, own: [long, Math.max(CRACK.least, link.wide * CRACK.half), breath] });
    }
  }
  return out;
}

/** a place on a wall of a vein as a point of the hall, `off` out of the wall */
const onWall = (wall: VeinWall, along: number, high: number, off: number): readonly [number, number, number] =>
  wall === "n" ? [along, high, EDGE.north + off] : wall === "w" ? [EDGE.west + off, high, along] : [EDGE.east - off, high, along];

export function hallLife(three: Three): Live {
  const group = new three.Group();
  group.name = "hall-life";
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T): T => {
    made.push(thing);
    return thing;
  };
  /** the stuff of a face of the hall with a soft sheet, lit by the river from below and by the slit from above (softStuff.ts) */
  const lights = softLights(three);
  const shiny = (kind: HallSoft, ask: SoftAsk = {}): THREE.MeshStandardMaterial => softStuff(three, keep, lights, kind, ask);
  const smooth = (bytes: Uint8Array, w: number, h: number): THREE.DataTexture => keep(pixelTexture(bytes, w, h, { smooth: true, mipmaps: false }));
  const time = { value: 0 };

  /* ---------- the shell: the four walls and the vault, each one face with its sheet laid whole over it (the walk has their bodies from build.ts) ---------- */
  /**
   * a face of the shell with the soft earth on it. the earth goes round the hall as one band: a wall has it by how far along the walls its corner is (from the north-west corner
   * east, then south, west and north again: the way round is a whole number of sheets, so no corner of the hall has a seam) and by its height; the vault by its place over the floor.
   * the earth of a wall is two sheets over one another (the sheet and its twin), and damp over the water; the veins of crystal are sheets of light before the walls (`glowQuads`)
   */
  // (a face is a relief, relief.ts: beds of earth in steps, niches and swells, each corner with its tone, dark in a pit and under a step)
  const walls = shiny("earth-wall", { twin: "earth-wall-twin", damp: true, vertexColors: true, cut: true });
  const vault = shiny("earth-vault", { vertexColors: true, cut: true });
  const earthen = (name: string, skin: { position: number[]; normal: number[]; lay: number[]; colour: number[]; index: number[] }, stuff: THREE.Material): THREE.Mesh => {
    const geometry = keep(new three.BufferGeometry());
    geometry.setAttribute("position", new three.Float32BufferAttribute(skin.position, 3));
    geometry.setAttribute("normal", new three.Float32BufferAttribute(skin.normal, 3));
    geometry.setAttribute("uv", new three.Float32BufferAttribute(skin.lay.map((blocks) => blocks / SOFT_UNIT), 2));
    geometry.setAttribute("color", new three.Float32BufferAttribute(skin.colour, 3));
    geometry.setIndex(skin.index);
    const mesh = new three.Mesh(geometry, stuff);
    mesh.name = name;
    return mesh;
  };
  const relief = reliefSkins();
  const shell = relief.map((skin) => {
    const mesh = earthen(SHELL_NAMES[skin.name], skin, skin.name === "v" ? vault : walls);
    // (the whole net is the first numbers of its `index`, the coarse one the last: a weak device draws that)
    mesh.geometry.setDrawRange(0, skin.index.length - skin.lite);
    return mesh;
  });
  // the earth come down on the floor at the foot of the walls: one shape of the walls' earth
  const scree = earthen("hall-scree", screeSkin(), walls);

  /* ---------- the stones of the walls and the vault: cut shapes sunk into the earth, all one shape (stones.ts) ---------- */
  const stony = stoneSkin();
  const stoneGeometry = keep(new three.BufferGeometry());
  stoneGeometry.setAttribute("position", new three.Float32BufferAttribute(stony.position, 3));
  stoneGeometry.setAttribute("normal", new three.Float32BufferAttribute(stony.normal, 3));
  stoneGeometry.setAttribute("color", new three.Float32BufferAttribute(stony.colour, 3));
  stoneGeometry.setIndex(stony.index);
  const stones = new three.Mesh(stoneGeometry, stoneStuff(three, keep, lights));
  stones.name = "hall-stones";

  /* ---------- the big roots, and the root one goes up by ---------- */
  // (the wood of the hall is a shape and one clean colour, with no sheet: softStuff.ts, `woodStuff`. the sides of the two great roots of the far corners and of the root the
  // platform and the stair are swell and fold, wood.ts; the tops of the platform and of the treads are decks of boards)
  // (the roots have bark: a painted sheet in the manner of the trunks of the world's trees, 16 points to a block and not smoothed, bark.ts; the tone of a corner darkens it in a fold)
  const barkSheet = barkPixels();
  // (the new look has a smooth bark of clean furrows, src/look/hallSheets.ts, laid over as many blocks as the painted one)
  const freshBark = (): THREE.DataTexture => {
    const s = softCounted("bark");
    const t = keep(pixelTexture(s.color, s.size, s.size, { smooth: true }));
    t.repeat.setScalar(barkSheet.side / 16 / 2);
    // (its furrows go along a root)
    t.rotation = Math.PI / 2;
    return t;
  };
  const fresh = lookMode() === "new";
  const rootWood = woodStuff(three, keep, lights, fresh ? P.WHITE_WOOD : P.WOOD.bark, false, fresh ? freshBark() : keep(pixelTexture(barkSheet.bytes, barkSheet.side, barkSheet.side)));
  // (the two great roots of the far corners are round: swells and folds, a flaring foot of toes, narrower to the vault; roots.ts has their shape and wood.ts their net. they are
  // one shape with the sides of the platform and the stair: one call to the screen)
  const roots = new three.Mesh(keep(skinGeometry(three, joinSkins(flutedSkin(groundFlutes()), trunkSkin(pillarTrunks())))), rootWood);
  roots.name = "hall-roots";
  const decks = new three.Mesh(keep(skinGeometry(three, deckSkin(hallDecks()))), woodStuff(three, keep, lights, P.WOOD.deck, true));
  decks.name = "hall-decks";
  // (the ribs of the vault and the roots of the walls: round and plump, a tone to a corner: lighter on the back of a root, darker on its sides and where it bends, green by the water)
  const ribs = new three.Mesh(keep(skinGeometry(three, ROOT_SKIN)), rootWood);
  ribs.name = "hall-ribs";
  // (the root one goes up by is the same bark with the light inside it: amber, and it breathes. the picture it takes is the relief of the bark, whose fourth byte is the height:
  // softHall.ts)
  const rootUp = keep(new three.MeshBasicMaterial({ map: softMaps(three, "bark", keep).normalMap }));
  // (its body is the amber of the old stump above and glows; a furrow is the same amber, darker, and a ridge a little lighter: no furrow is a line of light or a black line)
  rootUp.onBeforeCompile = (shader) => {
    shader.uniforms.uBody = { value: raw(W.BLOCK_AMBER) };
    shader.uniforms.uRidge = { value: raw(W.BLOCK_AMBER_LIGHT) };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uBody;\nuniform vec3 uRidge;")
      .replace(
        "#include <map_fragment>",
        `float hallHigh = texture2D(map, vMapUv).a;\n  vec3 hallAmber = mix(uBody, uRidge, smoothstep(${glsl(ROOT_GLOW.ridge[0])}, ${glsl(ROOT_GLOW.ridge[1])}, hallHigh) * ${glsl(ROOT_GLOW.light)});\n  diffuseColor.rgb = diffuse * hallAmber * mix(${glsl(ROOT_GLOW.dark)}, 1.0, smoothstep(${glsl(ROOT_GLOW.low[0])}, ${glsl(ROOT_GLOW.low[1])}, hallHigh));`,
      );
  };
  const up = new three.Mesh(keep(rootGeometry(three, [ROOT_UP_BLOCK])), rootUp);
  up.name = "hall-root-up";
  // the druses of the veins: little crystals with a body, that shine a little by themselves
  // (cut prisms out of one place of the wall, crystals.ts: of one clean colour, each face with its own tone, and they give light by themselves; their halo on the wall is the
  // light of the vein, glow.ts)
  const crystal = druseSkin();
  const druseGeometry = keep(new three.BufferGeometry());
  druseGeometry.setAttribute("position", new three.Float32BufferAttribute(crystal.position, 3));
  druseGeometry.setAttribute("color", new three.Float32BufferAttribute(crystal.colour, 3));
  druseGeometry.setIndex(crystal.index);
  const druses = new three.Mesh(druseGeometry, keep(new three.MeshBasicMaterial({ color: raw(P.DRUSE.lit), vertexColors: true })));
  druses.name = "hall-druses";

  /* ---------- the ground: one skin, each face of the stuff of its piece (ground.ts) ---------- */
  // the trodden earth of the two banks and of the top of the platform, wet at the water; the wet earth of the sides of the banks and of the steps out of the water; the treads of the
  // stair are the bark of the root the stair is. every one lies by the place of its face in the hall (a top by x and z, a side by its way along and its height), so one piece of the
  // floor goes into the next with no seam; the sides of bark have their places from ground.ts, as the roots have
  // (the banks are clean trodden earth, darker and smoother along their two paths; their pebbles are round shapes that lie on them, pebbles.ts)
  const banks = shiny("bank", { twin: "bank-twin", wet: "mud-wet", path: true });
  const pebbly = pebbleSkin();
  const pebbleGeometry = keep(new three.BufferGeometry());
  pebbleGeometry.setAttribute("position", new three.Float32BufferAttribute(pebbly.position, 3));
  pebbleGeometry.setAttribute("normal", new three.Float32BufferAttribute(pebbly.normal, 3));
  pebbleGeometry.setAttribute("color", new three.Float32BufferAttribute(pebbly.colour, 3));
  pebbleGeometry.setIndex(pebbly.index);
  const pebbles = new three.Mesh(pebbleGeometry, woodStuff(three, keep, lights, P.WOOD.pebble));
  pebbles.name = "hall-pebbles";
  const mud = shiny("mud-wet");
  // (the top of the platform and of a tread is a deck, and a side of bark a side of the root that swells: both are drawn above, as shapes, and are no faces of a sheet here)
  const stuffs: Partial<Record<Stuff, () => THREE.Material>> = {
    far: () => banks,
    near: () => banks,
    out: () => mud,
    bed: () => glowInto(keep(new three.MeshPhongMaterial({ color: raw(P.BED), shininess: 4, specular: raw(P.EARTH_SPECULAR) }))),
    "side.near": () => mud,
    "side.far": () => mud,
  };
  const laidAt = (p: readonly [number, number, number], n: readonly [number, number, number]): readonly [number, number] =>
    n[1] !== 0 ? [p[0] / SOFT_UNIT, p[2] / SOFT_UNIT] : n[0] !== 0 ? [p[2] / SOFT_UNIT, p[1] / SOFT_UNIT] : [p[0] / SOFT_UNIT, p[1] / SOFT_UNIT];
  const ground = (Object.keys(stuffs) as Stuff[]).map((stuff) => {
    const [position, normal, uv, index]: number[][] = [[], [], [], []];
    for (const f of GROUND_FACES) {
      if (f.stuff !== stuff) continue;
      const first = position.length / 3;
      f.at.forEach((p) => {
        position.push(...p);
        normal.push(...f.n);
        uv.push(...laidAt(p, f.n));
      });
      index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    const geometry = keep(new three.BufferGeometry());
    geometry.setAttribute("position", new three.Float32BufferAttribute(position, 3));
    geometry.setAttribute("normal", new three.Float32BufferAttribute(normal, 3));
    geometry.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    const mesh = new three.Mesh(geometry, stuffs[stuff]?.() ?? banks);
    mesh.name = `hall-ground-${stuff}`;
    return mesh;
  });

  /* ---------- the cushion of moss under the stair: it lies on the bank, and its heap lies on it (the heap is 2 blocks by 1). neither is a solid, and neither has an under side ---------- */
  const seen: RootBlock["only"] = [[0, 1], [0, -1], [2, 1], [2, -1], [1, 1]];
  const [cx, cz, cw, cd] = [(CUSHION.x0 + CUSHION.x1) / 2, (CUSHION.z0 + CUSHION.z1) / 2, CUSHION.x1 - CUSHION.x0, CUSHION.z1 - CUSHION.z0];
  const [low, heap] = [BANK.top + CUSHION.high * CUSHION_LOW, BANK.top + CUSHION.high];
  const mossStuff = shiny("moss", { tone: MOSS_TONE });
  const cushion = new three.Mesh(
    keep(
      rootGeometry(three, [
        { min: [CUSHION.x0, BANK.top, CUSHION.z0], max: [CUSHION.x1, low, CUSHION.z1], grain: 0, only: seen },
        { min: [cx - HEAP_ASIDE - (cw - 1) / 2, low, cz + HEAP_ASIDE - (cd - 1) / 2], max: [cx - HEAP_ASIDE + (cw - 1) / 2, heap, cz + HEAP_ASIDE + (cd - 1) / 2], grain: 0, only: seen },
      ]),
    ),
    mossStuff,
  );
  cushion.name = "hall-cushion";
  /* ---------- the moss at the foot of the walls of the far bank: low cushions with no body (moss.ts) ---------- */
  const mossy = mossSkin();
  const mossGeometry = keep(new three.BufferGeometry());
  mossGeometry.setAttribute("position", new three.Float32BufferAttribute(mossy.position, 3));
  mossGeometry.setAttribute("normal", new three.Float32BufferAttribute(mossy.normal, 3));
  mossGeometry.setAttribute("uv", new three.Float32BufferAttribute(mossy.uv, 2));
  mossGeometry.setIndex(mossy.index);
  const moss = new three.Mesh(mossGeometry, mossStuff);
  moss.name = "hall-moss";

  /* ---------- the water ---------- */
  const [wide, across] = [EDGE.east - EDGE.west, RIVER_ZONE.z1 - RIVER_ZONE.z0];
  const wave = { value: new three.Vector4(0, 0, BRIDGE_X, 0) };
  // (the beam's colour and strength are made below, with the beam; the water has the same two for its glint)
  const beam = { value: raw(P.BEAM.day) };
  const beamStrength = { value: 1 };
  const beamAt = new three.Vector3((BEAM_SPOT.x0 + BEAM_SPOT.x1) / 2, BANK.top + 5, (BEAM_SPOT.z0 + BEAM_SPOT.z1) / 2);
  const stands = waterProps();
  /** whether the water moves (0 with less motion: its swell is flat); the rings of one who wades (where, and how old: under 0 there is none); where the wader is and which way it goes; how strong its wake is, and whether it is in the water */
  const live = { value: 1 };
  const rings = Array.from({ length: RINGS.count }, () => new three.Vector4(0, 0, -1, 0));
  const wader = new three.Vector4(0, 0, 1, 0);
  const wade = new three.Vector2(0, 0);
  const waterMaterial = keep(
    new three.ShaderMaterial({
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER,
      transparent: true,
      uniforms: {
        uLive: live,
        uAir: { value: raw(P.AIR) },
        uFoam: { value: raw(P.WATER.foam) },
        uBed: { value: raw(P.WATER.bed) },
        uPebble: { value: raw(P.WATER.pebble) },
        // (the west and the north edge of the steps out of the water: they are a bank to the water)
        uSteps: { value: new three.Vector2(EDGE.east - OUT.wide, RIVER_ZONE.z1 - OUT.steps * OUT.tread) },
        uRipple: { value: smooth(ripplePixels(RIPPLE.size, RIPPLE.cells, RIPPLE.seed), RIPPLE.size, RIPPLE.size) },
        uProps: { value: Array.from({ length: PROPS }, (_, k) => (stands[k] ? new three.Vector4(stands[k].x, stands[k].z, stands[k].half, 1) : new three.Vector4(0, 0, 0, 0))) },
        uRings: { value: rings },
        uHero: { value: wader },
        uWade: { value: wade },
        uBeam: beam,
        uBeamStrength: beamStrength,
        uBeamAt: { value: beamAt },
        uAmber: { value: raw(P.MUSHROOM.light) },
        uAmberAt: { value: new three.Vector3(MUSHROOM.x, GLINT.lantern, MUSHROOM.z) },
        uTime: time,
        uEdge: { value: raw(P.WATER.edge) },
        uBank: { value: raw(P.WATER.bank) },
        uMiddle: { value: raw(P.WATER.middle) },
        uBright: { value: raw(P.WATER.bright) },
        uThread: { value: raw(P.WATER.thread) },
        uAcross: { value: new three.Vector2(RIVER_ZONE.z0, RIVER_ZONE.z1) },
        // (the shoal's west and north edges; the middle of the platform's root along the river)
        uShoal: { value: new three.Vector4(EDGE.east - SHOAL.long, RIVER_ZONE.z1 - SHOAL.across, EDGE.west + PLATFORM.wide / 2, 0) },
        // (how far the wave of the built bridge has run and how strong it is, where the bridge is along the river, how much lighter the water is for good)
        uWave: wave,
      },
    }),
  );
  // (a net of cells a block wide, so the swell has corners to lift)
  const water = new three.Mesh(keep(new three.PlaneGeometry(wide, across, wide, across)), waterMaterial);
  water.name = "hall-water";
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, RIVER.top, (RIVER_ZONE.z0 + RIVER_ZONE.z1) / 2);

  /* ---------- what the water throws on the walls and the vault; the beam and the veins ---------- */
  const added = { transparent: true, depthWrite: false, blending: three.AdditiveBlending } as const;
  const glints = new three.Mesh(
    keep(quads(three, glintQuads())),
    keep(
      new three.ShaderMaterial({
        ...added,
        side: three.DoubleSide,
        vertexShader: WORLD,
        fragmentShader: GLINTS,
        uniforms: {
          uNet: { value: smooth(netPixels(128, 15, 5), 128, 128) },
          uTime: time,
          uGlow: { value: raw(P.GLINT.glow) },
          uNetColour: { value: raw(P.GLINT.net) },
          uWater: { value: new three.Vector4(RIVER_ZONE.z0, RIVER_ZONE.z1, RIVER.top, HALL.vault - 0.5) },
          uPlatform: { value: new three.Vector2(EDGE.west + PLATFORM.wide, EDGE.south - PLATFORM.deep) },
        },
      }),
    ),
  );
  glints.name = "hall-glints";
  const glow = new three.Mesh(
    keep(quads(three, glowQuads())),
    keep(new three.ShaderMaterial({ ...added, side: three.DoubleSide, vertexShader: GLOW_VERTEX, fragmentShader: GLOW, uniforms: { uTime: time, uBeam: beam, uBeamStrength: beamStrength, uCrack: { value: raw(P.CRYSTAL.core) } } })),
  );
  glow.name = "hall-glow";
  glints.renderOrder = 1;
  glow.renderOrder = 2;

  /* ---------- the lamps ---------- */
  const hall = new three.HemisphereLight(raw(P.LIGHT.above), raw(P.LIGHT.below), LAMPS.hall);
  const even = new three.AmbientLight(raw(P.LIGHT.even), LAMPS.even);
  // (the lamp of the beam shines down from where the beam is, and it alone throws shadows: of the hero, the boards, the post, the stair, the roots. its map of shadows is made anew
  // only when something of that has moved)
  const beamLamp = new three.SpotLight(raw(P.LIGHT.beamDay), LAMPS.beam, LAMPS.beamReach, SHADE.cone, SHADE.edge, LAMPS.decay);
  beamLamp.position.copy(beamAt);
  beamLamp.target.position.set(beamAt.x, RIVER.bed, beamAt.z);
  beamLamp.shadow.mapSize.set(SHADE.map, SHADE.map);
  beamLamp.shadow.radius = SHADE.soft;
  beamLamp.shadow.bias = SHADE.bias;
  beamLamp.shadow.normalBias = SHADE.normal;
  beamLamp.shadow.camera.near = SHADE.near;
  beamLamp.shadow.autoUpdate = false;
  // (from the beginning, not from the first frame: the shaders made ready before it are made for a lamp with shadows or for one without)
  beamLamp.castShadow = hallQuality() === "full";
  // (the picture of the room the stuffs read the dark of the joints and the light of the veins from: shade.ts)
  keep(hallField(three));
  hallGlow.stale = true;
  const rootLamp = new three.PointLight(raw(W.BLOCK_AMBER_LIGHT), LAMPS.root, LAMPS.rootReach, LAMPS.decay);
  rootLamp.position.set(ROOT.x + 1.2, PLATFORM_TOP + 2, ROOT.z - 1.2);
  group.add(...shell, scree, stones, ...ground, pebbles, cushion, moss, roots, decks, ribs, up, druses, water, glints, glow, hall, even, beamLamp, beamLamp.target, rootLamp);
  // (the walls, the vault and the bed of the river only have shadows on them: nothing is behind them to have theirs)
  shadowed(group, [...shell.map((m) => m.name), "hall-scree", "hall-ground-bed", "hall-moss"]);
  /** where the hero was when the map of shadows was last made */
  const shadeAt = { x: 0, y: 0, z: 0, facing: 0 };

  const [day, night] = [raw(P.BEAM.day), raw(P.BEAM.night)];
  const [lampDay, lampNight] = [raw(P.LIGHT.beamDay), raw(P.LIGHT.beamNight)];
  const breathe = (level: number): void => {
    hallGlow.root.value = level;
    rootUp.color.setScalar(level);
    rootLamp.intensity = LAMPS.root * level;
  };
  breathe(BREATH.even);
  let lightWas = 1;
  /** where the wader was a frame ago (`wet`: it was in the water then), which ring is the next, how long ago the last ring went out */
  const waded: { wet: boolean; x: number; z: number; next: number; since: number } = { wet: false, x: 0, z: 0, next: 0, since: RINGS.every };
  /** one who wades sends rings and leaves a wake (bridgeStage.ts has where the hero is): only with its feet under the top of the water, and only while it goes */
  const wadeOn = (dt: number): void => {
    const hero = stage.hero;
    const wet = hero !== null && hero.y < RIVER.top && hero.z > RIVER_ZONE.z0 && hero.z < RIVER_ZONE.z1;
    for (const ring of rings) if (ring.z >= 0) ring.z = ring.z + dt > RINGS.life ? -1 : ring.z + dt;
    let goes = false;
    if (wet && hero) {
      const [dx, dz] = [hero.x - waded.x, hero.z - waded.z];
      const gone = Math.hypot(dx, dz);
      if (waded.wet && dt > 0 && gone > TRAIL.goes * dt) {
        goes = true;
        wader.z = dx / gone;
        wader.w = dz / gone;
      }
      wader.x = waded.x = hero.x;
      wader.y = waded.z = hero.z;
      waded.since += dt;
      if (goes && waded.since >= RINGS.every) {
        rings[waded.next].set(hero.x, hero.z, 0, 0);
        waded.next = (waded.next + 1) % RINGS.count;
        waded.since = 0;
      }
    }
    waded.wet = wet;
    wade.set(wade.x + ((goes ? 1 : 0) - wade.x) * Math.min(1, dt * TRAIL.ease), wet ? 1 : 0);
  };
  return {
    object: group,
    frame(tick) {
      // by night above the beam is silver and half as strong; the water and the root are as by day
      beam.value.copy(day).lerp(night, tick.night);
      beamStrength.value = 1 - 0.5 * tick.night;
      beamLamp.color.copy(lampDay).lerp(lampNight, tick.night);
      beamLamp.intensity = LAMPS.beam * beamStrength.value;
      lights.night(tick.night);
      // the map of shadows of the beam: there is one at the full level only (glow.ts), and it is made anew when the hero or a board has moved, not every frame
      const full = hallQuality() === "full";
      if (beamLamp.castShadow !== full) {
        beamLamp.castShadow = full;
        hallGlow.stale = true;
      }
      // (a weak device draws every second stone of the walls: stones.ts)
      stoneGeometry.setDrawRange(0, full ? Infinity : stony.lite);
      // (and the coarse net of the walls and the vault: relief.ts)
      shell.forEach((mesh, k) => {
        const [all, coarse] = [relief[k].index.length, relief[k].lite];
        mesh.geometry.setDrawRange(full ? 0 : all - coarse, full ? all - coarse : coarse);
      });
      const hero = stage.hero;
      if (hero && (hero.walks || hero.x !== shadeAt.x || hero.y !== shadeAt.y || hero.z !== shadeAt.z || hero.facing !== shadeAt.facing)) {
        Object.assign(shadeAt, { x: hero.x, y: hero.y, z: hero.z, facing: hero.facing });
        hallGlow.stale = true;
      }
      if (hallGlow.stale && full) {
        beamLamp.shadow.needsUpdate = true;
        hallGlow.stale = false;
      }
      // the bridge is built (bridgeStage.ts counts it): the hall is a quarter lighter for good, and while the wave runs it goes along the river from the bridge
      const lighter = 1 + BUILT_LIGHT * stage.bright;
      const changed = lighter !== lightWas || stage.wave >= 0;
      lightWas = lighter;
      hall.intensity = LAMPS.hall * lighter;
      even.intensity = LAMPS.even * lighter;
      const run = stage.wave * WAVE.speed;
      wave.value.set(run, stage.wave < 0 ? 0 : Math.max(0, 1 - run / WAVE.reach), BRIDGE_X, BUILT_LIGHT * stage.bright);
      if (tick.still) {
        breathe(BREATH.even);
        // the water stands: its swell is flat, and one who wades sends no rings and leaves no wake
        const moved = live.value !== 0;
        live.value = 0;
        for (const ring of rings) ring.z = -1;
        wade.set(0, 0);
        waded.wet = false;
        return changed || moved;
      }
      live.value = 1;
      wadeOn(tick.dt);
      // (the clock of the hall goes as the riddle's does: only the one who shoots it for a sheet slows it)
      time.value += tick.dt * stage.pace;
      hallGlow.time.value = time.value;
      breathe(BREATH.low + (1 - BREATH.low) * (0.5 + 0.5 * Math.sin((time.value * Math.PI * 2) / BREATH.long)));
      return true;
    },
    release() {
      made.forEach((m) => m.dispose());
      hall.dispose();
      even.dispose();
      beamLamp.dispose();
      rootLamp.dispose();
    },
  };
}
