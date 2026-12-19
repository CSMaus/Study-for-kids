import { M } from "../../kit/materials";
import type { Body, FlatShape, MaterialSpec, Vec3 } from "../../types";

/**
 * where the round and the turned things of the kitchen stand, in blocks, and the sizes they are made with: the numbers of the prototype, shared by the
 * code that makes them (parts.ts) and the code that names their bodies and their flat faces for the tests (the build files). a cylinder is given as the
 * prototype's `cyl` gave it: the foot at y, the radius at the foot r, the height h, the radius at the top rTop.
 */

export type Cylinder = { x: number; y: number; z: number; r: number; h: number; rTop: number; segments: number };
const cyl = (x: number, y: number, z: number, r: number, h: number, rTop: number, segments: number): Cylinder => ({ x, y, z, r, h, rTop, segments });

/* ---------- the cookware on the plate of the stove: a cauldron with soup in it, a pot, a kettle with a lid; a spoon in the cauldron ---------- */

export const PLATE_TOP = 1.44;
export const CAULDRON = cyl(-6, PLATE_TOP, -7.15, 0.5, 0.6, 0.62, 12);
/** the soup is a disc a little above the lid of the cauldron: 0.003 over its top, and its own 0.03 thick */
export const SOUP = cyl(-6, 2.043, -7.15, 0.52, 0.03, 0.52, 12);
export const POT = cyl(-7.9, PLATE_TOP, -7.2, 0.36, 0.4, 0.4, 12);
export const KETTLE = cyl(-4.2, PLATE_TOP, -7.25, 0.3, 0.5, 0.3, 12);
export const LID = cyl(-4.2, 1.943, -7.25, 0.14, 0.16, 0.05, 10);
export const SPOUT = { from: [-4, 1.8, -7.25], to: [-3.6, 2.05, -7.25], thick: 0.07 } as const;
export const SPOON = { from: [-5.8, 2.1, -7.1], to: [-5.3, 2.8, -6.9], thick: 0.06 } as const;

/* ---------- the pans on the copper rail over the chopping table: the radius of each; they hang in the plane z, their handles up ---------- */

export const PAN_Z = -5.86;
export const PAN_THICK = 0.07;
export const PANS: readonly (readonly [number, number])[] = [
  [-2, 0.36],
  [-1.1, 0.3],
  [-0.3, 0.24],
  [0.6, 0.3],
];
/** the middle of a pan stands this high over the rail line (3.36 less its radius, and 0.1) */
export const PAN_LINE = 3.46;
export const PAN_HANDLE = { y: 3.66, tall: 0.5, wide: 0.07, deep: 0.05 } as const;

/* ---------- the two barrels by the south-west corner ---------- */

export const BARRELS: readonly (readonly [number, number])[] = [
  [-9.6, 6.7],
  [-8.2, 6.9],
];
/** a barrel is two cones joined at their wide ends (the lower: 0.5 to 0.6 over 0.55; the upper: 0.6 to 0.5 over 0.55), three iron hoops, a lid */
export const BARREL = { lowerR: 0.5, lowerTop: 0.6, upperR: 0.6, upperTop: 0.5, half: 0.55, hoopHeights: [0.12, 0.55, 0.98], hoop: 0.56, hoopWide: 0.62, hoopTall: 0.08, hoopLower: 0.04, lid: 0.46, lidAt: 1.1, lidTall: 0.03, segments: 12 } as const;
export const BARREL_TOP = 1.13;

/* ---------- the cats: white, cream, white; sitting or lying in a loaf ---------- */

export type Cat = { x: number; y: number; z: number; turn: number; sits: boolean; coat: "white" | "cream" };
export const CATS: readonly Cat[] = [
  { x: -3.9, y: 0, z: -4.9, turn: -2.4, sits: false, coat: "white" },
  { x: -9.6, y: BARREL_TOP, z: 6.7, turn: -0.5, sits: true, coat: "cream" },
  { x: 7.2, y: 0, z: 3, turn: 2.6, sits: true, coat: "white" },
];

/* ---------- the iron ring of the chandelier and the cloth of the big table (the set) ---------- */

export const RING = { r: 1.45, tube: 0.06, y: 6.74, radial: 6, tubular: 24 } as const;
export const CLOTH_SIZE: readonly [number, number] = [7.3, 1.2];
export const CLOTH_REPEAT = 4;
/** the cloth lies on the table top (1.41) 0.02 over it, so that its face is not in the plane of the top and does not shimmer on it (the prototype laid it 0.006 over) */
export const CLOTH_Y = 1.43;

/* ---------- the pie on its small table (the finds) ---------- */

export const PIE = { x: -2.6, z: 7, y: 1.08 } as const;
export const PIE_CAKE = cyl(PIE.x, PIE.y, PIE.z, 0.42, 0.18, 0.46, 14);
export const PIE_HONEY = cyl(PIE.x, PIE.y + 0.18, PIE.z, 0.36, 0.03, 0.36, 14);
export const PIE_STARS: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.18, 0.1],
  [-0.16, 0.14],
  [0.02, -0.2],
];
export const PIE_STAR = { y: 1.31, size: [0.1, 0.04, 0.1], turn: 0.78 } as const;

/* ---------- what the tests are told of them ---------- */

/** a round body of a cylinder: the widest of its two radii, from its foot to its top */
export function roundBody(c: Cylinder, extra = 0): Body {
  return { shape: "round", at: [c.x, c.y, c.z], radius: Math.max(c.r, c.rTop), height: c.h + extra };
}

/** the two horizontal faces of a cylinder that look up and look down, as flat shapes for the check of faces */
export function capsOf(c: Cylinder, down = true): FlatShape[] {
  const up: FlatShape = { shape: "disc", at: [c.x, c.y + c.h, c.z], radius: c.rTop, inner: 0, facing: [1] };
  return down ? [up, { shape: "disc", at: [c.x, c.y, c.z], radius: c.r, inner: 0, facing: [-1] }] : [up];
}

/**
 * the bodies of a cat: where it lies in a loaf, the body and the head; where it sits, one post. a cat is turned about the vertical by `turn`, and its frame looks
 * along +x, as the prototype built it.
 */
export function catBodies(cat: Cat): Body[] {
  const cos = Math.cos(cat.turn);
  const sin = Math.sin(cat.turn);
  const round = (lx: number, radius: number, height: number): Body => ({ shape: "round", at: [cat.x + lx * cos, cat.y, cat.z - lx * sin], radius, height });
  return cat.sits ? [round(CAT_SIT.at, CAT_SIT.radius, CAT_SIT.height)] : [round(0, CAT_LOAF.radius, CAT_LOAF.height), round(CAT_LOAF.headAt, CAT_LOAF.headRadius, CAT_LOAF.headHeight)];
}
const CAT_SIT = { at: 0.06, radius: 0.27, height: 0.82 } as const;
const CAT_LOAF = { radius: 0.3, height: 0.36, headAt: 0.47, headRadius: 0.2, headHeight: 0.53 } as const;

/** the three tongues of the fire: the material, the middle of the foot, the size, and the rate and the phase of the slow breath of each */
export const FIRE: readonly { mat: MaterialSpec; at: Vec3; size: Vec3; rate: number; phase: number }[] = [
  { mat: M.fire, at: [-6, 0.34, -7.2], size: [0.9, 0.34, 0.6], rate: 0.9, phase: 0 },
  { mat: M.fire2, at: [-6.05, 0.68, -7.2], size: [0.6, 0.3, 0.4], rate: 1.1, phase: 1.7 },
  { mat: M.fire3, at: [-5.95, 0.5, -7.18], size: [0.3, 0.5, 0.26], rate: 1.3, phase: 3.1 },
];
