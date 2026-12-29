import { makeRng } from "@/world/rng";
import { BANK, CUSHION, EDGE, PILLAR, PILLARS, RIVER_ZONE, STAIR, groundAt } from "./data";
import { ARCH, LEDGE, MUSHROOM, POLES } from "./things";
import { ROOT_FEET } from "./tubes";

/**
 * the pebbles of the two banks as shapes, and the trodden paths (.local/scene-quality.md: the floor is clean and warm, with a few round pebbles; none is painted on its sheet).
 * a pebble is a low round dome that lies on the earth, no higher than a twentieth of a block: one walks over it, and it has no body. they lie in little groups, away from the
 * walls and from everything that stands on a bank, never on a path and never where the boards lie or are put down. a path is where the earth is trodden darker and smoother
 * (softStuff.ts reads `PATHS`): from the far end of the bridge to the arch, and from the foot of the stair to the bridge. nothing here draws.
 */

export type PebbleSkin = { position: number[]; normal: number[]; colour: number[]; index: number[] };
type Rect = { x0: number; x1: number; z0: number; z1: number };

const BRIDGE_X = (POLES.west + POLES.east) / 2;
/** the paths: each from a point of the plan to another (x, z), and half its width */
export const PATHS: readonly { from: readonly [number, number]; to: readonly [number, number]; half: number }[] = [
  { from: [BRIDGE_X, RIVER_ZONE.z0], to: [(ARCH.x0 + ARCH.x1) / 2, EDGE.north], half: 0.8 },
  { from: [BRIDGE_X, RIVER_ZONE.z1], to: [5.5, RIVER_ZONE.z1 + 1.2], half: 0.7 },
];

/**
 * a pebble: its radius (least and most), its height (a share of its radius, and the most), how many sides and how round its shoulder is (where its ring is, of its radius and
 * of its height); a group: how many groups are tried, how many pebbles in one (least and most), how far from its middle they lie; how far a pebble keeps from a path's edge and
 * from the edge of a place it may lie in; its tones (least and most, and how much darker its foot is); the seed
 */
const PEBBLE = { radius: [0.06, 0.15], high: 0.34, most: 0.05, sides: 7, ring: [0.78, 0.62], groups: 46, count: [2, 4], spread: 0.55, clear: 0.25, tone: [0.75, 1.1], foot: 0.8, up: [0.93, 0.97], apart: 0.02, seed: 8800 } as const;
const TURN = Math.PI * 2;

/** where pebbles may lie: the middle of the far bank, and the west of the near bank (east of it the boards lie and are put down) */
const FIELDS: readonly Rect[] = [
  { x0: EDGE.west + 2.6, x1: EDGE.east - 2.6, z0: EDGE.north + 1.9, z1: RIVER_ZONE.z0 - 0.5 },
  { x0: POLES.east + 0.6, x1: 3.4, z0: RIVER_ZONE.z1 + 0.5, z1: EDGE.south - STAIR.wide - 0.4 },
];
/** what stands on a bank, each a little wider than the thing: the ledge and the roots under it, the arch, the lantern, the great roots, the cushion of moss */
const KEPT: readonly Rect[] = [
  { x0: LEDGE.x0 - 1, x1: LEDGE.x1 + 1, z0: EDGE.north, z1: LEDGE.z1 + 1 },
  { x0: ARCH.x0 - 1.7, x1: ARCH.x1 + 1.6, z0: EDGE.north, z1: EDGE.north + 1.9 },
  { x0: MUSHROOM.x - 1, x1: MUSHROOM.x + 1, z0: MUSHROOM.z - 1, z1: MUSHROOM.z + 1 },
  ...PILLARS.map(([x, z]) => ({ x0: x - PILLAR.foot - 0.3, x1: x + PILLAR.foot + 0.3, z0: z - PILLAR.foot - 0.3, z1: z + PILLAR.foot + 0.3 })),
  { x0: CUSHION.x0 - 0.3, x1: CUSHION.x1 + 0.3, z0: CUSHION.z0, z1: CUSHION.z1 + 0.3 },
];

const inRect = (x: number, z: number, r: Rect, grow: number): boolean => x > r.x0 - grow && x < r.x1 + grow && z > r.z0 - grow && z < r.z1 + grow;
function toPath(x: number, z: number): number {
  return Math.min(
    ...PATHS.map((p) => {
      const [dx, dz] = [p.to[0] - p.from[0], p.to[1] - p.from[1]];
      const t = Math.max(0, Math.min(1, ((x - p.from[0]) * dx + (z - p.from[1]) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - p.from[0] - dx * t, z - p.from[1] - dz * t) - p.half;
    }),
  );
}

export function pebbleSkin(): PebbleSkin {
  const s: PebbleSkin = { position: [], normal: [], colour: [], index: [] };
  const rng = makeRng(PEBBLE.seed);
  const lain: { x: number; z: number; r: number }[] = [];
  const between = (pair: readonly [number, number]): number => pair[0] + rng() * (pair[1] - pair[0]);
  const free = (x: number, z: number, r: number): boolean =>
    FIELDS.some((f) => inRect(x, z, f, -r)) && !KEPT.some((k) => inRect(x, z, k, r)) && !ROOT_FEET.some((k) => inRect(x, z, k, r + PEBBLE.clear)) && toPath(x, z) > r + PEBBLE.clear;
  for (let g = 0; g < PEBBLE.groups; g++) {
    const field = FIELDS[g % FIELDS.length];
    const [gx, gz] = [between([field.x0, field.x1]), between([field.z0, field.z1])];
    const count = Math.round(between(PEBBLE.count));
    for (let k = 0; k < count; k++) {
      const [x, z, r] = [gx + (rng() - 0.5) * 2 * PEBBLE.spread, gz + (rng() - 0.5) * 2 * PEBBLE.spread, between(PEBBLE.radius)];
      const [long, turn, tone] = [1 + rng() * 0.5, rng() * TURN, between(PEBBLE.tone)];
      if (!free(x, z, r * long)) continue;
      const floor = groundAt(x, z);
      if (floor !== 0 && floor !== BANK.top) continue;
      // (no pebble lies in another)
      if (lain.some((l) => Math.hypot(l.x - x, l.z - z) < l.r + r * long + PEBBLE.apart)) continue;
      lain.push({ x, z, r: r * long });
      const high = Math.min(PEBBLE.most, r * PEBBLE.high);
      // an oval dome: a ring on the earth, a ring at its shoulder, and its top
      const at = (share: number, y: number, i: number): [number, number, number] => {
        const a = (i / PEBBLE.sides) * TURN;
        const [px, pz] = [Math.cos(a) * r * long * share, Math.sin(a) * r * share];
        return [x + px * Math.cos(turn) - pz * Math.sin(turn), floor + y, z + px * Math.sin(turn) + pz * Math.cos(turn)];
      };
      const first = s.position.length / 3;
      const put = (p: readonly [number, number, number], up: number, t: number): void => {
        const [nx, nz] = [p[0] - x, p[2] - z];
        const flat = Math.hypot(nx, nz) || 1;
        const lean = Math.sqrt(Math.max(0, 1 - up * up));
        s.position.push(...p);
        s.normal.push((nx / flat) * lean, up, (nz / flat) * lean);
        s.colour.push(t, t, t);
      };
      // (its sides look nearly up, as the floor does: the light that goes along the walls is not for it, and would draw it as a bright ring)
      for (let i = 0; i < PEBBLE.sides; i++) put(at(1, 0, i), PEBBLE.up[0], tone * PEBBLE.foot);
      for (let i = 0; i < PEBBLE.sides; i++) put(at(PEBBLE.ring[0], high * PEBBLE.ring[1], i), PEBBLE.up[1], tone);
      put([x, floor + high, z], 1, tone);
      const top = first + PEBBLE.sides * 2;
      for (let i = 0; i < PEBBLE.sides; i++) {
        const j = (i + 1) % PEBBLE.sides;
        const [a, b, c, d] = [first + i, first + j, first + PEBBLE.sides + j, first + PEBBLE.sides + i];
        s.index.push(a, c, b, a, d, c, d, top, c);
      }
    }
  }
  return s;
}
