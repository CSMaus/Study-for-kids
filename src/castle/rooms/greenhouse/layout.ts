import { POOL, data, onFloor } from "./data";

/**
 * the plan of the greenhouse, as the prototype works it out: which wall a cell of the rim belongs to, which cells are glass, and what the ground of each cell
 * of the floor is: paving (the ring path round the island with the pool, the way to the door, the west nook, the east end) or a raised bed. pure sums of the
 * grid; nothing here is drawn.
 */

const { w: GW, h: GH } = data.grid;

export const GRID_W = GW;
export const GRID_H = GH;
/** the height the plants stand at: the top of the soil of a bed */
export const SOIL_TOP = 0.25;

/** the x and z of the middle of a cell, in blocks from the middle of the room */
export const cellX = (gx: number): number => gx - (GW - 1) / 2;
export const cellZ = (gy: number): number => gy - (GH - 1) / 2;

export type Rim = "n" | "s" | "w" | "e";

/** the wall a cell outside the floor belongs to: the side of the floor it stands on, and for the stepped corners the side its diagonal looks to */
export function rimSide(gx: number, gy: number): Rim | null {
  if (onFloor(gx, gy)) return null;
  if (onFloor(gx, gy + 1)) return "n";
  if (onFloor(gx, gy - 1)) return "s";
  if (onFloor(gx + 1, gy)) return "w";
  if (onFloor(gx - 1, gy)) return "e";
  if (onFloor(gx + 1, gy + 1) || onFloor(gx - 1, gy + 1)) return "n";
  if (onFloor(gx + 1, gy - 1) || onFloor(gx - 1, gy - 1)) return "s";
  return null;
}

/** the cells of the north and south walls from the fifth to the last but one, and of the west wall from the sixth to the eleventh, are glass between the second and the ninth block */
export function isGlassCell(gx: number, gy: number): boolean {
  return ((gy === 0 || gy === GH - 1) && gx >= 5 && gx <= GW - 2) || (gx === 0 && gy >= 5 && gy <= 10);
}

/** the doorway: the cells 7 and 8 of the east wall, 5 blocks high */
export function isDoorCell(gx: number, gy: number): boolean {
  return gx === GW - 1 && (gy === 7 || gy === 8);
}

export type Ground = "path" | "bed" | null;

/** the island: its pool, paved round, and its beds; the ring path; the way to the door; the west nook; the east end. the rest is beds */
export function groundOf(gx: number, gy: number): Ground {
  if (!onFloor(gx, gy)) return null;
  const x = cellX(gx);
  const z = cellZ(gy);
  const ax = Math.abs(x - POOL.x);
  const az = Math.abs(z);
  if (ax <= 5 && az <= 1.5) return Math.hypot(x - POOL.x, z) < 2.3 ? "path" : "bed";
  if (ax <= 7 && az <= 3.5) return "path";
  if (x > 5.5 && az <= 0.5) return "path";
  if (x < -8.5 && az <= 2.5) return "path";
  if (x >= 9 && az >= 2.5) return "path";
  return "bed";
}

/** how many cells from the path a bed cell is, up to 3 (4 when it is further): low plants by the path, tall ones by the glass */
export function pathDistance(gx: number, gy: number): number {
  for (let k = 1; k <= 3; k++) for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) if (groundOf(gx + a, gy + b) === "path") return k;
  return 4;
}

/** whether a bed cell is in the island with the pool */
export function onIsland(gx: number, gy: number): boolean {
  return Math.abs(cellX(gx) - POOL.x) <= 5 && Math.abs(cellZ(gy)) <= 1.5;
}
