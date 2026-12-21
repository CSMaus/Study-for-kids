import { GROUND_TOP, type BuildPart, type Picture, type Vec2, type Vec3 } from "@/world/vocabulary";
import type { MaterialId } from "@/world/materials";
import { CAMP_YARD } from "@/castle/outer/site/data";

export { CAMP_YARD };

/**
 * the training camp (docs/KIDS-TRAINING.md, 1.1): a fenced yard north of the river, between the east of the moat and the river's bend, reached by its own bridge from the village's
 * bank. a gate with a banner on its south side; inside, a place for each kind of training, which the child walks up to:
 *   the board (west of the path) the window that chooses a training
 *   the building plot (west)   building
 *   the trough (east)          feeding the bunnies and the cats
 *   the dummies (north)        the battles, the next level (they stand, nothing is done at them yet)
 * it is drawn with the world's own words (boxes of its materials), so the walk takes its fence, gate and stations as solids, as it takes the yard of the sandbox.
 */

/** the gate: the gap in the south side of the fence, from x to x, where the camp's bridge lands */
export const CAMP_GATE = { x: [20.5, 23.5] as Vec2 } as const;
/** the places of the trainings inside the yard, where the child stands to begin one (the middle of each, on the ground) */
export const CAMP_SPOTS = {
  // deep enough in the yard that the pillars of the gate are not between the camera and the board, and west of the path
  board: [19.5, -35] as Vec2,
  build: [20, -39] as Vec2,
  feed: [25, -33] as Vec2,
  battle: [22.5, -42] as Vec2,
} as const;

const HALF = 0.5;
/** the fence: posts every this many blocks, how thick and high a post is, the two rails by the heights of their middles and their thickness */
const FENCE = { every: 2, post: 0.24, high: 1.15, rails: [0.45, 0.9] as readonly number[], rail: 0.1 } as const;
/** the gate: its two pillars (thick, high), the beam over them (high, deep), the banner under the beam (wide, high, thin) */
const GATE = { pillar: 0.5, high: 3.6, beam: 0.4, beamDeep: 0.6, banner: [2.2, 1.0, 0.08] as Vec3, bannerDrop: 0.85 } as const;
/** the board that chooses a training: its posts, the board on them (wide, high, thick, the height of its middle) and its little roof */
const BOARD = { post: 0.2, postHigh: 1.9, wide: 2, high: 1.1, thick: 0.15, middle: 1.35, roof: [2.4, 0.15, 0.55] as Vec3, roofAt: 2.0 } as const;
/** the path of tiles from the gate into the middle of the yard: its width and where it ends */
const PATH = { wide: 2, x: 22, to: -36, high: 0.06 } as const;
/** the building plot: earth in a rim of planks (blocks across and deep from its middle), and the blocks that lie on it to be built with */
const PLOT = { half: 1, high: 0.1, rim: 0.22, thick: 0.14 } as const;
const PLOT_BLOCKS: readonly { at: Vec3; material: MaterialId }[] = [
  { at: [-0.5, 0.5, -0.5], material: "stone" },
  { at: [0.5, 0.5, -0.5], material: "stone" },
  { at: [-0.5, 1.5, -0.5], material: "brick" },
  { at: [0.5, 0.5, 0.5], material: "planks" },
];
/** the trough: its box of planks (wide, high, deep) and the hay in it (as high again over its top) */
const TROUGH = { size: [2.2, 0.55, 0.8] as Vec3, hay: 0.12 } as const;
/** the dummies: how many, how far apart, the post, the body, the head and the arms of each (sizes, and the heights of their middles) */
const DUMMY = { count: 3, apart: 2.5, post: [0.2, 1.0, 0.2] as Vec3, body: [0.6, 0.8, 0.4] as Vec3, bodyAt: 1.4, head: 0.45, headAt: 2.05, arms: [1.25, 0.15, 0.15] as Vec3, armsAt: 1.55 } as const;

const box = (material: MaterialId, at: Vec3, size: Vec3): BuildPart => ({ kind: "box", material, at: [at[0], GROUND_TOP + at[1], at[2]], size });

function fence(): BuildPart[] {
  const parts: BuildPart[] = [];
  const [x0, x1] = [CAMP_YARD.x[0] - HALF, CAMP_YARD.x[1] + HALF];
  const [z0, z1] = [CAMP_YARD.z[0] - HALF, CAMP_YARD.z[1] + HALF];
  // a post at a place along a side: along x the side is at z `at`, along z at x `at`
  const post = (along: number, at: number, alongX: boolean) => {
    const [x, z] = alongX ? [along, at] : [at, along];
    parts.push(box("log", [x, FENCE.high / 2, z], [FENCE.post, FENCE.high, FENCE.post]));
  };
  // a side of the fence from one corner to another, along x or along z, with a gap where it is cut (the gate)
  const side = (from: number, to: number, at: number, alongX: boolean, gap: Vec2 | null) => {
    const pieces: Vec2[] = gap ? [[from, gap[0]], [gap[1], to]] : [[from, to]];
    for (const [a, b] of pieces) {
      for (let p = a; p < b - FENCE.every / 2; p += FENCE.every) post(p, at, alongX);
      post(b, at, alongX);
      for (const y of FENCE.rails) {
        const length = b - a;
        parts.push(alongX ? box("planks", [(a + b) / 2, y, at], [length, FENCE.rail, FENCE.rail]) : box("planks", [at, y, (a + b) / 2], [FENCE.rail, FENCE.rail, length]));
      }
    }
  };
  side(x0, x1, z0, true, null);
  side(x0, x1, z1, true, CAMP_GATE.x);
  side(z0, z1, x0, false, null);
  side(z0, z1, x1, false, null);
  return parts;
}

function gate(): BuildPart[] {
  const z = CAMP_YARD.z[1] + HALF;
  const [a, b] = CAMP_GATE.x;
  const middle = (a + b) / 2;
  return [
    box("log", [a - GATE.pillar / 2, GATE.high / 2, z], [GATE.pillar, GATE.high, GATE.pillar]),
    box("log", [b + GATE.pillar / 2, GATE.high / 2, z], [GATE.pillar, GATE.high, GATE.pillar]),
    box("planks", [middle, GATE.high + GATE.beam / 2, z], [b - a + GATE.pillar * 2 + GATE.beam, GATE.beam, GATE.beamDeep]),
    // the banner hangs under the beam on the outer side, so it is seen from the bridge
    box("roofPink", [middle, GATE.high - GATE.bannerDrop, z + GATE.beamDeep / 2], GATE.banner),
  ];
}

function board(): BuildPart[] {
  const [x, z] = CAMP_SPOTS.board;
  const off = BOARD.wide / 2 - BOARD.post;
  return [
    box("log", [x - off, BOARD.postHigh / 2, z], [BOARD.post, BOARD.postHigh, BOARD.post]),
    box("log", [x + off, BOARD.postHigh / 2, z], [BOARD.post, BOARD.postHigh, BOARD.post]),
    box("planks", [x, BOARD.middle, z + BOARD.post / 2 + BOARD.thick / 2], [BOARD.wide, BOARD.high, BOARD.thick]),
    box("roofBlue", [x, BOARD.roofAt, z], BOARD.roof),
  ];
}

function path(): BuildPart[] {
  const parts: BuildPart[] = [];
  for (let z = CAMP_YARD.z[1]; z >= PATH.to; z--) parts.push(box("pathTile", [PATH.x, PATH.high / 2, z], [PATH.wide, PATH.high, 1]));
  return parts;
}

function plot(): BuildPart[] {
  const [x, z] = CAMP_SPOTS.build;
  const size = PLOT.half * 2 + 1;
  const parts: BuildPart[] = [box("earth", [x, PLOT.high / 2, z], [size, PLOT.high, size])];
  const out = size / 2 + PLOT.thick / 2;
  for (const s of [-1, 1]) {
    parts.push(box("planks", [x, PLOT.rim / 2, z + s * out], [size + PLOT.thick * 2, PLOT.rim, PLOT.thick]));
    parts.push(box("planks", [x + s * out, PLOT.rim / 2, z], [PLOT.thick, PLOT.rim, size]));
  }
  // a block's height is the height of its middle over the earth of the plot
  for (const b of PLOT_BLOCKS) parts.push(box(b.material, [x + b.at[0], PLOT.high + b.at[1], z + b.at[2]], [1, 1, 1]));
  return parts;
}

function trough(): BuildPart[] {
  const [x, z] = CAMP_SPOTS.feed;
  const [w, h, d] = TROUGH.size;
  return [box("planks", [x, h / 2, z], TROUGH.size), box("leaves", [x, h + TROUGH.hay / 2, z], [w - FENCE.rail * 2, TROUGH.hay, d - FENCE.rail * 2])];
}

function dummies(): BuildPart[] {
  const parts: BuildPart[] = [];
  const [cx, z] = CAMP_SPOTS.battle;
  for (let i = 0; i < DUMMY.count; i++) {
    const x = cx + (i - (DUMMY.count - 1) / 2) * DUMMY.apart;
    parts.push(box("log", [x, DUMMY.post[1] / 2, z], DUMMY.post));
    parts.push(box("plaster", [x, DUMMY.bodyAt, z], DUMMY.body));
    parts.push(box("plaster", [x, DUMMY.headAt, z], [DUMMY.head, DUMMY.head, DUMMY.head]));
    parts.push(box("planks", [x, DUMMY.armsAt, z], DUMMY.arms));
  }
  return parts;
}

/** the camp as words of the world's picture */
export function campYard(): Picture {
  const parts = [...fence(), ...gate(), ...path(), ...board(), ...plot(), ...trough(), ...dummies()];
  return [{ word: "build", parts, placed: parts.length, building: 0 }];
}
