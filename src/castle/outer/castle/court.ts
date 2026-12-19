import { GX, GZ, TY, WX, WZ } from "./data";
import type { Plan } from "./plan";

/**
 * where the court of the castle is lawn, where it is garden, and what is taken; the prototype's `isLawn`, `inGarden`, `near`, `blocked` and `occ`.
 * they are pure functions of a point (and of what the plan has placed), so the scattering that uses them is the same for the same seed.
 */

/** whether (x, z) is within r of the middle of either little garden */
export function inGarden(x: number, z: number, r: number): boolean {
  return Math.hypot(Math.abs(x) - GX, z - GZ) < r;
}

/** whether the block at (x, z) of the court is lawn: inside the walls and outside everything that is built on the court */
export function isLawn(x: number, z: number): boolean {
  if (Math.abs(x) > WX - 1 || Math.abs(z) > WZ - 1) return false;
  if (Math.abs(x) <= 9 && z <= 0) return false; // the hall
  if (Math.abs(x) <= 6 && z <= 5) return false; // the vestibule and the porch
  if (Math.abs(x) >= 9 && Math.abs(z + 6) <= 1.6) return false; // the passages to the greenhouse and to the star tower
  if (Math.abs(x) >= 10 && Math.abs(x) <= 17 && z <= -8) return false; // the kitchen and the library
  if (Math.abs(x) <= 2) return false; // the path from the gate
  if (Math.hypot(x, z - 8) < 4.3) return false; // the fountain's round
  if (Math.hypot(Math.abs(x) - 5, z - 12.5) < 3.7) return false; // the towers of the gate
  if (Math.hypot(Math.abs(x) - 18.5, Math.abs(z) - 12.5) < 4.7) return false; // the towers of the corners
  return true;
}

/** whether a whole block of the castle stands within one block of (x, z) at the height of the terrace */
export function near(plan: Plan, x: number, z: number): boolean {
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (plan.isSolid(x + a, TY, z + b)) return true;
  return false;
}

/**
 * whether the ground at (x, z), r wide, is where the castle with its moat, its annexes and its bridge stands (the prototype's `blocked`): the grass round
 * the castle is not laid there. the bridge's approach is kept clear for the path of the site.
 */
export function blocked(x: number, z: number, r: number): boolean {
  return (
    (Math.abs(x) < 30 + r && Math.abs(z) < 23 + r) ||
    (x < -19 && x > -33 - r && Math.abs(z + 6) < 8 + r) ||
    Math.hypot(x - 32, z + 6) < 5.8 + r ||
    (x < 33 + r && x > 18 && Math.abs(z + 6) < 1.6 + r) ||
    Math.hypot(x - 18, z - 34) < 8 + r ||
    (Math.abs(x) < 2 + r && z > 22)
  );
}
