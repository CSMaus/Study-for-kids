import * as THREE from "three";
import { BELT, Faces, STONES, layCourse, ledge, roofTones } from "./masonry";

/**
 * what stands and hangs on the castle of the new look, made of round shapes: the domes of scales with gold ribs and stars, the gold points of the roofs, the lanterns and the little lamps,
 * the round galleries of the star tower, its telescope, the shields and the banners. they are laid into the same shapes as the masonry (masonry.ts), so they cost no call to the
 * screen of their own; what shines goes into a shape of its own for each light
 */

type V = readonly [number, number, number];
type Frame = (x: number, y: number, z: number) => V;
export type Shine = "glow" | "glowPink" | "glowBlue";
/** where the parts of a thing are laid: what is stone, scales, gold and iron, what shines, and what is clear glass */
export type Trims = { solid: Faces; shine: (id: Shine) => Faces; pane: Faces };

const TURN = Math.PI * 2;
const GOLD = new THREE.Color(0xffcf4a);
const GOLD_DEEP = new THREE.Color(0xe3a52c);
const IRON = new THREE.Color(0x2b2f4a);
const IRON_LIGHT = new THREE.Color(0x474d72);
const NIGHT = new THREE.Color(0x141a3c);
const SHINE_TONE = new THREE.Color(0xffffff);

const moved = ([x, y, z]: V): Frame => (dx, dy, dz) => [x + dx, y + dy, z + dz];
/** the frame of a face of a wall that looks along `way`: across, up, out */
const onWall = ([x, y, z]: V, [nx, nz]: readonly [number, number]): Frame => (u, v, out) => [x + nz * u + nx * out, y + v, z - nx * u + nz * out];

/** a turned shape: its outline as pairs of a radius and a height, from the foot up (seen from outside) */
export function layLathe(faces: Faces, at: Frame, outline: readonly (readonly [number, number])[], sides: number, colour: THREE.Color | ((band: number, side: number) => THREE.Color)): void {
  const p = (k: number, i: number): V => at(Math.sin((i / sides) * TURN) * outline[k][0], outline[k][1], Math.cos((i / sides) * TURN) * outline[k][0]);
  for (let k = 0; k + 1 < outline.length; k++)
    for (let i = 0; i < sides; i++) {
      const tone = typeof colour === "function" ? colour(k, i) : colour;
      // (a band that ends in a point is a triangle: its two corners there are one)
      if (outline[k][0] === 0) faces.quad(p(k, i), p(k + 1, i + 1), p(k + 1, i), p(k, i), tone);
      else faces.quad(p(k, i), p(k, i + 1), p(k + 1, i + 1), p(k + 1, i), tone);
    }
}

/** a flat thing with a thickness: its outline against the clock, seen whole from its middle */
function layPlate(faces: Faces, at: Frame, outline: readonly (readonly [number, number])[], out: readonly [number, number], colour: THREE.Color): void {
  outline.forEach(([u, v], i) => {
    const [u1, v1] = outline[(i + 1) % outline.length];
    faces.quad(at(0, 0, out[1]), at(u, v, out[1]), at(u1, v1, out[1]), at(0, 0, out[1]), colour);
    faces.quad(at(u, v, out[0]), at(u1, v1, out[0]), at(u1, v1, out[1]), at(u, v, out[1]), colour);
  });
}

const starOutline = (r: number): (readonly [number, number])[] =>
  Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i / 10) * TURN;
    const far = i % 2 ? r * 0.45 : r;
    return [Math.cos(a) * far, Math.sin(a) * far] as const;
  });

/** a small round lamp */
export function layBulb(t: Trims, at: V, size: number, id: Shine): void {
  const r = size / 2;
  const c = r * 0.72;
  layLathe(t.shine(id), moved([at[0], at[1] + r, at[2]]), [[0, -r], [c, -c], [r, 0], [c, c], [0, r]], 7, SHINE_TONE);
}

/** the gold point of a roof: a cup on the tip, a turned stem, a ball and a needle; `at` is its foot */
export function layFinial(t: Trims, at: V, high: number, wide: number): void {
  const w = wide / 2;
  const h = high;
  const outline: readonly (readonly [number, number])[] = [[w, -0.12 * h], [w * 0.9, 0.04 * h], [w * 0.36, 0.14 * h], [w * 0.3, 0.38 * h], [w * 0.62, 0.42 * h], [w * 0.3, 0.46 * h], [w * 0.55, 0.52 * h], [w, 0.63 * h], [w * 0.8, 0.74 * h], [w * 0.28, 0.8 * h], [0, h]];
  layLathe(t.solid, moved(at), outline, 9, (band) => (band === 1 || band === 4 ? GOLD_DEEP : GOLD));
}

/** a lantern that hangs: a foot, a cage with a light in it and a cap; `at` is the middle of its foot */
export function layLantern(t: Trims, at: V, high: number, wide: number, id: Shine): void {
  const frame = moved(at);
  const w = wide / 2;
  const [low, eave] = [high * 0.14, high * 0.66];
  layLathe(t.solid, frame, [[0, 0], [w * 0.5, 0], [w * 0.86, low * 0.6], [w * 0.86, low], [0, low]], 6, IRON);
  layLathe(t.shine(id), frame, [[w * 0.58, low], [w * 0.74, eave]], 6, SHINE_TONE);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TURN;
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const rib: Frame = (x, y, z) => frame(s * (w * (0.62 + 0.17 * ((y - low) / (eave - low))) + z) + c * x, y, c * (w * (0.62 + 0.17 * ((y - low) / (eave - low))) + z) - s * x);
    t.solid.box(rib, 0, (low + eave) / 2, 0, w * 0.14, eave - low, w * 0.14, IRON_LIGHT);
  }
  layLathe(t.solid, frame, [[0, eave], [w, eave], [w, eave + high * 0.05], [w * 0.4, high * 0.88], [w * 0.16, high * 0.92], [w * 0.16, high], [0, high]], 6, (band) => (band === 1 ? GOLD : IRON));
}

/** a string between two lamps of a garland */
export function layWire(t: Trims, from: V, to: V): void {
  const [dx, dz] = [to[0] - from[0], to[2] - from[2]];
  const long = Math.hypot(dx, dz) || 1;
  const side: V = [(-dz / long) * 0.025, 0, (dx / long) * 0.025];
  const p = (end: V, s: number, up: number): V => [end[0] + side[0] * s, end[1] + up, end[2] + side[2] * s];
  const ring = [[-1, -0.02], [1, -0.02], [0, 0.03]] as const;
  ring.forEach(([s, up], i) => {
    const [s1, up1] = ring[(i + 1) % 3];
    t.solid.quad(p(from, s, up), p(to, s, up), p(to, s1, up1), p(from, s1, up1), IRON);
    t.solid.quad(p(from, s1, up1), p(to, s1, up1), p(to, s, up), p(from, s, up), IRON);
  });
}

const ROW = 0.5;
const SCALE_WIDE = 0.66;
const LIFT = 0.08;
const RIBS = 8;
const TONGUE: readonly (readonly [number, number])[] = [[-1, 0.42], [-0.72, 0.12], [0, -0.06], [0.72, 0.12], [1, 0.42]];

/**
 * a dome of scales: a gold band at its foot, gold ribs up to a gold cup, and stars that shine between the ribs. `slit` leaves it open toward the north, with gold edges, for a telescope;
 * `share` is how much of it stands yet, from the foot up, while it grows
 */
export function layDome(t: Trims, at: V, radius: number, high: number, hex: number, slit = false, share = 1): void {
  const tones = roofTones(hex);
  const dark = tones[0].clone().lerp(NIGHT, 0.5);
  const frame = moved(at);
  const foot = 0.42;
  const tall = high - foot;
  /** a point of the dome: the turn, how far up its arc (0 the foot, 1 the top), how far over it */
  const on = (a: number, s: number, over: number): V => {
    const f = (Math.min(1, s) * Math.PI) / 2;
    const r = Math.cos(f) * radius + Math.cos(f) * over;
    return frame(Math.sin(a) * r, foot + Math.sin(f) * tall + Math.sin(f) * over, Math.cos(a) * r);
  };
  layLathe(t.solid, frame, [[radius + 0.02, 0], [radius + 0.2, 0], [radius + 0.24, foot * 0.4], [radius + 0.14, foot], [radius - 0.1, foot + 0.02]], 32, (band) => (band === 2 ? GOLD_DEEP : GOLD));
  const arc = (Math.PI / 2) * ((radius + tall) / 2);
  const half = 0.42;
  const open = (a: number, s: number, more: number): boolean => slit && s > 0.1 && s < 0.86 && Math.abs(Math.sin(a)) * Math.cos((s * Math.PI) / 2) * radius < half + more && Math.cos(a) < 0;
  const [sides, bands] = [32, 10];
  for (let k = 0; k < bands * share; k++)
    for (let i = 0; i < sides; i++) t.solid.quad(on((i / sides) * TURN, k / bands, 0), on(((i + 1) / sides) * TURN, k / bands, 0), on(((i + 1) / sides) * TURN, (k + 1) / bands, 0), on((i / sides) * TURN, (k + 1) / bands, 0), slit ? NIGHT : dark);
  const step = ROW / arc;
  const edge = dark.clone().lerp(NIGHT, 0.3);
  for (let row = 0, s = 0.01; s < 0.93 && s <= share; row++, s += step) {
    const around = Math.cos((s * Math.PI) / 2) * radius;
    const n = Math.max(8, Math.round((TURN * around) / SCALE_WIDE));
    const wide = (Math.PI / n) * 1.03;
    const top = Math.min(0.99, s + step * 1.35);
    for (let i = 0; i < n; i++) {
      const a = ((i + (row % 2) * 0.5) / n) * TURN;
      if (open(a, s, SCALE_WIDE * 0.45)) continue;
      const tone = tones[(i * 7 + row * 5 + ((i * row) % 3)) % tones.length];
      const low = TONGUE.map(([x, y]) => on(a + x * wide, s + y * step, LIFT + (1 - Math.abs(x)) * 0.03));
      const under = TONGUE.map(([x, y]) => on(a + x * wide, s + y * step, 0));
      const [tl, tr, tm] = [on(a - wide, top, 0.015), on(a + wide, top, 0.015), on(a, top, 0.025)];
      t.solid.quad(low[0], low[1], low[2], tl, tone);
      t.solid.quad(tl, low[2], tm, tl, tone);
      t.solid.quad(low[2], low[3], low[4], tr, tone);
      t.solid.quad(tm, low[2], tr, tm, tone);
      for (let k = 0; k + 1 < TONGUE.length; k++) t.solid.quad(under[k], under[k + 1], low[k + 1], low[k], edge, "near");
      for (const k of [0, 2]) t.solid.quad(under[k], under[k + 2], low[k + 2], low[k], edge, "far");
    }
  }
  /** a gold band up the dome, from one height of the arc to another, at a turn that may change on the way */
  const strip = (turn: (s: number) => number, from: number, to: number, width: number, up: number): void => {
    const parts = 10;
    for (let k = 0; k < parts; k++) {
      const [s0, s1] = [from + ((to - from) * k) / parts, from + ((to - from) * (k + 1)) / parts];
      if (s0 > share) return;
      const p = (s: number, way: number, over: number): V => {
        const r = Math.max(0.12, Math.cos((s * Math.PI) / 2) * radius);
        return on(turn(s) + (way * width) / 2 / r, s, over);
      };
      t.solid.quad(p(s0, -1, up), p(s0, 1, up), p(s1, 1, up), p(s1, -1, up), GOLD);
      t.solid.quad(p(s0, -1, 0), p(s0, -1, up), p(s1, -1, up), p(s1, -1, 0), GOLD_DEEP);
      t.solid.quad(p(s0, 1, up), p(s0, 1, 0), p(s1, 1, 0), p(s1, 1, up), GOLD_DEEP);
    }
  };
  for (let i = 0; i < RIBS; i++) strip(() => ((i + 0.5) / RIBS) * TURN, 0, 0.93, 0.15, 0.19);
  if (slit) for (const way of [-1, 1]) strip((s) => Math.PI + Math.asin(Math.min(1, (way * half) / (Math.cos((s * Math.PI) / 2) * radius))), 0.1, 0.8, 0.14, 0.2);
  // the stars: between the ribs, by turns lower and higher
  for (let i = 0; i < RIBS; i++) {
    const a = (i / RIBS) * TURN;
    const s = i % 2 ? 0.28 : 0.5;
    if (s > share || open(a, s, 0.4)) continue;
    const [mid, right, above] = [on(a, s, 0.2), on(a + 0.01, s, 0.2), on(a, s + 0.01, 0.2)];
    const unit = (p: V): V => {
      const d: V = [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]];
      const l = Math.hypot(...d);
      return [d[0] / l, d[1] / l, d[2] / l];
    };
    const [u, v] = [unit(right), unit(above)];
    const n: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    layPlate(t.shine("glow"), (x, y, z) => [mid[0] + u[0] * x + v[0] * y + n[0] * z, mid[1] + u[1] * x + v[1] * y + n[1] * z, mid[2] + u[2] * x + v[2] * y + n[2] * z], starOutline(i % 2 ? 0.34 : 0.27), [-0.08, 0.03], SHINE_TONE);
  }
  if (share >= 1) layLathe(t.solid, frame, [[0.5, high - 0.24], [0.42, high + 0.06], [0.2, high + 0.16], [0, high + 0.18]], 10, GOLD);
}

/**
 * a round gallery about a tower: two courses of stones that step out, a floor, and round its edge a wall with teeth, or posts with a gold rail. `from` is the wall it goes round
 * (0: it is the top of the tower), `radius` its edge, `at` the foot of its lower course
 */
export function layGallery(t: Trims, at: V, from: number, radius: number, rail: boolean): void {
  const round = { x: at[0], z: at[2] };
  const y = at[1];
  const out = [radius - 0.32, radius] as const;
  out.forEach((r, k) => {
    layCourse(t.solid, round, r, y + k * 0.5, 0.5, 0.8, k ? STONES : BELT, 60 + k);
    ledge(t.solid, round, (k ? out[0] : Math.max(from, 2)) - 0.12, r, y + k * 0.5, -1);
  });
  const floor = y + 1;
  ledge(t.solid, round, from, radius, floor, 1, STONES[1]);
  if (!rail) {
    const [wall, teeth, inner] = [0.45, 0.5, radius - 0.36];
    layCourse(t.solid, round, radius - 0.02, floor, wall, 0.8, BELT, 62);
    layLathe(t.solid, moved([at[0], floor, at[2]]), [[radius - 0.04, wall], [inner, wall], [inner, 0]], 32, BELT[1]);
    const many = 14;
    for (let i = 0; i < many; i++) {
      const a = ((i + 0.5) / many) * TURN;
      t.solid.box((x, h, z) => [at[0] + Math.sin(a) * z + Math.cos(a) * x, floor + h, at[2] + Math.cos(a) * z - Math.sin(a) * x], 0, wall + teeth / 2, radius - 0.2, 0.85, teeth, 0.34, BELT[i % BELT.length]);
    }
    return;
  }
  const [mid, high, many] = [radius - 0.22, 0.86, 18];
  for (let i = 0; i < many; i++) {
    const a = (i / many) * TURN;
    layLathe(t.solid, moved([at[0] + Math.sin(a) * mid, floor, at[2] + Math.cos(a) * mid]), [[0.13, 0], [0.13, 0.1], [0.07, 0.2], [0.11, 0.45], [0.07, 0.7], [0.1, high]], 6, BELT[1]);
  }
  layLathe(t.solid, moved([at[0], floor + high, at[2]]), [[mid - 0.13, 0], [mid + 0.13, 0], [mid + 0.15, 0.08], [mid + 0.08, 0.15], [mid - 0.08, 0.15], [mid - 0.15, 0.08], [mid - 0.13, 0]], 36, (band) => (band === 0 ? GOLD_DEEP : GOLD));
}

/** a telescope that looks to the north: `at` is the middle of its tube at the end within the dome */
export function layTelescope(t: Trims, at: V, long: number): void {
  const along: Frame = (x, y, z) => [at[0] + x, at[1] + z, at[2] - y];
  const outline: readonly (readonly [number, number])[] = [[0, 0], [0.26, 0], [0.26, long * 0.34], [0.31, long * 0.34], [0.31, long * 0.38], [0.35, long * 0.38], [0.35, long * 0.84], [0.46, long * 0.86], [0.46, long], [0.38, long], [0.38, long - 0.06]];
  layLathe(t.solid, along, outline, 14, (band) => (band === 2 || band === 3 || band >= 6 ? GOLD : IRON_LIGHT));
  layLathe(t.shine("glowBlue"), along, [[0.38, long - 0.06], [0.2, long - 0.02], [0, long]], 14, SHINE_TONE);
}

const shield = (w: number, h: number): (readonly [number, number])[] => [[0, -h / 2], [w * 0.3, -h * 0.3], [w * 0.47, -h * 0.02], [w / 2, h * 0.42], [w * 0.25, h * 0.38], [0, h / 2], [-w * 0.25, h * 0.38], [-w / 2, h * 0.42], [-w * 0.47, -h * 0.02], [-w * 0.3, -h * 0.3]];

/** a gold shield on a wall, with a star on its dark field; `at` is its middle on the wall */
export function layShield(t: Trims, at: V, way: readonly [number, number], high: number, wide: number): void {
  const frame = onWall(at, way);
  layPlate(t.solid, frame, shield(wide, high), [0, 0.14], GOLD);
  layPlate(t.solid, frame, shield(wide * 0.78, high * 0.78), [0.12, 0.18], NIGHT);
  layPlate(t.shine("glow"), frame, starOutline(Math.min(wide, high) * 0.25), [0.16, 0.24], SHINE_TONE);
}

/** a banner on a wall: a gold rod with balls at its ends, a cloth that ends in two tails with a gold hem, and a star; `at` is the middle of the foot of the cloth */
export function layBanner(t: Trims, at: V, way: readonly [number, number], high: number, wide: number, hex: number): void {
  const frame = onWall([at[0], at[1] + high / 2, at[2]], way);
  const cloth = (w: number, h: number, up: number): (readonly [number, number])[] => [[0, -h / 2 + w * 0.32 + up], [w / 2, -h / 2 + up], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2 + up]];
  layPlate(t.solid, frame, cloth(wide, high, 0), [0, 0.07], GOLD);
  layPlate(t.solid, frame, cloth(wide * 0.84, high, 0.2), [0.05, 0.11], new THREE.Color(hex));
  layPlate(t.shine("glow"), (x, y, z) => frame(x, y + high * 0.12, z), starOutline(wide * 0.27), [0.1, 0.16], SHINE_TONE);
  const rod: Frame = (x, y, z) => frame(y, high / 2 - x, z + 0.08);
  const end = wide / 2 + 0.2;
  layLathe(t.solid, rod, [[0, -end - 0.12], [0.13, -end], [0.08, -end + 0.12], [0.08, end - 0.12], [0.13, end], [0, end + 0.12]], 8, GOLD);
}

/** a straight beam from one point to another, so wide and so high */
function layBeam(faces: Faces, a: V, b: V, wide: number, high: number, colour: THREE.Color): void {
  const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const long = Math.hypot(...d);
  const z: V = [d[0] / long, d[1] / long, d[2] / long];
  const flat = Math.hypot(z[0], z[2]);
  const x: V = flat < 1e-6 ? [1, 0, 0] : [z[2] / flat, 0, -z[0] / flat];
  const y: V = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const mid: V = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const at: Frame = (i, j, k) => [mid[0] + x[0] * i + y[0] * j + z[0] * k, mid[1] + x[1] * i + y[1] * j + z[1] * k, mid[2] + x[2] * i + y[2] * j + z[2] * k];
  faces.box(at, 0, 0, 0, wide, high, long, colour);
  // (the box of the masonry has no back: a beam is seen from both its ends)
  const [w, h, l] = [wide / 2, high / 2, long / 2];
  faces.quad(at(w, -h, -l), at(-w, -h, -l), at(-w, h, -l), at(w, h, -l), colour);
}

/** a roof of two slopes whose ridge runs along x: the middle of the ridge line's foot, how long it is, how high it rises over its front eave, and where it ends to the north and to the south */
export type Gable = { at: V; long: number; high: number; ends: readonly [number, number] };

/**
 * a gable roof of scales, with a ridge, gold-edged boards along its ends and a wall in the triangle of each end. `hides` says whether a place is inside a tower that goes up through the
 * roof, where no scale is laid; `share` is how much of it stands yet
 */
export function layGable(t: Trims, g: Gable, hex: number, hides: (x: number, z: number) => boolean, share = 1): void {
  const tones = roofTones(hex);
  const dark = tones[0].clone().lerp(NIGHT, 0.5);
  const edge = dark.clone().lerp(NIGHT, 0.3);
  const [mid, y, ridge] = g.at;
  const tilt = g.high / (g.ends[1] - ridge);
  const lean = Math.hypot(1, tilt);
  const top = y + g.high;
  const half = g.long / 2;
  for (const side of [1, -1] as const) {
    const reach = side > 0 ? g.ends[1] - ridge : ridge - g.ends[0];
    const slope = reach * lean;
    /** a point of the slope: along the roof, up from the eave, over the scales */
    const on = (u: number, s: number, over: number): V => {
      const d = reach - s / lean;
      return [mid + side * u, top - d * tilt + over / lean, ridge + side * (d + (over * tilt) / lean)];
    };
    const up = slope * share;
    t.solid.quad(on(-half, 0, 0), on(half, 0, 0), on(half, up, 0), on(-half, up, 0), dark);
    t.solid.quad(on(half, 0, -0.12), on(-half, 0, -0.12), on(-half, up, -0.12), on(half, up, -0.12), edge);
    t.solid.quad(on(-half, 0, -0.12), on(half, 0, -0.12), on(half, 0, 0), on(-half, 0, 0), edge);
    const n = Math.round(g.long / SCALE_WIDE);
    const wide = g.long / n;
    for (let row = 0, s = 0.02; s < up - 0.15; row++, s += ROW) {
      const high = Math.min(slope, s + ROW * 1.35);
      for (let i = 0; i <= n; i++) {
        const u = -half + (i + (row % 2) * 0.5) * wide;
        const [x, , z] = on(u, s, 0);
        if (u > half - 0.01 || hides(x, z)) continue;
        const clamp = (v: number): number => Math.max(-half, Math.min(half, v));
        const tone = tones[(i * 7 + row * 5 + ((i * row) % 3)) % tones.length];
        const low = TONGUE.map(([a, b]) => on(clamp(u + (a * wide) / 2), s + b * ROW, LIFT + (1 - Math.abs(a)) * 0.03));
        const under = TONGUE.map(([a, b]) => on(clamp(u + (a * wide) / 2), s + b * ROW, 0));
        const [tl, tr, tm] = [on(clamp(u - wide / 2), high, 0.015), on(clamp(u + wide / 2), high, 0.015), on(u, high, 0.025)];
        t.solid.quad(low[0], low[1], low[2], tl, tone);
        t.solid.quad(tl, low[2], tm, tl, tone);
        t.solid.quad(low[2], low[3], low[4], tr, tone);
        t.solid.quad(tm, low[2], tr, tm, tone);
        for (let k = 0; k + 1 < TONGUE.length; k++) t.solid.quad(under[k], under[k + 1], low[k + 1], low[k], edge, "near");
        for (const k of [0, 2]) t.solid.quad(under[k], under[k + 2], low[k + 2], low[k], edge, "far");
      }
    }
    if (share < 1) continue;
    for (const end of [-1, 1]) {
      const u = end * (half + 0.02);
      layBeam(t.solid, on(u, -0.1, -0.06), on(u, slope, -0.06), 0.2, 0.46, tones[3]);
      layBeam(t.solid, on(u, -0.1, 0.2), on(u, slope, 0.2), 0.28, 0.12, GOLD);
    }
  }
  if (share < 1) return;
  // the ridge: a row of round tiles
  const many = Math.max(1, Math.round(g.long / 0.9));
  for (let i = 0; i < many; i++) {
    const x = mid - half + ((i + 0.5) * g.long) / many;
    if (hides(x, ridge)) continue;
    layBeam(t.solid, [x - g.long / many / 2 + 0.02, top + 0.06, ridge], [x + g.long / many / 2 - 0.02, top + 0.06, ridge], 0.42, 0.3, tones[(i * 3) % tones.length]);
  }
  // the wall in the triangle of each end, a little within the stones of the wall under it
  for (const end of [-1, 1]) {
    const x = mid + end * (half - GABLE_IN);
    const [a, b, c]: V[] = [[x, top - (g.ends[1] - ridge) * tilt, g.ends[1]], [x, top - (ridge - g.ends[0]) * tilt, g.ends[0]], [x, top, ridge]];
    const base = Math.min(a[1], b[1]);
    const [a0, b0]: V[] = [[x, base, a[2]], [x, base, b[2]]];
    if (end > 0) t.solid.quad(a0, b0, b, a, BELT[1]);
    else t.solid.quad(b0, a0, a, b, BELT[1]);
    if (end > 0) t.solid.quad(a, b, c, a, BELT[1]);
    else t.solid.quad(b, a, c, b, BELT[1]);
  }
}
/** how far within the end of a gable roof its wall stands: the roof hangs over it */
const GABLE_IN = 1.14;

/**
 * the glass roof of the greenhouse: two slopes and a slanting end to the west, in white bars. `at` is the middle of its east end at the eave, `long` how far it goes to the west,
 * `half` its half width, `high` how high its ridge is
 */
export function layGlassRoof(t: Trims, at: V, long: number, half: number, high: number): void {
  const [x, y, z] = at;
  const cut = 2;
  const p = (along: number, side: number, up: number): V => [x - along, y + up, z + side];
  const end = long - cut - 0.5;
  const [r0, r1] = [p(0, 0, high), p(end, 0, high)];
  const glass = (a: V, b: V, c: V, d: V): void => {
    t.pane.quad(a, b, c, d, SHINE_TONE);
    t.pane.quad(d, c, b, a, SHINE_TONE);
  };
  const bar = (a: V, b: V, w = 0.14): void => layBeam(t.solid, a, b, w, w, BELT[1]);
  const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  for (const s of [-1, 1]) {
    const [e0, e1, e2] = [p(0, s * half, 0), p(long - cut, s * half, 0), p(long, s * (half - cut), 0)];
    glass(e0, e1, r1, r0);
    glass(e1, e2, r1, e1);
    const many = 5;
    for (let i = 0; i <= many; i++) bar(mix(e0, e1, i / many), mix(r0, r1, i / many));
    for (const k of [0.34, 0.68]) {
      bar(mix(e0, r0, k), mix(e1, r1, k), 0.1);
      bar(mix(e1, r1, k), mix(e2, r1, k), 0.1);
    }
    bar(e0, e1, 0.2);
    bar(e1, e2, 0.2);
    bar(e2, r1);
  }
  const [w0, w1] = [p(long, half - cut, 0), p(long, cut - half, 0)];
  glass(w0, w1, r1, w0);
  bar(w0, w1, 0.2);
  bar(mix(w0, w1, 0.5), r1);
  for (const k of [0.34, 0.68]) bar(mix(w0, r1, k), mix(w1, r1, k), 0.1);
  bar(r0, r1, 0.26);
  // the wall it leans on, at its east end
  t.solid.quad(p(0.02, half, 0), p(0.02, -half, 0), r0, p(0.02, half, 0), BELT[1]);
  t.solid.quad(p(0.02, -half, 0), p(0.02, half, 0), r0, p(0.02, -half, 0), BELT[1]);
}

/**
 * the glass walls of the greenhouse under that roof: a low wall of stone, large panes in white bars and a beam under the eave. `at` is the middle of the east end at the floor;
 * `share` is how much of the height stands yet
 */
export function layGlassWall(t: Trims, at: V, long: number, half: number, high: number, share = 1): void {
  const [x, y, z] = at;
  const cut = 2;
  const foot = 0.9;
  const now = high * share;
  const corners: readonly (readonly [number, number])[] = [[x, z + half], [x - long + cut, z + half], [x - long, z + half - cut], [x - long, z - half + cut], [x - long + cut, z - half], [x, z - half]];
  for (let i = 0; i + 1 < corners.length; i++) {
    const [a, b] = [corners[i], corners[i + 1]];
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const span = Math.hypot(dx, dz);
    /** a point of this side: along it, up, and out of the house */
    const on = (u: number, v: number, out: number): V => [a[0] + (dx * u) / span + (dz * out) / span, y + v, a[1] + (dz * u) / span - (dx * out) / span];
    const way = (span / 2);
    const mid = on(way, 0, 0);
    // (outward is away from the middle of the house)
    const side = Math.sign((mid[0] - (x - long / 2)) * dz - (mid[2] - z) * dx) || 1;
    const p = (u: number, v: number, out: number): V => on(u, v, out * side);
    const low = Math.min(foot, now);
    const stones = Math.max(1, Math.round(span / 1.1));
    for (let k = 0; k < stones; k++) {
      const [u0, u1] = [(k * span) / stones + 0.02, ((k + 1) * span) / stones - 0.02];
      for (const out of [0.12, -0.12]) {
        const q: [V, V, V, V] = [p(u0, 0, out), p(u1, 0, out), p(u1, low, out), p(u0, low, out)];
        t.solid.quad(...q, STONES[k % 2]);
        t.solid.quad(q[3], q[2], q[1], q[0], STONES[k % 2]);
      }
    }
    layBeam(t.solid, p(0, low, 0), p(span, low, 0), 0.4, 0.14, BELT[1]);
    if (now <= foot) continue;
    const pane: [V, V, V, V] = [p(0, foot, 0), p(span, foot, 0), p(span, now, 0), p(0, now, 0)];
    t.pane.quad(...pane, SHINE_TONE);
    t.pane.quad(pane[3], pane[2], pane[1], pane[0], SHINE_TONE);
    const many = Math.max(1, Math.round(span / 1.5));
    for (let k = 1; k < many; k++) layBeam(t.solid, p((k * span) / many, foot, 0), p((k * span) / many, now, 0), 0.12, 0.12, BELT[1]);
    for (const v of [2.5, 4.1]) if (v < now) layBeam(t.solid, p(0, v, 0), p(span, v, 0), 0.1, 0.1, BELT[1]);
    if (share === 1) layBeam(t.solid, p(0, high - 0.14, 0), p(span, high - 0.14, 0), 0.34, 0.26, BELT[1]);
  }
  for (const [cx, cz] of corners) layBeam(t.solid, [cx, y, cz], [cx, y + Math.max(0.1, now), cz], 0.32, 0.32, BELT[1]);
}

const WOOD = [new THREE.Color(0x9a5f34), new THREE.Color(0x8a532c), new THREE.Color(0xa96b3c)] as const;
const WOOD_DARK = new THREE.Color(0x5e3820);

/** a door of boards in a frame, with iron bands, gold studs and a gold ring, alike on both its faces; `at` is the middle of its foot, `way` the way its front looks */
export function layDoor(t: Trims, at: V, way: readonly [number, number], high: number, wide: number, thick: number): void {
  for (const face of [1, -1]) {
    const frame = onWall(at, [way[0] * face, way[1] * face]);
    const front = thick / 2;
    const n = Math.max(2, Math.round(wide / 0.42));
    const one = wide / n;
    for (let i = 0; i < n; i++) t.solid.brick((u, v, out) => frame(u, v, front - 0.04 + out), -wide / 2 + i * one, -wide / 2 + (i + 1) * one, 0, high, WOOD[(i * 2 + (i % 2)) % 3]);
    const rim = Math.min(0.2, wide * 0.12);
    for (const s of [-1, 1]) t.solid.box(frame, s * (wide / 2 - rim / 2), high / 2, front - 0.01, rim, high, 0.1, WOOD_DARK);
    t.solid.box(frame, 0, high - rim / 2, front - 0.01, wide - rim * 2, rim, 0.1, WOOD_DARK);
    for (const k of high > 3 ? [0.16, 0.5, 0.84] : [0.2, 0.78]) {
      t.solid.box(frame, 0, high * k, front, wide - rim * 2, 0.16, 0.08, IRON);
      for (let i = 0; i < n; i++) {
        const u = -wide / 2 + (i + 0.5) * one;
        if (Math.abs(u) < wide / 2 - rim) t.solid.box(frame, u, high * k, front + 0.05, 0.08, 0.08, 0.05, GOLD, Math.PI / 4);
      }
    }
    // the ring hangs on the same edge of the door on both its faces
    const [u, v] = [face * (wide / 2 - rim - Math.min(0.22, wide * 0.16)), high * (high > 3 ? 0.4 : 0.48)];
    const r = Math.min(0.16, wide * 0.13);
    t.solid.box(frame, u, v + r, front + 0.05, 0.1, 0.1, 0.1, GOLD_DEEP);
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) / 10) * TURN;
      t.solid.box(frame, u + Math.cos(a) * r, v + Math.sin(a) * r, front + 0.08, 0.05, (TURN * r) / 10 + 0.02, 0.05, GOLD, a);
    }
  }
}

/** a window with a pointed top in a wall: a frame of stones, a pane that shines by night, white bars and a gold sill; `at` is the middle of its sill on the face of the wall */
export function layPointed(t: Trims, panes: Faces, at: V, way: readonly [number, number], high: number, wide: number): void {
  const frame = onWall(at, way);
  const w = wide / 2;
  const rise = Math.min(high * 0.45, wide * 0.8);
  const spring = high - rise;
  const steps = 7;
  /** the outline of the arch from its right foot to its left one, moved out by so much */
  const arch = (more: number): (readonly [number, number])[] =>
    Array.from({ length: steps * 2 + 1 }, (_, i) => {
      const k = i <= steps ? i / steps : (steps * 2 - i) / steps;
      const side = i <= steps ? 1 : -1;
      return [side * (w + more) * Math.cos((k * Math.PI) / 2) ** 0.8, spring + (rise + more) * Math.sin((k * Math.PI) / 2) ** 1.25] as const;
    });
  // (the blocks of the old window behind it are covered by a plain stone)
  t.solid.quad(frame(-w - 0.02, -0.02, 0.02), frame(w + 0.02, -0.02, 0.02), frame(w + 0.02, high + 0.02, 0.02), frame(-w - 0.02, high + 0.02, 0.02), BELT[0]);
  const inner = arch(0);
  panes.quad(frame(-w, 0, 0.05), frame(w, 0, 0.05), frame(w, spring, 0.05), frame(-w, spring, 0.05), SHINE_TONE);
  for (let i = 0; i + 1 < inner.length; i++) panes.quad(frame(0, spring, 0.05), frame(inner[i][0], inner[i][1], 0.05), frame(inner[i + 1][0], inner[i + 1][1], 0.05), frame(0, spring, 0.05), SHINE_TONE);
  const outer = arch(0.2);
  for (let i = 0; i + 1 < inner.length; i++) {
    const tone = STONES[i % 2];
    const [a, b, c, d] = [inner[i], outer[i], outer[i + 1], inner[i + 1]];
    t.solid.quad(frame(a[0], a[1], 0.18), frame(b[0], b[1], 0.18), frame(c[0], c[1], 0.18), frame(d[0], d[1], 0.18), tone);
    t.solid.quad(frame(b[0], b[1], 0), frame(c[0], c[1], 0), frame(c[0], c[1], 0.18), frame(b[0], b[1], 0.18), tone);
    t.solid.quad(frame(a[0], a[1], 0.18), frame(d[0], d[1], 0.18), frame(d[0], d[1], 0), frame(a[0], a[1], 0), tone);
  }
  const stones = Math.max(1, Math.round(spring / 0.6));
  for (const s of [-1, 1]) for (let k = 0; k < stones; k++) t.solid.box(frame, s * (w + 0.1), (spring / stones) * (k + 0.5), 0.09, 0.2, spring / stones - 0.02, 0.19, STONES[(k + (s > 0 ? 1 : 0)) % 2]);
  t.solid.box(frame, 0, high / 2 - 0.05, 0.09, 0.08, high - 0.1, 0.06, BELT[1]);
  const bars = high > 2 ? [0.5, 1] : [1];
  for (const k of bars) t.solid.box(frame, 0, spring * k, 0.085, wide, 0.08, 0.05, BELT[1]);
  t.solid.box(frame, 0, -0.1, 0.13, wide + 0.6, 0.18, 0.3, GOLD);
}

/** the large things of these as the sun sees them, plain, for the map of shadows (the small ones throw none) */
export function trimShade(t: { kind: string; at: V; high: number; wide: number; ends?: readonly [number, number] }): THREE.BufferGeometry[] {
  const [x, y, z] = t.at;
  if (t.kind === "gable" && t.ends) {
    const faces = new Faces();
    const [half, back, front] = [t.wide / 2, t.ends[0], t.ends[1]];
    const low = y + t.high - ((z - back) * t.high) / (front - z);
    const p = (s: number, k: 0 | 1 | 2): V => [x + s * half, k === 0 ? y : k === 1 ? y + t.high : low, k === 0 ? front : k === 1 ? z : back];
    faces.quad(p(-1, 0), p(1, 0), p(1, 1), p(-1, 1), BELT[0]);
    faces.quad(p(1, 2), p(-1, 2), p(-1, 1), p(1, 1), BELT[0]);
    faces.quad(p(1, 0), p(1, 2), p(1, 1), p(1, 0), BELT[0]);
    faces.quad(p(-1, 2), p(-1, 0), p(-1, 1), p(-1, 2), BELT[0]);
    faces.quad(p(-1, 2), p(1, 2), p(1, 0), p(-1, 0), BELT[0]);
    return [faces.geometry()];
  }
  const r = t.wide / 2 - 0.12;
  if (t.kind === "dome") return [new THREE.SphereGeometry(1, 20, 8, 0, TURN, 0, Math.PI / 2).scale(r, t.high - 0.12, r).translate(x, y, z)];
  if (t.kind === "gallery" || t.kind === "balcony") return [new THREE.CylinderGeometry(r, r, 0.8, 24).translate(x, y + 0.5, z)];
  return [];
}

/** the flag on the point of a roof: a pole with a gold ball, and a cloth with two tails that waves (`wave` moves it) */
export function flagShapes(pole: { height: number; thick: number }, cloth: { long: number; high: number }): { pole: THREE.BufferGeometry; cloth: THREE.BufferGeometry } {
  const faces = new Faces();
  const r = pole.thick / 2;
  const at = moved([0, 0, 0]);
  layLathe(faces, at, [[r, -0.6], [r, pole.height]], 7, IRON);
  layLathe(faces, at, [[r, pole.height], [r * 2.4, pole.height + 0.14], [0, pole.height + 0.36]], 7, GOLD);
  const steps = 14;
  const shape = new THREE.PlaneGeometry(cloth.long, cloth.high, steps, 4).translate(cloth.long / 2 + r, 0, 0);
  const p = shape.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const along = (p.getX(i) - r) / cloth.long;
    const up = p.getY(i) / (cloth.high / 2);
    // (it narrows a little toward its end, and the end is cut in between the two tails)
    p.setY(i, p.getY(i) * (1 - along * 0.25));
    p.setX(i, p.getX(i) - Math.max(0, along - 0.6) * (1 - Math.abs(up)) * cloth.long * 0.75);
  }
  return { pole: faces.geometry(), cloth: shape };
}

/** the stuff of the cloth of the flags: it waves from the pole to its end by the time that is given */
export function flagStuff(): { material: THREE.MeshLambertMaterial; time: { value: number } } {
  const time = { value: 0 };
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.flagTime = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float flagTime;")
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = normalize(vec3(-cos(position.x * 2.6 - flagTime * 4.2) * 0.42 * min(1.0, position.x), 0.0, 1.0));")
      .replace("#include <begin_vertex>", "vec3 transformed = position;\ntransformed.z += sin(position.x * 2.6 - flagTime * 4.2) * 0.16 * min(1.0, position.x);\ntransformed.y -= position.x * position.x * 0.03;");
  };
  material.customProgramCacheKey = () => "look-flag";
  return { material, time };
}
