import { makeRng } from "@/world/rng";

/**
 * the wood of the hall that has a shape of its own and no painted sheet (.local/scene-quality.md: a thing is its shape, not a picture drawn out over a box; and its manner is
 * that of a toy: plump round forms, a clean colour with a soft change of tone, no noise). two kinds of it are counted here, as numbers only (life.ts and thingsLife.ts draw them):
 *
 * a side of a great root (the two of the far corners, the root the platform and the stair are): no flat face, it is a row of plump swells of unlike widths with a soft fold
 * between two, and a fold sways as it goes up. the swells only go INTO the root from the face of its body (never out of it: nothing stands in it, and its body is the picture),
 * and at the rim of a face they come back to the face, so two faces meet with no slit.
 *
 * a deck: boards one by one, each with its own width, its own clean tone and bevelled edges, a dark slit between two, a board along an open edge, and the ends of the boards
 * seen at the edge. the tops of the boards are the floor (the body is not changed): under them is one dark face, which is what a slit shows.
 */

export type WoodSkin = { position: number[]; normal: number[]; uv: number[]; colour: number[]; index: number[] };
type V = readonly [number, number, number];

/** a side of a root that stands: it looks along `axis` the way of `side`, lies at `at` on that axis, and goes from `a0` to `a1` across and from `y0` to `y1` up */
export type FluteFace = { axis: 0 | 2; side: 1 | -1; at: number; a0: number; a1: number; y0: number; y1: number };
/** a flat face of the same wood (the top of a foot of a root): its four corners, and the way it looks */
export type FlatFace = { at: readonly [V, V, V, V]; n: V };

/**
 * the swells: a corner of the net every `cell` across and every `row` up; a fold is `deep` into the root and the back of a swell `least`; `lobes` swells to a block, their line
 * swaying by `sway` as it goes up (and by `fine` in small); how round a swell is (`round`); within `fade` of the rim of a face it comes back to the face; a face lower or
 * narrower than `flat` is left flat; a fold is as dark as `dark` of the swell
 */
const FLUTE = { cell: 0.13, row: 0.7, deep: 0.085, least: 0.008, lobes: 1.35, sway: 0.28, swayHigh: 0.55, swayAlong: 1.3, fine: 0.12, fineAlong: 3.1, fineHigh: 0.31, round: 0.8, fade: 0.14, flat: 0.6, dark: 0.5, plain: 0.88, apart: 3.7 } as const;

const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: V): V => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};

const empty = (): WoodSkin => ({ position: [], normal: [], uv: [], colour: [], index: [] });

function corner(s: WoodSkin, p: V, n: V, u: number, v: number, tone: number): number {
  s.position.push(...p);
  s.normal.push(...n);
  s.uv.push(u, v);
  s.colour.push(tone, tone, tone);
  return s.position.length / 3 - 1;
}

/** four corners as two pieces, taken round the way that shows them from the side `n` points to */
function quad(s: WoodSkin, k: readonly [number, number, number, number], n: V): void {
  const at = (i: number): V => [s.position[i * 3], s.position[i * 3 + 1], s.position[i * 3 + 2]];
  const facing = dot(cross(sub(at(k[1]), at(k[0])), sub(at(k[2]), at(k[0]))), n);
  if (facing >= 0) s.index.push(k[0], k[1], k[2], k[0], k[2], k[3]);
  else s.index.push(k[0], k[2], k[1], k[0], k[3], k[2]);
}

/** how far into the root a place of a face is, and how much of a swell it is (1 its back, 0 the bottom of a fold) */
function fluteAt(a: number, y: number, phase: number): { deep: number; swell: number } {
  const line = a * FLUTE.lobes + phase + FLUTE.sway * Math.sin(y * FLUTE.swayHigh + a * FLUTE.swayAlong + phase) + FLUTE.fine * Math.sin(a * FLUTE.fineAlong + y * FLUTE.fineHigh);
  const swell = Math.abs(Math.sin(Math.PI * line)) ** FLUTE.round;
  return { deep: FLUTE.least + FLUTE.deep * (1 - swell), swell };
}

/** the swelling sides of the great roots, and their flat tops, as one shape */
export function flutedSkin(faces: readonly FluteFace[], flats: readonly FlatFace[] = []): WoodSkin {
  const s = empty();
  faces.forEach((f, n) => {
    const [wide, high] = [f.a1 - f.a0, f.y1 - f.y0];
    if (wide <= 0 || high <= 0) return;
    const out: V = f.axis === 0 ? [f.side, 0, 0] : [0, 0, f.side];
    const place = (a: number, y: number, deep: number): V => (f.axis === 0 ? [f.at - f.side * deep, y, a] : [a, y, f.at - f.side * deep]);
    if (wide < FLUTE.flat || high < FLUTE.flat) {
      const k = ([[f.a0, f.y0], [f.a1, f.y0], [f.a1, f.y1], [f.a0, f.y1]] as const).map(([a, y]) => corner(s, place(a, y, 0), out, y, a, FLUTE.plain));
      quad(s, [k[0], k[1], k[2], k[3]], out);
      return;
    }
    const [cols, rows] = [Math.max(2, Math.ceil(wide / FLUTE.cell)), Math.max(2, Math.ceil(high / FLUTE.row))];
    const phase = (n * FLUTE.apart) % 1;
    const grid: { p: V; tone: number; a: number; y: number }[][] = [];
    for (let j = 0; j <= rows; j++) {
      const row: (typeof grid)[number] = [];
      for (let i = 0; i <= cols; i++) {
        const [a, y] = [f.a0 + (wide * i) / cols, f.y0 + (high * j) / rows];
        const fade = Math.max(0, Math.min(1, Math.min(a - f.a0, f.a1 - a, y - f.y0, f.y1 - y) / FLUTE.fade));
        const { deep, swell } = fluteAt(a, y, phase);
        row.push({ p: place(a, y, deep * fade), tone: 1 - (1 - FLUTE.dark) * (1 - swell) * fade, a, y });
      }
      grid.push(row);
    }
    const ids = grid.map((row, j) =>
      row.map((c, i) => {
        const across = sub(row[Math.min(cols, i + 1)].p, row[Math.max(0, i - 1)].p);
        const up = sub(grid[Math.min(rows, j + 1)][i].p, grid[Math.max(0, j - 1)][i].p);
        const n0 = unit(cross(across, up));
        const normal: V = dot(n0, out) >= 0 ? n0 : [-n0[0], -n0[1], -n0[2]];
        // (its place on the sheet of bark: the furrows of the sheet go up the root, and each side has the sheet from another place of it)
        return corner(s, c.p, normal, c.y / BARK_LAY.blocks + n * BARK_LAY.apart, c.a / BARK_LAY.blocks + n * BARK_LAY.apart, c.tone);
      }),
    );
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) quad(s, [ids[j][i], ids[j][i + 1], ids[j + 1][i + 1], ids[j + 1][i]], out);
  });
  for (const f of flats) {
    const k = f.at.map((p) => corner(s, p, f.n, p[0] / BARK_LAY.blocks, p[2] / BARK_LAY.blocks, FLUTE.plain));
    quad(s, [k[0], k[1], k[2], k[3]], f.n);
  }
  return s;
}

/** shapes as one shape */
export function joinSkins(...skins: readonly WoodSkin[]): WoodSkin {
  const s = empty();
  for (const k of skins) {
    const first = s.position.length / 3;
    for (const v of k.position) s.position.push(v);
    for (const v of k.normal) s.normal.push(v);
    for (const v of k.uv) s.uv.push(v);
    for (const v of k.colour) s.colour.push(v);
    for (const v of k.index) s.index.push(first + v);
  }
  return s;
}

/* ---------- a great root that is round ---------- */

/** the sheet of bark (bark.ts) is `blocks` blocks across; two shapes have it from places `apart` of it from one another */
const BARK_LAY = { blocks: 4, apart: 0.37 } as const;

/**
 * a great root that grows down a corner of the hall: the corner (`x`, `z`), the ways out of it into the hall, the heights of its rows of corners (the first on the floor, the
 * last in the vault), and how far it reaches out of its corner at a share of its quarter turn and a height, with how much of a swell the place is (roots.ts, `pillarReach`)
 */
export type Trunk = { x: number; z: number; sx: 1 | -1; sz: 1 | -1; heights: readonly number[]; reach(t: number, y: number): { reach: number; swell: number } };

/** the net of a great root: `cols` pieces to its quarter turn; a fold is as dark as `dark` of a swell; the sheet of bark goes round it as over `girth` blocks */
const TRUNK_NET = { cols: 30, dark: 0.45, girth: 2.25 } as const;

/** the great roots of the corners as one shape: round, of swells and folds, a flaring foot of toes; its first and last columns lie in the two walls */
export function trunkSkin(trunks: readonly Trunk[]): WoodSkin {
  const s = empty();
  trunks.forEach((k, n) => {
    const grid = k.heights.map((y) =>
      Array.from({ length: TRUNK_NET.cols + 1 }, (_, i) => {
        const t = i / TRUNK_NET.cols;
        const [c, d] = [Math.cos((t * Math.PI) / 2), Math.sin((t * Math.PI) / 2)];
        const { reach, swell } = k.reach(t, y);
        const p: V = [k.x + k.sx * reach * c, y, k.z + k.sz * reach * d];
        const out: V = [k.sx * c, 0, k.sz * d];
        return { p, out, t, y, tone: 1 - (1 - TRUNK_NET.dark) * (1 - swell) };
      }),
    );
    const [rows, cols] = [grid.length - 1, TRUNK_NET.cols];
    const ids = grid.map((row, j) =>
      row.map((c, i) => {
        const across = sub(row[Math.min(cols, i + 1)].p, row[Math.max(0, i - 1)].p);
        const up = sub(grid[Math.min(rows, j + 1)][i].p, grid[Math.max(0, j - 1)][i].p);
        const n0 = unit(cross(across, up));
        const normal: V = dot(n0, c.out) >= 0 ? n0 : [-n0[0], -n0[1], -n0[2]];
        return corner(s, c.p, normal, c.y / BARK_LAY.blocks + n * BARK_LAY.apart, (c.t * TRUNK_NET.girth) / BARK_LAY.blocks + n * BARK_LAY.apart, c.tone);
      }),
    );
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) quad(s, [ids[j][i], ids[j][i + 1], ids[j + 1][i + 1], ids[j + 1][i]], grid[j][i].out);
  });
  return s;
}

/* ---------- a deck of boards ---------- */

/**
 * a deck: the piece of floor it covers and the height of its top, the axis its boards run along, its seed, and the open edges a board lies along (an axis and a side of it)
 */
export type Deck = { x0: number; x1: number; z0: number; z1: number; top: number; along: 0 | 2; seed: number; rims?: readonly (readonly [0 | 2, 1 | -1])[] };

/**
 * the boards: how wide one is (least and most), the slit between two, how thick a board is, its bevel, how wide the board along an open edge is, over what length a board is of
 * two pieces and where its joint may be (a share of its length), the tones of a board (least and most), of its bevel, its side and its end (shares of its own), of what is under
 */
export const DECK = { wide: [0.45, 0.62], gap: 0.03, thick: 0.07, bevel: 0.03, rim: 0.22, pieces: 3, joint: [0.35, 0.65], tone: [0.84, 1], bevelTone: 1.06, lean: 0.3, side: 0.7, end: 0.58, under: 0.16, lay: 1.7 } as const;

type Rect = { x0: number; x1: number; z0: number; z1: number };

/** one board: a box with its upper edges bevelled, and no under side. `along`: the axis its fibres run by */
function board(s: WoodSkin, r: Rect, top: number, along: 0 | 2, tone: number, shift: number): void {
  const b = Math.min(DECK.bevel, (r.x1 - r.x0) / 3, (r.z1 - r.z0) / 3);
  const lay = (p: V): readonly [number, number] => (along === 0 ? [p[0] + shift, p[2]] : [p[2] + shift, p[0]]);
  const put = (p: V, n: V, t: number): number => corner(s, p, n, ...lay(p), t);
  const face = (c: readonly [V, V, V, V], n: V, t: number): void => {
    const k = c.map((p) => put(p, n, t));
    quad(s, [k[0], k[1], k[2], k[3]], n);
  };
  const [shoulder, foot] = [top - b, top - DECK.thick];
  // the top, within its bevels
  face([[r.x0 + b, top, r.z0 + b], [r.x1 - b, top, r.z0 + b], [r.x1 - b, top, r.z1 - b], [r.x0 + b, top, r.z1 - b]], [0, 1, 0], tone);
  // its four sides: a bevel and the side under it; a side across the fibres is an end
  const sides: readonly { axis: 0 | 2; side: 1 | -1 }[] = [{ axis: 0, side: 1 }, { axis: 0, side: -1 }, { axis: 2, side: 1 }, { axis: 2, side: -1 }];
  for (const { axis, side } of sides) {
    const n: V = axis === 0 ? [side, 0, 0] : [0, 0, side];
    const at = axis === 0 ? (side > 0 ? r.x1 : r.x0) : side > 0 ? r.z1 : r.z0;
    const [c0, c1] = axis === 0 ? [r.z0, r.z1] : [r.x0, r.x1];
    const p = (deep: number, c: number, y: number): V => (axis === 0 ? [at - side * deep, y, c] : [c, y, at - side * deep]);
    face([p(0, c0, shoulder), p(0, c1, shoulder), p(b, c1 - b, top), p(b, c0 + b, top)], unit([n[0] * DECK.lean, 1, n[2] * DECK.lean]), tone * DECK.bevelTone);
    face([p(0, c0, foot), p(0, c1, foot), p(0, c1, shoulder), p(0, c0, shoulder)], n, tone * (axis === along ? DECK.end : DECK.side));
  }
}

/** the four corners of a piece of floor at a height */
function cornersAt(d: Rect, y: number): readonly [V, V, V, V] {
  return [[d.x0, y, d.z0], [d.x1, y, d.z0], [d.x1, y, d.z1], [d.x0, y, d.z1]];
}

/** the decks as one shape: every board of each, and the dark face under them */
export function deckSkin(decks: readonly Deck[]): WoodSkin {
  const s = empty();
  for (const d of decks) {
    const rng = makeRng(d.seed);
    const tone = (): number => DECK.tone[0] + rng() * (DECK.tone[1] - DECK.tone[0]);
    const k = cornersAt(d, d.top - DECK.thick).map((p) => corner(s, p, [0, 1, 0], p[0], p[2], DECK.under));
    quad(s, [k[0], k[1], k[2], k[3]], [0, 1, 0]);
    // the boards along the open edges first: each takes its strip of the deck, and the rest is narrower by it and by a slit
    const rest = { x0: d.x0, x1: d.x1, z0: d.z0, z1: d.z1 };
    for (const [axis, side] of d.rims ?? []) {
      const strip = { ...rest };
      if (axis === 0 && side > 0) [strip.x0, rest.x1] = [rest.x1 - DECK.rim, rest.x1 - DECK.rim - DECK.gap];
      if (axis === 0 && side < 0) [strip.x1, rest.x0] = [rest.x0 + DECK.rim, rest.x0 + DECK.rim + DECK.gap];
      if (axis === 2 && side > 0) [strip.z0, rest.z1] = [rest.z1 - DECK.rim, rest.z1 - DECK.rim - DECK.gap];
      if (axis === 2 && side < 0) [strip.z1, rest.z0] = [rest.z0 + DECK.rim, rest.z0 + DECK.rim + DECK.gap];
      board(s, strip, d.top, axis === 0 ? 2 : 0, tone(), rng() * DECK.lay);
    }
    // then the boards side by side, each of its own width; a long one is of two pieces with a joint
    const [c0, c1] = d.along === 0 ? [rest.z0, rest.z1] : [rest.x0, rest.x1];
    const [l0, l1] = d.along === 0 ? [rest.x0, rest.x1] : [rest.z0, rest.z1];
    const piece = (a: number, b: number, from: number, to: number): Rect => (d.along === 0 ? { x0: from, x1: to, z0: a, z1: b } : { x0: a, x1: b, z0: from, z1: to });
    let at = c0;
    while (at < c1 - DECK.gap) {
      const want = DECK.wide[0] + rng() * (DECK.wide[1] - DECK.wide[0]);
      const to = c1 - at - want < DECK.wide[0] ? c1 : at + want;
      if (l1 - l0 > DECK.pieces) {
        const joint = l0 + (l1 - l0) * (DECK.joint[0] + rng() * (DECK.joint[1] - DECK.joint[0]));
        board(s, piece(at, to, l0, joint - DECK.gap / 2), d.top, d.along, tone(), rng() * DECK.lay);
        board(s, piece(at, to, joint + DECK.gap / 2, l1), d.top, d.along, tone(), rng() * DECK.lay);
      } else board(s, piece(at, to, l0, l1), d.top, d.along, tone(), rng() * DECK.lay);
      at = to + DECK.gap;
    }
  }
  return s;
}
