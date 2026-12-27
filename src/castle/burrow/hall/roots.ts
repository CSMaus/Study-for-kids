import type { Body, Vec3 } from "../../types";
import { BANK, EDGE, HALL, LEVELS, OUT, PILLAR, PILLARS, PLATFORM, PLATFORM_TOP, RIVER, ROOT, STAIR } from "./data";
import { DROP_END, WALL_HITS } from "./ribs";

/**
 * the big roots of the hall as boxes (their bodies are large shapes; their bark is a painted sheet, life.ts). the ribs of the vault themselves bend and are no boxes (ribs.ts);
 * where a rib meets a wall it comes down the wall in two thinner pieces and goes on painted (sheets.ts); two great roots stand in the far corners from the
 * floor to the vault; and the sides of the platform and of the stair, which are one root, are faced with the same bark. nothing here draws.
 */

/** a box of a root: its low and high corners, the axis its bark runs along (0 x, 1 y, 2 z), and the faces that are drawn when not all are (an axis and a side of it) */
export type RootBlock = { min: Vec3; max: Vec3; grain: 0 | 1 | 2; only?: readonly (readonly [0 | 1 | 2, 1 | -1])[] };

/** how far a root that comes down a wall stands out of it, for its upper and its lower piece; how much thinner the lower is; and the height the upper ends at */
const DROP = { out: [0.6, 0.35], thin: 0.6, middle: 11 } as const;
/** how far a facing stands off the face it lies on */
const SKIN = 0.012;

function blocks(): RootBlock[] {
  const out: RootBlock[] = [];
  const top = HALL.vault;
  // a rib of the vault that meets a wall comes down it (ribs.ts): an upper piece of its width, and a thinner lower one
  for (const hit of WALL_HITS) {
    const [wide, o0, o1] = [Math.max(0.5, hit.wide), DROP.out[0], DROP.out[1]];
    const place = (half: number, y0: number, y1: number, o: number): RootBlock =>
      hit.wall === "n"
        ? { min: [hit.at - half, y0, EDGE.north], max: [hit.at + half, y1, EDGE.north + o], grain: 1 }
        : hit.wall === "s"
          ? { min: [hit.at - half, y0, EDGE.south - o], max: [hit.at + half, y1, EDGE.south], grain: 1 }
          : hit.wall === "w"
            ? { min: [EDGE.west, y0, hit.at - half], max: [EDGE.west + o, y1, hit.at + half], grain: 1 }
            : { min: [EDGE.east - o, y0, hit.at - half], max: [EDGE.east, y1, hit.at + half], grain: 1 };
    out.push(place(wide / 2, DROP.middle, top, o0), place((wide * DROP.thin) / 2, DROP_END, DROP.middle, o1));
  }
  for (const body of pillarBodies()) if (body.shape === "box") out.push({ min: body.min, max: body.max, grain: 1 });
  // the platform and the stair are one root: their sides toward the hall are faced with its bark
  const [px, pz] = [EDGE.west + PLATFORM.wide, EDGE.south - PLATFORM.deep];
  out.push({ min: [EDGE.west, RIVER.top - 0.5, pz - SKIN], max: [px, PLATFORM_TOP, pz], grain: 1, only: [[2, -1]] });
  out.push({ min: [px, BANK.top, pz], max: [px + SKIN, PLATFORM_TOP, EDGE.south], grain: 1, only: [[0, 1]] });
  for (const l of LEVELS) {
    // a tread of the stair: its side toward the hall, and its rise
    if (l.name.startsWith("stair.")) {
      out.push({ min: [l.x0, BANK.top, l.z0 - SKIN], max: [l.x1, l.top, l.z0], grain: 1, only: [[2, -1]] });
      out.push({ min: [l.x1, l.top - STAIR.rise, l.z0], max: [l.x1 + SKIN, l.top, l.z1], grain: 2, only: [[0, 1]] });
    }
    // a step out of the water: its rise toward the water, and its end toward the hall
    if (l.name.startsWith("out.")) {
      out.push({ min: [l.x0, l.top - OUT.rise, l.z0 - SKIN], max: [l.x1, l.top, l.z0], grain: 0, only: [[2, -1]] });
      out.push({ min: [l.x0 - SKIN, RIVER.top - 0.5, l.z0], max: [l.x0, l.top, l.z1], grain: 1, only: [[0, -1]] });
    }
  }
  return out;
}

/** the great roots of the far corners as what stops the walker: the trunk of each from the floor to the vault, and its wider foot */
export function pillarBodies(): Body[] {
  return PILLARS.flatMap(([x, z]): Body[] => {
    const [sx, sz] = [x < 0 ? 1 : -1, z < 0 ? 1 : -1];
    const box = (side: number, high: number): Body => ({ shape: "box", min: [Math.min(x, x + sx * side), 0, Math.min(z, z + sz * side)], max: [Math.max(x, x + sx * side), high, Math.max(z, z + sz * side)] });
    return [box(PILLAR.side, HALL.vault), box(PILLAR.foot, PILLAR.footHigh)];
  });
}

/** the root one goes up by, in the corner of the platform: a block thick, from the platform into the vault */
export const ROOT_UP_BLOCK: RootBlock = { min: [ROOT.x - ROOT.side / 2, PLATFORM_TOP, ROOT.z - ROOT.side / 2], max: [ROOT.x + ROOT.side / 2, PLATFORM_TOP + ROOT.height, ROOT.z + ROOT.side / 2], grain: 1 };
export const rootUpBody = (): Body => ({ shape: "box", min: ROOT_UP_BLOCK.min, max: ROOT_UP_BLOCK.max });

export const ROOT_BLOCKS: readonly RootBlock[] = blocks();
