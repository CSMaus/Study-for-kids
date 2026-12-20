/**
 * where the castle stands in the world of the village (docs/KIDS-CASTLE-MAP.md, Z2): north of the village, the gate looks to the south.
 * the prototype's own coordinates (x to the east, z to the south, the middle of the terrace at 0) are moved by this one place.
 */

export const CASTLE_AT = { x: -14, z: -54 } as const;
/** the gate in the south wall of the prototype lies this far south of the middle of the castle (z = -42 in the world) */
export const GATE_OFFSET_Z = 12;
/** the castle with its moat: from the middle, in the prototype's blocks */
export const CASTLE_HALF = { x: 29, z: 22 } as const;
/** the ground kept for it with the margin of eight blocks, from the middle of the castle */
export const SITE_MARGIN = 8;
/** the strip of the little wood between the village and the site, z from and to */
export const WOOD_Z = { from: -12, to: -24 } as const;

/**
 * the water of the world outside (the river of the site, the moat of the castle) lies in a channel cut this deep into the ground, and its top is this far under the ground:
 * fourteen sixteenths of a block of water, as a game of blocks has it (outer/water.ts draws it)
 */
export const WATER_DEPTH = 1;
export const WATER_DROP = 0.125;

/** a point of the prototype's castle as a point of the world */
export function toWorld(x: number, z: number): readonly [number, number] {
  return [CASTLE_AT.x + x, CASTLE_AT.z + z];
}
