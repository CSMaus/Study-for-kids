import { makeRng } from "@/world/rng";
import type { Body } from "../../types";
import { BANK, EDGE, HALL, PILLAR, PILLARS, RIVER, RIVER_ZONE, groundAt } from "./data";
import { RIBS, type Rib, type WallHit } from "./ribs";
import { ARCH, LEDGE, MUSHROOM, SMALL } from "./things";
import { VEINS } from "./veins";

/**
 * the roots of the vault and of the walls as one skin (.local/tasks/hall-truth.md, step 2). a root is no row of boxes: it is half a pipe that lies on the earth, a row of rings (each
 * half an eight-cornered one: the half that is in the earth is not there), and two lengths of it share the ring between them, so no length is in the next. a rib of the vault that
 * comes to a wall bends down onto it by the same rings (a quarter of a turn a block wide) and goes on down the wall to the floor, thinning to its neck; its last two blocks widen as the
 * foot of a tree does (a block wide and more at the floor), and on the far floor two or three toes leave the foot and lie on the floor, fanned out (they lie against it, not in it; no
 * board is put down on them). the south wall has two narrow places of floor only, and a slim root comes aside to each. thin roots hang and weave on each wall besides. where a root crosses one laid before it, it goes over it as a bridge, higher by the
 * thickness of the one under it and a little (`OVER`), and its back is closed there; it never goes through. over the platform, the stair, the boards and the way under the arch a root
 * ends in the wall above the head. the same seed gives the same roots; nothing here draws (life.ts does, from `ROOT_SKIN`).
 */

type V = readonly [number, number, number];
type P2 = readonly [number, number];
type Wall = WallHit["wall"];
type Surface = Wall | "v" | "arc" | "floor";
/** a ring of a root: its middle on the earth, the way across it and the way out of the earth, half its width and how far it stands out, how far it is lifted over what it crosses */
type Ring = { at: V; side: V; out: V; half: number; thick: number; lift: number; run: number; on: Surface; p: P2; dark: number };
type Tube = { id: number; rings: Ring[]; sides: 3 | 4; capStart: boolean; capEnd: boolean; skip?: number; bend?: Wall };

const TOP = HALL.vault;
/** the bend from the vault onto a wall: how wide a quarter of a turn it is, and in how many lengths */
const BEND = { wide: 1, lengths: 3 } as const;
/** how much higher than the root under it a root crosses, and how steeply it comes down from the crossing (a block up to a block along) */
const OVER = 0.03;
const RAMP = 0.7;
/**
 * a root of a wall: what it thins to (half its width, how far it stands out) at its neck, `flare` blocks over the floor; from the neck down it widens as the foot of a tree does, to
 * `base` (half its width at the floor, from the least to the most) and `baseThick`; the height its way down begins to be straight at (a share of its height)
 */
const DOWN = { half: 0.26, thick: 0.3, flare: 2, base: [0.45, 0.57], baseThick: 0.5, curve: 1.5, straight: 1 / 3, step: [1, 1.3], turn: 0.2, drift: 0.4, length: 0.5 } as const;
/** the bodies of a root: thin boxes where it widens (so each is as wide as the root is there), then boxes this high at most */
const BODY_STEPS = { low: [0, 0.4, 0.8, 1.2], high: 1.2 } as const;
/**
 * the toes of a root on the far floor: two or three thin roots that leave its foot and lie on the floor, fanned out. half the width and the height of one at its start and at its tip,
 * how long it is, how far from the foot it begins (it lies against the foot, not in it), in how many lengths, the angle of a side toe from the way out of the wall, how much it curls
 */
const TOE = { half: [0.2, 0.07], thick: [0.26, 0.05], long: [1.1, 1.7], gap: 0.03, lengths: 5, aside: [1, 1.12], curl: 0.3, most: 1.25, clear: 0.08 } as const;
/**
 * the south wall has floor at two narrow places only (the stair stands along it, and the 4 lies against it from the stair's foot nearly to the corner): a root comes down to each, going
 * aside of the board as it comes. where along the wall each may begin (the first that is clear of a bend), where it stands, half its width there
 */
const SLOTS: readonly { from: readonly number[]; along: number; half: number }[] = [
  { from: [7.6, 8.4, 9.4], along: 6.2, half: 0.17 },
  { from: [13.4, 12.6, 11.6], along: 14.72, half: 0.22 },
];
/** where a root may not come down to the floor it ends in the wall this far over the highest floor by it: over the head of one who stands there */
const OVER_HEAD = 2.6;
/** the hero comes against a root up to this height over the floor: a root that stands out `DOWN.thick` or more has a body so far up */
const BODY_HIGH = 2.3;

const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (a: V): V => {
  const long = Math.hypot(...a) || 1;
  return [a[0] / long, a[1] / long, a[2] / long];
};
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const UP: V = [0, 1, 0];

/** a wall as a sheet: the way into the hall, the way along it, and the point of the hall at a place along it and a height */
const WALLS: Record<Wall, { n: V; a: V; at: (along: number, y: number) => V; inside: (along: number) => number; span: number }> = {
  n: { n: [0, 0, 1], a: [1, 0, 0], at: (a, y) => [a, y, EDGE.north], inside: (a) => groundAt(a, EDGE.north + 0.3), span: EDGE.east },
  s: { n: [0, 0, -1], a: [1, 0, 0], at: (a, y) => [a, y, EDGE.south], inside: (a) => groundAt(a, EDGE.south - 0.3), span: EDGE.east },
  w: { n: [1, 0, 0], a: [0, 0, 1], at: (a, y) => [EDGE.west, y, a], inside: (a) => groundAt(EDGE.west + 0.3, a), span: EDGE.south },
  e: { n: [-1, 0, 0], a: [0, 0, 1], at: (a, y) => [EDGE.east, y, a], inside: (a) => groundAt(EDGE.east - 0.3, a), span: EDGE.south },
};
/** how far a point of the plan is from a wall */
const toWall = (wall: Wall, x: number, z: number): number => (wall === "n" ? z - EDGE.north : wall === "s" ? EDGE.south - z : wall === "w" ? x - EDGE.west : EDGE.east - x);
const WALL_NAMES: readonly Wall[] = ["n", "s", "w", "e"];

/** what stands out of a wall where no root may lie: the druses of the veins, the little mushrooms (a place along the wall and a height) */
const KNOBS: Record<Wall, P2[]> = { n: [], s: [], w: [], e: [] };
for (const v of VEINS) for (const d of v.druses) KNOBS[v.wall].push(d);
for (const [wall, along, high] of SMALL) KNOBS[wall].push([along, high]);
const KNOB_CLEAR = 0.6;

/**
 * where a root that comes down a wall at a place ends: on the floor (`floor`), or in the wall at a height (over the head of one who walks under it, over a thing that stands at the
 * wall), or nowhere (`null`: a great root of a corner fills the wall there). `reach` is how far aside of the place the root may come
 */
function endOf(wall: Wall, along: number, reach: number): { y: number; floor: boolean } | null {
  const w = WALLS[wall];
  // the great roots of the far corners
  const corner = wall === "n" ? Math.abs(along) + reach > EDGE.east - PILLAR.foot - 0.3 : wall !== "s" && along - reach < EDGE.north + PILLAR.foot + 0.3;
  if (corner || Math.abs(along) + reach > w.span - 0.3) return null;
  const grounds = [-1, -0.5, 0, 0.5, 1].map((k) => w.inside(along + k * reach));
  const [most, least] = [Math.max(...grounds), Math.min(...grounds)];
  let end = { y: most, floor: true };
  const above = (y: number): void => {
    end = { y: Math.max(end.floor ? -Infinity : end.y, y), floor: false };
  };
  // a floor that is not level under it (the edge of a bank, the stair, the steps out of the water), and the platform: the root ends over the head
  if (most - least > 0.01 || most > BANK.top + 3) above(most + OVER_HEAD);
  if (wall === "n") {
    // the ledge with the chest (a root stands on its top, or ends over it), and the arch
    const over = along + reach > LEDGE.x0 - 0.3 && along - reach < LEDGE.x1 + 0.5;
    if (over && along - reach > LEDGE.x0 + 0.2 && along + reach < LEDGE.x1 - 0.2 && end.floor) end = { y: LEDGE.top, floor: true };
    else if (over) above(LEDGE.top + OVER_HEAD);
    if (along + reach > ARCH.x0 - 1.4 && along - reach < ARCH.x1 + 1.3) above(ARCH.high + 2);
  }
  // the boards lie against the south wall
  if (wall === "s" && along + reach > 5.5) above(BANK.top + OVER_HEAD);
  for (const [a, y] of KNOBS[wall]) if (Math.abs(a - along) < reach + KNOB_CLEAR / 2 && y > (end.floor ? end.y : end.y - OVER_HEAD)) above(y + 0.9);
  return end;
}

/** the rings of a way on a sheet (the vault or a wall): each across the way at its point */
function ringsOn(on: Wall | "v", way: readonly { p: P2; half: number; thick: number }[], run0: number, turn: 1 | -1 = 1): Ring[] {
  let run = run0;
  return way.map((k, i) => {
    const [before, after] = [way[Math.max(0, i - 1)].p, way[Math.min(way.length - 1, i + 1)].p];
    const long = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
    const s: P2 = [(-(after[1] - before[1]) / long) * turn, ((after[0] - before[0]) / long) * turn];
    if (i > 0) run += Math.hypot(k.p[0] - way[i - 1].p[0], k.p[1] - way[i - 1].p[1]);
    if (on === "v") return { at: [k.p[0], TOP, k.p[1]], side: [s[0], 0, s[1]], out: [0, -1, 0], half: k.half, thick: k.thick, lift: 0, run, on, p: k.p, dark: 0 };
    const w = WALLS[on];
    return { at: w.at(k.p[0], k.p[1]), side: add([w.a[0] * s[0], w.a[1] * s[0], w.a[2] * s[0]], UP, s[1]), out: w.n, half: k.half, thick: k.thick, lift: 0, run, on, p: k.p, dark: 0 };
  });
}

/** a way with no length of it longer than `most`: points are put between, as wide and as thick as the way is there */
function fine<T extends { p: P2; half: number; thick: number }>(way: readonly T[], most: number): { p: P2; half: number; thick: number }[] {
  const out: { p: P2; half: number; thick: number }[] = [];
  way.forEach((k, i) => {
    if (i > 0) {
      const from = way[i - 1];
      const parts = Math.ceil(Math.hypot(k.p[0] - from.p[0], k.p[1] - from.p[1]) / most);
      for (let n = 1; n < parts; n++) {
        const t = n / parts;
        out.push({ p: [from.p[0] + (k.p[0] - from.p[0]) * t, from.p[1] + (k.p[1] - from.p[1]) * t], half: from.half + (k.half - from.half) * t, thick: from.thick + (k.thick - from.thick) * t });
      }
    }
    out.push({ p: k.p, half: k.half, thick: k.thick });
  });
  return out;
}

/* ---------- what is laid, and how a root goes over it ---------- */

type Laid = { id: number; a: P2; b: P2; half: number; top: number };
const laid: Record<Wall | "v", Laid[]> = { v: [], n: [], s: [], w: [], e: [] };

function gapTo(p: P2, l: Laid): number {
  const [dx, dy] = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - l.a[0]) * dx + (p[1] - l.a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - (l.a[0] + dx * t), p[1] - (l.a[1] + dy * t));
}

/** how near a length from `p` to `q` comes to a length that is laid: 0 when they cross */
function gapBetween(p: P2, q: P2, l: Laid): number {
  const side = (a: P2, b: P2, c: P2): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (side(p, q, l.a) * side(p, q, l.b) < 0 && side(l.a, l.b, p) * side(l.a, l.b, q) < 0) return 0;
  return Math.min(gapTo(p, l), gapTo(q, l), gapTo(l.a, { ...l, a: p, b: q }), gapTo(l.b, { ...l, a: p, b: q }));
}

/**
 * how high each ring of a root must be lifted to go over the roots laid before it (0: it is over none). a ring is lifted when either length of the root at it comes over a laid root: so
 * a length with a ring that is not lifted is clear of every root from end to end
 */
function needOf(tube: Tube): number[] {
  const r = tube.rings;
  return r.map((ring, i) => {
    if (ring.on === "arc" || ring.on === "floor") return 0;
    const on = ring.on;
    const beside = [r[i - 1], r[i + 1]].filter((k): k is Ring => k !== undefined && k.on === on);
    let most = 0;
    for (const l of laid[on]) {
      if (l.id === tube.id || l.id === tube.skip) continue;
      const near = beside.length ? beside.some((k) => gapBetween(ring.p, k.p, l) < l.half + Math.max(ring.half, k.half) + 0.05) : gapTo(ring.p, l) < l.half + ring.half + 0.05;
      if (near) most = Math.max(most, l.top + OVER);
    }
    return most;
  });
}

/** a root is lifted over every root laid before it that it comes over, and comes down from each crossing by a slope; then it is laid itself */
function lay(tube: Tube): Tube {
  const r = tube.rings;
  const need = needOf(tube);
  r.forEach((ring) => {
    ring.lift = Math.max(...need.map((n, i) => (n > 0 ? n - RAMP * Math.abs(r[i].run - ring.run) : 0)), 0);
  });
  for (let i = 1; i < r.length; i++) {
    const [a, b] = [r[i - 1], r[i]];
    const half = Math.max(a.half, b.half);
    if (a.on !== "arc" && a.on !== "floor" && a.on === b.on) laid[a.on].push({ id: tube.id, a: a.p, b: b.p, half, top: Math.max(a.thick + a.lift, b.thick + b.lift) });
    // (a length of a bend is laid on neither: no rib comes under a bend and no thin root comes by one, they end before it)
  }
  return tube;
}

/* ---------- the roots ---------- */

let tubes = 0;
const tube = (rings: Ring[], sides: 3 | 4, capStart: boolean, capEnd: boolean, skip?: number): Tube => ({ id: tubes++, rings, sides, capStart, capEnd, skip });
/** an end of a root that is no stand on the earth: it thins to a third and is closed */
const thin = (ring: Ring, by = 0.3): void => {
  ring.half *= by;
  ring.thick *= by;
};

type Body2 = { wall: Wall; along: number; y0: number; y1: number; half: number; thick: number };
const made: Tube[] = [];
const bends: { rib: number; wall: Wall; along: number; half: number }[] = [];
const stood: Body2[] = [];
const feet: Foot[] = [];

/** the way of a rib under the vault, cut where it comes to a wall: `bend` is where it begins to bend down onto the wall it meets, if it comes down one */
function underVault(rib: Rib): { way: { p: P2; half: number; thick: number }[]; bend: boolean } {
  const way: { p: P2; half: number; thick: number }[] = [];
  for (let i = 0; i < rib.points.length; i++) {
    const k = rib.points[i];
    const here = { p: [k.x, k.z] as P2, half: k.wide / 2, thick: k.hang };
    const before = rib.points[i - 1];
    if (before) {
      // (the cut: where the rib is a bend's width from the wall it comes down, or as near any wall as it is wide)
      const cut = (far: (x: number, z: number) => number, at: number): number | null => {
        const [d0, d1] = [far(before.x, before.z), far(k.x, k.z)];
        return d0 >= at && d1 < at ? (d0 - at) / (d0 - d1) : null;
      };
      const down = rib.hit ? cut((x, z) => toWall(rib.hit!.wall, x, z), BEND.wide) : null;
      const near = cut((x, z) => Math.min(...WALL_NAMES.map((w) => toWall(w, x, z))), k.wide / 2 + 0.2);
      const t = down !== null && near !== null ? Math.min(down, near) : (down ?? near);
      if (t !== null) {
        way.push({ p: [before.x + (k.x - before.x) * t, before.z + (k.z - before.z) * t], half: here.half, thick: here.thick });
        return { way, bend: down !== null && t === down };
      }
    }
    way.push(here);
  }
  return { way, bend: false };
}

/** the place along a wall of a point of the plan */
const alongOf = (wall: Wall, p: P2): number => (wall === "n" || wall === "s" ? p[0] : p[1]);
// first, which ribs bend down onto a wall, and where: where one does, no other does beside it (two bends would be one in the other)
const ways = RIBS.map((rib, n) => {
  const { way, bend } = underVault(rib);
  if (way.length < 2 || !bend || !rib.hit) return { way, end: null };
  const [wall, tip] = [rib.hit.wall, way[way.length - 1]];
  const place = alongOf(wall, tip.p);
  const end = bends.some((b) => b.wall === wall && Math.abs(b.along - place) < b.half + tip.half + 0.8) ? null : endOf(wall, place, DOWN.drift + tip.half + 0.2);
  if (!end || end.y > TOP - BEND.wide - 2) return { way, end: null };
  bends.push({ rib: n, wall, along: place, half: tip.half });
  return { way, end };
});
RIBS.forEach((rib, n) => {
  const rng = makeRng(900 + n * 17);
  const { way, end } = ways[n];
  // a rib is cut short where it would come under the bend of another, or before the root that comes down the wall from it: it ends there, thin
  const under = (p: P2, half: number): boolean => bends.some((b) => b.rib !== n && toWall(b.wall, p[0], p[1]) < BEND.wide + 1.7 && Math.abs(alongOf(b.wall, p) - b.along) < b.half + half + 1);
  const cut = way.findIndex((k) => under(k.p, k.half));
  if (cut >= 0) way.length = cut;
  if (way.length < 2) return;
  const rings = ringsOn("v", way, rib.points[0].along);
  const last = rings[rings.length - 1];
  thin(rings[0]);
  if (!rib.hit || !end || cut >= 0) {
    thin(last);
    made.push(lay(tube(rings, 4, true, true)));
    return;
  }
  // the bend: a quarter of a turn down onto the wall, by the same rings
  const wall = rib.hit.wall;
  const w = WALLS[wall];
  const along0 = dot(last.at, w.a);
  const turn = dot(last.side, w.a) >= 0 ? 1 : -1;
  const centre = add(last.at, UP, -BEND.wide);
  let run = last.run;
  for (let j = 1; j < BEND.lengths; j++) {
    const a = (j / BEND.lengths) * (Math.PI / 2);
    const from: V = add([UP[0] * Math.cos(a), UP[1] * Math.cos(a), UP[2] * Math.cos(a)], w.n, -Math.sin(a));
    run += (BEND.wide * Math.PI) / 2 / BEND.lengths;
    const side = unit(add([last.side[0] * (1 - j / BEND.lengths), 0, last.side[2] * (1 - j / BEND.lengths)], w.a, (turn * j) / BEND.lengths));
    rings.push({ at: add(centre, from, BEND.wide), side, out: [-from[0], -from[1], -from[2]], half: last.half, thick: last.thick, lift: 0, run, on: "arc", p: [0, 0], dark: 0.5 });
  }
  run += (BEND.wide * Math.PI) / 2 / BEND.lengths;
  comeDown(wall, along0, TOP - BEND.wide, last, end, rng, turn, rings, run);
});

/**
 * a root down a wall from a height: it wanders a little and thins; its lowest third is straight, and it stands on a heel (or ends in the wall, thin, where it may not come to the floor).
 * `before` are the rings it has come by (a rib and its bend), none for a root that begins at the vault
 */
function comeDown(
  wall: Wall,
  along0: number,
  top: number,
  last: { half: number; thick: number },
  end: { y: number; floor: boolean },
  rng: () => number,
  turn: 1 | -1,
  rings: Ring[],
  run: number,
  /** `aim`: where along the wall it stands (it goes aside to there as it comes down); `slim`: half its width at the floor, where it has no room to widen */
  o: { aim?: number; slim?: number } = {},
): boolean {
  const w = WALLS[wall];
  // (the hero comes against it from the bed of the river as from the far floor over it: its body goes up to over the head of one who stands on the higher)
  const bodyHigh = Math.max(end.y, 0) + BODY_HIGH - end.y;
  const straight = end.floor ? end.y + Math.max((top - end.y) * DOWN.straight, bodyHigh + 0.4) : -Infinity;
  const share = (y: number): number => (top - y) / (top - (end.floor ? end.y : end.y - (top - end.y) * 0.4));
  // how wide and how thick it is at a height: it thins to its neck, and from the neck to the floor it widens as the foot of a tree does (one that ends in the wall only thins)
  const neck = end.y + DOWN.flare;
  const neckHalf = o.slim ?? Math.min(DOWN.half, last.half);
  // (it is no wider at the floor than the room to the roots that stand on the wall already)
  const room = Math.min(...stood.filter((s) => s.wall === wall && s.y0 < end.y + DOWN.flare && s.y1 > end.y).map((s) => Math.abs(s.along - (o.aim ?? along0)) - s.half - DOWN.drift - 0.15), Infinity);
  const baseHalf = o.slim ?? Math.max(neckHalf, Math.min(DOWN.base[0] + rng() * (DOWN.base[1] - DOWN.base[0]), room));
  const baseThick = o.slim === undefined ? DOWN.baseThick : DOWN.thick;
  const sizeAt = (y: number): { half: number; thick: number } => {
    if (!end.floor) return { half: last.half + (DOWN.half - last.half) * share(y), thick: last.thick + (DOWN.thick - last.thick) * share(y) };
    if (y >= neck) {
      const s = Math.min(1, (top - y) / Math.max(1e-6, top - neck));
      return { half: last.half + (neckHalf - last.half) * s, thick: last.thick + (DOWN.thick - last.thick) * s };
    }
    const f = ((neck - y) / DOWN.flare) ** DOWN.curve;
    return { half: neckHalf + (baseHalf - neckHalf) * f, thick: DOWN.thick + (baseThick - DOWN.thick) * f };
  };
  const down: { p: P2; half: number; thick: number }[] = [];
  let [a, y, lean] = [along0, top, 0];
  const put = (): void => {
    down.push({ p: [a, y], ...sizeAt(y) });
  };
  put();
  while (y > end.y + 1e-6) {
    const step = DOWN.step[0] + rng() * (DOWN.step[1] - DOWN.step[0]);
    const next = Math.max(end.y, y - step);
    const to = next - end.y < 0.5 ? end.y : y > straight && next < straight ? straight : next;
    if (o.aim !== undefined) {
      // (it goes aside evenly, and is where it stands when its way becomes straight)
      const t = Math.min(1, (top - to) / (top - straight));
      a = along0 + (o.aim - along0) * t * t * (3 - 2 * t);
    } else {
      lean = to < straight ? 0 : Math.max(-DOWN.turn, Math.min(DOWN.turn, lean + (rng() - 0.5) * 0.3));
      if (Math.abs(a + Math.tan(lean) * (y - to) - along0) > DOWN.drift) lean = -lean;
      a += Math.tan(lean) * (y - to);
    }
    y = to;
    put();
  }
  // (between two points of its way it is as wide as it is at that height: so its foot widens by a curve and not by one slope)
  const onWall = ringsOn(wall, fine(down, DOWN.length).map((k) => ({ ...k, ...sizeAt(k.p[1]) })), run, turn);
  onWall[0].side = [w.a[0] * turn, 0, w.a[2] * turn];
  const foot = onWall[onWall.length - 1];
  // (a root of the wall's own comes out of the wall thin)
  if (rings.length === 0) thin(onWall[0]);
  const all = { ...tube([...rings, ...onWall], 4, true, !end.floor), bend: wall };
  // (where the hero walks a root of the wall's own lies on the wall and over no other: one that would cross another there is not grown)
  // (a root that comes aside to its one place of floor is grown where it only goes over the end of a root that ends over the head)
  if (rings.length === 0 && needOf(all).some((n, i) => n > 0 && all.rings[i].p[1] < end.y + bodyHigh + (o.aim === undefined ? 1 : 0))) return false;
  if (end.floor) {
    // it has a body as far up as the hero comes against it: boxes one on another, each as wide and as thick as the root is there (thin ones where it widens)
    const steps: number[] = BODY_STEPS.low.filter((s) => s < bodyHigh);
    while (steps[steps.length - 1] < bodyHigh - 1e-6) steps.push(Math.min(bodyHigh, steps[steps.length - 1] + BODY_STEPS.high));
    for (let k = 1; k < steps.length; k++) stood.push({ wall, along: a, y0: end.y + steps[k - 1], y1: end.y + steps[k], ...sizeAt(end.y + (steps[k - 1] + steps[k]) / 2) });
    feet.push({ wall, along: a, y: end.y, half: baseHalf, thick: baseThick, slim: o.slim !== undefined, seed: Math.floor(rng() * 1e6) });
  } else thin(foot);
  made.push(lay(all));
  return true;
}

/* ---------- the toes of the roots on the far floor ---------- */

type Foot = { wall: Wall; along: number; y: number; half: number; thick: number; slim: boolean; seed: number };
/** a round piece of the floor that is taken: by the foot of a root, by a length of a toe */
type Spot = { x: number; z: number; r: number; of: number };

/** what stands on the far floor, as pieces of it no toe may lie on (each a little wider than the thing): the ledge and the roots under it, the arch, the mushroom lantern, the great roots of the far corners */
const KEPT: readonly { x0: number; x1: number; z0: number; z1: number }[] = [
  { x0: LEDGE.x0 - 0.9, x1: LEDGE.x1 + 0.9, z0: EDGE.north, z1: LEDGE.z1 + 0.9 },
  { x0: ARCH.x0 - 1.6, x1: ARCH.x1 + 1.5, z0: EDGE.north, z1: EDGE.north + 1.8 },
  { x0: MUSHROOM.x - 0.7, x1: MUSHROOM.x + 0.7, z0: MUSHROOM.z - 0.7, z1: MUSHROOM.z + 0.7 },
  ...PILLARS.map(([x, z]) => ({ x0: x - PILLAR.foot - 0.15, x1: x + PILLAR.foot + 0.15, z0: z - PILLAR.foot - 0.15, z1: z + PILLAR.foot + 0.15 })),
];

/** the pieces of the floor the toes lie on: no board is put down on one (walk/planks.ts) */
export const ROOT_FEET: { x0: number; x1: number; z0: number; z1: number }[] = [];

function growToes(): void {
  const spots: Spot[] = feet.map((f, n) => {
    const at = WALLS[f.wall].at(f.along, f.y);
    return { x: at[0], z: at[2], r: Math.max(f.half, f.thick), of: n };
  });
  feet.forEach((f, n) => {
    // (only on the far floor: on the near bank the boards lie and are put down, the bed of the river is under the water, the top of the ledge is the chest's)
    if (f.slim || f.y !== 0) return;
    const rng = makeRng(f.seed);
    const w = WALLS[f.wall];
    const centre = w.at(f.along, f.y);
    const from = Math.max(f.half, f.thick) + TOE.gap;
    for (const k of [-1, 0, 1]) {
      const aside = k === 0 ? (rng() - 0.5) * 0.2 : k * (TOE.aside[0] + rng() * (TOE.aside[1] - TOE.aside[0]));
      // (a side toe curls further aside, the middle one either way)
      const curl = k === 0 ? (rng() - 0.5) * 2 * TOE.curl : k * rng() * TOE.curl * 0.5;
      const long = TOE.long[0] + rng() * (TOE.long[1] - TOE.long[0]);
      const way = (angle: number): V => add([w.n[0] * Math.cos(angle), 0, w.n[2] * Math.cos(angle)], w.a, Math.sin(angle));
      const rings: Ring[] = [];
      let at = add(centre, way(aside), from);
      let ok = true;
      for (let i = 0; i <= TOE.lengths && ok; i++) {
        const t = i / TOE.lengths;
        const angle = Math.max(-TOE.most, Math.min(TOE.most, aside + curl * t));
        const [half, thick] = [TOE.half[0] + (TOE.half[1] - TOE.half[0]) * t, TOE.thick[0] + (TOE.thick[1] - TOE.thick[0]) * t];
        const r = half + TOE.clear;
        const [x, z] = [at[0], at[2]];
        // the floor under it is the far floor, level and bare, and no other root's foot or toe is there
        const clamped = (v: number, low: number, high: number): number => Math.max(low, Math.min(high, v));
        ok =
          WALL_NAMES.every((name) => toWall(name, x, z) > (name === f.wall ? half * Math.abs(Math.sin(angle)) + 0.01 : r)) &&
          [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dz]) => groundAt(clamped(x + dx, EDGE.west, EDGE.east), clamped(z + dz, EDGE.north, EDGE.south)) === f.y) &&
          !KEPT.some((b) => x + r > b.x0 && x - r < b.x1 && z + r > b.z0 && z - r < b.z1) &&
          !spots.some((s) => s.of !== n && Math.hypot(s.x - x, s.z - z) < s.r + r);
        const dir = way(angle);
        rings.push({ at, side: [-dir[2], 0, dir[0]], out: UP, half, thick, lift: 0, run: t * long, on: "floor", p: [0, 0], dark: 0 });
        at = add(at, dir, long / TOE.lengths);
      }
      // (two toes at the least where there is room: the middle one is left out now and then)
      if (!ok || (k === 0 && rng() < 0.3)) continue;
      rings.forEach((ring) => spots.push({ x: ring.at[0], z: ring.at[2], r: ring.half, of: n }));
      made.push(tube(rings, 3, true, true));
      const [xs, zs] = [rings.map((ring) => ring.at[0]), rings.map((ring) => ring.at[2])];
      ROOT_FEET.push({ x0: Math.min(...xs) - TOE.half[0], x1: Math.max(...xs) + TOE.half[0], z0: Math.min(...zs) - TOE.half[0], z1: Math.max(...zs) + TOE.half[0] });
    }
  });
}

/** the roots a wall has of its own, beside those of the ribs: so many to a wall come out of it under the vault and go down it to the floor, where the floor is level and free */
const OWN = { count: 3, half: [0.3, 0.42], thick: [0.45, 0.6], apart: 2.2 } as const;
const stands: { wall: Wall; along: number }[] = [];
// the two roots of the south wall: each begins under the vault clear of the bends, and comes aside to its narrow place of floor
SLOTS.forEach((slot, n) => {
  const clear = (at: number): number => Math.min(...bends.filter((b) => b.wall === "s").map((b) => Math.abs(b.along - at) - b.half), Infinity);
  // (the first place that is well clear of every bend; where none is, the clearest)
  const from = slot.from.find((at) => clear(at) > 1.2) ?? [...slot.from].sort((p, q) => clear(q) - clear(p))[0];
  if (comeDown("s", from, TOP - 1.4 - n * 0.9, { half: 0.32, thick: 0.45 }, { y: BANK.top, floor: true }, makeRng(3100 + n * 7), 1, [], 0, { aim: slot.along, slim: slot.half })) stands.push({ wall: "s", along: slot.along });
});
WALL_NAMES.forEach((wall, n) => {
  const rng = makeRng(2300 + n * 13);
  let done = 0;
  for (let tries = 0; tries < 300 && done < OWN.count; tries++) {
    const [half, thick] = [OWN.half[0] + rng() * (OWN.half[1] - OWN.half[0]), OWN.thick[0] + rng() * (OWN.thick[1] - OWN.thick[0])];
    const along = (rng() * 2 - 1) * (WALLS[wall].span - 1);
    const end = endOf(wall, along, DOWN.drift + half + 0.2);
    if (!end || !end.floor) continue;
    if (bends.some((b) => b.wall === wall && Math.abs(b.along - along) < OWN.apart) || stands.some((s) => s.wall === wall && Math.abs(s.along - along) < OWN.apart)) continue;
    if (!comeDown(wall, along, TOP - 1.2 - rng() * 1.5, { half, thick }, end, rng, 1, [], 0)) continue;
    stands.push({ wall, along });
    done++;
  }
});

/** the thin roots of a wall: so many; some hang from the vault, some weave across; half their width and how far they stand out */
const THIN = { count: 7, half: [0.06, 0.15], thick: [0.1, 0.25], length: 0.55, step: 0.9 } as const;
WALL_NAMES.forEach((wall, n) => {
  const rng = makeRng(4100 + n * 31);
  const w = WALLS[wall];
  let done = 0;
  for (let tries = 0; tries < 60 && done < THIN.count; tries++) {
    const hangs = rng() < 0.55;
    const [half, thick] = [THIN.half[0] + rng() * (THIN.half[1] - THIN.half[0]), THIN.thick[0] + rng() * (THIN.thick[1] - THIN.thick[0])];
    let a = (rng() * 2 - 1) * (w.span - 1);
    let y = hangs ? TOP : 5 + rng() * 7;
    // (a root that hangs goes down, wandering; one that weaves goes across, rising or sinking a little)
    let way = hangs ? -Math.PI / 2 + (rng() - 0.5) * 0.5 : (rng() < 0.5 ? 0 : Math.PI) + (rng() - 0.5) * 0.9;
    const long = 4 + rng() * 5;
    // (none comes down to where the hero walks: a thin root that crossed a thick one there would stand out of the wall with no body)
    const toFloor = false;
    const pts: { p: P2; half: number; thick: number }[] = [];
    let end: ReturnType<typeof endOf> = null;
    for (let gone = 0; gone <= (toFloor ? 40 : long); gone += THIN.step) {
      end = endOf(wall, a, half + 0.25);
      // (it does not come under the bend of a rib: it would have to stand a block off the wall to go over it)
      if (y > TOP - BEND.wide - 1.2 && bends.some((b) => b.wall === wall && Math.abs(b.along - a) < b.half + half + 0.8)) break;
      if (!end || y > TOP || (!end.floor && y < end.y) || (end.floor && !toFloor && y < end.y + OVER_HEAD) || KNOBS[wall].some(([ka, ky]) => Math.hypot(ka - a, ky - y) < KNOB_CLEAR + half)) break;
      if (end.floor && y < end.y + THIN.step) {
        // (the last of its way to the floor is straight down)
        if (pts.length) pts.push({ p: [pts[pts.length - 1].p[0], end.y], half: half * 1.3, thick });
        break;
      }
      pts.push({ p: [a, y], half, thick });
      // (a root that hangs leaves the vault straight down, so its first ring lies against the vault)
      const first = way;
      way += (rng() - 0.5) * 0.5;
      if (hangs) way = pts.length === 1 ? -Math.PI / 2 : Math.max(-Math.PI / 2 - 0.45, Math.min(-Math.PI / 2 + 0.45, pts.length === 2 ? first : way));
      a += Math.cos(way) * THIN.step;
      y += Math.sin(way) * THIN.step;
    }
    if (pts.length < 3) continue;
    const rings = ringsOn(wall, fine(pts, THIN.length), 0);
    const stands = pts[pts.length - 1].p[1] === (end?.floor ? end.y : NaN);
    if (!hangs) thin(rings[0]);
    if (!stands) thin(rings[rings.length - 1]);
    made.push(lay(tube(rings, 3, !hangs, !stands)));
    done++;
  }
});

/* ---------- the skin ---------- */

/** the roots as one shape: places, normals, places on the sheet of bark (its furrows along the root), and a tone to a corner (lighter on its back, darker on its sides and at a bend, green by the water) */
export type Skin = { position: number[]; normal: number[]; uv: number[]; colour: number[]; index: number[] };
/** the sheet of bark is this many blocks across (sheets.ts, `BARK_BLOCKS`: not asked for here, this file only counts) */
const BARK_TILE = 4;
/** two roots have the sheet from places this far of it from one another (along a root, and round it) */
const BARK_APART = [0.37, 0.61] as const;
/**
 * a thick root (one of `thick` sides) is drawn round: so many lengths to its half ring; `full`: its ring is fuller than a half circle (under 1; it stays within its width and
 * its thickness); it narrows by `neck` of its thickness at the most and swells again once in about `every` of a turn to a block; its tone from its side to its back
 */
const ROUND = { thick: 4, parts: 4, full: 0.72, neck: 0.04, every: 1.1, tone: [0.74, 1.06] } as const;
/** how high over the water the green of it is on a root */
const GREEN_HIGH = 1.5;

function skinOf(list: readonly Tube[]): Skin {
  const s: Skin = { position: [], normal: [], uv: [], colour: [], index: [] };
  const corner = (p: V, n: V, u: number, v: number, tone: number): number => {
    s.position.push(...p);
    s.normal.push(...n);
    s.uv.push(u, v);
    const wet = p[2] > RIVER_ZONE.z0 - 0.5 && p[2] < RIVER_ZONE.z1 + 0.5 && p[1] < RIVER.top + GREEN_HIGH ? 1 : 0;
    s.colour.push(tone * (1 - 0.3 * wet), tone * (1 + 0.05 * wet), tone * (1 - 0.25 * wet));
    return s.position.length / 3 - 1;
  };
  /** three corners, taken round the way that shows them from the side `n` points to */
  const face = (a: number, b: number, c: number, n: V): void => {
    const at = (k: number): V => [s.position[k * 3], s.position[k * 3 + 1], s.position[k * 3 + 2]];
    const [e, f] = [add(at(b), at(a), -1), add(at(c), at(a), -1)];
    const facing = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
    if (facing >= 0) s.index.push(a, b, c);
    else s.index.push(a, c, b);
  };
  for (const t of list) {
    // (a thick root is round and plump: more corners to its ring, its ring fuller than a half circle, and it swells and narrows softly as it goes; a thin one and a toe are as they were)
    // (a rib that stays under the vault, 13 blocks over the eye, keeps its few corners: the price of the roots is held by a test)
    const plump = t.sides === ROUND.thick && t.bend !== undefined;
    const sides = plump ? ROUND.parts : t.sides;
    const around = sides + 1;
    const first = t.rings.map((r) => {
      const base = add(r.at, r.out, r.lift);
      const start = s.position.length / 3;
      const swell = plump ? 1 - ROUND.neck * (0.5 + 0.5 * Math.sin(r.run * ROUND.every + t.id)) : 1;
      const full = plump ? ROUND.full : 1;
      for (let k = 0; k < around; k++) {
        const angle = (k / sides) * Math.PI;
        const [c, up] = [Math.cos(angle), Math.sin(angle)];
        // (the ring stays within the width and the thickness of the root: what is laid over it is lifted by those)
        const [across, high] = [Math.sign(c) * Math.abs(c) ** full, (up ** full) * swell];
        const n = unit(add([r.side[0] * c * r.thick, r.side[1] * c * r.thick, r.side[2] * c * r.thick], r.out, up * r.half));
        // (each root has the sheet of bark from another place of it: no two roots are one painting)
        corner(add(add(base, r.side, across * r.half), r.out, high * r.thick), n, r.run / BARK_TILE + t.id * BARK_APART[0], ((k / sides) * Math.max(1, r.half * 2 + r.thick)) / BARK_TILE + t.id * BARK_APART[1], (ROUND.tone[0] + (ROUND.tone[1] - ROUND.tone[0]) * up) * (1 - 0.18 * r.dark));
      }
      return start;
    });
    const ends = (r: Ring, at: number, way: V): void => {
      // (an end that is closed: its corners again, with the normal of the end)
      const own = Array.from({ length: around }, (_, k) => {
        const p: V = [s.position[(at + k) * 3], s.position[(at + k) * 3 + 1], s.position[(at + k) * 3 + 2]];
        return corner(p, way, r.run / BARK_TILE, k / around / BARK_TILE, 0.75);
      });
      for (let k = 1; k < around - 1; k++) face(own[0], own[k], own[k + 1], way);
    };
    for (let i = 1; i < t.rings.length; i++) {
      const [a, b] = [t.rings[i - 1], t.rings[i]];
      const [fa, fb] = [first[i - 1], first[i]];
      for (let k = 0; k < sides; k++) {
        const angle = ((k + 0.5) / sides) * Math.PI;
        const n = unit(add([a.side[0] * Math.cos(angle), a.side[1] * Math.cos(angle), a.side[2] * Math.cos(angle)], a.out, Math.sin(angle)));
        face(fa + k, fa + k + 1, fb + k + 1, n);
        face(fa + k, fb + k + 1, fb + k, n);
      }
      // a length that is off the earth (it goes over a root, or bends from the vault onto a wall) has a back
      if (a.lift > 1e-6 || b.lift > 1e-6 || a.on === "arc" || b.on === "arc") {
        const back: V = [-a.out[0] - b.out[0], -a.out[1] - b.out[1], -a.out[2] - b.out[2]];
        const own = [fa, fa + sides, fb + sides, fb].map((k) => corner([s.position[k * 3], s.position[k * 3 + 1], s.position[k * 3 + 2]], unit(back), 0, 0, 0.6));
        face(own[0], own[1], own[2], back);
        face(own[0], own[2], own[3], back);
      }
    }
    const way = (from: Ring, to: Ring): V => unit(add(add(to.at, to.out, to.lift), add(from.at, from.out, from.lift), -1));
    if (t.capStart) ends(t.rings[0], first[0], way(t.rings[1], t.rings[0]));
    if (t.capEnd) ends(t.rings[t.rings.length - 1], first[first.length - 1], way(t.rings[t.rings.length - 2], t.rings[t.rings.length - 1]));
  }
  return s;
}

growToes();
export const ROOT_SKIN: Skin = skinOf(made);
/** how many roots stand on the floor at each wall (a test counts those of the south wall) */
export const ROOTS_STOOD: Record<Wall, number> = { n: 0, s: 0, w: 0, e: 0 };
for (const f of feet) ROOTS_STOOD[f.wall]++;

/** the bodies of the roots of the walls: the foot of each that stands out a third of a block or more, as high as the hero comes against it. a root is round and a body is a box, so the box is a little narrower and thinner than the root: its corners are in the wood */
export function rootBodies(): Body[] {
  return stood.map((b): Body => {
    const w = WALLS[b.wall];
    const [p, q] = [w.at(b.along - b.half * 0.75, b.y0), add(w.at(b.along + b.half * 0.75, b.y1), w.n, b.thick * 0.85)];
    return { shape: "box", min: [Math.min(p[0], q[0]), b.y0, Math.min(p[2], q[2])], max: [Math.max(p[0], q[0]), b.y1, Math.max(p[2], q[2])] };
  });
}
