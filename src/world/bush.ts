import { between, makeRng, seedOf } from "./rng";
import type { Vec2, Vec3 } from "./vocabulary";

/**
 * the shape of a bush (23.12.2026, the owner: the old bushes were green sponges): clusters of leaves of different sizes, shifted against one another, in three shades, the deep ones
 * low and inside, the light ones on top, so the bush has depth and is no block; and a few small flowers or berries on it. a bush is the same every time for the same place. sizes are in
 * blocks; the height of a cluster is its middle above the top of the ground, its x and z from the middle of the bush's cell. a bush is no solid: the hero walks through it everywhere.
 */

/** the shade of a cluster of leaves: 0 deep (low, inside), 1 the body of the bush, 2 light (the top that the sun finds) */
export type Tone = 0 | 1 | 2;
export type Lump = { size: Vec3; at: Vec3; tone: Tone };
/** what sits on a bush: a white or a pink flower, a yellow one, or a red berry */
export type DotKind = "white" | "pink" | "yellow" | "berry";
export type Dot = { size: number; at: Vec3; kind: DotKind };
export type BushShape = { leaves: Lump[]; dots: Dot[] };

/** the clusters of a low bush, from the deep base to the light top; each is moved and resized a little by the place */
const LOW: readonly Lump[] = [
  { size: [1.12, 0.5, 1.0], at: [0, 0.25, 0], tone: 0 },
  { size: [0.6, 0.5, 0.58], at: [0.4, 0.45, 0.24], tone: 1 },
  { size: [0.58, 0.54, 0.56], at: [-0.36, 0.5, -0.2], tone: 1 },
  { size: [0.52, 0.44, 0.58], at: [-0.32, 0.4, 0.34], tone: 0 },
  { size: [0.54, 0.46, 0.5], at: [0.3, 0.42, -0.36], tone: 1 },
  { size: [0.72, 0.44, 0.7], at: [0.02, 0.78, 0.02], tone: 1 },
  { size: [0.42, 0.36, 0.42], at: [0.24, 0.99, 0.14], tone: 2 },
  { size: [0.38, 0.32, 0.38], at: [-0.2, 0.97, -0.14], tone: 2 },
  { size: [0.28, 0.24, 0.28], at: [0.03, 1.17, 0.03], tone: 2 },
];
/** the clusters a tall bush has on top of that */
const TALL_TOP: readonly Lump[] = [
  { size: [0.5, 0.42, 0.5], at: [-0.06, 1.36, 0.06], tone: 1 },
  { size: [0.3, 0.28, 0.3], at: [0.05, 1.62, -0.02], tone: 2 },
];
/** where the flowers or berries sit: on the outside of the clusters */
const DOTS: readonly Vec3[] = [
  [0.66, 0.5, 0.22],
  [-0.32, 0.98, 0.42],
  [0.34, 1.12, -0.3],
  [-0.62, 0.36, -0.18],
  [0.08, 1.32, 0.2],
  [0.12, 0.6, -0.6],
];
const TALL_DOT: Vec3 = [-0.12, 1.78, 0.2];
const DOT_SIZE = 0.13;
const SHIFT = 0.07;
const GROWTH = 0.06;
/** what a bush wears: one kind of flower or berry for the whole bush, chosen by its place (a green bush has white flowers, yellow ones or red berries; a pink bush has white or pink flowers) */
const GREEN_WEARS: readonly DotKind[] = ["white", "yellow", "berry"];
const PINK_WEARS: readonly DotKind[] = ["white", "pink"];

const jittered = (rng: () => number, lump: Lump): Lump => ({
  size: [lump.size[0] + between(rng, -GROWTH, GROWTH), lump.size[1] + between(rng, -GROWTH, GROWTH), lump.size[2] + between(rng, -GROWTH, GROWTH)],
  at: [lump.at[0] + between(rng, -SHIFT, SHIFT), lump.at[1], lump.at[2] + between(rng, -SHIFT, SHIFT)],
  tone: lump.tone,
});

/** two faces that look the same way and lie nearer than this (a hundredth is what the depth buffer cannot tell apart, so this is well more) are moved apart by `NUDGE` */
const CLEAR = 0.03;
const NUDGE = 0.04;
const SETTLE_PASSES = 40;
const AXES = [0, 1, 2] as const;

/** the clusters and flowers moved, a little and only along the ground, so that no face of one is in the plane of a face of an earlier one: the faces that share a plane flicker as the camera turns */
function settled(leaves: Lump[], dots: Dot[]): BushShape {
  const boxes = [...leaves, ...dots.map((d) => ({ size: [d.size, d.size, d.size] as Vec3, at: d.at }))].map((b) => ({ size: b.size, at: [...b.at] as [number, number, number] }));
  for (let pass = 0; pass < SETTLE_PASSES; pass++) {
    let moved = false;
    for (let i = 1; i < boxes.length; i++) {
      const a = boxes[i];
      for (let j = 0; j < i; j++) {
        const b = boxes[j];
        for (const axis of AXES) {
          // the first cluster stands on the ground, and nothing is moved along the height under it. the near faces and the far faces, counted without a list for each (a world
          // of a few hundred bushes settled them in some 30 ms of the start of the walk)
          const near = Math.abs(a.at[axis] - a.size[axis] / 2 - (b.at[axis] - b.size[axis] / 2));
          const far = Math.abs(a.at[axis] + a.size[axis] / 2 - (b.at[axis] + b.size[axis] / 2));
          if (near < CLEAR || far < CLEAR) {
            a.at[axis] += NUDGE;
            moved = true;
          }
        }
      }
    }
    if (!moved) break;
  }
  return { leaves: leaves.map((l, i) => ({ size: l.size, at: boxes[i].at, tone: l.tone })), dots: dots.map((d, i) => ({ ...d, at: boxes[leaves.length + i].at })) };
}

/** the clusters and flowers of the bush standing at a place; a pink bush wears white or pink flowers */
export function bushShape(at: Vec2, tall: boolean, pink = false): BushShape {
  const rng = makeRng(seedOf(`bush ${at[0]},${at[1]}`));
  const leaves = (tall ? [...LOW, ...TALL_TOP] : LOW).map((lump) => jittered(rng, lump));
  const wears = pink ? PINK_WEARS : GREEN_WEARS;
  const kind = wears[Math.floor(rng() * wears.length) % wears.length];
  const spots = tall ? [...DOTS, TALL_DOT] : DOTS;
  const dots = spots.map((spot): Dot => ({ size: DOT_SIZE, at: spot, kind }));
  return settled(leaves, dots);
}

/* ---------- the picture of the leaves ---------- */

/** the picture laid on every face of a cluster: this many points to a side */
export const LEAF_SHEET = 16;
/** a small leaf is drawn in every square of this many points of it, so the face reads as many leaves and not one sponge */
const LEAF_CELL = 4;
/** the numbers of a point of a picture (red, green, blue, cover), where its cover is, and the cover of a point that is seen whole */
const POINT = 4;
const COVER = 3;
const WHOLE = 255;
/** the chance a leaf leans to the left */
const LEAN_LEFT = 0.5;

/**
 * the picture of the leaves, grey (each cluster gives it its shade): rows from the top, four numbers to a point. `base`, `light` and `dark` are the three greys, 0 to 255; the edges
 * of the picture are left plain, so two faces side by side do not show a seam
 */
export function leafSheet(base: number, light: number, dark: number): Uint8Array {
  const px = new Uint8Array(LEAF_SHEET * LEAF_SHEET * POINT);
  const put = (x: number, y: number, v: number) => {
    if (x < 1 || y < 1 || x >= LEAF_SHEET - 1 || y >= LEAF_SHEET - 1) return;
    const i = (y * LEAF_SHEET + x) * POINT;
    px[i] = px[i + 1] = px[i + 2] = v;
  };
  for (let i = 0; i < px.length; i += POINT) {
    px[i] = px[i + 1] = px[i + 2] = base;
    px[i + COVER] = WHOLE;
  }
  // one leaf to a square of four by four points, moved about in it: a light leaf of three points leaning one way, and under every second one a point of shade. light leaves on a
  // mid ground read as foliage; many dark points would read as the holes of a sponge
  const rng = makeRng(seedOf("bush leaves"));
  let n = 0;
  for (let cy = 0; cy < LEAF_SHEET; cy += LEAF_CELL) {
    for (let cx = 0; cx < LEAF_SHEET; cx += LEAF_CELL) {
      const x = cx + Math.floor(rng() * (LEAF_CELL - 1));
      const y = cy + 1 + Math.floor(rng() * (LEAF_CELL - 1));
      const lean = rng() < LEAN_LEFT ? -1 : 1;
      put(x, y, light);
      put(x + 1, y, light);
      put(x + (lean > 0 ? 1 : 0) + lean, y - 1, light);
      if (n++ % 2 === 0) put(x + (lean > 0 ? 0 : 1), y + 1, dark);
    }
  }
  return px;
}
