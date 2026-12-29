import * as P from "./palette";
import { between, makeRng } from "./rng";
import { mountains } from "./sky";
import { GROUND_TOP } from "./vocabulary";

/**
 * what the drawn map of the atlas promises beyond the fence of the world's edge (28.12.2026: what is drawn on the map, the dragons, the monsters and the
 * whales, is seen from the village), as it stands in the world: the sea in the east with its shore of sand and stones, a whale that comes up and spouts, the sea serpent that swims along a dark ridge of rock,
 * and the red dragons that circle over the mountains of the west. all of it is far (no body: the fence is the edge of the walk), a list of flat pieces and of boxes made from a seed and
 * from the time of the world's loop, so the picture draws the land in one batch and what lives in two (farView.ts). nothing of it stands in a mountain or reaches the fence.
 */

export type Flat = { x0: number; x1: number; z0: number; z1: number };
export type FarBox = { at: readonly [number, number, number]; size: readonly [number, number, number]; colour: number };
/** the land that is far: the sheet of the sea in pieces, its dry sand, the boxes on it, and what the sea's picture is told of (the islands it washes and the feet of the ridge's rocks, each by its middle and half sizes on the ground) */
export type FarLand = { sea: Flat[]; sand: Flat[]; boxes: FarBox[]; isles: Flat[]; ridge: Rock[] };
/** a rock of the ridge: the whole blocks it stands on, and its top over the ground (its foot is on the bed of the sea); a `ledge` is low, and is climbed out of the water onto */
export type Rock = Flat & { top: number; ledge: boolean };

/**
 * the level of the sea: the level of the river's water, an eighth of a block under the ground (castle/outer/place.ts, WATER_DROP), so the two are one water. the plain of grass lies over
 * that everywhere, so the sea has a cover at the ground's height that only the depth of the picture knows of, as the river's channel has (castle/outer/water.ts). the dry sand lies a
 * little over the plain
 */
export const SEA_DROP = 0.125;
export const SEA_LEVEL = GROUND_TOP - SEA_DROP;
export const SAND_LEVEL = GROUND_TOP - 0.04;
/** (the cover lies at the level of the sand, so nothing is seen between the edge of the beach and the edge of the cover) */
export const SEA_COVER = SAND_LEVEL;
/**
 * the sea is the east edge of the world (the owner's word of 28.12.2026, the orchestrator's of 29.12: the shore, not a fence). its sheet begins at `west`, where the wattle fence of the
 * east stood (castle/outer/site/data.ts, FENCE: the fence is left out between `north` and `south`, fence.ts), and at `north`, and goes to `far`. a beach of sand `beach` wide lies before
 * it, from the ground that was walked to the water; a strip of sand `sand` wide lies along its north shore, and a rim `rim` wide round the foot of a mountain that stands in it (an
 * island). south of `south` the land comes out to `head` (the fence turns there and its wood stands behind it): a headland. the first `wet` blocks of the sheet are wet sand the water
 * runs up and leaves. under the water the bed goes down from the shore a quarter of a block every `shelf` blocks, to the depth of the river (castle/walk/world.ts). the river of the
 * site ends at the sheet's west edge, between `mouth` (RIVER_BEYOND): there no sand lies, the river's water meets the sea's
 */
export const SEA = { west: 54, north: -34, south: 66, head: 66, far: 700, beach: 10, sand: 3, rim: 1, wet: 0.8, shelf: 1, mouth: [-26.5, -23.5] as readonly [number, number] } as const;
/** the pebbles and the shells of the beach (small: they are walked over as flowers are), and the tufts of grass in the sand (three blades each) */
const STONES = { count: 46, size: [0.2, 0.5] as const, low: 0.5, shellEvery: 3, seed: 61 } as const;
const TUFTS = { count: 26, blade: [0.14, 0.5, 0.14] as const, apart: 0.22, wide: 4, seed: 73 } as const;
/**
 * the ridge of dark rock that closes the lagoon (the "stone wall"; the edge of the walk in the sea, with bodies: no way between two rocks): the line it follows from the north cape to
 * the south one, 28 to 34 blocks from the shore (it keeps west of the feet of the mountains of the east), and its rocks: columns `side` blocks square that stand on the whole blocks the
 * line passes, each `high` over the ground, some with a smaller block on top. at the points of `ledges` low rocks lie on the lagoon's side of it (`ledge` over the ground): one climbs
 * out of the water onto them
 */
export const RIDGE = {
  line: [[55, -35], [60, -31], [72, -30], [84, -26], [88, -14], [88, -6], [79, 0], [76, 8], [76, 22], [81, 30], [81, 52], [76, 60], [66, 64], [55, 65]] as readonly (readonly [number, number])[],
  side: 2,
  // (low: the open sea is seen over it from the beach, her word of 28.12.2026)
  high: [1.5, 3] as const,
  // where the ridge is low, so what swims behind it is seen from the beach: before the whale's water (rocks too high to be jumped onto out of the water, and no low rock beside
  // them), and before the serpent's
  windows: [
    { x0: 74, x1: 82, z0: 1, z1: 29, top: 1.5 },
    { x0: 64, x1: 82, z0: 53, z1: 67, top: 2 },
  ] as readonly (Flat & { top: number })[],
  ledges: [[88, -10], [81, 41], [71, 62]] as readonly (readonly [number, number])[],
  ledge: 0.5,
  bed: 1,
  middle: [68, 15] as const,
  seed: 67,
} as const;

const within = (f: Flat, x: number, z: number): boolean => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1;
const some = (f: Flat): boolean => f.x1 > f.x0 && f.z1 > f.z0;

/** a flat piece with a hole cut out of it: the pieces that are left round the hole */
function minus(f: Flat, hole: Flat): Flat[] {
  if (hole.x0 >= f.x1 || hole.x1 <= f.x0 || hole.z0 >= f.z1 || hole.z1 <= f.z0) return [f];
  const [z0, z1] = [Math.max(f.z0, hole.z0), Math.min(f.z1, hole.z1)];
  return [
    { x0: f.x0, x1: f.x1, z0: f.z0, z1: z0 },
    { x0: f.x0, x1: f.x1, z0: z1, z1: f.z1 },
    { x0: f.x0, x1: Math.min(f.x1, hole.x0), z0, z1 },
    { x0: Math.max(f.x0, hole.x1), x1: f.x1, z0, z1 },
  ].filter(some);
}
const without = (list: Flat[], holes: readonly Flat[]): Flat[] => holes.reduce((left, hole) => left.flatMap((f) => minus(f, hole)), list);

/** the feet of the mountains (the lowest step of each range) on the ground */
export function mountainFeet(seed: number): Flat[] {
  return mountains(seed).filter((s) => s.y < s.h).map((s) => ({ x0: s.x - s.w / 2, x1: s.x + s.w / 2, z0: s.z - s.d / 2, z1: s.z + s.d / 2 }));
}

/** the land that is far: the sheet of the sea in pieces round the islands, the sand of its shore, the stones of the shore and the rocks of the ridge */
export function farLand(seed: number): FarLand {
  const feet = mountainFeet(seed);
  const open: Flat = { x0: SEA.west, x1: SEA.far, z0: SEA.north, z1: SEA.far };
  // the land the sea washes round: the feet of the mountains, each with its rim of sand, and the headland of the south
  const head: Flat = { x0: SEA.west, x1: SEA.head, z0: SEA.south, z1: SEA.far };
  const grown = [...feet.map((f) => ({ x0: f.x0 - SEA.rim, x1: f.x1 + SEA.rim, z0: f.z0 - SEA.rim, z1: f.z1 + SEA.rim })), head];
  const sea = without([open], grown);
  const mouth: Flat = { x0: SEA.west - SEA.beach, x1: SEA.west, z0: SEA.mouth[0], z1: SEA.mouth[1] };
  // the dry sand: the beach, the strip of the north shore and the rims of the islands; a piece is laid only where none lies yet
  const sand: Flat[] = [];
  const beach: Flat = { x0: SEA.west - SEA.beach, x1: SEA.west, z0: SEA.north - SEA.sand, z1: SEA.south };
  const strip: Flat = { x0: SEA.west, x1: SEA.far, z0: SEA.north - SEA.sand, z1: SEA.north };
  const isles = grown.filter((g) => g.x1 > open.x0 && g.z1 > open.z0);
  for (const piece of [beach, strip, ...isles.filter((g) => g !== head)]) sand.push(...without([piece], [...feet, ...sea, head, mouth, ...sand]));

  const boxes: FarBox[] = [];
  const rng = makeRng(seed + STONES.seed);
  for (let i = 0; i < STONES.count; i++) {
    const side = between(rng, STONES.size[0], STONES.size[1]);
    const x = between(rng, beach.x0 + side, beach.x1 + side);
    const z = between(rng, beach.z0 + side, beach.z1 - side);
    const tall = side * between(rng, STONES.low, 1);
    // every third is a shell, pale; no stone lies in the river's mouth
    const colour = i % STONES.shellEvery === 0 ? P.FAR_FOAM : P.FAR_SHORE_STONE[i % P.FAR_SHORE_STONE.length];
    if (z + side > SEA.mouth[0] && z - side < SEA.mouth[1]) continue;
    boxes.push({ at: [x, SAND_LEVEL + tall / 2, z], size: [side, tall, side * between(rng, STONES.low, 1)], colour });
  }
  // the sparse grass of the dunes, the landward part of the beach: tufts of three blades
  const tuft = makeRng(seed + TUFTS.seed);
  for (let i = 0; i < TUFTS.count; i++) {
    const x = between(tuft, beach.x0 + TUFTS.apart, beach.x0 + TUFTS.wide);
    const z = between(tuft, beach.z0 + 1, beach.z1 - 1);
    if (z + 1 > SEA.mouth[0] && z - 1 < SEA.mouth[1]) continue;
    for (const [dx, dz, k] of [[0, 0, 1], [TUFTS.apart, TUFTS.apart / 2, 0.7], [-TUFTS.apart / 2, TUFTS.apart, 0.8]] as const) {
      boxes.push({ at: [x + dx, SAND_LEVEL + (TUFTS.blade[1] * k) / 2, z + dz], size: [TUFTS.blade[0], TUFTS.blade[1] * k, TUFTS.blade[2]], colour: P.MOUNTAIN_HILL[i % 2] });
    }
  }
  // (the rocks of the ridge are drawn as a field of columns, not as boxes: farRock.ts)
  return { sea, sand, boxes, isles, ridge: ridgeOf(seed) };
}

/** the rocks of the ridge: the whole squares its line passes, each joined to the next by a side (so no way is left between two), and the low rocks of its ledges on the lagoon's side */
export function ridgeOf(seed: number): Rock[] {
  const R = RIDGE;
  const rng = makeRng(seed + R.seed);
  const taken = new Set<string>();
  const out: Rock[] = [];
  const add = (i: number, j: number, ledge: boolean): void => {
    const key = `${i},${j}`;
    if (taken.has(key)) return;
    taken.add(key);
    // the heights are in halves of a block; in a window of the ridge a rock is as low as the window
    const tall = Math.round(between(rng, R.high[0], R.high[1]) * 2) / 2;
    const [mx, mz] = [(i + 0.5) * R.side, (j + 0.5) * R.side];
    const top = ledge ? R.ledge : (R.windows.find((f) => within(f, mx, mz))?.top ?? tall);
    out.push({ x0: i * R.side, x1: (i + 1) * R.side, z0: j * R.side, z1: (j + 1) * R.side, top, ledge });
  };
  const cellOf = (x: number, z: number): [number, number] => [Math.floor(x / R.side), Math.floor(z / R.side)];
  let last: [number, number] | null = null;
  for (let s = 1; s < R.line.length; s++) {
    const [a, b] = [R.line[s - 1], R.line[s]];
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 4);
    for (let k = 0; k <= steps; k++) {
      const [i, j] = cellOf(a[0] + ((b[0] - a[0]) * k) / steps, a[1] + ((b[1] - a[1]) * k) / steps);
      // a step to a square that touches the last only at a corner takes the square between them too
      if (last && last[0] !== i && last[1] !== j) add(i, last[1], false);
      add(i, j, false);
      last = [i, j];
    }
  }
  for (const [x, z] of R.ledges) {
    const [i, j] = cellOf(x, z);
    // to the lagoon: along the side the middle of the lagoon is farther by
    const [dx, dz] = [R.middle[0] - x, R.middle[1] - z];
    const [si, sj] = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)];
    for (const along of [-1, 0, 1]) for (const inn of [1, 2]) add(i + si * inn + sj * along, j + sj * inn + si * along, true);
  }
  return out;
}

/** whether a point of the ground is water of the sea (the walk goes into it): in a piece of its sheet */
export function inSea(seed: number, x: number, z: number): boolean {
  return seaOf(seed).some((f) => x >= f.x0 && x < f.x1 && z >= f.z0 && z < f.z1);
}
const SEAS = new Map<number, Flat[]>();
function seaOf(seed: number): Flat[] {
  const known = SEAS.get(seed);
  if (known) return known;
  const made = farLand(seed).sea;
  SEAS.set(seed, made);
  return made;
}

/* ---------- what lives far off ---------- */

/**
 * a box of a far creature is told to the picture by this: whether it shines by itself (eyes, the spout, a flame: drawn with no light on it), its colour, the middle of it, its size, and
 * its turns (about the upright, then nose down, then rolled about its length). every call of `farLife` tells the same boxes in the same order; a box that is not there has no size
 */
/** where the one who is looked at stands on the ground (the hero of the walk): x and z */
export type Eye = readonly [number, number];
export type Put = (lit: boolean, colour: number, x: number, y: number, z: number, w: number, h: number, d: number, yaw: number, pitch: number, roll: number) => void;

const TURN = Math.PI * 2;
const smooth = (t: number): number => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};
/** 0 before `a`, 1 after `b`, smooth between */
const ramp = (a: number, b: number, t: number): number => smooth((t - a) / (b - a));

/**
 * the whale: where it keeps to and how far from there it comes up (a new place every time, from the seed), how often; the pieces of its back from the tail to the head (how wide, how
 * high over the water), each `piece` long and `deep` under the water; how far it glides while it is up. the parts of its time (of 1): it rises, spouts, dives, shows its tail
 */
export const WHALE = {
  // (the water between the low rocks of the ridge's window and the island of the east: it is seen from the beach over the low rocks, side on, for it swims along the ridge, north
  // or south by turns of its luck)
  home: [87, 10] as const,
  roam: [1, 1.5] as const,
  every: 30,
  back: [[3.9, 2.4], [5.1, 3.8], [5.7, 4.6], [5.4, 4.2], [3.9, 2.6]] as readonly (readonly [number, number])[],
  piece: 3.2,
  deep: 2,
  under: 6.5,
  glide: 6,
  rise: [0.05, 0.14] as const,
  spout: [0.17, 0.5] as const,
  dive: [0.55, 0.68] as const,
  tail: [0.64, 0.86] as const,
  nose: 0.4,
  fin: [0.7, 1.6, 2] as const,
  foam: [1, 0.2, 1.6] as const,
  fluke: { high: 5.5, stalk: 1.4, size: [3.2, 0.8, 2] as const, out: 1.8, roll: 0.4 },
  jet: { high: 8, parts: 3, wide: 1.3, thin: 0.2, at: 1, up: [0, 0.14] as const, down: [0.62, 1] as const, spray: 1.1, out: 2, pulse: 0.08, beat: 9 },
  stillAt: 0.33,
  seed: 71,
} as const;

/** where the whale comes up at a time and which way it swims, and the part of its time that has passed */
function whaleAt(seed: number, time: number, still: boolean): { p: number; hx: number; hz: number; yaw: number } {
  const W = WHALE;
  const n = still ? 0 : Math.floor(time / W.every);
  const p = still ? W.stillAt : time / W.every - n;
  const rng = makeRng(seed + W.seed + n);
  const [hx, hz] = [W.home[0] + between(rng, -W.roam[0], W.roam[0]), W.home[1] + between(rng, -W.roam[1], W.roam[1])];
  return { p, hx, hz, yaw: rng() < 0.5 ? 0 : Math.PI };
}

function whale(seed: number, time: number, still: boolean, put: Put): void {
  const W = WHALE;
  const { p, hx, hz, yaw } = whaleAt(seed, time, still);
  const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
  const lift = -W.under * (1 - ramp(W.rise[0], W.rise[1], p) + ramp(W.dive[0], W.dive[1], p));
  const nose = W.nose * Math.sin(Math.PI * ramp(W.dive[0], W.dive[1], p));
  const gone = (ramp(W.rise[0], W.dive[1], p) - 0.5) * W.glide;
  const mid = (W.back.length - 1) / 2;
  W.back.forEach(([wide, high], i) => {
    const along = (i - mid) * W.piece + gone;
    const y = SEA_LEVEL + lift + (high - W.deep) / 2 - (i - mid) * W.piece * Math.sin(nose);
    put(false, P.FAR_WHALE[i % 2], hx + fx * along, y, hz + fz * along, wide, high + W.deep, W.piece, yaw, nose, 0);
    if (i === 1) put(false, P.FAR_WHALE[1], hx + fx * along, y + (high + W.deep + W.fin[1]) / 2, hz + fz * along, W.fin[0], W.fin[1], W.fin[2], yaw, nose, 0);
  });
  // the foam where the back breaks the water: before it, behind it and at its sides, there while the back is up
  const up = ramp(W.rise[0], W.rise[1], p) * (1 - ramp(W.dive[0], W.dive[1], p));
  const reach = (W.back.length * W.piece) / 2;
  const widest = Math.max(...W.back.map((b) => b[0]));
  for (const [along, across, turned] of [[reach, 0, 0], [-reach, 0, 0], [0, widest / 2, 1], [0, -widest / 2, 1]] as const) {
    const [a, c] = [along + gone, across];
    const long = turned ? reach * W.foam[0] : widest;
    put(false, P.FAR_FOAM, hx + fx * a + fz * c, SEA_COVER + W.foam[1] / 2, hz + fz * a - fx * c, turned ? W.foam[2] * up : long * up, W.foam[1] * up, turned ? long * up : W.foam[2] * up, yaw, 0, 0);
  }
  // the tail: it comes up behind where the back went down, stands and slides under
  const t = (p - W.tail[0]) / (W.tail[1] - W.tail[0]);
  const F = W.fluke;
  const shown = t > 0 && t < 1;
  const top = shown ? F.high * Math.sin(Math.PI * t) : 0;
  const back = gone - reach * 0.5;
  const [tx, tz] = [hx + fx * back, hz + fz * back];
  put(false, P.FAR_WHALE[0], tx, SEA_LEVEL + top / 2 - F.stalk, tz, shown ? F.stalk : 0, shown ? top + F.stalk * 2 : 0, shown ? F.stalk : 0, yaw, 0, 0);
  for (const side of [-1, 1]) put(false, P.FAR_WHALE[1], tx + fz * side * F.out, SEA_LEVEL + top - F.size[1], tz - fx * side * F.out, shown ? F.size[0] : 0, shown ? F.size[1] : 0, shown ? F.size[2] : 0, yaw, 0, side * F.roll);
  // the spout: a column of water that shoots up from the head, stands and falls, and the spray at its top that opens out and drops
  const J = W.jet;
  const s = (p - W.spout[0]) / (W.spout[1] - W.spout[0]);
  const blows = s > 0 && s < 1;
  const beat = still ? 0 : Math.sin(time * J.beat);
  const tall = blows ? J.high * ramp(J.up[0], J.up[1], s) * (1 - ramp(J.down[0], J.down[1], s)) * (1 + J.pulse * beat) : 0;
  const head = J.at * W.piece + gone;
  const [jx, jz] = [hx + fx * head, hz + fz * head];
  const foot = SEA_LEVEL + lift + W.back[3][1];
  for (let i = 0; i < J.parts; i++) {
    const wide = blows ? J.wide - i * J.thin : 0;
    put(true, P.FAR_SPOUT[i % 2], jx, foot + ((i + 0.5) * tall) / J.parts, jz, wide, tall / J.parts, wide, yaw, 0, 0);
  }
  const open = ramp(J.up[0], J.down[0], s);
  const drop = ramp(J.down[0], 1, s) * J.high * 0.5;
  for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const size = blows && tall > 0 ? J.spray : 0;
    put(true, P.FAR_SPOUT[(sx + sz + 2) % 2], jx + sx * J.out * open, Math.max(SEA_LEVEL, foot + tall - J.spray * open - drop), jz + sz * J.out * open, size, size, size, yaw, 0, 0);
  }
}

/**
 * the sea serpent: it swims on the village's side of the ridge, `off` blocks from its line, from one end to the other in `swim` seconds of every `every`, the next time the other way,
 * and is under the water for the rest. its body is `links` boxes `step` apart that go over and under the water in a wave (`wave` blocks long, `high` high, turning `rate` a second);
 * every second link has a spike of the crest. the neck lifts the head `head` blocks over the water; the head looks about, and once in its time it looks to the village for a while
 */
export const SERPENT = {
  from: [81, 66] as const,
  to: [70, 78] as const,
  every: 60,
  swim: 42,
  rise: 3.5,
  links: 12,
  step: 1.7,
  long: 1.25,
  thick: 2,
  thin: [0.85, 0.7, 0.55, 0.4] as const,
  wave: 9,
  high: 3.4,
  sunk: 0.6,
  rate: 1.15,
  spike: [0.45, 1.1, 0.9] as const,
  neck: { parts: 4, long: 4.6, lean: -0.6 },
  head: 6.2,
  bob: 0.3,
  skull: [2.4, 1.9, 3] as const,
  snout: [1.8, 1.2, 1.8] as const,
  comb: [0.45, 1.4, 1.9] as const,
  eye: [0.4, 0.6, 0.65] as const,
  eyeAt: [1.21, 0.33, 0.65] as const,
  // (with no one to look at it looks to the low rocks of the ridge's south-east ledge, where one who swam out stands. when it is told where the hero is, `watch`, its head turns to
  // the hero all the time it is up, as far as `most` from the way it swims, if the hero is within `sees` blocks; farther off it looks about)
  look: { turn: 0.55, rate: 0.7, to: [71, 61] as const, from: 18, till: 25, ease: 1.5, most: 2.5, sees: 90 },
  under: 9,
  stillAt: 36,
} as const;

function serpent(time: number, still: boolean, put: Put, eye: Eye | null): void {
  const S = SERPENT;
  const n = still ? 0 : Math.floor(time / S.every);
  const t = still ? S.stillAt : time - n * S.every;
  // the line it swims: behind the ridge, along its south-east bend
  const [rx, rz] = [S.to[0] - S.from[0], S.to[1] - S.from[1]];
  const length = Math.hypot(rx, rz);
  const [dx, dz] = [rx / length, rz / length];
  const [ax, az] = S.from;
  const back = n % 2 === 1;
  const [fx, fz] = back ? [-dx, -dz] : [dx, dz];
  const [sx, sz] = back ? [ax + dx * length, az + dz * length] : [ax, az];
  const gone = (Math.min(t, S.swim) / S.swim) * length;
  const yaw = Math.atan2(fx, fz);
  const up = ramp(0, S.rise, t) * (1 - ramp(S.swim - S.rise, S.swim, t));
  const sink = -(1 - up) * S.under;
  const phase = still ? 0 : time * S.rate;
  const k = TURN / S.wave;
  for (let i = 0; i < S.links; i++) {
    const behind = S.neck.long + (i + 0.5) * S.step;
    // a link that has not yet come to the line's beginning waits deep under it: the serpent comes up out of the deep at the end of the ridge, link after link
    const at = Math.max(0, gone - behind);
    const deep = S.under * ramp(0, -S.step, gone - behind);
    const wave = k * behind + phase;
    const thick = S.thick * (S.thin[i - (S.links - S.thin.length)] ?? 1);
    const y = SEA_LEVEL + sink - deep - S.sunk + S.high * Math.sin(wave) * (thick / S.thick);
    const pitch = Math.atan(S.high * k * Math.cos(wave));
    const [x, z] = [sx + fx * at, sz + fz * at];
    put(false, P.FAR_SERPENT[i % 2], x, y, z, thick, thick, S.step * S.long, yaw, pitch, 0);
    if (i % 2 === 0) put(false, P.FAR_SERPENT_CREST, x, y + (thick + S.spike[1]) / 2, z, S.spike[0], S.spike[1] * (thick / S.thick), S.spike[2], yaw, pitch, 0);
  }
  const headHigh = S.head + (still ? 0 : S.bob * Math.sin(time * S.look.rate * 2));
  const N = S.neck;
  for (let j = 0; j < N.parts; j++) {
    const f = (j + 0.5) / N.parts;
    const at = Math.max(0, gone - N.long * (1 - f));
    put(false, P.FAR_SERPENT[j % 2], sx + fx * at, SEA_LEVEL + sink + headHigh * f * Math.sqrt(f) - S.sunk, sz + fz * at, S.thick * 0.9, headHigh / N.parts + S.thick, S.thick * 0.9, yaw, N.lean, 0);
  }
  // the head: it looks about, and for a while to the village
  const [hx, hz] = [sx + fx * gone, sz + fz * gone];
  const L = S.look;
  const seen = !still && eye !== null && Math.hypot(eye[0] - hx, eye[1] - hz) < L.sees ? eye : null;
  const [ex, ez] = seen ?? L.to;
  const home = Math.atan2(ex - hx, ez - hz);
  const toHome = Math.min(L.most, Math.max(-L.most, Math.atan2(Math.sin(home - yaw), Math.cos(home - yaw))));
  const watching = still || seen ? 1 : ramp(L.from, L.from + L.ease, t) * (1 - ramp(L.till, L.till + L.ease, t));
  const about = still ? 0 : L.turn * Math.sin(time * L.rate);
  const turned = yaw + about * (1 - watching) + toHome * watching;
  const [lx, lz] = [Math.sin(turned), Math.cos(turned)];
  const hy = SEA_LEVEL + sink + headHigh + S.skull[1] / 2;
  put(false, P.FAR_SERPENT[0], hx, hy, hz, S.skull[0], S.skull[1], S.skull[2], turned, 0, 0);
  const nose = (S.skull[2] + S.snout[2]) / 2;
  put(false, P.FAR_SERPENT[1], hx + lx * nose, hy - (S.skull[1] - S.snout[1]) / 2, hz + lz * nose, S.snout[0], S.snout[1], S.snout[2], turned, 0, 0);
  put(false, P.FAR_SERPENT_CREST, hx - lx * S.comb[2] * 0.3, hy + (S.skull[1] + S.comb[1]) / 2, hz - lz * S.comb[2] * 0.3, S.comb[0], S.comb[1], S.comb[2], turned, 0, 0);
  for (const e of [-1, 1]) put(true, P.FAR_SERPENT_EYE, hx + lz * e * S.eyeAt[0] + lx * S.eyeAt[2], hy + S.eyeAt[1], hz - lx * e * S.eyeAt[0] + lz * S.eyeAt[2], S.eye[0], S.eye[1], S.eye[2], turned, 0, 0);
}

/**
 * the far dragons: the red dragon of the castle seen from afar, in its colours and with its build (a long tail, a trunk, a neck with the head carried high, two horns, two wings of
 * skin), each a few boxes. each circles a peak of the west, where the map says "here be dragons": the middle of its round, the round's radius, its height (over every peak it passes),
 * the seconds of a round (the sign is the way it goes), its size and where on the round it begins. every `fire.every` seconds one of them, in turn, breathes a little flame
 */
export const DRAGONS = {
  rounds: [
    // (the peaks are drawn far taller than the steps of sky.ts, farRock.ts: a dragon goes round the main peak of its mountain, over its side peaks and its spurs)
    { at: [-125, -25], radius: 20, high: 46, period: 40, size: 0.85, from: 0.4 },
    { at: [-108, 44], radius: 15, high: 38, period: -31, size: 0.72, from: 2.6 },
    { at: [-95, -82], radius: 16, high: 46, period: 47, size: 0.95, from: 4.4 },
  ] as const,
  /**
   * the pair of the new look, over the mountain the dragons live in (castle/outer/dragons): both fly high round its peaks, far from everything that is walked. every `every` rounds each comes
   * down to a crag of its own (`sit`: its feet there, the way it looks, how many seconds it comes down and goes up), sits there for a round, and flies on; the crags are the tops of the
   * main peak and of the south one. `lands` is when in its time a round that ends in a landing begins
   */
  home: [
    { at: [-290, 0], radius: 55, high: 92, period: 42, size: 1.7, from: 5.4, sit: { at: [-254.5, 74.5, 0.5], yaw: 1.55, ramp: 12, every: 4, lands: 72 } },
    { at: [-300, 0], radius: 72, high: 80, period: -48, size: 1.5, from: 0.55, sit: { at: [-224.5, 51.5, 56.5], yaw: 2.3, ramp: 12, every: 5, lands: 132 } },
  ] as const,
  bob: [1.4, 0.3] as const,
  flap: { rate: 3.9, wide: 0.55, rest: 0.12, tip: 1.5, lag: 0.5, glide: 0.21 },
  sway: { wide: 0.5, rate: 1.9, lag: 0.9 },
  trunk: [1.7, 1.5, 4.2] as const,
  spine: [0.9, 0.3, 4] as const,
  belly: [1.2, 0.25, 3.6] as const,
  tail: [[-3.3, 1.2, 1, 2.6], [-5.6, 0.8, 0.7, 2.2], [-7.5, 0.45, 0.4, 1.8]] as readonly (readonly [number, number, number, number])[],
  neck: [[2.9, 0.35, 1, 1.8], [4.3, 0.9, 0.9, 1.5]] as readonly (readonly [number, number, number, number])[],
  neckLean: -0.3,
  head: { at: [1.2, 5.6] as const, size: [1.3, 1.1, 1.6] as const },
  snout: { at: [1.05, 6.8] as const, size: [0.9, 0.7, 1.1] as const },
  horn: { at: [0.45, 1.95, 5.1] as const, size: [0.22, 0.7, 0.22] as const, lean: 0.5 },
  eye: { at: [0.68, 1.4, 5.9] as const, size: [0.14, 0.32, 0.42] as const },
  wing: { at: [0.85, 0.6, 1] as const, inner: [3.4, 0.22, 3] as const, outer: [3.2, 0.18, 2.2] as const, back: 0.4 },
  fire: { every: 50, at: 20, lasts: 2.4, from: 7.9, step: 1.5, size: [0.8, 1.1, 1.4] as const, flicker: 0.25, beat: 17 },
} as const;

function dragons(time: number, still: boolean, put: Put): void {
  const D = DRAGONS;
  const now = still ? 0 : time;
  const burst = Math.floor(now / D.fire.every);
  const since = now - burst * D.fire.every - D.fire.at;
  D.rounds.forEach((r, n) => {
    const way = Math.sign(r.period);
    const turn = r.from + (now * TURN) / r.period;
    const [ox, oz] = [r.at[0] + r.radius * Math.cos(turn), r.at[1] + r.radius * Math.sin(turn)];
    const oy = r.high + D.bob[0] * Math.sin(now * D.bob[1] + n);
    const yaw = Math.atan2(-Math.sin(turn) * way, Math.cos(turn) * way);
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    const k = r.size;
    /** a box of the dragon by its place in the dragon's own measures: across (to its right), up, along (to its head) */
    const part = (lit: boolean, colour: number, x: number, y: number, z: number, w: number, h: number, d: number, pitch = 0, roll = 0): void =>
      put(lit, colour, ox + (fz * x + fx * z) * k, oy + y * k, oz + (-fx * x + fz * z) * k, w * k, h * k, d * k, yaw, pitch, roll);
    part(false, P.FAR_DRAGON_SIDE[0], 0, 0, 0, D.trunk[0], D.trunk[1], D.trunk[2]);
    part(false, P.FAR_DRAGON_BACK, 0, (D.trunk[1] + D.spine[1]) / 2, 0, D.spine[0], D.spine[1], D.spine[2]);
    part(false, P.FAR_DRAGON_BELLY, 0, -(D.trunk[1] + D.belly[1]) / 2, 0, D.belly[0], D.belly[1], D.belly[2]);
    D.tail.forEach(([z, w, h, d], i) => part(false, i === D.tail.length - 1 ? P.FAR_DRAGON_BACK : P.FAR_DRAGON_SIDE[(i + 1) % 2], D.sway.wide * (i + 1) * Math.sin(now * D.sway.rate - i * D.sway.lag + n), 0, z, w, h, d));
    D.neck.forEach(([z, y, w, d], i) => part(false, P.FAR_DRAGON_SIDE[(i + 1) % 2], 0, y, z, w, w, d, D.neckLean));
    part(false, P.FAR_DRAGON_SIDE[0], 0, D.head.at[0], D.head.at[1], D.head.size[0], D.head.size[1], D.head.size[2]);
    part(false, P.FAR_DRAGON_SIDE[1], 0, D.snout.at[0], D.snout.at[1], D.snout.size[0], D.snout.size[1], D.snout.size[2]);
    for (const e of [-1, 1]) {
      part(false, P.FAR_DRAGON_HORN, e * D.horn.at[0], D.horn.at[1], D.horn.at[2], D.horn.size[0], D.horn.size[1], D.horn.size[2], D.horn.lean);
      part(true, P.FAR_DRAGON_EYE, e * D.eye.at[0], D.eye.at[1], D.eye.at[2], D.eye.size[0], D.eye.size[1], D.eye.size[2]);
      // a wing: the skin by the body and the skin of the tip, which beats wider and a little later
      const F = D.flap;
      const beat = now * F.rate + n;
      const strength = still ? 0 : 1 - F.glide * (1 + Math.sin(now * F.glide + n));
      const a = F.rest + F.wide * Math.sin(beat) * strength;
      const b = F.rest + F.wide * F.tip * Math.sin(beat - F.lag) * strength;
      const W = D.wing;
      const [ix, iy] = [W.at[0] + (Math.cos(a) * W.inner[0]) / 2, W.at[1] + (Math.sin(a) * W.inner[0]) / 2];
      const [tx, ty] = [W.at[0] + Math.cos(a) * W.inner[0], W.at[1] + Math.sin(a) * W.inner[0]];
      part(false, P.FAR_DRAGON_WING[0], e * ix, iy, W.at[2], W.inner[0], W.inner[1], W.inner[2], 0, e * a);
      part(false, P.FAR_DRAGON_WING[1], e * (tx + (Math.cos(b) * W.outer[0]) / 2), ty + (Math.sin(b) * W.outer[0]) / 2, W.at[2] - W.back, W.outer[0], W.outer[1], W.outer[2], 0, e * b);
    }
    // the little flame: three blocks before the mouth, each farther and larger, that flicker and go out
    const X = D.fire;
    const burns = !still && burst % D.rounds.length === n && since > 0 && since < X.lasts;
    const life = since / X.lasts;
    X.size.forEach((size, i) => {
      const lit = burns && life > i / (X.size.length + 1) ? size * Math.sin(Math.PI * life) * (1 + X.flicker * Math.sin(now * X.beat + i)) : 0;
      part(true, P.FAR_FIRE[i], 0, D.snout.at[0], X.from + i * X.step, lit, lit, lit);
    });
  });
}

/** where the whale's back breaks the water at a time, for the foam the sea draws round it: the middle, how far round it the foam lies, and how much of the whale is up (0 to 1) */
export function whaleSpot(seed: number, time: number, still: boolean): readonly [number, number, number, number] {
  const W = WHALE;
  const { p, hx, hz, yaw } = whaleAt(seed, time, still);
  const gone = (ramp(W.rise[0], W.dive[1], p) - 0.5) * W.glide;
  const up = ramp(W.rise[0], W.rise[1], p) * (1 - ramp(W.dive[0], W.dive[1], p));
  return [hx + Math.sin(yaw) * gone, hz + Math.cos(yaw) * gone, (W.back.length * W.piece) / 2, up];
}

/** a great beast of the sea at a time, for the look that draws it as a model: where it is, the way it swims, how far it is under its place, how its nose is turned down, how much of it is up (0 to 1) */
export type BeastAt = { x: number; z: number; yaw: number; sunk: number; nose: number; up: number };

export function whaleNow(seed: number, time: number, still: boolean): BeastAt & { spout: number } {
  const W = WHALE;
  const { p, yaw } = whaleAt(seed, time, still);
  const [x, z, , up] = whaleSpot(seed, time, still);
  const dive = ramp(W.dive[0], W.tail[1], p);
  const s = (p - W.spout[0]) / (W.spout[1] - W.spout[0]);
  const spout = s > 0 && s < 1 ? ramp(W.jet.up[0], W.jet.up[1], s) * (1 - ramp(W.jet.down[0], W.jet.down[1], s)) : 0;
  return { x, z, yaw, sunk: 1 - ramp(W.rise[0], W.rise[1], p) + dive, nose: W.nose * dive, up, spout };
}

/** the serpent with its head where `x` and `z` are; `turn` is how far its head is turned from the way it swims */
export function serpentNow(time: number, still: boolean, eye: Eye | null): BeastAt & { turn: number } {
  const S = SERPENT;
  const n = still ? 0 : Math.floor(time / S.every);
  const t = still ? S.stillAt : time - n * S.every;
  const back = n % 2 === 1;
  const [from, to] = back ? [S.to, S.from] : [S.from, S.to];
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const [fx, fz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length];
  const gone = (Math.min(t, S.swim) / S.swim) * length;
  const [x, z] = [from[0] + fx * gone, from[1] + fz * gone];
  const yaw = Math.atan2(fx, fz);
  const up = ramp(0, S.rise, t) * (1 - ramp(S.swim - S.rise, S.swim, t));
  const L = S.look;
  const seen = !still && eye !== null && Math.hypot(eye[0] - x, eye[1] - z) < L.sees;
  const [ex, ez] = seen && eye ? eye : L.to;
  const home = Math.atan2(ex - x, ez - z);
  const toHome = Math.min(L.most, Math.max(-L.most, Math.atan2(Math.sin(home - yaw), Math.cos(home - yaw))));
  const watching = still || seen ? 1 : ramp(L.from, L.from + L.ease, t) * (1 - ramp(L.till, L.till + L.ease, t));
  return { x, z, yaw, sunk: 1 - up, nose: 0, up, turn: (still ? 0 : L.turn * Math.sin(time * L.rate)) * (1 - watching) + toHome * watching };
}

/** every box of what lives far off at a time of the world's loop; with less motion all of it stands in one pose (the whale up with its spout, the serpent looking to the village).
 * `sea` false leaves the beasts of the sea out: the new look draws them as models (farBeasts.ts) */
export function farLife(seed: number, time: number, still: boolean, put: Put, eye: Eye | null = null, sea = true): void {
  if (sea) {
    whale(seed, time, still, put);
    serpent(time, still, put, eye);
  }
  // (the new look has models for the dragons of the air as well: farFlyers.ts)
  if (sea) dragons(time, still, put);
}

/** a dragon of the air at a time, for the look that draws it as a model: where it is, the way it flies, how its nose is lifted, how it leans into its round, how its wings are lifted (by the
 * body and at the tip), how far through its flame it is (0 to 1; null: it breathes none), and how much it sits on its crag (0: it flies, 1: it sits) */
export type FlyerAt = { x: number; y: number; z: number; yaw: number; nose: number; lean: number; size: number; wing: number; tip: number; flame: number | null; sits: number };
const LEAN = 0.32;
/** how far ahead in time a flyer looks to know its way, in seconds */
const FLYER_AHEAD = 0.1;
/**
 * how a flyer comes down: how high its middle is over its feet (for a dragon of the size 1), how much higher than the straight way it goes in the middle of it, for the last (and the first) part of the
 * way (`fold`) it folds its wings (by the body and at the tip), over which part it turns to the way it sits (`turn`), and that it lifts its nose as it brakes
 */
const LANDS = { feet: 1.15, over: 9, fold: [0.9, 1], turn: [0.5, 0.96], wing: 1.05, tip: -1.35, nose: 0.5, brake: [0.55, 0.95] } as const;
/** how much of the way down to its crag a flyer has come: 0 on its round, 1 on the crag */
function downOf(n: number, now: number): number {
  const { period, sit } = DRAGONS.home[n];
  // (a round may go the other way: its time is told under zero)
  const round = Math.abs(period);
  const t = now % (round * sit.every);
  return ramp(sit.lands, sit.lands + sit.ramp, t) * (1 - ramp(sit.lands + sit.ramp + round, sit.lands + sit.ramp * 2 + round, t));
}
function flyerPlace(n: number, now: number): readonly [number, number, number] {
  const D = DRAGONS;
  const { at, radius, high, period, from, size, sit } = D.home[n];
  const turn = from + (now * TURN) / period;
  const down = downOf(n, now);
  const mixed = (a: number, b: number): number => a + (b - a) * down;
  return [
    mixed(at[0] + radius * Math.cos(turn), sit.at[0]),
    mixed(high + D.bob[0] * Math.sin(now * D.bob[1] + n), sit.at[1] + LANDS.feet * size) + LANDS.over * Math.sin(Math.PI * down),
    mixed(at[1] + radius * Math.sin(turn), sit.at[2]),
  ];
}
export function flyerNow(n: number, time: number, still: boolean): FlyerAt {
  const D = DRAGONS;
  const r = D.home[n];
  const now = still ? 0 : time;
  const down = downOf(n, now);
  const sits = ramp(LANDS.fold[0], LANDS.fold[1], down);
  // (it looks where it flies; on the crag it is turned the way it sits)
  const [x, y, z] = flyerPlace(n, now);
  const [x1, , z1] = flyerPlace(n, now + FLYER_AHEAD);
  const flies = Math.atan2(x1 - x, z1 - z);
  const aside = Math.atan2(Math.sin(r.sit.yaw - flies), Math.cos(r.sit.yaw - flies));
  const yaw = flies + aside * ramp(LANDS.turn[0], LANDS.turn[1], down);
  const beat = now * D.flap.rate + n;
  const brakes = ramp(LANDS.brake[0], LANDS.brake[1], down) * (1 - sits);
  const strength = still ? 0 : (1 - D.flap.glide * (1 + Math.sin(now * D.flap.glide + n))) * (1 - brakes) + brakes * 1.25;
  const burst = Math.floor(now / D.fire.every);
  const since = now - burst * D.fire.every - D.fire.at;
  const folded = (open: number, shut: number): number => open + (shut - open) * sits;
  return {
    x,
    y,
    z,
    yaw,
    nose: LANDS.nose * brakes,
    lean: LEAN * Math.sign(r.period) * (1 - ramp(0, LANDS.brake[0], down)),
    size: r.size,
    sits,
    wing: folded(D.flap.rest + D.flap.wide * Math.sin(beat) * strength, LANDS.wing),
    tip: folded(D.flap.rest + D.flap.wide * D.flap.tip * Math.sin(beat - D.flap.lag) * strength, LANDS.tip),
    flame: !still && burst % D.home.length === n && since > 0 && since < D.fire.lasts ? since / D.fire.lasts : null,
  };
}

/** how many boxes `farLife` tells, lit by the sun and shining by themselves */
export function farCount(seed: number, sea = true): { plain: number; lit: number } {
  const count = { plain: 0, lit: 0 };
  const add = (lit: boolean): void => {
    if (lit) count.lit++;
    else count.plain++;
  };
  farLife(seed, 0, true, add, null, sea);
  return count;
}

/** whether a point of the ground is in the sea or on its sand (for the tests: nothing of the world's own stands there) */
export function inFarShore(seed: number, x: number, z: number): boolean {
  const land = farLand(seed);
  return [...land.sea, ...land.sand].some((f) => within(f, x, z));
}
