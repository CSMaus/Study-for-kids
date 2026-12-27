import type { Body, Vec3 } from "../../types";
import { HALL, PILLAR, PILLARS, PLATFORM_TOP, ROOT } from "./data";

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
