import * as THREE from "three";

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
 * the shadow of the sun: the points of its map each way, how far from the hero it reaches each way in blocks, how far off the lamp stands and how deep it looks, and the numbers that keep
 * a lit face free of its own shadow. from `fades` of its reach on it grows weaker, and is none where the map ends (`fadingSunShadow`)
 */
export const SUN_SHADOW = { map: 2048, reach: 30, away: 44, near: 1, far: 100, radius: 1.8, bias: -0.0004, normalBias: 0.03, fades: 0.6 } as const;
/**
 * a shadow of the sun that ends at once where its map ends was cut off under a tree, and came and went by whole pieces as the hero crept on (29.12.2026): every stuff lit by the sun is
 * told to let it go little by little toward the edge. the lamps of the burrow keep theirs as it is
 */
export function fadingSunShadow(): void {
  const call = "directionalLightShadow.shadowIntensity";
  const chunk = THREE.ShaderChunk.lights_fragment_begin;
  if (chunk.includes("sunFade")) return;
  const fade = `( 1.0 - smoothstep( ${SUN_SHADOW.fades.toFixed(2)}, 1.0, length( vDirectionalShadowCoord[ i ].xy * 2.0 - 1.0 ) ) /* sunFade */ )`;
  THREE.ShaderChunk.lights_fragment_begin = chunk.replace(call, `${call} * ${fade}`);
}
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
export const SHADOW_STEP = 0.25;
/** a thing that moves this far beyond the reach of the shadow still has it counted again (its shadow may fall inside) */
export const SHADOW_MARGIN = 6;
/**
 * what counts as a move of a thing that throws a shadow, as parts of a block and of a whole turn. it is less than a point of the screen: with a 12th of a block the shadow of whoever crept
 * went by jerks apart from the body, and so it did when it was counted on every second frame only (29.12.2026). a shadow is counted in the frame in which its thing moves
 */
export const SHADOW_PLACE_STEPS = 200;
export const SHADOW_TURN_STEPS = 100;
