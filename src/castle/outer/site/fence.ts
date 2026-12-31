import { between, makeRng } from "@/world/rng";
import { mountains } from "@/world/sky";
import { treeBlocks } from "@/world/layout";
import { SEA, inFarShore } from "@/world/far";
import { FRONT, ROUND_DRAGONS, dragonsHere, fenceOut, inDragons, onRoadside, wayAt } from "../dragons/plan";
import { CROWN, FENCE, RIVER, RIVER_BEYOND, TREES_APART, WORLD_SEED, type Vec2, type Vec3 } from "./data";
import * as P from "./palette";
import type { Tree } from "./scatter";

/**
 * the wattle fence of the world's edge, as numbers (data.ts, FENCE): nothing here draws. its line is the round of corners, each rounded, swaying a little to either side; posts stand
 * along it, and between two posts a span: a woven sheet with stakes (every second a body, the others painted on the sheet). where the line crosses the river an arch of stone stands
 * over the water, roots hanging from its vault. on the posts hang jars with fireflies and birds' houses; ivy lies on some spans and flowers stand at their feet. a wood stands before
 * the fence and a thicker one behind it. the same seed gives the same fence. heights are from the ground (0).
 *
 * the village is all that its fence goes round, and the fence is whole: the one way out of it is the wicket gate in its west side (FENCE.wicket). behind the gate the road to the dragons
 * goes through the wood between fences of its own, whose line (`woodLine`) is another one (outer/dragons/plan.ts, ROUND_DRAGONS).
 */

/** a stake or a post: its foot on the ground, how wide and high, how it is turned and leans (across the fence, along it), its tone, whether its top is cut the other way */
export type Stake = { at: Vec2; wide: number; high: number; yaw: number; lean: Vec2; tone: number; post: boolean };
/** the woven sheet between two posts: from, to, how many times the painting of two stakes goes along it */
export type Span = { a: Vec2; b: Vec2; periods: number };
/** a hanging of ivy: a flat piece from a to b at the top of the fence, and where in the painting it begins */
export type Ivy = { a: Vec2; b: Vec2; from: number };
/** a box: its middle, its size, the turn about the upright, the tilt (about its own depth), its colour */
export type Piece = { at: Vec3; size: Vec3; yaw: number; roll: number; colour: number };
export type Arch = { a: Vec2; b: Vec2; middle: Vec2 };
/** the wicket gate: the feet of its two posts, the way from the first to the second, the way out of the village, and for each leaf its hinge and how long it is */
export type Wicket = { posts: [Vec2, Vec2]; along: Vec2; out: Vec2; hinges: [Vec2, Vec2]; long: number };
export type Fence = {
  /** the line itself, a point every quarter of a block, closed (the last is next to the first); and the line's posts and the piers of its arches in their order: what stops the walk is put by these */
  line: Vec2[];
  wicket: Wicket | null;
  knots: Vec2[];
  stakes: Stake[];
  spans: Span[];
  ivy: Ivy[];
  pieces: Piece[];
  /** what shines: the hearts and the glows of the jars, the water under an arch */
  glows: Piece[];
  jars: Vec3[];
  houses: Vec3[];
  arches: Arch[];
  trees: { inner: Tree[]; outer: Tree[] };
};

const STEP = 0.25;
const CURVE_STEPS = 10;
/** no tree of the edge stands nearer than this to the settlement of the dragons */
const DRAGONS_CLEAR = 4;
const far = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mix = (a: Vec2, b: Vec2, t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** the turn about the upright that lays a box's own x along a direction of the ground */
const yawOf = (d: Vec2): number => Math.atan2(-d[1], d[0]);

/** a closed line walked again in equal steps */
function resample(points: readonly Vec2[], step: number): Vec2[] {
  const closed = [...points, points[0]];
  let total = 0;
  for (let i = 1; i < closed.length; i++) total += far(closed[i - 1], closed[i]);
  const count = Math.round(total / step);
  const each = total / count;
  const out: Vec2[] = [];
  let [i, done] = [1, 0];
  for (let n = 0; n < count; n++) {
    const want = n * each;
    while (i < closed.length - 1 && done + far(closed[i - 1], closed[i]) < want) done += far(closed[i - 1], closed[i++]);
    const length = far(closed[i - 1], closed[i]);
    out.push(mix(closed[i - 1], closed[i], length > 0 ? (want - done) / length : 0));
  }
  return out;
}

/** whether a point is inside a closed line */
export function insideLine(line: readonly Vec2[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
    const [a, b] = [line[i], line[j]];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

/** the line of the village's fence, closed */
export const fenceLine = (): Vec2[] => lineOf(FENCE.corners);
/** the line round the wood road and the walked part of the dragons' mountain, closed (the new look only): it begins inside the village's fence, which it meets on both sides of the wicket gate */
export const woodLine = (): Vec2[] | null => (dragonsHere() ? lineOf(ROUND_DRAGONS) : null);
/** whether a point of the village's fence is in the opening of the wicket gate */
export const inWicket = (p: Vec2): boolean => dragonsHere() && Math.abs(p[0] - FENCE.wicket.x) < WICKET_DEEP && Math.abs(p[1] - FENCE.wicket.z) < FENCE.wicket.half;
const WICKET_DEEP = 2;

/** a closed line by its corners: they are rounded, then it is swayed to either side by two slow waves that close on themselves */
function lineOf(corners: readonly Vec3[]): Vec2[] {
  const rough: Vec2[] = [];
  corners.forEach(([x, z, r], i) => {
    const prev = corners[(i + corners.length - 1) % corners.length];
    const next = corners[(i + 1) % corners.length];
    const from = mix([x, z], [prev[0], prev[1]], r / far([x, z], [prev[0], prev[1]]));
    const to = mix([x, z], [next[0], next[1]], r / far([x, z], [next[0], next[1]]));
    for (let k = 0; k <= CURVE_STEPS; k++) {
      const t = k / CURVE_STEPS;
      rough.push(mix(mix(from, [x, z], t), mix([x, z], to, t), t));
    }
  });
  const even = resample(rough, STEP);
  const n = even.length;
  const length = n * STEP;
  const turns = FENCE.waves.map((w) => Math.round(length / w));
  const swayed = even.map((p, i): Vec2 => {
    const [a, b] = [even[(i + n - 1) % n], even[(i + 1) % n]];
    const d = far(a, b) || 1;
    const across: Vec2 = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
    const turn = (i / n) * Math.PI * 2;
    const off = FENCE.sway * (0.65 * Math.sin(turn * turns[0]) + 0.35 * Math.sin(turn * turns[1] + 1.3));
    return [p[0] + across[0] * off, p[1] + across[1] * off];
  });
  return resample(swayed, STEP);
}

/**
 * where the fence is left out: along the shore of the sea of the east (world/far.ts, SEA; the orchestrator's word of 29.12.2026: the east edge of the world is the shore). the points of
 * its east side between the sea's north shore and its south one; the fence ends at a post at each end of the run
 */
const SHORE_ROUND = { x: 4, north: 2 } as const;
export const onShore = (p: Vec2): boolean => p[0] > SEA.west - SHORE_ROUND.x && p[1] > SEA.north - SHORE_ROUND.north && p[1] < SEA.south;
const WATER = [...RIVER, ...RIVER_BEYOND];
const inWater = (p: Vec2, round: number): boolean => WATER.some((r) => p[0] > r.x0 - round && p[0] < r.x1 + round && p[1] > r.z0 - round && p[1] < r.z1 + round);
/** the steps of the world's mountains as the ground each covers */
const SLABS = mountains(WORLD_SEED).map((s) => ({ x0: s.x - s.w / 2, x1: s.x + s.w / 2, z0: s.z - s.d / 2, z1: s.z + s.d / 2 }));
const onMountain = (p: Vec2, round: number): boolean => SLABS.some((s) => p[0] > s.x0 - round && p[0] < s.x1 + round && p[1] > s.z0 - round && p[1] < s.z1 + round);
/** the feet of the mountains (the lowest step of each range), for whoever asks where the grey slopes begin */
export const mountainFeet = (): { x0: number; x1: number; z0: number; z1: number }[] => mountains(WORLD_SEED).filter((s) => s.y < s.h).map((s) => ({ x0: s.x - s.w / 2, x1: s.x + s.w / 2, z0: s.z - s.d / 2, z1: s.z + s.d / 2 }));

/** a line of the fence with what is asked of it: a point by its number, the way inward at it (across the line, to the side that is inside), and where the fence is left out */
type Line = { points: Vec2[]; at: (i: number) => Vec2; inward: (i: number) => Vec2; shore: boolean[] };
function told(points: Vec2[], left: (p: Vec2) => boolean): Line {
  const n = points.length;
  const at = (i: number): Vec2 => points[((i % n) + n) % n];
  const inward = (i: number): Vec2 => {
    const [a, b] = [at(i - 2), at(i + 2)];
    const d = far(a, b) || 1;
    const across: Vec2 = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
    const p = at(i);
    return insideLine(points, p[0] + across[0], p[1] + across[1]) ? across : [-across[0], -across[1]];
  };
  return { points, at, inward, shore: points.map(left) };
}

/** the posts of the wicket gate as they stand in the line of the village's fence, on both sides of its opening; the beam over them, and on it a board with the paw of a dragon: the way goes to them */
function wicketOf(out: Fence, [a, b]: readonly [Vec2, Vec2], inn: Vec2): Wicket {
  const { post, beam, over, leaf } = FENCE.wicket;
  const long = far(a, b);
  const along: Vec2 = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const away: Vec2 = [-inn[0], -inn[1]];
  const yaw = yawOf(along);
  const middle = mix(a, b, 1 / 2);
  /** a box by its place in the gate: along it from its middle, how high, how far to the inside */
  const box = (t: number, y: number, d: number, size: Vec3, colour: number, roll = 0): void =>
    void out.pieces.push({ at: [middle[0] + along[0] * t + inn[0] * d, y, middle[1] + along[1] * t + inn[1] * d], size, yaw, roll, colour });
  for (const p of [a, b]) out.stakes.push({ at: p, wide: post[0], high: post[1], yaw, lean: [0, 0], tone: P.FENCE.tones[0], post: true });
  const top = post[1] + beam[1] / 2 - FENCE.stake.cut;
  box(0, top, 0, [long + over * 2, beam[1], beam[0]], P.FENCE.knob);
  box(0, top + beam[1] / 2 + 0.05, 0, [long + over * 2 + 0.24, 0.1, beam[0] + 0.2], P.FENCE.cap);
  // a brace in either corner, and the board, which stands over the beam on two feet: nothing hangs in the opening, where the camera goes behind the hero
  for (const s of [-1, 1]) box(s * (long / 2 - 0.5), post[1] - 0.5, 0, [0.95, 0.16, 0.16], P.FENCE.cap, (-s * Math.PI) / 4);
  const roof = top + beam[1] / 2 + 0.1;
  const B = { wide: 1.3, high: 0.62, y: roof + 0.2 + 0.62 / 2 };
  for (const s of [-1, 1]) box((s * B.wide) / 3, roof + 0.12, 0, [0.12, 0.24, 0.08], P.FENCE.lid);
  box(0, B.y, 0, [B.wide, B.high, 0.1], P.FENCE.rodLight);
  for (const side of [-1, 1]) {
    box(0, B.y - 0.1, side * 0.06, [0.3, 0.22, 0.05], P.FENCE.stakeDark);
    for (const [t, y] of [[-0.24, 0.1], [0, 0.17], [0.24, 0.1]] as const) box(t, B.y + y, side * 0.06, [0.12, 0.16, 0.05], P.FENCE.stakeDark);
  }
  const hinge = post[0] / 2 + leaf.play;
  return { posts: [a, b], along, out: away, hinges: [mix(a, b, hinge / long), mix(b, a, hinge / long)], long: long / 2 - hinge - leaf.play / 2 };
}

/** what of the wicket gate stops the hero: the posts, and the leaves as they stand open. they shut only when no one is near, so a shut leaf needs no body */
export function wicketBodies({ wicket }: Fence): { min: Vec3; max: Vec3 }[] {
  if (!wicket) return [];
  const { post, leaf } = FENCE.wicket;
  const box = (from: Vec2, to: Vec2, half: number, high: number): { min: Vec3; max: Vec3 } => ({
    min: [Math.min(from[0], to[0]) - half, 0, Math.min(from[1], to[1]) - half],
    max: [Math.max(from[0], to[0]) + half, high, Math.max(from[1], to[1]) + half],
  });
  const end = (p: Vec2): Vec2 => [p[0] + wicket.out[0] * wicket.long, p[1] + wicket.out[1] * wicket.long];
  return [...wicket.posts.map((p) => box(p, p, post[0] / 2, post[1])), ...wicket.hinges.map((p) => box(p, end(p), leaf.thick / 2, leaf.high))];
}

/** the fence raised along one line: its posts and spans, and its arches over the river. the answer is the posts of the opening of the wicket gate, where the line has one */
function raise(out: Fence, rng: () => number, { points: line, at, inward, shore }: Line): Vec2[] {
  const n = line.length;
  const gateposts: Vec2[] = [];
  const tone = (): number => P.FENCE.tones[Math.floor(rng() * P.FENCE.tones.length)];
  const box = (x: number, y: number, z: number, size: Vec3, colour: number, yaw = 0, roll = 0): void => void out.pieces.push({ at: [x, y, z], size, yaw, roll, colour });

  /* ---------- where the line is over the water: the runs of its points, each an arch; and where it is left out ---------- */
  const wet = line.map((p, i) => shore[i] || inWater(p, FENCE.arch.bank));
  const start = wet.findIndex((w, i) => !w && wet[(i + n - 1) % n]);
  const first = start < 0 ? 0 : start;
  /** the stretches of fence between two arches, as [from, to] in points counted on from `first` (to may be over n) */
  const stretches: [number, number][] = [];
  for (let i = 0; i < n; ) {
    if (wet[(first + i) % n]) {
      i++;
      continue;
    }
    let j = i;
    while (j < n && !wet[(first + j) % n]) j++;
    // the stretch ends on the first point over the water and begins on the last one before: there the piers stand
    stretches.push([first + i - 1, first + j]);
    i = j;
  }

  /* ---------- the posts and the spans of every stretch ---------- */
  let posts = 0;
  let spans = 0;
  for (const [from, to] of stretches) {
    const count = Math.max(1, Math.round(((to - from) * STEP) / FENCE.post.every));
    const knots = Array.from({ length: count + 1 }, (_, k) => Math.round(from + ((to - from) * k) / count));
    knots.forEach((i, k) => {
      const p = at(i);
      out.knots.push(p);
      // a pier of an arch stands at the ends of a stretch that ends at the river; a post everywhere else, and at the end of the fence by the sea
      if (start >= 0 && (k === 0 || k === count) && !shore[((i % n) + n) % n]) return;
      // (the posts of the wicket gate stand on both sides of its opening, and carry no jar and no house)
      if (inWicket(p)) {
        gateposts.push(p);
        return;
      }
      const inn = inward(i);
      const along: Vec2 = [-inn[1], inn[0]];
      out.stakes.push({ at: p, wide: FENCE.post.wide, high: FENCE.post.high + between(rng, -0.08, 0.1), yaw: yawOf(along), lean: [between(rng, -0.02, 0.02), between(rng, -0.02, 0.02)], tone: tone(), post: true });
      const top = out.stakes[out.stakes.length - 1].high;
      box(p[0], top + FENCE.post.cap[1] / 2 - 0.02, p[1], FENCE.post.cap, P.FENCE.cap, yawOf(along));
      const turn = posts++;
      if (turn % FENCE.post.houseEvery === 2) {
        /* a bird's house on the inner side of the post: the body, the round way in, the perch, the roof of two slopes */
        const h = FENCE.house;
        const yaw = Math.atan2(inn[0], inn[1]);
        const side: Vec2 = [Math.cos(yaw), -Math.sin(yaw)];
        const reach = FENCE.post.wide / 2 + h.size[2] / 2;
        const [bx, bz] = [p[0] + inn[0] * reach, p[1] + inn[1] * reach];
        box(bx, h.at + h.size[1] / 2, bz, h.size, P.FENCE.house, yaw);
        const face = reach + h.size[2] / 2;
        box(p[0] + inn[0] * (face + 0.005), h.at + h.size[1] * 0.62, p[1] + inn[1] * (face + 0.005), [h.hole, h.hole, 0.03], P.FENCE.houseDark, yaw);
        box(p[0] + inn[0] * (face + 0.06), h.at + h.size[1] * 0.24, p[1] + inn[1] * (face + 0.06), [0.05, 0.05, 0.14], P.FENCE.houseDark, yaw);
        const roof = P.FENCE.roofs[Math.floor(turn / FENCE.post.houseEvery) % P.FENCE.roofs.length];
        const slope = 0.7;
        const half = (h.roof[0] * Math.cos(slope)) / 2 - 0.01;
        const lift = h.at + h.size[1] + (h.roof[0] * Math.sin(slope)) / 2 - 0.03;
        for (const s of [-1, 1]) box(bx + side[0] * half * s + inn[0] * 0.03, lift, bz + side[1] * half * s + inn[1] * 0.03, h.roof, roof, yaw, -slope * s);
        out.houses.push([bx, h.at, bz]);
      } else if (turn % FENCE.post.jarEvery === 0) {
        /* a jar with a firefly: an arm out of the post's top to the inside, a cord, the jar of glass with its lid, and the light in it */
        const j = FENCE.jar;
        const [jx, jz] = [p[0] + inn[0] * j.out, p[1] + inn[1] * j.out];
        const arm = top - 0.22;
        box(p[0] + inn[0] * (j.out / 2 + 0.06), arm, p[1] + inn[1] * (j.out / 2 + 0.06), [j.out + 0.12, 0.08, 0.08], P.FENCE.cap, yawOf(inn));
        const lid = j.hang + j.size[1] / 2;
        box(jx, (arm + lid) / 2, jz, [0.04, arm - lid, 0.04], P.FENCE.lid);
        box(jx, lid + 0.03, jz, [j.size[0] * 0.74, 0.06, j.size[2] * 0.74], P.FENCE.lid, yawOf(inn));
        box(jx, j.hang, jz, j.size, P.FENCE.glass, yawOf(inn));
        out.glows.push({ at: [jx, j.hang, jz], size: [j.core, j.core, j.core], yaw: yawOf(inn), roll: 0, colour: P.FENCE.core });
        out.glows.push({ at: [jx, j.hang, jz], size: [j.halo, j.halo, j.halo], yaw: yawOf(inn), roll: 0, colour: P.FENCE.glow });
        out.jars.push([jx, j.hang, jz]);
      }
    });
    for (let k = 0; k < count; k++) {
      const [a, b] = [at(knots[k]), at(knots[k + 1])];
      const length = far(a, b);
      const along: Vec2 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
      const inn = inward(Math.round((knots[k] + knots[k + 1]) / 2));
      const periods = Math.max(1, Math.round(length / (FENCE.stake.every * 2)));
      out.spans.push({ a, b, periods });
      // the stakes that are bodies stand where the painting of the sheet leaves their places: at every whole turn of it (the painted ones are halfway between)
      for (let s = 1; s < periods; s++) {
        const p = mix(a, b, s / periods);
        out.stakes.push({
          at: [p[0] + inn[0] * between(rng, -0.03, 0.03), p[1] + inn[1] * between(rng, -0.03, 0.03)],
          wide: between(rng, FENCE.stake.wide[0], FENCE.stake.wide[1]),
          high: between(rng, FENCE.stake.high[0], FENCE.stake.high[1]),
          yaw: yawOf(along) + (rng() < 0.5 ? Math.PI : 0) + between(rng, -0.25, 0.25),
          lean: [between(rng, -FENCE.stake.lean, FENCE.stake.lean), between(rng, -FENCE.stake.lean, FENCE.stake.lean)],
          tone: tone(),
          post: false,
        });
      }
      const turn = spans++;
      if (turn % FENCE.ivy.every === 1) {
        /* ivy over the top of the span, on both its sides */
        const long = Math.min(FENCE.ivy.long, length - 0.6);
        const begin = between(rng, 0.3, length - 0.3 - long);
        const from = Math.floor(rng() * 4) / 4;
        for (const s of [-1, 1]) {
          const off: Vec2 = [inn[0] * FENCE.ivy.out * s, inn[1] * FENCE.ivy.out * s];
          const [ia, ib] = [mix(a, b, begin / length), mix(a, b, (begin + long) / length)];
          out.ivy.push({ a: [ia[0] + off[0], ia[1] + off[1]], b: [ib[0] + off[0], ib[1] + off[1]], from: from + (s > 0 ? 0 : 0.5) });
        }
      }
      if (turn % FENCE.bloom.every === 2) {
        /* flowers at the foot of the span, on the inside */
        for (let f = 0; f < FENCE.bloom.count; f++) {
          const p = mix(a, b, between(rng, 0.15, 0.85));
          const off = between(rng, 0.4, 1);
          const [x, z] = [p[0] + inn[0] * off, p[1] + inn[1] * off];
          if (inWater([x, z], 0.3)) continue;
          box(x, 0.2, z, [0.1, 0.4, 0.1], P.BLOOM.stem);
          box(x, 0.55, z, [0.34, 0.3, 0.34], P.BLOOM.heads[(turn + f) % P.BLOOM.heads.length]);
        }
      }
    }
  }

  /* ---------- the arches over the river ---------- */
  if (start >= 0) {
    stretches.forEach(([, to], s) => {
      const next = stretches[(s + 1) % stretches.length][0];
      // the run along the shore of the sea has no arch: the fence ends there at a post
      if (shore[((to % n) + n) % n]) return;
      const [a, b] = [at(to), at(next)];
      const A = FENCE.arch;
      const length = far(a, b);
      const along: Vec2 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
      const yaw = yawOf(along);
      const across: Vec2 = [-along[1], along[0]];
      const middle = mix(a, b, 0.5);
      out.arches.push({ a, b, middle });
      [a, b].forEach((p, e) => {
        box(p[0], A.pier[1] / 2, p[1], A.pier, e === 0 ? P.FENCE.stone : P.FENCE.stoneDark, yaw);
        box(p[0], A.pier[1] + A.cap[1] / 2, p[1], A.cap, P.FENCE.stoneLight, yaw);
        // moss lies on the cap, and a low stone leans on the pier's outer side
        box(p[0] + across[0] * 0.2, A.pier[1] + A.cap[1] + 0.03, p[1] + across[1] * 0.2, [0.6, 0.07, 0.5], P.FENCE.stoneMoss, yaw);
        const away = e === 0 ? -1 : 1;
        box(p[0] + along[0] * 0.75 * away, 0.3, p[1] + along[1] * 0.75 * away, [0.6, 0.6, 0.8], e === 0 ? P.FENCE.stoneDark : P.FENCE.stone, yaw);
      });
      /* the vault: stones side by side from pier to pier, the middle ones higher, the keystone light */
      const inner = length - A.pier[0];
      const stones = A.under.length;
      const tops = A.under.map((u, i) => A.pier[1] + A.cap[1] + (i === (stones - 1) / 2 ? 0.42 : u > A.under[0] ? 0.22 : 0));
      A.under.forEach((under, i) => {
        const p = mix(a, b, (A.pier[0] / 2 + ((i + 0.5) * inner) / stones) / length);
        const key = i === (stones - 1) / 2;
        box(p[0], (under + tops[i]) / 2, p[1], [inner / stones + 0.02, tops[i] - under, A.deep + (key ? 0.14 : i % 2 ? 0.06 : 0)], key ? P.FENCE.stoneLight : i % 2 ? P.FENCE.stone : P.FENCE.stoneDark, yaw);
      });
      box(middle[0] - across[0] * 0.1, tops[(stones - 1) / 2] + 0.03, middle[1] - across[1] * 0.1, [0.5, 0.07, 0.6], P.FENCE.stoneMoss, yaw);
      /* the roots: thin dark ones from the vault down into the water, each a little its own way */
      for (let r = 0; r < A.roots; r++) {
        const f = (r + 0.5 + between(rng, -0.2, 0.2)) / A.roots;
        const under = A.under[Math.min(stones - 1, Math.floor(f * stones))] + 0.12;
        const p = mix(a, b, (A.pier[0] / 2 + f * inner) / length);
        const off = between(rng, -0.22, 0.22);
        const wide = between(rng, A.root[0], A.root[1]);
        const foot = -0.8;
        box(p[0] + across[0] * off, (under + foot) / 2, p[1] + across[1] * off, [wide, under - foot, wide], r % 2 ? P.FENCE.rootLight : P.FENCE.root, yaw + between(rng, -0.4, 0.4), between(rng, -0.1, 0.1));
      }
      out.glows.push({ at: [middle[0], -0.1, middle[1]], size: [inner, 0.05, 2.6], yaw, roll: 0, colour: P.FENCE.water });
    });
  }
  return gateposts;
}

/** the fences counted, by the very list of trees they were counted for */
const fences = new WeakMap<readonly Tree[], Map<number, Fence>>();
/**
 * the fence for a seed. `standing` are the trees that stand already (the site's): a tree of the edge keeps its crown clear of theirs. for the same list of trees it is counted once: the
 * menu, the ground of the walk and the picture of the walk each ask for it (30.12.2026). nobody writes to it
 */
export function fenceOf(standing: readonly Tree[] = [], seed: number = FENCE.seed): Fence {
  const known = fences.get(standing) ?? new Map<number, Fence>();
  fences.set(standing, known);
  const fence = known.get(seed) ?? raiseFence(standing, seed);
  known.set(seed, fence);
  return fence;
}
function raiseFence(standing: readonly Tree[], seed: number): Fence {
  const rng = makeRng(seed);
  const village = fenceLine();
  const wood = woodLine();
  const out: Fence = { line: village, wicket: null, knots: [], stakes: [], spans: [], ivy: [], pieces: [], glows: [], jars: [], houses: [], arches: [], trees: { inner: [], outer: [] } };
  // the village's fence is left out along the shore of the sea and in the opening of its wicket gate; the road's one where it is inside the village's, and along the rock
  const round = told(village, (p) => onShore(p) || inWicket(p));
  const road = wood && told(wood, (p) => fenceOut(p) || insideLine(village, p[0], p[1]));
  const [a, b] = raise(out, rng, round);
  if (a && b) out.wicket = wicketOf(out, [a, b], round.inward(village.indexOf(a)));
  if (road) raise(out, rng, road);

  /* ---------- the wood of the edge: a band before the fence, a thicker one behind it, and the thick wood on both sides of the road to the dragons ---------- */
  const woodRng = makeRng(FENCE.wood.seed);
  const taken: Vec2[] = standing.map((t) => t.at);
  const apart = (p: Vec2): boolean => taken.every((t) => Math.abs(t[0] - p[0]) >= TREES_APART || Math.abs(t[1] - p[1]) >= TREES_APART);
  const lines = road ? [round, road] : [round];
  const nearLine = (p: Vec2, least: number): boolean => lines.some(({ points }) => points.some((q, i) => i % 2 === 0 && far(q, p) < least));
  /** (a tree that the walk may come to is a body, whichever fence it stands behind) */
  const home = (p: Vec2): Tree[] => (lines.some(({ points }) => insideLine(points, p[0], p[1])) ? out.trees.inner : out.trees.outer);
  const walked = FENCE.walked;
  if (road) {
    const { screen } = FENCE.grove;
    for (const at of screen.at) {
      taken.push(at);
      home(at).push({ at, height: screen.height, pink: false, ring: false });
    }
  }
  const bands = [
    [FENCE.wood.inner, round, true],
    [FENCE.wood.outer, round, false],
    ...(road ? [[FENCE.grove.behind, road, false] as const] : []),
  ] as const;
  for (const [band, { points: line, at, inward, shore }, inside] of bands) {
    const n = line.length;
    const each = Math.round(band.every / STEP);
    for (let i = 0; i < n; i += each) {
      for (let k = 0; k < FENCE.wood.tries; k++) {
        const j = i + Math.round(between(woodRng, -each / 2, each / 2));
        const [p, inn] = [at(j), inward(j)];
        const d = between(woodRng, band.near, band.far) * (inside ? 1 : -1);
        const spot: Vec2 = [Math.round(p[0] + inn[0] * d), Math.round(p[1] + inn[1] * d)];
        if (insideLine(line, spot[0], spot[1]) !== inside || nearLine(spot, band.near - 0.5)) continue;
        // a tree before the fence stands on the ground that was not walked before the fence was put: nothing of the village or of the site is there
        if (inside && spot[0] > walked.x0 && spot[0] < walked.x1 && spot[1] > walked.z0 && spot[1] < walked.z1) continue;
        // (the old steps of the western range are not there where the dragons' mountain is, so the wood of its road does not keep off them)
        if ((line !== wood && onMountain(spot, 2)) || inWater(spot, 2) || !apart(spot) || inDragons(spot[0], spot[1], DRAGONS_CLEAR) || onRoadside(spot[0], spot[1], 1)) continue;
        // no tree of the edge stands where the fence is left out, nor on the beach, nor in the sea
        if (shore[((j % n) + n) % n] || [-CROWN, CROWN].some((dx) => [-CROWN, CROWN].some((dz) => inFarShore(WORLD_SEED, spot[0] + dx, spot[1] + dz)))) continue;
        taken.push(spot);
        const heights = "heights" in band ? band.heights : FENCE.wood.heights;
        home(spot).push({ at: spot, height: heights[Math.floor(woodRng() * heights.length)], pink: false, ring: false });
        break;
      }
    }
  }
  /* the trees that stand along the road to the dragons, inside its fence: a row on either side, off the road and its glade */
  if (road) {
    const { grove } = FENCE;
    const groveRng = makeRng(grove.seed);
    const stray = (): number => between(groveRng, -grove.stray, grove.stray);
    for (const side of [-1, 1]) {
      // (the trees of one side stand against the gaps of the other)
      for (let x = FENCE.wicket.x - grove.every * (side > 0 ? 1 : 3 / 2); x > FRONT; x -= grove.every) {
        const { z, slope } = wayAt(x);
        const across = Math.hypot(1, slope);
        const spot: Vec2 = [Math.round(x - (side * grove.row * slope) / across + stray()), Math.round(z + (side * grove.row) / across + stray())];
        if (!insideLine(road.points, spot[0], spot[1]) || nearLine(spot, CROWN + 0.5) || !apart(spot) || inDragons(spot[0], spot[1], DRAGONS_CLEAR) || onRoadside(spot[0], spot[1], 1)) continue;
        taken.push(spot);
        out.trees.inner.push({ at: spot, height: FENCE.wood.heights[Math.floor(groveRng() * FENCE.wood.heights.length)], pink: false, ring: false });
      }
    }
  }
  return out;
}

/* ---------- the trees of the edge as one shape: only the faces that are seen ---------- */

export type Face = { material: "log" | "leaves"; corners: readonly Vec3[] };
const WAYS: readonly Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** the faces of the blocks of these trees that no other block of them covers (the foot of a trunk is on the ground and is not one), each with its corners as they go round seen from outside */
export function treeFaces(trees: readonly Tree[]): Face[] {
  const blocks = trees.flatMap(treeBlocks);
  const key = (x: number, y: number, z: number): string => `${x},${y},${z}`;
  const filled = new Set(blocks.map((b) => key(...b.at)));
  const faces: Face[] = [];
  for (const b of blocks) {
    for (const n of WAYS) {
      if (filled.has(key(b.at[0] + n[0], b.at[1] + n[1], b.at[2] + n[2]))) continue;
      if (b.material === "log" && n[1] === -1 && b.at[1] === 1) continue;
      const up: Vec3 = [0, 1, 0];
      const u: Vec3 = n[1] !== 0 ? [1, 0, 0] : cross(up, n);
      const v: Vec3 = n[1] !== 0 ? cross(n, u) : up;
      const corner = (su: number, sv: number): Vec3 => [0, 1, 2].map((c) => b.at[c] + (n[c] + u[c] * su + v[c] * sv) / 2) as unknown as Vec3;
      faces.push({ material: b.material === "log" ? "log" : "leaves", corners: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)] });
    }
  }
  return faces;
}

const TRIANGLES = { stake: 10, box: 12, flat: 2 } as const;
/** what the fence costs the screen: the things of each kind, and the triangles of them all (the calls are counted by whoever draws it: fenceView.ts) */
export function fenceCost(fence: Fence = fenceOf()): Record<string, number> {
  const faces = treeFaces([...fence.trees.inner, ...fence.trees.outer]).length;
  const flat = fence.spans.length + fence.ivy.length;
  return {
    length: fence.line.length * STEP,
    posts: fence.stakes.filter((s) => s.post).length,
    stakes: fence.stakes.filter((s) => !s.post).length,
    spans: fence.spans.length,
    ivy: fence.ivy.length,
    boxes: fence.pieces.length,
    glows: fence.glows.length,
    jars: fence.jars.length,
    houses: fence.houses.length,
    arches: fence.arches.length,
    treesInner: fence.trees.inner.length,
    treesOuter: fence.trees.outer.length,
    treeFaces: faces,
    trianglesFence: fence.stakes.length * TRIANGLES.stake + (fence.pieces.length + fence.glows.length) * TRIANGLES.box + flat * TRIANGLES.flat,
    trianglesTrees: faces * TRIANGLES.flat,
  };
}
