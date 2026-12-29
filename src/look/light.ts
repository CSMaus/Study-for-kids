import type * as THREE from "three";

/**
 * the light of the new look out of doors, as the page of prototypes has it (.local/look/kit.ts `MODES`, .local/look/show.ts): the sky lights every thing from above in its own colour and
 * the ground from below in its, a warm strong sun stands to the left and in front and throws a soft shadow, and the frame is laid on the screen through the neutral curve.
 * only numbers are here: the picture of the world (world/view.ts) makes the lamps. the old look reads nothing of this.
 */
export type LookLight = {
  /** the light of the sky from above and of the ground from below, and how strong the two are */
  hemiSky: number;
  hemiGround: number;
  hemi: number;
  /** the sun (the moon by night) and how strong it is */
  sun: number;
  sunPower: number;
  /** the sky overhead and at the horizon; the haze has the colour of the horizon */
  top: number;
  horizon: number;
};

const DAY: LookLight = { hemiSky: 0xcfe6ff, hemiGround: 0xe9e2c6, hemi: 1.4, sun: 0xfff1d0, sunPower: 2.9, top: 0x5fb8ff, horizon: 0xcdeeff };
const NIGHT: LookLight = { hemiSky: 0x6f86d8, hemiGround: 0x27305a, hemi: 0.95, sun: 0xa9c0ff, sunPower: 1.0, top: 0x0c1030, horizon: 0x2a3470 };

const BYTE = 0xff;
/** a colour between two, by channel */
export function mixHex(a: number, b: number, t: number): number {
  const at = (shift: number) => Math.round(((a >> shift) & BYTE) + (((b >> shift) & BYTE) - ((a >> shift) & BYTE)) * t);
  return (at(16) << 16) | (at(8) << 8) | at(0);
}

/** the light at a moment of the day, 0 for full day to 1 for full night */
export function lookLightAt(night: number): LookLight {
  const n = Math.max(0, Math.min(1, night));
  return {
    hemiSky: mixHex(DAY.hemiSky, NIGHT.hemiSky, n),
    hemiGround: mixHex(DAY.hemiGround, NIGHT.hemiGround, n),
    hemi: DAY.hemi + (NIGHT.hemi - DAY.hemi) * n,
    sun: mixHex(DAY.sun, NIGHT.sun, n),
    sunPower: DAY.sunPower + (NIGHT.sunPower - DAY.sunPower) * n,
    top: mixHex(DAY.top, NIGHT.top, n),
    horizon: mixHex(DAY.horizon, NIGHT.horizon, n),
  };
}

/** where the sun stands against what it lights: to the left, high, and in front (the page of prototypes: x − 7, 12, z + 7.5) */
export const SUN_FROM = [-7, 12, 7.5] as const;
/**
 * the shadow of the sun: the points of its map each way, how far from the hero it reaches each way in blocks (so about 40 by 40 blocks are shaded), how far off the lamp stands and how
 * deep it looks, and the numbers that keep a lit face free of its own shadow
 */
export const SUN_SHADOW = { map: 2048, reach: 20, away: 36, near: 1, far: 80, radius: 2.5, bias: -0.0004, normalBias: 0.03 } as const;
/** the word in the `userData` of a thing that throws no shadow of the sun though it is lit: a blade, a fringe, or a shape of many small faces that has a plain one for its shadow */
export const NO_SHADE = "noShade";
/**
 * a thing that only throws a shadow: the picture leaves it out, the map of the shadow draws it (its hook for the picture is not called there). its count is given back at once,
 * so what asks how many it has finds them all. a thing that is no batch must have a shape of its own
 */
export function onlyInShade(mesh: THREE.Mesh): void {
  const batch = mesh as THREE.InstancedMesh;
  if (batch.isInstancedMesh === true) {
    let whole = batch.count;
    mesh.onBeforeRender = () => {
      whole = batch.count;
      batch.count = 0;
    };
    mesh.onAfterRender = () => void (batch.count = whole);
    return;
  }
  const range = mesh.geometry.drawRange;
  const whole = range.count;
  mesh.onBeforeRender = () => void (range.count = 0);
  mesh.onAfterRender = () => void (range.count = whole);
}
/** how far the hero goes before the shadow is laid about its new place, in blocks */
export const SHADOW_STEP = 1;
/** a thing that moves this far beyond the reach of the shadow still has it counted again (its shadow may fall inside) */
export const SHADOW_MARGIN = 6;
/** the shadow is counted again on every second frame at the most */
export const SHADOW_EVERY = 2;
/** what counts as a move of a thing that throws a shadow: a 12th of a block of its place, an 8th of its turn (less than that is breathing and wagging, and the shadow stays) */
export const SHADOW_PLACE_STEPS = 12;
export const SHADOW_TURN_STEPS = 8;
