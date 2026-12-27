import type * as THREE from "three";
import * as W from "@/world/palette";
import { pixelTexture } from "@/world/shared";
import { dataTexture, raw } from "../../kit/library";
import { paintTexture } from "../../kit/paint";
import type { Live, TextureSpec } from "../../types";
import { BANK, BEAM_SPOT, EDGE, HALL, PLATFORM, PLATFORM_TOP, RIVER, RIVER_ZONE, ROOT, SHOAL, SLIT } from "./data";
import * as P from "./palette";
import { LIMBS, type Limb } from "./ribs";
import { ROOT_BLOCKS, ROOT_UP_BLOCK, type RootBlock } from "./roots";
import { BARK, BARK_BLOCKS, ROOT_UP, netPixels } from "./sheets";
import { VEINS, type VeinWall } from "./veins";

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
/** the lamps: the one with no place, the even one, the one in the beam (by day; by night half), the one at the root */
const LAMPS = { hall: 2.4, even: 0.8, beam: 20, beamReach: 13, root: 20, rootReach: 11, decay: 1.4 } as const;
const OFF = 0.02;

type Three = typeof THREE;
type Quad = { at: readonly (readonly [number, number, number])[]; uv?: readonly (readonly [number, number])[]; kind?: number; tint?: number; warm?: number };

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
      const c = raw(q.tint ?? 0);
      tint.push(c.r, c.g, c.b);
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

/**
 * the ribs of the vault as one shape (ribs.ts gives their lengths): each length is a bar turned its own way, its under side, its two sides and its ends, a little longer than itself
 * so the root is whole where it bends. the bark lies along the root, a block of the hall a tile of the sheet
 */
function limbGeometry(three: Three, limbs: readonly Limb[], top: number): THREE.BufferGeometry {
  const [position, normal, uv, index]: number[][] = [[], [], [], []];
  type P3 = readonly [number, number, number];
  const quad = (c: readonly P3[], n: P3, at: readonly (readonly [number, number])[]): void => {
    // the corners are taken round the way that shows the face from the side its normal points to
    const [e, f] = [[0, 1, 2].map((k) => c[1][k] - c[0][k]), [0, 1, 2].map((k) => c[3][k] - c[0][k])];
    const facing = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
    const first = position.length / 3;
    for (const k of facing >= 0 ? [0, 1, 2, 3] : [0, 3, 2, 1]) {
      position.push(...c[k]);
      normal.push(...n);
      uv.push(at[k][0] / BARK_BLOCKS, at[k][1] / BARK_BLOCKS);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  };
  for (const l of limbs) {
    const long = Math.hypot(l.to[0] - l.from[0], l.to[1] - l.from[1]);
    const [dx, dz] = [(l.to[0] - l.from[0]) / long, (l.to[1] - l.from[1]) / long];
    const [over, half, low] = [l.wide * 0.4, l.wide / 2, top - l.hang];
    const [ax, az, bx, bz] = [l.from[0] - dx * over, l.from[1] - dz * over, l.to[0] + dx * over, l.to[1] + dz * over];
    const [sx, sz] = [-dz * half, dx * half];
    const [u0, u1] = [l.along - over, l.along + long + over];
    const corner = (x: number, z: number, side: number, y: number): P3 => [x + sx * side, y, z + sz * side];
    quad([corner(ax, az, -1, low), corner(ax, az, 1, low), corner(bx, bz, 1, low), corner(bx, bz, -1, low)], [0, -1, 0], [[u0, 0], [u0, l.wide], [u1, l.wide], [u1, 0]]);
    for (const side of [-1, 1]) {
      quad([corner(ax, az, side, low), corner(bx, bz, side, low), corner(bx, bz, side, top), corner(ax, az, side, top)], [(sx / half) * side, 0, (sz / half) * side], [[u0, 2 + side], [u1, 2 + side], [u1, 2 + side + l.hang], [u0, 2 + side + l.hang]]);
    }
    for (const [x, z, way] of [[ax, az, -1], [bx, bz, 1]] as const) {
      quad([corner(x, z, -1, low), corner(x, z, 1, low), corner(x, z, 1, top), corner(x, z, -1, top)], [dx * way, 0, dz * way], [[u0, 0], [u0, l.wide], [u0 + l.hang, l.wide], [u0 + l.hang, 0]]);
    }
  }
  const geometry = new three.BufferGeometry();
  geometry.setAttribute("position", new three.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new three.Float32BufferAttribute(normal, 3));
  geometry.setAttribute("uv", new three.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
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

/** the water: lighter in the middle and darker at the banks, the threads of the current over it, lighter over the shoal; its bed is not seen through it */
const WATER = /* glsl */ `
uniform float uTime;
uniform vec3 uEdge;
uniform vec3 uBank;
uniform vec3 uMiddle;
uniform vec3 uBright;
uniform vec3 uThread;
uniform vec2 uAcross;
uniform vec4 uShoal;
varying vec3 vAt;
void main() {
  float across = clamp((vAt.z - uAcross.x) / (uAcross.y - uAcross.x), 0.0, 1.0);
  float middle = 1.0 - abs(across * 2.0 - 1.0);
  float glow = smoothstep(0.0, 0.85, middle);
  // an even deep glow: the bank's colour to the middle's, a little of the brightest along the middle, a dark rim half a block wide at each bank
  vec3 colour = mix(uBank, uMiddle, glow);
  colour = mix(colour, uBright, pow(glow, 5.0) * 0.2);
  colour = mix(uEdge, colour, smoothstep(0.0, 0.09, middle));
  float shoal = smoothstep(uShoal.x - 0.6, uShoal.x + 0.6, vAt.x) * smoothstep(uShoal.y - 0.6, uShoal.y + 0.6, vAt.z);
  colour = mix(colour, uBright, shoal * 0.22);
  // eight thin threads of the current: each winds slowly about its own line across the river, and light runs along it to the east
  float wide = uAcross.y - uAcross.x;
  float threads = 0.0;
  for (int i = 0; i < 8; i++) {
    float k = float(i);
    float home = uAcross.x + wide * (k + 0.5 + 0.35 * sin(k * 2.1)) / 8.0;
    // it winds: a long slow wave and a shorter one along it, each thread its own
    float line = home + sin(vAt.x * (0.36 + 0.05 * k) + uTime * 0.21 + k * 1.7) * 0.75 + sin(vAt.x * 0.93 - uTime * 0.17 + k * 3.3) * 0.28;
    // the threads part round what stands in the water: the root of the platform at the near bank's west end pushes them toward the middle, the shoal at its east end too
    float near = smoothstep(wide * 0.45, wide, line - uAcross.x);
    line -= near * (exp(-pow((vAt.x - uShoal.z) / 3.5, 2.0)) * 1.6 + smoothstep(uShoal.x - 5.0, uShoal.x + 1.0, vAt.x) * 2.6);
    line = clamp(line, uAcross.x + 0.7, uAcross.y - 0.7);
    float thin = 1.0 - smoothstep(0.02, 0.07 + 0.03 * sin(k * 5.1), abs(vAt.z - line));
    // it is lit in lengths that go east, some long and some short, some bright and some faint
    float runs = smoothstep(0.25 + 0.2 * sin(k * 3.1), 0.9, 0.5 + 0.5 * sin((vAt.x - uTime * ${CURRENT.toFixed(2)}) * (0.4 + 0.11 * k) + k * 2.4));
    threads += thin * runs * (0.55 + 0.45 * sin(k * 4.3 + 1.0));
  }
  colour += uThread * threads * 0.42 * (0.35 + 0.65 * glow);
  // rare sparkles toward the banks
  float spark = pow(max(0.0, sin(vAt.x * 5.3 + uTime * 0.9) * sin(vAt.z * 7.1 - uTime * 0.6) * sin((vAt.x + vAt.z) * 2.9 + uTime * 0.5)), 14.0);
  colour += uBright * spark * (1.0 - glow) * 0.8;
  gl_FragColor = vec4(colour, 0.86);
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

/** the sheets of light: a curtain of the beam (0), its patch on the ground (1), the sky in the slit (2), the light of a vein of crystal (3) */
const GLOW = /* glsl */ `
uniform float uTime;
uniform vec3 uBeam;
uniform float uBeamStrength;
varying vec2 vUv;
varying vec2 vKind;
varying vec3 vTint;
float soft(float t, float edge) { return smoothstep(0.0, edge, t) * smoothstep(1.0, 1.0 - edge, t); }
void main() {
  float a = 1.0;
  if (vKind.x < 0.5) a = (0.16 + 0.84 * pow(vUv.y, 1.4)) * soft(vUv.x, 0.3) * (0.7 + 0.3 * sin(vUv.x * 31.0 + sin(vUv.x * 9.0 + uTime * 0.25) * 2.0)) * 0.55;
  else if (vKind.x < 1.5) a = soft(vUv.x, 0.3) * soft(vUv.y, 0.34) * 0.85;
  else if (vKind.x < 2.5) a = 1.0;
  else a = exp(-pow((vUv.y - 0.5) * 5.0, 2.0)) * soft(vUv.x, 0.2) * (0.7 + 0.3 * sin(uTime * ${(TURN / VEIN_BREATH).toFixed(4)} + (vKind.x - 3.0) * 6.98)) * 0.25;
  vec3 colour = mix(vTint, uBeam, vKind.y) * mix(1.0, uBeamStrength, vKind.y);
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
    // the sides of the banks over the water (they stand off their facings), and the side of the platform
    { at: [[e, low, z1 - 0.08], [w, low, z1 - 0.08], [w, BANK.top, z1 - 0.08], [e, BANK.top, z1 - 0.08]], uv: [[e, z1 + 3], [w, z1 + 3], [w, z1], [e, z1]] },
    { at: [[w, low, z0 + 0.08], [e, low, z0 + 0.08], [e, 0, z0 + 0.08], [w, 0, z0 + 0.08]], uv: [[w, z0 - 2], [e, z0 - 2], [e, z0], [w, z0]] },
    {
      at: [[w + PLATFORM.wide, low, s - PLATFORM.deep - 0.03], [w, low, s - PLATFORM.deep - 0.03], [w, PLATFORM_TOP, s - PLATFORM.deep - 0.03], [w + PLATFORM.wide, PLATFORM_TOP, s - PLATFORM.deep - 0.03]],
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
      out.push({ at: flat.map(([a, y]) => onWall(v.wall, a, y, 0.04)), kind: 3 + ((v.phase % TURN) / TURN) * 0.9, tint: P.CRYSTAL_GLOW });
    }
  }
  return out;
}

/** a place on a wall of a vein as a point of the hall, `off` out of the wall */
const onWall = (wall: VeinWall, along: number, high: number, off: number): readonly [number, number, number] =>
  wall === "n" ? [along, high, EDGE.north + off] : wall === "w" ? [EDGE.west + off, high, along] : [EDGE.east - off, high, along];

/** the druses of the veins: at each, three little crystals of three sizes that stand out of the wall, as boxes (width along the wall, height, how far out, and where beside the druse) */
const CRYSTALS: readonly (readonly [number, number, number, number, number])[] = [
  [0.3, 0.52, 0.34, 0, 0],
  [0.2, 0.34, 0.24, 0.27, -0.06],
  [0.16, 0.24, 0.2, -0.22, 0.1],
];
function druseBlocks(): RootBlock[] {
  return VEINS.flatMap((v) =>
    v.druses.flatMap(([along, high]) =>
      CRYSTALS.map(([wide, tall, out, aside, up]): RootBlock => {
        const a = onWall(v.wall, along + aside - wide / 2, high + up - tall / 2, 0);
        const b = onWall(v.wall, along + aside + wide / 2, high + up + tall / 2, out);
        return { min: [Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2])], max: [Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])], grain: 1 };
      }),
    ),
  );
}

export function hallLife(three: Three): Live {
  const group = new three.Group();
  group.name = "hall-life";
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T): T => {
    made.push(thing);
    return thing;
  };
  const sheet = (spec: TextureSpec): { map: THREE.DataTexture; normalMap: THREE.DataTexture | null } => {
    const painted = paintTexture(spec);
    // (sharp when seen along a face: a side of the stair is looked along from the bank)
    const sharp = { anisotropy: 4 };
    return { map: keep(dataTexture(painted.color, painted.width, painted.height, sharp)), normalMap: painted.normal ? keep(dataTexture(painted.normal, painted.width, painted.height, sharp)) : null };
  };
  const smooth = (bytes: Uint8Array, w: number, h: number): THREE.DataTexture => keep(pixelTexture(bytes, w, h, { smooth: true, mipmaps: false }));
  const time = { value: 0 };

  /* ---------- the big roots, and the root one goes up by ---------- */
  const bark = sheet(BARK);
  const roots = new three.Mesh(keep(rootGeometry(three, ROOT_BLOCKS)), keep(new three.MeshPhongMaterial({ map: bark.map, normalMap: bark.normalMap, shininess: 4, specular: raw(P.EARTH_SPECULAR) })));
  roots.name = "hall-roots";
  const ribs = new three.Mesh(keep(limbGeometry(three, LIMBS, HALL.vault)), roots.material);
  ribs.name = "hall-ribs";
  const rootUp = keep(new three.MeshBasicMaterial({ map: sheet(ROOT_UP).map }));
  const up = new three.Mesh(keep(rootGeometry(three, [ROOT_UP_BLOCK])), rootUp);
  up.name = "hall-root-up";
  // the druses of the veins: little crystals with a body, that shine a little by themselves
  const druseBoxes = druseBlocks();
  const druses = new three.Mesh(keep(rootGeometry(three, druseBoxes)), keep(new three.MeshPhongMaterial({ color: raw(P.DRUSE.body), shininess: 70, specular: raw(P.DRUSE.edge), flatShading: true })));
  druses.name = "hall-druses";
  // one face of each crystal shines: the one that looks along the wall
  const lit = new three.Mesh(
    keep(
      rootGeometry(
        three,
        druseBoxes.map((b): RootBlock => {
          const thin = b.max[0] - b.min[0] < b.max[2] - b.min[2] ? 2 : 0;
          const max: [number, number, number] = [b.max[0], b.max[1], b.max[2]];
          max[thin] += 0.004;
          return { min: b.min, max, grain: 1, only: [[thin, 1]] };
        }),
      ),
    ),
    keep(new three.MeshBasicMaterial({ color: raw(P.DRUSE.lit) })),
  );
  lit.name = "hall-druses-lit";

  /* ---------- the water ---------- */
  const [wide, across] = [EDGE.east - EDGE.west, RIVER_ZONE.z1 - RIVER_ZONE.z0];
  const waterMaterial = keep(
    new three.ShaderMaterial({
      vertexShader: WORLD,
      fragmentShader: WATER,
      transparent: true,
      uniforms: {
        uTime: time,
        uEdge: { value: raw(P.WATER.edge) },
        uBank: { value: raw(P.WATER.bank) },
        uMiddle: { value: raw(P.WATER.middle) },
        uBright: { value: raw(P.WATER.bright) },
        uThread: { value: raw(P.WATER.thread) },
        uAcross: { value: new three.Vector2(RIVER_ZONE.z0, RIVER_ZONE.z1) },
        // (the shoal's west and north edges; the middle of the platform's root along the river)
        uShoal: { value: new three.Vector4(EDGE.east - SHOAL.long, RIVER_ZONE.z1 - SHOAL.across, EDGE.west + PLATFORM.wide / 2, 0) },
      },
    }),
  );
  const water = new three.Mesh(keep(new three.PlaneGeometry(wide, across)), waterMaterial);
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
  const beam = { value: raw(P.BEAM.day) };
  const beamStrength = { value: 1 };
  const glow = new three.Mesh(
    keep(quads(three, glowQuads())),
    keep(new three.ShaderMaterial({ ...added, side: three.DoubleSide, vertexShader: GLOW_VERTEX, fragmentShader: GLOW, uniforms: { uTime: time, uBeam: beam, uBeamStrength: beamStrength } })),
  );
  glow.name = "hall-glow";
  glints.renderOrder = 1;
  glow.renderOrder = 2;

  /* ---------- the lamps ---------- */
  const hall = new three.HemisphereLight(raw(P.LIGHT.above), raw(P.LIGHT.below), LAMPS.hall);
  const even = new three.AmbientLight(raw(P.LIGHT.even), LAMPS.even);
  const beamLamp = new three.PointLight(raw(P.LIGHT.beamDay), LAMPS.beam, LAMPS.beamReach, LAMPS.decay);
  beamLamp.position.set((BEAM_SPOT.x0 + BEAM_SPOT.x1) / 2, BANK.top + 5, (BEAM_SPOT.z0 + BEAM_SPOT.z1) / 2);
  const rootLamp = new three.PointLight(raw(W.BLOCK_AMBER_LIGHT), LAMPS.root, LAMPS.rootReach, LAMPS.decay);
  rootLamp.position.set(ROOT.x + 1.2, PLATFORM_TOP + 2, ROOT.z - 1.2);
  group.add(roots, ribs, up, druses, lit, water, glints, glow, hall, even, beamLamp, rootLamp);

  const [day, night] = [raw(P.BEAM.day), raw(P.BEAM.night)];
  const [lampDay, lampNight] = [raw(P.LIGHT.beamDay), raw(P.LIGHT.beamNight)];
  const breathe = (level: number): void => {
    rootUp.color.setScalar(level);
    rootLamp.intensity = LAMPS.root * level;
  };
  breathe(BREATH.even);
  return {
    object: group,
    frame(tick) {
      // by night above the beam is silver and half as strong; the water and the root are as by day
      beam.value.copy(day).lerp(night, tick.night);
      beamStrength.value = 1 - 0.5 * tick.night;
      beamLamp.color.copy(lampDay).lerp(lampNight, tick.night);
      beamLamp.intensity = LAMPS.beam * beamStrength.value;
      if (tick.still) {
        breathe(BREATH.even);
        return false;
      }
      time.value += tick.dt;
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
