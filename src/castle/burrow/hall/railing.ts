import type { Body, Vec3 } from "../../types";
import { RIVER_ZONE } from "./data";
import { CELL, POLES } from "./things";

/**
 * the railing of the built bridge as numbers (the owner, 28.12.2026: when the bridge is built the child may go on and set a fine railing): at each side of the bridge a post of bent
 * root at each end of each cell, eight pairs from the near bank to the far one, a block over the boards; from a pair to the next two vines go as rails, one over the other, hanging a
 * little between the posts. the first pair by the near bank has a carved knob, every second pair after it a little mushroom lantern, amber as the lantern by the arch and weaker. the
 * child sets a pair at a time (walk/planks.ts), and the riddle keeps how many stand (bridge.ts, `rails`). a post stands against the outer side of its pole and beside the boards, in
 * neither; a vine goes from the face of a post to the face of the next. nothing here draws: thingsLife.ts draws these very boxes, and the bodies are the same boxes.
 */

/** a post: as thick as a pole, from the under side of the pole to a block over the boards; its upper part leans out by `lean` from `knee` up */
export const RAIL_POST = { thick: 0.2, foot: POLES.seat - POLES.thick, knee: 0.3, top: POLES.top + 1, lean: 0.03 } as const;
/** a rail: a vine so thick, its middle so high at the posts (the lower and the upper one), hanging so much lower in the middle of a span; drawn in so many lengths */
export const RAIL_VINE = { thick: 0.08, high: [0.5, 0.9], sag: 0.05, lengths: 4 } as const;
/** the lantern on a post: its stem, its cap and the crown of the cap (the side and the height of each) */
export const RAIL_LAMP = { stem: [0.06, 0.08], cap: [0.28, 0.1], crown: [0.16, 0.06] } as const;
/** the knob of the first pair: a collar, a ball and a tip (the side and the height of each) */
export const RAIL_KNOB = { collar: [0.26, 0.06], ball: [0.2, 0.15], tip: [0.1, 0.06] } as const;

export type RailBox = { min: Vec3; max: Vec3 };
/** the two sides of the bridge: the west one and the east one, each with the way that is out from the bridge */
const SIDES: readonly (readonly [number, 1 | -1])[] = [
  [POLES.west - POLES.thick / 2, -1],
  [POLES.east + POLES.thick / 2, 1],
];

/** where the pair `k` stands along the river (the first against the near bank, the last against the far one): its far and its near end */
export function postSpan(k: number): readonly [number, number] {
  const half = RAIL_POST.thick / 2;
  const mid = Math.min(RIVER_ZONE.z1 - half, Math.max(RIVER_ZONE.z0 + half, RIVER_ZONE.z1 - k * CELL));
  return [mid - half, mid + half];
}

/** whether the pair `k` has a lantern (every second one, the first after the pair with the knob) */
export const hasLamp = (k: number): boolean => k % 2 === 1;

/** a box on the side `side` from `x0` out by `wide`, between two heights and two places along the river */
function sideBox([edge, out]: readonly [number, 1 | -1], from: number, wide: number, y0: number, y1: number, z0: number, z1: number): RailBox {
  const [a, b] = [edge + out * from, edge + out * (from + wide)];
  return { min: [Math.min(a, b), y0, z0], max: [Math.max(a, b), y1, z1] };
}

/** the two posts of the pair `k`, each as its foot and its leaning upper part (the foot first) */
export function postBoxes(k: number): RailBox[] {
  const [z0, z1] = postSpan(k);
  return SIDES.flatMap((side) => [sideBox(side, 0, RAIL_POST.thick, RAIL_POST.foot, RAIL_POST.knee, z0, z1), sideBox(side, RAIL_POST.lean, RAIL_POST.thick, RAIL_POST.knee, RAIL_POST.top, z0, z1)]);
}

/** what stands on the two posts of the pair `k`, from the top of the post up: the knob of the first pair, the lantern of every second one, nothing on the others */
export function crownBoxes(k: number): RailBox[][] {
  const [z0, z1] = postSpan(k);
  const layers: readonly (readonly number[])[] = k === 0 ? [RAIL_KNOB.collar, RAIL_KNOB.ball, RAIL_KNOB.tip] : hasLamp(k) ? [RAIL_LAMP.stem, RAIL_LAMP.cap, RAIL_LAMP.crown] : [];
  return SIDES.map((side) => {
    let foot: number = RAIL_POST.top;
    return layers.map(([wide, high]) => {
      const [mz, from] = [(z0 + z1) / 2, RAIL_POST.lean + RAIL_POST.thick / 2 - wide / 2];
      const box = sideBox(side, from, wide, foot, foot + high, mz - wide / 2, mz + wide / 2);
      foot += high;
      return box;
    });
  });
}

/** a rail from the pair `k - 1` to the pair `k` as the points of its middle line: on a side, at a height; from the face of one post to the face of the next, lowest in the middle */
export function vineWay(k: number, side: 0 | 1, rail: 0 | 1): Vec3[] {
  const [edge, out] = SIDES[side];
  const [from, to] = [postSpan(k - 1)[0], postSpan(k)[1]];
  const x = edge + out * (RAIL_POST.lean + RAIL_POST.thick / 2);
  return Array.from({ length: RAIL_VINE.lengths + 1 }, (_, n): Vec3 => {
    const t = n / RAIL_VINE.lengths;
    return [x, RAIL_VINE.high[rail] - RAIL_VINE.sag * 4 * t * (1 - t), from + (to - from) * t];
  });
}

/** the pairs that stand when `n` are set, as numbers */
const pairs = (n: number): number[] => Array.from({ length: n }, (_, k) => k);

/**
 * the bodies of the railing when `n` pairs stand, each what is drawn: a post from its foot to its top, what stands on it, and each rail as the box its hanging vine fills. none is
 * stood on: they hold the one who walks the bridge from its sides, and the way along the bridge is free between them
 */
export function railBodies(n: number): Body[] {
  const box = (min: Vec3, max: Vec3): Body => ({ shape: "box", min, max });
  const half = RAIL_VINE.thick / 2;
  return pairs(n).flatMap((k) => {
    const posts = postBoxes(k);
    const out: Body[] = [];
    for (let p = 0; p < posts.length; p += 2) out.push(box([Math.min(posts[p].min[0], posts[p + 1].min[0]), posts[p].min[1], posts[p].min[2]], [Math.max(posts[p].max[0], posts[p + 1].max[0]), posts[p + 1].max[1], posts[p].max[2]]));
    for (const crown of crownBoxes(k)) {
      const wide = crown.reduce((best, c) => (c.max[0] - c.min[0] > best.max[0] - best.min[0] ? c : best), crown[0]);
      if (crown.length > 0) out.push(box([wide.min[0], crown[0].min[1], wide.min[2]], [wide.max[0], crown[crown.length - 1].max[1], wide.max[2]]));
    }
    if (k > 0) {
      for (const side of [0, 1] as const) {
        for (const rail of [0, 1] as const) {
          const way = vineWay(k, side, rail);
          const [first, last] = [way[0], way[way.length - 1]];
          out.push(box([first[0] - half, RAIL_VINE.high[rail] - RAIL_VINE.sag - half, last[2]], [first[0] + half, RAIL_VINE.high[rail] + half, first[2]]));
        }
      }
    }
    return out;
  });
}
