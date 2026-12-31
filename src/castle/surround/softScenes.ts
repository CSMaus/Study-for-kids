import { houseTurn, housesIn, ofHouseShell } from "@/look/houses";
import { SUN_FROM, lookLightAt } from "@/look/light";
import { treesOf } from "@/look/trees";
import { SEA } from "@/world/far";
import { BACK, backdrop, spreadAt } from "@/world/farBack";
import { skyBodyAt } from "@/world/sky";
import { boxesOf } from "@/world/solids";
import { GROUND_TOP, describe, type Item } from "@/world/vocabulary";
import type { RoomId } from "../ids";
import { ch, mix, type Rgb } from "../kit/color";
import { hs } from "../kit/hash";
import { castleOf } from "../outer/castle/assemble";
import { LAND, MOUNTAIN_FRONT, mountainHigh } from "../outer/dragons/mountain";
import { CASTLE_AT } from "../outer/place";
import { RIVER, WORLD_SEED } from "../outer/site/data";
import { pathCells } from "../outer/site/route";
import { sitePlan } from "../outer/site/scatter";
import type { Wall } from "../types";
import { frameOf } from "./frame";
import { Mesher, type Tinted } from "./mesher";
import * as P from "./palette";
import type { SurroundWorld } from "./scenes";
import { CONE, CONE_PLUS, NEAREST, SKY_AT, SPOTS } from "./spots";

/**
 * the view out of the windows in the new look: the same places at the same depths as scenes.ts has them, but the things are what they are out of doors in the new look. the sky is a dome
 * whose colour goes evenly from the horizon to the top, so the sides of the nest meet without a seam; the mountains are the backdrop of the world itself (its outline and the colours of its
 * picture, world/farBack.ts) and the mountain of the dragons is the real one, taken coarsely; the castle has its real round towers with their roofs; trees and clouds are heaps of round
 * lumps. nothing is lit when it is drawn: each face takes its light here, from the way it looks, and its night colour is counted from its day one.
 */

const S = P.SOFT;
type P3 = readonly [number, number, number];
const TURN = Math.PI * 2;

/** the light a face takes: what it has in the shade, what the sky gives one that looks up, what the sun gives one that looks to it */
const LIGHT = { shade: 0.68, sky: 0.16, sun: 0.3 } as const;
const SUN = ((): P3 => {
  const long = Math.hypot(...SUN_FROM);
  return [SUN_FROM[0] / long, SUN_FROM[1] / long, SUN_FROM[2] / long];
})();
/** how much of its day colour a thing keeps by night, and how much of the blue of the night it takes */
const NIGHT = { keeps: 0.3, blue: 0.75 } as const;
const BYTE = 255;

const DAY_SKY = lookLightAt(0);
const NIGHT_SKY = lookLightAt(1);
/** the dome of the sky: its radius, how far either way of the side it goes, its lowest edge, its pieces, and how quickly its colour goes to that of the top */
const DOME = { radius: SKY_AT + 50, half: 1.54, low: -0.12, columns: 16, rows: 12, quick: 2.2 } as const;
/** the haze: from how far a thing begins to take the colour of the horizon, how far off it has the most of it, and how much that is */
const HAZE = { from: 110, to: 460, most: 0.55 } as const;
/** the bands of the backdrop: how many points of its picture make a piece along and up, and how far from the room each is brought at the most (the west stands farther than the sky of a window) */
const BANDS = [
  { along: 10, up: 7, most: 445 },
  { along: 5, up: 4, most: 430 },
  { along: 5, up: 6, most: 415 },
  { along: 4, up: 5, most: 400 },
] as const;
/** the part of the height of a nearer band behind which nothing of a farther one is made */
const HIDDEN = 0.6;
/** the mountain of the dragons: the blocks of a piece, from what height it is there, where its warm rock ends and its snow begins */
const HOME = { cell: 7, least: 1.5, warm: 22, snow: 50 } as const;
const STARS = { count: 170, size: 1.2 } as const;
const CLOUDS = { count: 14,near: 130, deep: 190, low: 62, high: 70 } as const;
/** the lines of the net the meadow is laid on, either way from the middle of the room along both its sides: one net for every side, so two sides meet without a seam */
const NET = [0, 12, 26, 44, 66, 94, 130, 176, 232, 300, 420, 900] as const;
const COURT = { half: 24, deep: 17, moat: 5, top: 2 } as const;
/** the length of a stone of a wall, and how near a wall that runs across the view is one the room is built against (blocks of the castle) */
const BRICK = 2;
const AGAINST = 4;
const TOWER_NEAR = 26;
const WALL = { x: 18,z: 12.5, high: 8, tooth: 2 } as const;
/** a tree nearer than this is five lumps, a farther one two */
const TREE_NEAR = 70;
const TREES_PER_STEP = 10;
const ITEMS_PER_STEP = 60;
const SAMPLE_HOUSES = 12;
/** the bushes at the foot of a low room, so every window has something near: the length of the side they are sown along and the step */
const SOWN = { half: 60, every: 5, floor: 10 } as const;

/** the night colour of a day one: dark and blue */
const nightOf = (day: Rgb): Rgb => {
  const blue = ch(S.night);
  return [day[0] * NIGHT.keeps * 0.75 + blue[0] * NIGHT.blue, day[1] * NIGHT.keeps * 0.85 + blue[1] * NIGHT.blue, day[2] * NIGHT.keeps * 1.25 + blue[2] * NIGHT.blue];
};
const times = (c: Rgb, k: number): Rgb => [Math.min(BYTE, c[0] * k), Math.min(BYTE, c[1] * k), Math.min(BYTE, c[2] * k)];

/** the view of a side as it is made: points are of the castle's blocks (the middle of the castle, its ground at 0), as they fall in the room */
class Scene {
  readonly m = new Mesher();
  readonly scale: number;
  readonly ground: number;
  private readonly f: ReturnType<typeof frameOf>;

  constructor(room: RoomId, readonly dir: Wall, readonly grid: { w: number; h: number }) {
    this.scale = SPOTS[room].scale ?? 1;
    this.ground = -SPOTS[room].floor * this.scale;
    this.f = frameOf(dir, room, grid.w, grid.h);
  }

  at(p: P3): P3 {
    return [this.scale * p[0] + this.f.shiftX, this.ground + this.scale * p[1], this.scale * p[2] + this.f.shiftZ];
  }

  /** whether a thing of this reach is wholly beyond the wall and within the cone of the windows */
  sees(x: number, z: number, reach: number): boolean {
    const u = this.f.u(x, z);
    return u - reach * this.scale >= NEAREST && Math.abs(this.f.v(x, z)) <= u * CONE + CONE_PLUS;
  }

  /** whether a thing of this reach is wholly beyond the wall, however far aside */
  beyond(x: number, z: number, reach: number): boolean {
    return this.f.u(x, z) - reach * this.scale >= NEAREST;
  }

  /** how far from the middle of the room a place is, in the blocks of the room */
  off(x: number, z: number): number {
    return Math.hypot(this.scale * x + this.f.shiftX, this.scale * z + this.f.shiftZ);
  }

  /** a point of the room out from the wall and along it */
  out(u: number, v: number): readonly [number, number] {
    return [this.f.x(u, v), this.f.z(u, v)];
  }

  /** the part of a rectangle of the castle that lies beyond the wall */
  cut(x0: number, x1: number, z0: number, z1: number): readonly [number, number, number, number] | null {
    const edge = (NEAREST - this.f.u(0, 0)) / this.scale;
    let [a, b, c, d] = [x0, x1, z0, z1];
    if (this.dir === "s") c = Math.max(c, edge);
    else if (this.dir === "n") d = Math.min(d, -edge);
    else if (this.dir === "e") a = Math.max(a, edge);
    else b = Math.min(b, -edge);
    return a < b && c < d ? [a, b, c, d] : null;
  }

  /** a quad of the castle's points lit by the way it looks; `glow` is what it is by night when it shines */
  quad(corners: readonly [P3, P3, P3, P3], normal: P3, colour: Rgb, glow?: Rgb): void {
    this.quads(corners, [normal, normal, normal, normal], colour, glow);
  }

  /** the same with the way each corner looks: a round thing is lit evenly round */
  quads(corners: readonly [P3, P3, P3, P3], normals: readonly [P3, P3, P3, P3], colour: Rgb, glow?: Rgb): void {
    const day = corners.map((p, i) => this.hazed(p, times(colour, lit(normals[i]))));
    this.m.quad(corners.map((p) => this.at(p)), day, glow ? day.map(() => glow) : day.map(nightOf));
  }

  private hazed(p: P3, colour: Rgb): Rgb {
    const far = Math.min(1, Math.max(0, (this.off(p[0], p[2]) - HAZE.from) / (HAZE.to - HAZE.from)));
    return mix(colour, ch(DAY_SKY.horizon), far * HAZE.most);
  }

  /** a flat piece of ground */
  plate(x0: number, x1: number, z0: number, z1: number, y: number, colour: number): void {
    const c = this.cut(x0, x1, z0, z1);
    if (c) this.quad([[c[0], y, c[2]], [c[1], y, c[2]], [c[1], y, c[3]], [c[0], y, c[3]]], [0, 1, 0], ch(colour));
  }

  /** a block by the middle of its foot and its size, cut where it would come into the room */
  block(x: number, y: number, z: number, sx: number, sy: number, sz: number, colour: number, glow?: number): void {
    const c = this.cut(x - sx / 2, x + sx / 2, z - sz / 2, z + sz / 2);
    if (!c) return;
    const [x0, x1, z0, z1] = c;
    const top = y + sy;
    const tone = ch(colour);
    const shine = glow === undefined ? undefined : ch(glow);
    this.quad([[x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]], [0, 1, 0], tone, shine);
    // (a face that looks away from the room is never seen)
    if (this.dir !== "s") this.quad([[x0, y, z1], [x1, y, z1], [x1, top, z1], [x0, top, z1]], [0, 0, 1], tone, shine);
    if (this.dir !== "n") this.quad([[x0, y, z0], [x1, y, z0], [x1, top, z0], [x0, top, z0]], [0, 0, -1], tone, shine);
    if (this.dir !== "e") this.quad([[x1, y, z0], [x1, y, z1], [x1, top, z1], [x1, top, z0]], [1, 0, 0], tone, shine);
    if (this.dir !== "w") this.quad([[x0, y, z0], [x0, y, z1], [x0, top, z1], [x0, top, z0]], [-1, 0, 0], tone, shine);
  }

  /** a wall of bricks: its upright faces are laid of stones two blocks long and one high, each with a tone of its own, every other row moved along by half a stone */
  bricks(x: number, y: number, z: number, sx: number, sy: number, sz: number, colour: number): void {
    const c = this.cut(x - sx / 2, x + sx / 2, z - sz / 2, z + sz / 2);
    if (!c) return;
    const [x0, x1, z0, z1] = c;
    const tone = ch(colour);
    const top = y + sy;
    this.quad([[x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]], [0, 1, 0], tone);
    const face = (from: number, to: number, at: (a: number, up: number) => P3, normal: P3): void => {
      for (let row = 0; row < sy; row++) {
        const [low, high] = [y + row, Math.min(top, y + row + 1)];
        // (the stones are told by the wall and not by the part of it that is seen)
        for (let a = Math.floor(from / BRICK) * BRICK - (row % 2) * (BRICK / 2); a < to; a += BRICK) {
          const [a0, a1] = [Math.max(from, a), Math.min(to, a + BRICK)];
          if (a1 > a0) this.quad([at(a0, low), at(a1, low), at(a1, high), at(a0, high)], normal, times(tone, 0.93 + 0.14 * hs(Math.round(a * 2) + 300, row + Math.round(x + z) + 100)));
        }
      }
    };
    if (this.dir !== "s") face(x0, x1, (a, up) => [a, up, z1], [0, 0, 1]);
    if (this.dir !== "n") face(x0, x1, (a, up) => [a, up, z0], [0, 0, -1]);
    if (this.dir !== "e") face(z0, z1, (a, up) => [x1, up, a], [1, 0, 0]);
    if (this.dir !== "w") face(z0, z1, (a, up) => [x0, up, a], [-1, 0, 0]);
  }

  /** whether a wall that runs across the view stands right before the room: the room is built against it, and its windows look over it */
  against(x: number, z: number, sx: number, sz: number): boolean {
    const across = this.dir === "n" || this.dir === "s" ? sx > sz : sz > sx;
    return across && this.f.u(x, z) < AGAINST * this.scale;
  }

  /** a round wall that may narrow: from the radius `r0` at `y0` to `r1` at `y1`; `rough` is how much its stones differ in tone */
  tube(x: number, z: number, y0: number, y1: number, r0: number, r1: number, sides: number, colour: number, rough = 0): void {
    const slope = (r0 - r1) / Math.max(1e-6, Math.hypot(y1 - y0, r0 - r1));
    const flat = Math.sqrt(1 - slope * slope);
    const ring = (k: number): { way: readonly [number, number]; n: P3 } => {
      const [c, s] = [Math.cos((k / sides) * TURN), Math.sin((k / sides) * TURN)];
      return { way: [c, s], n: [c * flat, slope, s * flat] };
    };
    for (let k = 0; k < sides; k++) {
      const [a, b] = [ring(k), ring(k + 1)];
      const p = (w: readonly [number, number], r: number, y: number): P3 => [x + w[0] * r, y, z + w[1] * r];
      this.quads([p(a.way, r0, y0), p(b.way, r0, y0), p(b.way, r1, y1), p(a.way, r1, y1)], [a.n, b.n, b.n, a.n], times(ch(colour), 1 - rough / 2 + rough * hs(k + Math.round(x * 3) + 100, Math.round(y0 * 2) + 100)));
    }
  }

  /** a round lump; its faces differ a little in tone, as leaves do (`rough`) */
  lump(at: P3, size: P3, colour: Rgb, under: Rgb, rough = 0, sides = 7, rows = 4): void {
    const point = (k: number, r: number): { p: P3; n: P3 } => {
      const [a, e] = [(k / sides) * TURN, (r / rows - 1 / 2) * Math.PI];
      const n: P3 = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)];
      return { p: [at[0] + n[0] * size[0], at[1] + n[1] * size[1], at[2] + n[2] * size[2]], n };
    };
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < sides; k++) {
        const [a, b, c, d] = [point(k, r), point(k + 1, r), point(k + 1, r + 1), point(k, r + 1)];
        const tone = times(mix(under, colour, (r + 1) / rows), 1 - rough / 2 + rough * hs(k * 7 + r, Math.round(at[0] * 3 + at[2] * 5)));
        this.quads([a.p, b.p, c.p, d.p], [a.n, b.n, c.n, d.n], tone);
      }
  }

  /** a roof of two slopes over a rectangle: its ridge goes along x or along z */
  gable(x0: number, x1: number, z0: number, z1: number, y: number, high: number, along: "x" | "z", colour: number, wall: number): void {
    const c = this.cut(x0, x1, z0, z1);
    // (a roof that the wall of the room would cut is the roof of this very room)
    if (!c || c[0] !== x0 || c[1] !== x1 || c[2] !== z0 || c[3] !== z1) return;
    const top = y + high;
    const [tone, end] = [ch(colour), ch(wall)];
    const ROWS = 4;
    const [half, middle] = along === "x" ? [(z1 - z0) / 2, (z0 + z1) / 2] : [(x1 - x0) / 2, (x0 + x1) / 2];
    const long = Math.hypot(half, high);
    const p = (a: number, out: number, up: number): P3 => (along === "x" ? [a, up, middle + out] : [middle + out, up, a]);
    const [a0, a1] = along === "x" ? [x0, x1] : [z0, z1];
    for (const side of [-1, 1]) {
      const n: P3 = along === "x" ? [0, half / long, (side * high) / long] : [(side * high) / long, half / long, 0];
      for (let r = 0; r < ROWS; r++) {
        const [t0, t1] = [r / ROWS, (r + 1) / ROWS];
        const row = times(tone, r % 2 ? 1.08 : 0.94);
        this.quad([p(a0, side * half * (1 - t0), y + high * t0), p(a1, side * half * (1 - t0), y + high * t0), p(a1, side * half * (1 - t1), y + high * t1), p(a0, side * half * (1 - t1), y + high * t1)], n, row);
      }
    }
    for (const [a, way] of [[a0, -1], [a1, 1]] as const) this.quad([p(a, -half, y), p(a, half, y), p(a, 0, top), p(a, 0, top)], along === "x" ? [way, 0, 0] : [0, 0, way], end);
  }
}

const lit = (n: P3): number => LIGHT.shade + LIGHT.sky * Math.max(0, n[1]) + LIGHT.sun * Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]);

const heartOf: Readonly<Record<Wall, readonly [number, number]>> = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };

/** a point of the sky: an angle from the way the side looks, and how high */
function skyPoint(dir: Wall, turn: number, rise: number, radius: number): P3 {
  const [ox, oz] = heartOf[dir];
  const [c, s] = [Math.cos(turn) * Math.cos(rise), Math.sin(turn) * Math.cos(rise)];
  return [(ox * c - oz * s) * radius, Math.sin(rise) * radius, (oz * c + ox * s) * radius];
}
const skyColour = (rise: number, night: boolean): Rgb => {
  const k = night ? NIGHT_SKY : DAY_SKY;
  // (it comes to the colour of the top slower and slower: a colour that stopped changing at some height was seen as an arc)
  return mix(ch(k.horizon), ch(k.top), 1 - (1 - Math.max(0, Math.sin(rise))) ** DOME.quick);
};

function sky(o: Scene): void {
  const D = DOME;
  for (let c = 0; c < D.columns; c++)
    for (let r = 0; r < D.rows; r++) {
      const [t0, t1] = [c, c + 1].map((k) => (k / D.columns - 1 / 2) * 2 * D.half);
      // (the rows lie closer by the horizon, where the colour changes most)
      const [e0, e1] = [r, r + 1].map((k) => D.low + (Math.PI / 2 - D.low) * (k / D.rows) ** 1.6);
      const [low, high, nightLow, nightHigh] = [skyColour(e0, false), skyColour(e1, false), skyColour(e0, true), skyColour(e1, true)];
      o.m.quad([skyPoint(o.dir, t0, e0, D.radius), skyPoint(o.dir, t1, e0, D.radius), skyPoint(o.dir, t1, e1, D.radius), skyPoint(o.dir, t0, e1, D.radius)], [low, low, high, high], [nightLow, nightLow, nightHigh, nightHigh]);
    }
  for (let i = 0; i < STARS.count; i++) {
    const [turn, rise] = [(hs(i, 11) - 1 / 2) * 2 * D.half, 0.08 + hs(i, 12) * 1.2];
    const wide = (STARS.size * (0.6 + 0.7 * hs(i, 13))) / D.radius;
    const day = skyColour(rise, false);
    const p = (a: number, b: number): P3 => skyPoint(o.dir, turn + a * wide, rise + b * wide, D.radius - 4);
    o.m.quad([p(-1, 0), p(0, -1), p(1, 0), p(0, 1)], [day, day, day, day], Array(4).fill(ch(S.star)));
  }
  // the sun and the moon stand at one place of the sky, round
  const [bx, by, bz] = skyBodyAt();
  const [ox, oz] = heartOf[o.dir];
  if (bx * ox + bz * oz <= 0) return;
  const long = Math.hypot(bx, by, bz);
  const middle: P3 = [bx, by, bz].map((v) => (v / long) * (D.radius - 8)) as unknown as P3;
  const flat = Math.hypot(bx, bz);
  const SIDES = 20;
  const disc = (radius: number, near: number, day: Rgb, night: Rgb): void => {
    const p = (k: number): P3 => {
      const [c, s] = [Math.cos((k / SIDES) * TURN) * radius, Math.sin((k / SIDES) * TURN) * radius];
      return [middle[0] * near + (-bz / flat) * c, middle[1] * near + s, middle[2] * near + (bx / flat) * c];
    };
    for (let k = 0; k < SIDES; k += 2) o.m.quad([[middle[0] * near, middle[1] * near, middle[2] * near], p(k), p(k + 1), p(k + 2)], Array(4).fill(day), Array(4).fill(night));
  };
  const horizon = [skyColour(0.1, false), skyColour(0.1, true)];
  disc(25, 1, mix(horizon[0], ch(P.SKY.sun), 0.45), mix(horizon[1], ch(P.SKY.moon), 0.18));
  disc(18, 0.99, ch(P.SKY.sun), ch(P.SKY.moon));
}

function clouds(o: Scene): void {
  // (a cloud is far from every room and keeps its size, so it is laid in the blocks of the room and not of the castle. the clouds stand round the room at places that are the same whatever
  // side is looked out of: a cloud between two sides of the nest is whole)
  const white = ch(S.cloud);
  const under = ch(S.cloudUnder);
  const [ox, oz] = heartOf[o.dir];
  for (let i = 0; i < CLOUDS.count; i++) {
    const turn = ((i + 0.6 * hs(i, 22)) / CLOUDS.count) * TURN;
    const away = CLOUDS.near + hs(i, 21) * CLOUDS.deep;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    if ((c * ox + s * oz) * away < CLOUDS.near / 3 + o.grid.w / 2) continue;
    const y = CLOUDS.low + hs(i, 23) * CLOUDS.high;
    const PUFFS = 5;
    for (let k = 0; k < PUFFS; k++) {
      const side = (k - (PUFFS - 1) / 2) * 7;
      const big = 9 - Math.abs(k - 2) * 2 + hs(i, 24 + k) * 2;
      const near = away + (hs(i, 30 + k) - 1 / 2) * 6;
      puff(o.m, [c * near - s * side, y + big * 0.35, s * near + c * side], [big, big * 0.72, big], white, under);
    }
  }
}
function puff(m: Mesher, at: P3, size: P3, white: Rgb, under: Rgb): void {
  const [SIDES, ROWS] = [9, 5];
  const night = mix(ch(NIGHT_SKY.horizon), ch(P.CLOUD.night), 0.5);
  const point = (k: number, r: number): { p: P3; up: number } => {
    const [a, e] = [(k / SIDES) * TURN, (r / ROWS - 1 / 2) * Math.PI];
    return { p: [at[0] + Math.cos(a) * Math.cos(e) * size[0], at[1] + Math.max(-0.45, Math.sin(e)) * size[1], at[2] + Math.sin(a) * Math.cos(e) * size[2]], up: Math.min(1, Math.max(0, Math.sin(e) * 0.8 + 0.6)) };
  };
  for (let r = 0; r < ROWS; r++)
    for (let k = 0; k < SIDES; k++) {
      const all = [point(k, r), point(k + 1, r), point(k + 1, r + 1), point(k, r + 1)];
      m.quad(all.map((q) => q.p), all.map((q) => mix(under, white, q.up)), all.map((q) => times(night, 0.8 + 0.25 * q.up)));
    }
}

/** the mountains round the world: the outline of each band of the backdrop, in pieces that have the colours of its picture */
function* mountains(o: Scene, room: RoomId): Generator<void, void, void> {
  const back = backdrop(WORLD_SEED);
  const spot = SPOTS[room];
  const [ox, oz] = heartOf[o.dir];
  for (const [n, band] of back.bands.entries()) {
    const { along, up, most } = BANDS[n];
    const block = band.radius * BACK.point;
    /** a point of the band as it is seen from the room: what stands farther than the sky of the window is brought nearer along the way it is seen */
    const place = (c: number, row: number): P3 => {
      const turn = BACK.from + c * BACK.point;
      const spread = spreadAt(turn);
      const [x, z] = [BACK.centre[0] - Math.sin(turn) * band.radius * spread - CASTLE_AT.x - spot.x, BACK.centre[1] - Math.cos(turn) * band.radius * spread - CASTLE_AT.z - spot.z];
      const y = o.ground - BACK.sink + row * block * spread;
      const near = Math.min(1, most / Math.hypot(x, z));
      return [x * near, y * near, z * near];
    };
    for (let c = 0; c + along < back.wide; c += along) {
      const [h0, h1] = [band.high[c], band.high[c + along]];
      if (h0 + h1 === 0) continue;
      const [x, , z] = place(c + along / 2, 0);
      // (all that is out beyond the wall, however far aside: a child by a window looks along the wall, and a chain of mountains cut off there is seen)
      if (x * ox + z * oz < NEAREST + (ox ? o.grid.w : o.grid.h) / 2) continue;
      // (a point of any band is the same angle up from the middle of the world, so what a nearer band hides is told by its rows; a part of it is kept for the rooms stand off the middle)
      const nearer = back.bands.slice(n + 1).reduce((most, b) => Math.max(most, Math.min(b.high[c], b.high[c + along])), 0) * HIDDEN;
      for (let r = Math.floor(nearer / up) * up; r < Math.max(h0, h1); r += up) {
        const [a, b, d, e] = [Math.min(r, h0), Math.min(r, h1), Math.min(r + up, h1), Math.min(r + up, h0)];
        const colour = colourAt(back, band.row0, c + (along >> 1), Math.min(Math.floor((a + b + d + e) / 4), Math.floor(Math.min(band.high[c + (along >> 1)], band.rows) - 1)));
        if (!colour) continue;
        const night = nightOf(colour);
        o.m.quad([place(c, a), place(c + along, b), place(c + along, d), place(c, e)], [colour, colour, colour, colour], [night, night, night, night]);
      }
    }
    yield;
  }
}
/** the colour of the picture round a point of it: the middle of the points there, so one bright point does not colour a whole piece */
function colourAt(back: ReturnType<typeof backdrop>, row0: number, c: number, row: number): Rgb | null {
  const sum = [0, 0, 0];
  let count = 0;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      const n = ((row0 + Math.max(0, row + j)) * back.wide + Math.min(back.wide - 1, Math.max(0, c + i))) * 4;
      if (back.data[n + 3] === 0) continue;
      for (let k = 0; k < sum.length; k++) sum[k] += back.data[n + k];
      count++;
    }
  return count === 0 ? null : [sum[0] / count, sum[1] / count, sum[2] / count];
}

/** the mountain the dragons live in: its own heights, a piece for each few blocks of it */
function home(o: Scene): void {
  if (o.dir === "e") return;
  const step = HOME.cell;
  const place = (u: number, z: number): P3 => [MOUNTAIN_FRONT - u - CASTLE_AT.x, Math.max(0, mountainHigh(u, z) - GROUND_TOP), z - CASTLE_AT.z];
  for (let u = 0; u + step <= LAND.deep; u += step)
    for (let z = -LAND.half; z + step <= LAND.half; z += step) {
      const all = [place(u, z), place(u, z + step), place(u + step, z + step), place(u + step, z)] as const;
      const high = Math.max(...all.map((p) => p[1]));
      const middle = all[0];
      if (high < HOME.least || !o.beyond(middle[0], middle[2], step)) continue;
      const [ax, ay, az] = [all[3][0] - all[1][0], all[3][1] - all[1][1], all[3][2] - all[1][2]];
      const [bx, by, bz] = [all[2][0] - all[0][0], all[2][1] - all[0][1], all[2][2] - all[0][2]];
      const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      const long = Math.hypot(...n) * Math.sign(n[1] || 1);
      const normal: P3 = [n[0] / long, n[1] / long, n[2] / long];
      const luck = hs(Math.round(u), Math.round(z) + 200);
      // the snow lies where the slope is not too steep, lower on one place than on another
      const snow = high > HOME.snow + luck * 14 || (high > HOME.snow * 0.6 && normal[1] > 0.75);
      const tone = snow ? S.snow : high < HOME.warm ? (luck > 0.6 ? S.rockWarm : S.rock) : S.rockHigh;
      o.quad(all, normal, times(ch(tone), 0.92 + luck * 0.14));
    }
}

/** the land: the meadow, which goes into the haze, the river, the beach and the sea to the east, the way to the castle */
function land(o: Scene): void {
  // (the colour is told by the place alone, evenly: the grounds of two sides of the nest meet without a seam)
  const colour = (x: number, z: number): Rgb => {
    const far = Math.min(1, Math.hypot(x, z) / HAZE.to);
    const near = mix(ch(S.lawn), ch(S.lawnDark), 0.3 + 0.3 * Math.sin(x * 0.05) * Math.cos(z * 0.06));
    return mix(mix(near, ch(S.lawnFar), Math.min(1, far * 3)), ch(DAY_SKY.horizon), far * far * HAZE.most);
  };
  const lines = [...NET.slice(1).map((v) => -v).reverse(), ...NET];
  const [ox, oz] = heartOf[o.dir];
  /**
   * a line of the net, or the middle of the room when the line lies on the other side of it. the meadow lies under the floor, so it may go on under the room: a window of a side hall stands
   * nearer to the middle than the edge of the room, and saw nothing between itself and that edge
   */
  const beyond = (v: number, way: number): number => (way === 0 ? v : way * Math.max(0, v * way));
  for (let i = 0; i + 1 < lines.length; i++)
    for (let j = 0; j + 1 < lines.length; j++) {
      const [x0, x1, z0, z1] = [beyond(lines[i], ox), beyond(lines[i + 1], ox), beyond(lines[j], oz), beyond(lines[j + 1], oz)];
      if (x0 === x1 || z0 === z1) continue;
      const corners = ([[x0, z0], [x0, z1], [x1, z1], [x1, z0]] as const).map((p) => ({ p, c: colour(...p) }));
      o.m.quad(corners.map(({ p }): P3 => [p[0], o.ground, p[1]]), corners.map(({ c }) => c), corners.map(({ c }) => nightOf(c)));
    }
  const [wx, wz] = [CASTLE_AT.x, CASTLE_AT.z];
  o.plate(SEA.west - SEA.beach - wx, SEA.west - wx, SEA.north - SEA.sand - wz, SEA.south - wz, 0.06, S.sand);
  // (the sea is laid in strips, so the far ones go into the haze)
  for (const [a, b] of [[0, 20], [20, 70], [70, 160], [160, 420]] as const) o.plate(SEA.west + a - wx, SEA.west + b - wx, SEA.north - wz, SEA.south + 300 - wz, 0.09, a === 0 ? S.waterLight : S.water);
  for (const r of RIVER) o.plate(r.x0 - wx, r.x1 - wx, r.z0 - wz, r.z1 - wz, 0.12, S.water);
  for (const [x, z] of pathCells()) if (o.sees(x - wx, z - wz, 1)) o.quad([[x - wx - 0.48, 0.15, z - wz - 0.48], [x - wx + 0.48, 0.15, z - wz - 0.48], [x - wx + 0.48, 0.15, z - wz + 0.48], [x - wx - 0.48, 0.15, z - wz + 0.48]], [0, 1, 0], times(ch(S.path), 0.94 + hs(x, z) * 0.12));
}

const ROOFS: Readonly<Record<string, number>> = { roofBlue: S.castleBlue, roofTeal: S.castleTeal, navy: S.castleNavy, purple: S.castlePurple };
/** a round tower of the castle: two courses of grey stone, the light wall with its belt, windows, a collar and a cone of rows of scales */
function tower(o: Scene, t: { x: number; z: number; radius: number; y0: number; high: number; windows: readonly { way: readonly [number, number]; y: number }[]; roof: { mat: string; spire: number } | null }): void {
  if (!o.sees(t.x, t.z, t.radius + 1.4)) return;
  // (a tower right before a window has the stones of the real one, a farther one has larger)
  const near = o.off(t.x, t.z) < TOWER_NEAR * o.scale;
  const SIDES = near ? 24 : 14;
  const [foot, top] = [t.y0, t.y0 + t.high];
  o.tube(t.x, t.z, foot, foot + 1, t.radius + 0.08, t.radius + 0.08, SIDES, S.stone);
  const courses = Math.max(1, Math.round((t.high - 2) / (near ? 0.75 : 1.5)));
  for (let k = 0; k < courses; k++) o.tube(t.x, t.z, foot + 1 + ((t.high - 2) * k) / courses, foot + 1 + ((t.high - 2) * (k + 1)) / courses, t.radius, t.radius, SIDES, S.brick, 0.14);
  o.tube(t.x, t.z, top - 1, top, t.radius + 0.25, t.radius + 0.35, SIDES, S.stone);
  for (const w of t.windows) {
    const [wx, wz] = w.way;
    const [cx, cz] = [t.x + wx * (t.radius + 0.1), t.z + wz * (t.radius + 0.1)];
    const p = (side: number, y: number, out: number): P3 => [cx - wz * side + wx * out, y, cz + wx * side + wz * out];
    const n: P3 = [wx, 0, wz];
    o.quad([p(-0.62, w.y - 0.15, 0), p(0.62, w.y - 0.15, 0), p(0.62, w.y + 2.1, 0), p(-0.62, w.y + 2.1, 0)], n, ch(S.stone));
    o.quad([p(-0.42, w.y, 0.06), p(0.42, w.y, 0.06), p(0.42, w.y + 1.85, 0.06), p(-0.42, w.y + 1.85, 0.06)], n, ch(S.pane), ch(S.lit));
    o.quad([p(-0.75, w.y - 0.3, 0.1), p(0.75, w.y - 0.3, 0.1), p(0.75, w.y - 0.05, 0.1), p(-0.75, w.y - 0.05, 0.1)], n, ch(S.sill));
  }
  if (!t.roof) return;
  const ROWS = 6;
  const [eave, tall] = [t.radius + 1.35, t.roof.spire + 2];
  const colour = ROOFS[t.roof.mat] ?? S.castleNavy;
  for (let r = 0; r < ROWS; r++) {
    const [a, b] = [r / ROWS, (r + 1) / ROWS];
    const [d0, d1] = [ch(colour), times(ch(colour), 1.18)];
    const tone = r % 2 ? d1 : d0;
    o.tube(t.x, t.z, top + tall * a, top + tall * b, eave * (1 - a) + (r ? 0.08 : 0), eave * (1 - b), SIDES, (Math.round(tone[0]) << 16) | (Math.round(tone[1]) << 8) | Math.round(tone[2]));
  }
  o.lump([t.x, top + tall, t.z], [0.28, 0.28, 0.28], ch(S.gold), ch(S.gold), 0, 6, 4);
}

function castle(o: Scene, world: SurroundWorld): void {
  const C = COURT;
  const deep = C.moat;
  for (const [x0, x1, z0, z1] of [[-C.half - deep, C.half + deep, C.deep, C.deep + deep], [-C.half - deep, C.half + deep, -C.deep - deep, -C.deep], [-C.half - deep, -C.half, -C.deep, C.deep], [C.half, C.half + deep, -C.deep, C.deep]] as const) o.plate(x0, x1, z0, z1, 0.18, S.water);
  // the terrace is a wall of grey stone with the lawn on it
  o.block(0, 0, 0, C.half * 2, C.top - 0.02, C.deep * 2, S.stone);
  o.plate(-C.half, C.half, -C.deep, C.deep, C.top, S.belt);
  o.plate(-C.half + 0.6, C.half - 0.6, -C.deep + 0.6, C.deep - 0.6, C.top + 0.06, S.lawn);
  o.plate(-1.6, 1.6, -4, C.deep, C.top + 0.12, S.path);
  o.block(0, 0.9, C.deep + 3.2, 4, 0.3, 6.8, S.wood);
  const wall = (x: number, z: number, sx: number, sz: number): void => {
    if (o.against(x, z, sx, sz)) return;
    o.block(x, C.top, z, sx, 1, sz, S.stone);
    o.bricks(x, C.top + 1, z, sx, WALL.high - 1.4, sz, S.brick);
    o.block(x, C.top + WALL.high - 0.4, z, sx + 0.3, 0.4, sz + 0.3, S.belt);
    const long = Math.max(sx, sz);
    for (let a = -long / 2 + 0.6; a < long / 2; a += WALL.tooth) o.block(sx > sz ? x + a : x, C.top + WALL.high, sx > sz ? z : z + a, 1.1, 1, 1.1, S.brick);
  };
  wall(-10.25, WALL.z, 15.5, 1.8);
  wall(10.25, WALL.z, 15.5, 1.8);
  wall(0, -WALL.z, WALL.x * 2, 1.8);
  wall(-WALL.x - 0.5, 0, 1.8, WALL.z * 2);
  wall(WALL.x + 0.5, 0, 1.8, WALL.z * 2);
  o.bricks(0, C.top + 5.4, WALL.z, 6, 2.6, 1.8, S.brick);
  // the hall with its roof, the entrance, the kitchen and the library at the back wall
  o.bricks(0, C.top, -6, 18, 12, 12, S.brick);
  o.gable(-9.8, 9.8, -12.4, 0.6, C.top + 12, 6.5, "x", S.castleBlue, S.brick);
  o.bricks(0, C.top, 2, 10, 7, 4, S.brick);
  o.gable(-5.4, 5.4, 0, 4.5, C.top + 7, 2.6, "x", S.castleBlue, S.brick);
  o.block(-13.5, C.top, -10, 7, 5, 3.4, S.wall);
  o.gable(-17.4, -9.6, -11.6, -7.6, C.top + 5, 2.2, "x", S.tile, S.wall);
  o.block(13.5, C.top, -10, 7, 7, 3.4, S.wall);
  o.gable(9.6, 17.4, -11.6, -7.6, C.top + 7, 2.2, "x", S.castleBlue, S.wall);
  for (const t of castleOf().plan.towers) if (t.part !== "tower" || world.annexes.includes("tower")) tower(o, t);
  for (const side of [-1, 1]) o.block(side * 5, 5.4, WALL.z + 3.25, 1.7, 4, 0.12, S.banner);
  if (world.annexes.includes("greenhouse")) {
    o.block(-25.5, C.top, -6, 9, 1.4, 10, S.stone);
    o.block(-25.5, C.top + 1.4, -6, 8.6, 5, 9.6, S.pane, S.lit);
    o.gable(-30.2, -20.8, -11.2, -0.8, C.top + 6.4, 2.6, "z", S.pane, S.pane);
  }
}

/** a tree: a trunk and a crown of round lumps, nearly as wide as the models of the new look are; from afar the crown is two lumps */
function tree(o: Scene, x: number, z: number, foot: number, trunk: number, pink: boolean): void {
  if (!o.sees(x, z, 2.6)) return;
  const [colour, under] = pink ? [ch(S.blossomLight), ch(S.blossom)] : [ch(S.leafLight), ch(S.leaf)];
  o.tube(x, z, foot, foot + trunk + 0.6, 0.42, 0.26, 6, S.bark);
  const y = foot + trunk + 1.5;
  const luck = hs(Math.round(x * 3), Math.round(z * 5));
  if (o.off(x, z) > TREE_NEAR * o.scale) {
    o.lump([x, y, z], [2.3, 1.7, 2.3], colour, under, 0.16);
    o.lump([x + luck - 1 / 2, y + 1.2, z + 0.3], [1.5, 1.2, 1.5], colour, under, 0.16, 6, 4);
    return;
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4 + luck) * TURN;
    o.lump([x + Math.cos(a) * 1.15, y - 0.2 + hs(k, Math.round(x)) * 0.5, z + Math.sin(a) * 1.15], [1.5, 1.2, 1.5], colour, under, 0.22, 8, 5);
  }
  o.lump([x, y + 1, z], [1.65, 1.35, 1.65], colour, under, 0.22, 9, 5);
}
function bush(o: Scene, x: number, y: number, z: number, size: number, pink: boolean): void {
  if (!o.sees(x, z, size * 1.3)) return;
  const [colour, under] = pink ? [ch(S.blossomLight), ch(S.leaf)] : [ch(S.leafLight), ch(S.leaf)];
  // (from afar a bush is one lump, as a tree is two)
  if (o.off(x, z) > TREE_NEAR * o.scale) {
    o.lump([x + size * 0.2, y + size * 0.5, z + size * 0.1], [size * 1.2, size * 0.8, size * 1.1], colour, under, 0.2, 6, 4);
    return;
  }
  o.lump([x, y + size * 0.5, z], [size, size * 0.8, size], colour, under, 0.24, 8, 5);
  o.lump([x + size * 0.7, y + size * 0.35, z + size * 0.35], [size * 0.7, size * 0.6, size * 0.7], colour, under, 0.24, 7, 4);
}

/** a house of the village: pale walls, windows that shine by night, a door, a roof of two slopes and a chimney */
function house(o: Scene, x: number, z: number, door: number, pink: boolean, size = 1): void {
  if (!o.sees(x, z, 6 * size)) return;
  const turn = houseTurn(door);
  const [c, s] = [Math.round(Math.cos(turn)), Math.round(Math.sin(turn))];
  const spot = (a: number, b: number): readonly [number, number] => [x + (a * c + b * s) * size, z + (-a * s + b * c) * size];
  const put = (a: number, y: number, b: number, wa: number, h: number, wb: number, colour: number, glow?: number): void => {
    const [px, pz] = spot(a, b);
    o.block(px, y * size, pz, (c ? wa : wb) * size, h * size, (c ? wb : wa) * size, colour, glow);
  };
  put(0, 0, 0, 9.2, 0.6, 7.2, S.stone);
  put(0, 0.6, 0, 9, 4.6, 7, S.wall);
  const roof = pink ? S.roofPink : S.roofBlue;
  const [half, deep] = c ? [5.4 * size, 4.6 * size] : [4.6 * size, 5.4 * size];
  o.gable(x - half, x + half, z - deep, z + deep, 5 * size, 3.6 * size, c ? "x" : "z", roof, S.wall);
  put(2.6, 6.2, -1.4, 1, 3.2, 1, S.tile);
  put(0, 0.4, 3.52, 1.5, 2.8, 0.16, S.wood);
  for (const a of [-2.8, 2.8]) for (const b of [-3.52, 3.52]) put(a, 1.9, b, 1.5, 1.6, 0.16, S.pane, S.lit);
  for (const a of [-4.52, 4.52]) put(a, 1.9, 0, 0.16, 1.6, 1.5, S.pane, S.lit);
}

const colourOf = (material: string): number => (material === "blossom" ? S.blossom : material === "leaves" ? S.leaf : material in P.HOUSE ? P.HOUSE[material as keyof typeof P.HOUSE] : P.HOUSE.stone);

/** what the child has built, at its places: the houses and the trees as the new look has them, the rest as blocks */
function* village(o: Scene, world: SurroundWorld): Generator<void, void, void> {
  const [wx, wz] = [CASTLE_AT.x, CASTLE_AT.z];
  const items = describe(world.picture).items;
  type Block = Extract<Item, { kind: "block" }>;
  const wood = treesOf(items.filter((i): i is Block => i.kind === "block"));
  for (const t of wood.trees) tree(o, t.at[0] - wx, t.at[1] - wz, 0, t.height, t.pink);
  yield;
  const homes = housesIn(items as Parameters<typeof housesIn>[0]);
  for (const h of homes) house(o, h.at[0] - wx, h.at[1] - wz, h.door, h.pink);
  yield;
  let made = 0;
  for (const item of items) {
    if (item.kind !== "block" && item.kind !== "box") continue;
    if (wood.crowns.has(item.key) || wood.trunks.has(item.key) || ofHouseShell(item, homes)) continue;
    if (++made % ITEMS_PER_STEP === 0) yield;
    for (const b of boxesOf(item)) {
      const [x, z] = [(b.min[0] + b.max[0]) / 2 - wx, (b.min[2] + b.max[2]) / 2 - wz];
      const [sx, sy, sz] = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
      if (!o.sees(x, z, Math.max(sx, sz) / 2)) continue;
      const y = b.min[1] - GROUND_TOP;
      if (item.material === "leaves" || item.material === "blossom") o.lump([x, y + sy / 2, z], [sx * 0.7, sy * 0.65, sz * 0.7], ch(item.material === "leaves" ? S.leafLight : S.blossomLight), ch(S.leaf), 0.2, 6, 4);
      else o.block(x, y, z, sx, sy, sz, colourOf(item.material), item.material === "window" ? S.lit : undefined);
    }
  }
  // the pages that know no child's village (the galleries) show the nest over a village all the same
  if (o.scale === 1 || items.some((i) => i.kind === "block" || i.kind === "box")) return;
  for (let i = 0; i < SAMPLE_HOUSES; i++) house(o, -28 + (i % 4) * 14 + hs(i, 71) * 4 - wx, 2 + Math.floor(i / 4) * 15 + hs(i, 72) * 4 - wz, Math.floor(hs(i, 73) * 4), i % 2 === 0, 0.8);
}

/** the view of a side, made a part at a time, as `backdropSteps` (scenes.ts) */
export function* softSteps(room: RoomId, dir: Wall, grid: { w: number; h: number }, world: SurroundWorld): Generator<void, Tinted, void> {
  const o = new Scene(room, dir, grid);
  sky(o);
  clouds(o);
  yield;
  yield* mountains(o, room);
  home(o);
  yield;
  land(o);
  castle(o, world);
  yield;
  const plan = sitePlan();
  let made = 0;
  for (const t of plan.trees) {
    tree(o, t.at[0] - CASTLE_AT.x, t.at[1] - CASTLE_AT.z, 0, t.height, t.pink);
    if (++made % TREES_PER_STEP === 0) yield;
  }
  for (const b of plan.bushes) bush(o, b.at[0] - CASTLE_AT.x, 0, b.at[1] - CASTLE_AT.z, b.tall ? 1.1 : 0.85, b.pink);
  for (const g of castleOf().plan.greens) {
    if (g.kind === "tree") tree(o, g.at[0], g.at[2], g.at[1], Math.max(1, g.high - 3), g.pink);
    else if (g.kind === "bush") bush(o, g.at[0], g.at[1], g.at[2], 0.8, g.pink);
  }
  yield;
  yield* village(o, world);
  // a low room has bushes at the foot of its windows, wherever on the wall a window is
  if (SPOTS[room].floor < SOWN.floor) {
    for (let i = 0; i * SOWN.every <= 2 * SOWN.half; i++) {
      const [x, z] = o.out(7 + hs(i, 52) * 9, -SOWN.half + i * SOWN.every + (hs(i, 51) - 1 / 2) * 3);
      const size = 1 + hs(i, 54) * 0.6;
      const [colour, under] = hs(i, 55) > 0.7 ? [ch(S.blossomLight), ch(S.leaf)] : [ch(S.leafLight), ch(S.leaf)];
      const place = o.at([0, 0, 0]);
      o.lump([x - place[0], COURT.top + size * 0.5, z - place[2]], [size, size * 0.8, size], colour, under, 0.24, 8, 5);
    }
  }
  return o.m.build();
}
