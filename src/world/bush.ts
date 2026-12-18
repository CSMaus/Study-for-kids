import { between, makeRng, seedOf } from "./rng";
import type { Vec2, Vec3 } from "./vocabulary";

/**
 * the shape of a bush: several leaf blocks of different sizes, shifted against one another, so it is no cube, and a few
 * small flowers sitting on it. a bush is the same every time for the same place. sizes are in blocks; the height of a
 * lump is its middle above the top of the ground, its x and z from the middle of the bush's cell.
 */

export type Lump = { size: Vec3; at: Vec3 };
export type Dot = { size: number; at: Vec3; white: boolean };
export type BushShape = { leaves: Lump[]; dots: Dot[] };

/** the lumps of a low bush; each is moved and resized a little by the place */
const LOW: readonly Lump[] = [
  { size: [1.1, 0.7, 1.1], at: [0, 0.35, 0] },
  { size: [0.75, 0.55, 0.75], at: [0.28, 0.85, -0.12] },
  { size: [0.6, 0.45, 0.6], at: [-0.32, 0.75, 0.26] },
  { size: [0.45, 0.35, 0.45], at: [0.05, 1.22, 0.05] },
];
/** the lump a tall bush has on top of that */
const TALL_TOP: Lump = { size: [0.6, 0.5, 0.6], at: [-0.1, 1.6, 0] };
/** where the small flowers sit: on the outside of the lumps */
const DOTS: readonly Vec3[] = [
  [0.56, 0.45, 0.2],
  [-0.3, 0.98, 0.4],
  [0.3, 1.14, -0.3],
  [-0.56, 0.3, -0.2],
  [0.05, 1.42, 0.2],
];
const TALL_DOT: Vec3 = [-0.1, 1.9, 0.25];
const DOT_SIZE = 0.14;
const SHIFT = 0.1;
const GROWTH = 0.08;

const jittered = (rng: () => number, lump: Lump): Lump => ({
  size: [lump.size[0] + between(rng, -GROWTH, GROWTH), lump.size[1] + between(rng, -GROWTH, GROWTH), lump.size[2] + between(rng, -GROWTH, GROWTH)],
  at: [lump.at[0] + between(rng, -SHIFT, SHIFT), lump.at[1], lump.at[2] + between(rng, -SHIFT, SHIFT)],
});

/** two faces that look the same way and lie nearer than this (a hundredth is what the depth buffer cannot tell apart, so this is well more) are moved apart by `NUDGE` */
const CLEAR = 0.03;
const NUDGE = 0.04;
const SETTLE_PASSES = 12;
const AXES = [0, 1, 2] as const;

/** the lumps and flowers moved, a little and only along the ground, so that no face of one is in the plane of a face of an earlier one: the faces that share a plane flicker as the camera turns */
function settled(leaves: Lump[], dots: Dot[]): BushShape {
  const boxes = [...leaves, ...dots.map((d): Lump => ({ size: [d.size, d.size, d.size], at: d.at }))].map((b) => ({ size: b.size, at: [...b.at] as [number, number, number] }));
  for (let pass = 0; pass < SETTLE_PASSES; pass++) {
    let moved = false;
    for (let i = 1; i < boxes.length; i++) {
      for (let j = 0; j < i; j++) {
        for (const axis of AXES) {
          // the first lump stands on the ground, and nothing is moved along the height under it
          const faces = [-1, 1].map((sign) => Math.abs(boxes[i].at[axis] + (sign * boxes[i].size[axis]) / 2 - (boxes[j].at[axis] + (sign * boxes[j].size[axis]) / 2)));
          if (faces.some((gap) => gap < CLEAR)) {
            boxes[i].at[axis] += NUDGE;
            moved = true;
          }
        }
      }
    }
    if (!moved) break;
  }
  return { leaves: leaves.map((l, i) => ({ size: l.size, at: boxes[i].at })), dots: dots.map((d, i) => ({ ...d, at: boxes[leaves.length + i].at })) };
}

/** the lumps and flowers of the bush standing at a place */
export function bushShape(at: Vec2, tall: boolean): BushShape {
  const rng = makeRng(seedOf(`bush ${at[0]},${at[1]}`));
  const leaves = (tall ? [...LOW, TALL_TOP] : LOW).map((lump) => jittered(rng, lump));
  const spots = tall ? [...DOTS, TALL_DOT] : DOTS;
  const dots = spots.map((spot, i): Dot => ({ size: DOT_SIZE, at: spot, white: (i + Math.floor(rng() * 2)) % 2 === 0 }));
  return settled(leaves, dots);
}
