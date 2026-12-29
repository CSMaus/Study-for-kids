import type { Body, Vec3 } from "../../types";
import { HALL, PILLAR, PILLARS, PLATFORM_TOP, ROOT } from "./data";
import type { Trunk } from "./wood";

/**
 * the big roots of the hall that are boxes (their bodies are large shapes; their bark is a painted sheet, life.ts): two great roots stand in the far corners from the floor to the
 * vault, and the root one goes up by. (the ribs of the vault and the roots of the walls bend and are no boxes: tubes.ts.) (the sides of the platform and of the stair, which are one root, have the same bark: they are faces of the ground, ground.ts.) nothing here draws.
 */

/** a box of a root: its low and high corners, the axis its bark runs along (0 x, 1 y, 2 z), and the faces that are drawn when not all are (an axis and a side of it) */
export type RootBlock = { min: Vec3; max: Vec3; grain: 0 | 1 | 2; only?: readonly (readonly [0 | 1 | 2, 1 | -1])[] };

function blocks(): RootBlock[] {
  const out: RootBlock[] = [];
  const top = HALL.vault;
  // a great root of a far corner: its foot stands on the floor, and its trunk on its foot (not in it); the faces that are against a wall or the floor are not drawn
  for (const [x, z] of PILLARS) {
    const [sx, sz]: [1 | -1, 1 | -1] = [x < 0 ? 1 : -1, z < 0 ? 1 : -1];
    const span = (side: number, y0: number, y1: number): Pick<RootBlock, "min" | "max"> => ({ min: [Math.min(x, x + sx * side), y0, Math.min(z, z + sz * side)], max: [Math.max(x, x + sx * side), y1, Math.max(z, z + sz * side)] });
    out.push({ ...span(PILLAR.foot, 0, PILLAR.footHigh), grain: 1, only: [[0, sx], [2, sz], [1, 1]] });
    out.push({ ...span(PILLAR.side, PILLAR.footHigh, top), grain: 1, only: [[0, sx], [2, sz]] });
  }
  return out;
}

/**
 * the shape of a great root of a far corner: it is round and grows down the corner (a quarter of it stands out of the two walls), of unlike swells with a fold between two. it is
 * `wide` at the top of its foot and narrows to `narrow` at `crownFrom`, over which it spreads by `crown` into the vault; under the top of its foot it flares by `flare` to the
 * floor (`flareBend`: how hollow the flare is), and its folds grow deeper there (`fold`, and `foldFoot` more at the floor), so its foot is of toes that go apart. `lobes` swells
 * to its quarter, their widths unlike by `warp`; up to `straight` it stands straight (there its body is held to its picture), over that its swells sway by `sway` and it swells
 * and narrows by `swell`. its body is of layers (`layers`: their lower sides; the last goes to the vault and is as wide as the root is at `eye`), each of `stairs` boxes out of
 * the corner whose far corners are `out` over the wood. its picture has a row of corners every `row` up to the top of its foot and every `rowHigh` over it.
 * (all of it is within the boxes the root was: `PILLAR.side` over its foot, `PILLAR.foot` at the floor.)
 */
export const TRUNK = {
  wide: 1.42,
  narrow: 1,
  crown: 0.3,
  crownFrom: 12.4,
  flare: 0.5,
  flareBend: 1.5,
  lobes: 2.6,
  warp: 0.09,
  warpTurns: 1.7,
  fold: 0.15,
  foldFoot: 0.3,
  round: 0.75,
  straight: 2.4,
  sway: 0.3,
  swayHigh: 0.42,
  swell: 0.05,
  swellHigh: 0.9,
  apart: 2.3,
  layers: [0, 0.1, 0.2, 0.3, 0.45, 0.6, 0.75, 0.9, 1.05, 1.2],
  eye: 1.7,
  stairs: 18,
  out: 0.015,
  row: 0.15,
  rowHigh: 0.64,
} as const;

/** how far a great root reaches out of its corner at a share `t` of its quarter turn (0 along x, 1 along z) and a height, and how much of a swell the place is (0 a fold) */
export function pillarReach(n: number, t: number, y: number): { reach: number; swell: number } {
  const low = Math.max(0, 1 - y / PILLAR.footHigh);
  const taper = Math.min(1, Math.max(0, (y - PILLAR.footHigh) / (TRUNK.crownFrom - PILLAR.footHigh)));
  const high = Math.max(0, (y - TRUNK.crownFrom) / (HALL.vault - TRUNK.crownFrom));
  const over = Math.max(0, y - TRUNK.straight);
  const free = Math.min(1, over);
  const base = TRUNK.wide + (TRUNK.narrow - TRUNK.wide) * taper + TRUNK.crown * high * high + TRUNK.flare * low ** TRUNK.flareBend + TRUNK.swell * free * Math.sin(over * TRUNK.swellHigh + n);
  const line = TRUNK.lobes * (t + TRUNK.warp * Math.sin(Math.PI * 2 * TRUNK.warpTurns * t + n * TRUNK.apart)) + n * TRUNK.apart + TRUNK.sway * free * Math.sin(over * TRUNK.swayHigh + n);
  const swell = Math.abs(Math.sin(Math.PI * line)) ** TRUNK.round;
  return { reach: base - (TRUNK.fold + TRUNK.foldFoot * low) * (1 - swell), swell };
}

/** the great roots of the far corners as shapes to draw (wood.ts, `trunkSkin`): the corner each grows down, the ways out of it, and the heights of its rows of corners */
export function pillarTrunks(): Trunk[] {
  const heights: number[] = [];
  for (let y = 0; y < PILLAR.footHigh - TRUNK.row / 2; y += TRUNK.row) heights.push(y);
  const rows = Math.ceil((HALL.vault - PILLAR.footHigh) / TRUNK.rowHigh);
  for (let j = 0; j <= rows; j++) heights.push(PILLAR.footHigh + ((HALL.vault - PILLAR.footHigh) * j) / rows);
  return PILLARS.map(([x, z], n): Trunk => ({ x, z, sx: x < 0 ? 1 : -1, sz: z < 0 ? 1 : -1, heights, reach: (t, y) => pillarReach(n, t, y) }));
}

/**
 * the great roots of the far corners as what stops the walker. a root is round and flares, and a body is a box: so each is of layers of boxes out of its corner, the far corner
 * of each box a little over the wood (the picture and the body are one within a tenth of a block: bodies.test.ts)
 */
export function pillarBodies(): Body[] {
  return PILLARS.flatMap(([x, z], n): Body[] => {
    const [sx, sz] = [x < 0 ? 1 : -1, z < 0 ? 1 : -1];
    return TRUNK.layers.flatMap((y0, k): Body[] => {
      const last = k === TRUNK.layers.length - 1;
      const [y1, at] = last ? [HALL.vault, TRUNK.eye] : [TRUNK.layers[k + 1], (y0 + TRUNK.layers[k + 1]) / 2];
      return Array.from({ length: TRUNK.stairs }, (_, i): Body => {
        const t = (i + 0.5) / TRUNK.stairs;
        const reach = pillarReach(n, t, at).reach + TRUNK.out;
        const [fx, fz] = [x + sx * reach * Math.cos((t * Math.PI) / 2), z + sz * reach * Math.sin((t * Math.PI) / 2)];
        return { shape: "box", min: [Math.min(x, fx), y0, Math.min(z, fz)], max: [Math.max(x, fx), y1, Math.max(z, fz)] };
      });
    });
  });
}

/** the root one goes up by, in the corner of the platform: a block thick, from the platform into the vault */
export const ROOT_UP_BLOCK: RootBlock = { min: [ROOT.x - ROOT.side / 2, PLATFORM_TOP, ROOT.z - ROOT.side / 2], max: [ROOT.x + ROOT.side / 2, PLATFORM_TOP + ROOT.height, ROOT.z + ROOT.side / 2], grain: 1 };
export const rootUpBody = (): Body => ({ shape: "box", min: ROOT_UP_BLOCK.min, max: ROOT_UP_BLOCK.max });

export const ROOT_BLOCKS: readonly RootBlock[] = blocks();
