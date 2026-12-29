import { makeRng } from "@/world/rng";
import { drain } from "../../kit/reach";
import { EDGE, HALL } from "./data";
import * as P from "./palette";
import { REACH, SIDES, boxAt, each, floorBy, grown, inHall, levelAt, screeHigh, seams, taken, type Box, type Side, type V } from "./relief";

/**
 * the stones of the walls and the vault of the hall, as shapes (.local/scene-quality.md, the first ban: a stone is no picture laid on a flat sheet). a stone is one of a few cut
 * shapes (a block cut by slanted planes: a bevel all round its face, two or three corners off), each time of its own size, drawn out its own way, turned and leaned a little, and
 * sunk into its wall by a third: what of it is behind the face of the earth is not drawn, and its rim lies on that face. the earth of a wall is a relief (relief.ts): a stone lies
 * on a flat place of it only, at the level of that place, so it is in the earth and never through it.
 *
 * the stones lie thick, and by the beds of the earth: along the edge of a bed are nests (a big stone, a few small ones and pebbles round it) and stripes of pebbles; between the
 * beds are groups along a slanted seam. a stone is of one of three rocks: the brown of the earth, the blue-grey slate, now and then a pale one.
 *
 * where they lie is counted once, from one seed, and is the same on every device. a stone lies in no other thing: not on a root, a vein of crystal, a druse, a cushion of moss, the
 * arch, the stair, the ledge, the scree, where the boards lean, nor in another stone. as high as the hero comes (to `REACH` over the floor by the wall) a stone with the earth it
 * lies on stands less than 0.3 of a block out of its wall, so it needs no body and nobody is held by what is not seen as a hold (walk: `THIN` of hall/bodies.test.ts); higher, and
 * on the vault, it stands out as it is.
 *
 * all of them are one shape (one call). the first `lite` corners of it are every second stone: a weak device draws those only (glow.ts, `hallQuality`).
 */

type Poly = V[];

const SEED = 9041;
/** the cut shapes: each a block from -1 to 1 cut by planes, counted from its own seed; and the plain ones of a pebble (a bevel all round and no more) */
const SHAPE_SEEDS = [311, 742, 1289, 2203] as const;
const PEBBLE_SEEDS = [417, 958, 1601] as const;
/** a bevel of the face of a shape: how far in from the edge it begins, as a share of the half block (least and most), and how much it leans aside */
const BEVEL = { cut: [0.28, 0.62], lean: 0.22, flat: 1 } as const;
/** the bevel of a pebble: so far in and so steep that its four sides go down into the earth, and a small flat top is left: five faces */
const PEBBLE = { cut: [0.72, 0.86], lean: 0.07, flat: 0.5 } as const;
/** a corner cut off a shape: how deep (least and most), how much it leans, and how many of the four corners of the face are cut at the least */
const CORNER = { cut: [0.3, 0.5], lean: 0.3, chance: 0.7 } as const;
/** one slanted cut across the face of a shape, so no face of it is the flat face of a block: how far from the middle, how steep */
const SLANT = { far: [0.72, 0.9], steep: 0.35 } as const;
/** a stone: its length along the wall (a big one, a small one, a pebble), its height and its depth as shares of that, how much it leans, and how much of its depth is in the wall */
const SIZE = { big: [0.6, 1.1], small: [0.2, 0.5], pebble: [0.1, 0.24], vault: [0.45, 0.9], high: [0.55, 0.9], deep: [0.5, 0.75], lean: 0.24, sunk: 1 / 3 } as const;
/** a group: a wall has one to so many square blocks, the vault to more; it has a big stone and so many small ones and pebbles, spread so far along the seam and across it; a seam slopes so much */
const GROUP = { wall: 17, vault: 24, small: [2, 5], pebbles: [2, 5], along: 1.7, across: 0.42, slope: 0.22, tries: 8, loners: 0.35 } as const;
/**
 * along the edge of a bed: from a nest or a stripe to the next is `gap` blocks; `nest` of them are nests and `stripe` stripes of pebbles; a nest has a big stone, so many small
 * ones and pebbles within `along` of it; a stripe is so long and has so many pebbles; how far from the edge a big stone, a small one and a pebble lie (the step of the edge is
 * between)
 */
const SEAM = { from: 1, gap: [1.1, 2.6], nest: 0.55, stripe: 0.4, small: [2, 5], pebbles: [4, 9], along: 1.4, long: [1.6, 3.2], many: [7, 13], big: [0.88, 1.2], smallOff: [0.6, 1], pebbleOff: [0.44, 0.74], tries: 5 } as const;
/** how far a stone keeps from the floor under it, from the corners of the hall and the vault, from another stone and from the scree */
const KEEP = { floor: 0.45, corner: 0.5, top: 0.4, gap: 0.03, scree: 0.12 } as const;
/** the rocks (palette.ts, `STONE_KINDS`): the share of the stones each is of, in their order */
const ROCKS = [0.5, 0.92, 1] as const;
/** the tone of a stone: between the dark and the body of its rock (least and most), each face a little of its own, and dark where it goes into the wall (to `joint` of itself, within `rim` of the wall) */
/** (a face that looks up is lighter by `top`, one that looks down darker by `under`: a stone is seen by its upper face and stands on its own shade) */
const TONE = { mix: [0.6, 1], face: 0.09, joint: 0.34, rim: 0.14, top: 0.55, under: 0.4 } as const;
/** two corners of a cut nearer than this are one */
const SAME = 1e-5;
const BYTE = 255;
const CORNERS = 3;

const add = (a: V, b: V, k: number): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => {
  const long = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};

/** what is left of a shape on the side of a plane where `n · p` is under `d`; `cap`: the cut is closed with a face of its own */
function cut(faces: readonly Poly[], n: V, d: number, cap: boolean): Poly[] {
  const out: Poly[] = [];
  const rim: V[] = [];
  for (const face of faces) {
    const kept: V[] = [];
    face.forEach((p, k) => {
      const q = face[(k + 1) % face.length];
      const [hp, hq] = [dot(n, p) - d, dot(n, q) - d];
      if (hp <= 0) kept.push(p);
      if (hp < 0 !== hq < 0 && hp !== 0 && hq !== 0) {
        const at = add(p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], hp / (hp - hq));
        kept.push(at);
        rim.push(at);
      }
    });
    if (kept.length >= CORNERS) out.push(kept);
  }
  if (cap && rim.length >= CORNERS) {
    // the corners of the cut, each once, in their order round its middle
    const once = rim.filter((p, k) => rim.findIndex((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < SAME) === k);
    const mid: V = [once.reduce((s, p) => s + p[0], 0) / once.length, once.reduce((s, p) => s + p[1], 0) / once.length, once.reduce((s, p) => s + p[2], 0) / once.length];
    const side = unit(cross(n, Math.abs(n[0]) < Math.abs(n[1]) ? [1, 0, 0] : [0, 1, 0]));
    const other = cross(n, side);
    const turn = (p: V): number => Math.atan2(dot(add(p, mid, -1), other), dot(add(p, mid, -1), side));
    if (once.length >= CORNERS) out.push([...once].sort((a, b) => turn(a) - turn(b)));
  }
  return out;
}

/** a block from -1 to 1, as its six faces */
function block(): Poly[] {
  const faces: Poly[] = [];
  for (const axis of [0, 1, 2] as const)
    for (const side of [-1, 1] as const) {
      const [u, v] = [(axis + 1) % CORNERS, (axis + 2) % CORNERS];
      faces.push(
        ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => {
          const p = [0, 0, 0];
          [p[axis], p[u], p[v]] = [side, a, b];
          return [p[0], p[1], p[2]] as const;
        }),
      );
    }
  return faces;
}

/**
 * a cut shape: the block with a bevel along each edge of its face (the third way is out of the wall), some of the corners of the face off, and one slant across it. `plain`: the
 * bevels only (a pebble: it is small, and has few faces)
 */
function shape(seed: number, plain: boolean): Poly[] {
  const rng = makeRng(seed);
  const between = ([low, high]: readonly [number, number]): number => low + rng() * (high - low);
  const lean = (most: number): number => (rng() * 2 - 1) * most;
  let faces = block();
  const bevel = plain ? PEBBLE : BEVEL;
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const n = unit([a + lean(bevel.lean) * Math.abs(b), b + lean(bevel.lean) * Math.abs(a), bevel.flat + lean(bevel.lean)]);
    // (the plane goes through the edge of the face moved in by the bevel)
    const inset = between(bevel.cut);
    faces = cut(faces, n, dot(n, [a * (1 - inset), b * (1 - inset), 1]), true);
  }
  if (plain) return faces;
  for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) {
    if (rng() > CORNER.chance) continue;
    const n = unit([a + lean(CORNER.lean), b + lean(CORNER.lean), 1 + lean(CORNER.lean)]);
    faces = cut(faces, n, dot(n, [a, b, 1]) * (1 - between(CORNER.cut)), true);
  }
  const turn = rng() * Math.PI * 2;
  const slant = unit([Math.cos(turn) * SLANT.steep, Math.sin(turn) * SLANT.steep, 1]);
  return cut(faces, slant, between(SLANT.far), true);
}

const SHAPES: readonly (readonly Poly[])[] = SHAPE_SEEDS.map((seed) => shape(seed, false));
const PEBBLES: readonly (readonly Poly[])[] = PEBBLE_SEEDS.map((seed) => shape(seed, true));

/** a stone as it is drawn: its faces in the hall (each with its tone), the box round it, how far out of its wall it stands (with the earth it lies on), the level of that earth, its rock */
type Stone = { faces: { at: Poly; n: V; tone: number }[]; mix: number; rock: number; box: Box; side: Side["name"]; out: number; level: number; long: number };

/** the stones laid, a nest or a group at a step */
function* laid(): Generator<void, Stone[], void> {
  const rng = makeRng(SEED);
  const between = ([low, high]: readonly [number, number]): number => low + rng() * (high - low);
  const cells = taken(true);
  const stones: Stone[] = [];
  /** a stone of this length at this place of a face of the hall, or null when it would lie in something or on no flat earth; `plain`: it is a pebble */
  const stone = (s: Side, a: number, u: number, long: number, plain: boolean): Stone | null => {
    const shapes = plain ? PEBBLES : SHAPES;
    const half: V = [long / 2, (long / 2) * between(SIZE.high), (long / 2) * between(SIZE.deep)];
    const [turn, leanA, leanU] = [rng() * Math.PI * 2, (rng() * 2 - 1) * SIZE.lean, (rng() * 2 - 1) * SIZE.lean];
    const [mix, which, rocky] = [between(TONE.mix), Math.floor(rng() * shapes.length) % shapes.length, rng()];
    const tones = shapes[which].map(() => 1 + (rng() * 2 - 1) * TONE.face);
    const [c, sn] = [Math.cos(turn), Math.sin(turn)];
    // the shape drawn out, turned on its wall, then leaned along the wall and up it
    const set = (p: V): V => {
      const [x, y, z] = [p[0] * half[0], p[1] * half[1], p[2] * half[2]];
      const [tx, ty] = [x * c - y * sn, x * sn + y * c];
      return [tx + z * leanA, ty + z * leanU, z - tx * leanA - ty * leanU];
    };
    let faces = shapes[which].map((face, k) => ({ at: face.map(set), tone: tones[k] }));
    const all = faces.flatMap((f) => f.at);
    const span = (k: 0 | 1 | 2): [number, number] => [Math.min(...all.map((p) => p[k])), Math.max(...all.map((p) => p[k]))];
    const [sa, su, sw] = [span(0), span(1), span(2)];
    if (a + sa[0] < KEEP.corner || a + sa[1] > s.long - KEEP.corner || u + su[1] > s.high - (s.name === "v" ? KEEP.corner : KEEP.top) || u + su[0] < s.low + (s.name === "v" ? KEEP.corner : 0)) return null;
    // the earth under it is flat, and at one level
    const level = levelAt(s.name, [a + sa[0], a + sa[1]], [u + su[0], u + su[1]]);
    if (level === null) return null;
    // the face of the earth is a third of the way through it; as high as the hero comes it stands out, with its earth, less than a hold
    let wall = sw[0] + (sw[1] - sw[0]) * SIZE.sunk;
    if (s.name !== "v") {
      const floor = floorBy(s, a + sa[0], a + sa[1]);
      if (u + su[0] < floor + KEEP.floor + (screeHigh(s.name, a + sa[0], a + sa[1]) > 0 ? screeHigh(s.name, a + sa[0], a + sa[1]) + KEEP.scree : 0)) return null;
      if (u + su[0] < floor + REACH.high) {
        const may = REACH.out - Math.max(level, 0);
        if (may < REACH.least) return null;
        wall = Math.max(wall, sw[1] - may);
      }
    }
    const out = sw[1] - wall;
    const box = boxAt(s, [a + sa[0], a + sa[1]], [u + su[0], u + su[1]], [Math.min(level, 0), level + out]);
    const near = grown(box, KEEP.gap);
    if (each(near, (cell) => cells.has(cell))) return null;
    if (stones.some((o) => ([0, 1, 2] as const).every((k) => o.box.min[k] < near.max[k] && near.min[k] < o.box.max[k]))) return null;
    // what of it is before the face of the earth, in the hall
    const front = faces.map((f) => ({ ...f, at: cut([f.at], [0, 0, -1], -wall, false)[0] ?? [] })).filter((f) => f.at.length >= CORNERS);
    faces = front.map((f) => ({ at: f.at.map((p) => inHall(s, a + p[0], u + p[1], level + Math.max(0, p[2] - wall))), tone: f.tone }));
    // (every face is turned away from the middle of the whole shape, which may be behind the face of the earth)
    const heart = inHall(s, a, u, level - wall);
    return {
      faces: faces.flatMap((f) => {
        const raw = unit(cross(add(f.at[1], f.at[0], -1), add(f.at[2], f.at[0], -1)));
        const outward = dot(raw, add(f.at[0], heart, -1)) >= 0;
        return [{ at: outward ? f.at : [...f.at].reverse(), n: outward ? raw : ([-raw[0], -raw[1], -raw[2]] as const), tone: f.tone }];
      }),
      mix,
      rock: ROCKS.findIndex((share) => rocky < share),
      box,
      side: s.name,
      out: Math.max(0, level + out),
      level,
      long,
    };
  };
  /** so many stones, each tried a few times at a place `at` gives */
  const some = (s: Side, want: number, tries: number, size: readonly [number, number], plain: boolean, at: () => readonly [number, number]): void => {
    let have = 0;
    for (let k = 0; k < want * tries && have < want; k++) {
      const [a, u] = at();
      const made = stone(s, a, u, between(size), plain);
      if (!made) continue;
      stones.push(made);
      have++;
    }
  };
  for (const s of SIDES) {
    // along the edge of each bed of a wall: nests and stripes of pebbles, on the flat earth over the edge or under it
    for (const seam of seams(s.name)) {
      for (let a = SEAM.from + rng() * SEAM.gap[1]; a < s.long - SEAM.from; a += between(SEAM.gap)) {
        const [kind, over, a0] = [rng(), rng() < 1 / 2 ? 1 : -1, a];
        const by = (da: number, off: readonly [number, number]): readonly [number, number] => [a0 + da, seam(a0 + da) + over * between(off)];
        if (kind < SEAM.nest) {
          some(s, 1, SEAM.tries, SIZE.big, false, () => by((rng() * 2 - 1) * SIZE.small[0], SEAM.big));
          some(s, Math.round(between(SEAM.small)), SEAM.tries, SIZE.small, false, () => by((rng() * 2 - 1) * SEAM.along, SEAM.smallOff));
          some(s, Math.round(between(SEAM.pebbles)), SEAM.tries, SIZE.pebble, true, () => by((rng() * 2 - 1) * SEAM.along, SEAM.pebbleOff));
        } else if (kind < SEAM.nest + SEAM.stripe) {
          const long = between(SEAM.long);
          some(s, Math.round(between(SEAM.many)), SEAM.tries, SIZE.pebble, true, () => by(rng() * long, SEAM.pebbleOff));
        }
        yield;
      }
    }
    // between the beds, and on the vault: groups along a slanted seam
    const groups = Math.round((s.long * (s.high - s.low)) / (s.name === "v" ? GROUP.vault : GROUP.wall));
    for (let g = 0; g < groups; g++) {
      const [a0, u0, slope] = [rng() * s.long, s.low + rng() * (s.high - s.low), (rng() * 2 - 1) * GROUP.slope];
      const big = stone(s, a0, u0, between(s.name === "v" ? SIZE.vault : SIZE.big), false);
      if (big) stones.push(big);
      // (a seam with no big stone has a small one or two, now and then: a loner)
      const want = big ? Math.round(between(GROUP.small)) : rng() < GROUP.loners ? 1 : 0;
      const by = (): readonly [number, number] => {
        const da = (rng() * 2 - 1) * GROUP.along;
        return [a0 + da, u0 + da * slope + (rng() * 2 - 1) * GROUP.across];
      };
      some(s, want, GROUP.tries, SIZE.small, false, by);
      if (big) some(s, Math.round(between(GROUP.pebbles)), GROUP.tries, SIZE.pebble, true, by);
      yield;
    }
  }
  return stones;
}

const LAID: { stones?: Stone[] } = {};
const all = (): Stone[] => (LAID.stones ??= drain(laid()));
/** the stones laid ahead (kit/builder.ts, `warm`): what is laid already takes no step */
export function* stoneWarm(): Generator<void, void, void> {
  if (LAID.stones) return;
  const made = yield* laid();
  LAID.stones ??= made;
}

/** each stone as numbers: its box in the hall, its wall, how far out of it it stands and how long it is (the picture of the room has them: shade.ts) */
export const stoneBoxes = (): { min: V; max: V; side: Side["name"]; out: number; long: number }[] => all().map((s) => ({ min: s.box.min, max: s.box.max, side: s.side, out: s.out, long: s.long }));

const channels = (hex: number): V => [((hex >> 16) & BYTE) / BYTE, ((hex >> 8) & BYTE) / BYTE, (hex & BYTE) / BYTE];

/**
 * the stones as one shape: every face flat, with its own corners (a stone is cut, not round), each corner with its tone, dark at the wall. `lite`: how many of its first numbers of
 * `index` are every second stone
 */
export function stoneSkin(): { position: number[]; normal: number[]; colour: number[]; index: number[]; lite: number } {
  const [position, normal, colour, index]: number[][] = [[], [], [], []];
  const rocks = P.STONE_KINDS.map((rock) => [channels(rock.dark), channels(rock.body)] as const);
  const stones = all();
  const depth = (s: Stone, p: V): number =>
    (s.side === "n" ? p[2] - EDGE.north : s.side === "s" ? EDGE.south - p[2] : s.side === "w" ? p[0] - EDGE.west : s.side === "e" ? EDGE.east - p[0] : HALL.vault - p[1]) - s.level;
  const put = (s: Stone): void => {
    const [dark, body] = rocks[Math.max(0, s.rock)];
    for (const f of s.faces) {
      const first = position.length / CORNERS;
      for (const p of f.at) {
        position.push(p[0], p[1], p[2]);
        normal.push(f.n[0], f.n[1], f.n[2]);
        const joint = TONE.joint + (1 - TONE.joint) * Math.min(1, Math.max(0, depth(s, p)) / TONE.rim);
        const faced = 1 + (f.n[1] > 0 ? TONE.top : TONE.under) * f.n[1];
        for (let k = 0; k < CORNERS; k++) colour.push((dark[k] + (body[k] - dark[k]) * s.mix) * f.tone * joint * faced);
      }
      for (let k = 1; k < f.at.length - 1; k++) index.push(first, first + k, first + k + 1);
    }
  };
  stones.forEach((s, k) => (k % 2 === 0 ? put(s) : undefined));
  const lite = index.length;
  stones.forEach((s, k) => (k % 2 === 1 ? put(s) : undefined));
  return { position, normal, colour, index, lite };
}
