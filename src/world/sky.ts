import { between, makeRng } from "./rng";

/**
 * the far part of the world: stepped mountains with snow on top, in haze; blocky white clouds that drift; stars.
 * all of it is a list of boxes or points made from a seed, so the picture builds each kind in one batch.
 */

export type Slab = {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  /** which colour: a number into the lists of mountain colours, or snow */
  tone: "hill" | "rock" | "snow";
  /** 0 or 1, to tell two neighbouring steps apart */
  alt: 0 | 1;
};

/** a mountain: where its middle stands on the ground, how wide its foot is, how many steps it has */
type Range = readonly [x: number, z: number, base: number, steps: number];

/** low enough that the peaks stand in the top of the picture from every camera, which looks only a little above the horizon */
const RANGES: readonly Range[] = [
  [-95, -80, 60, 5],
  [-84, -108, 70, 6],
  [5, -115, 80, 6],
  [55, -100, 64, 5],
  [100, -75, 58, 5],
  [-125, -25, 56, 5],
  [128, -15, 60, 5],
  [-110, 45, 50, 4],
  [115, 55, 52, 4],
  [30, -150, 90, 7],
  [-110, -150, 80, 6],
  // the south (the owner, 28.12.2026: the mountains stand round the whole world): behind the wood of the south fence, west of the sea
  [-98, 114, 56, 5],
  [-40, 152, 70, 6],
  [24, 134, 54, 5],
];

export const STEP_HEIGHT = 4;
const TOP_WIDTH = 2;
/** no green steps: the mountains are grey with white tops, and the plain is what is green */
const HILL_STEPS = 0;
const SNOW_STEPS = 2;
const SHIFT = 3;
const DEPTH_MIN = 0.7;
const DEPTH_SPREAD = 0.3;

/** the steps of every mountain, stacked, the lowest like grass hills, the highest white */
export function mountains(seed: number): Slab[] {
  const rng = makeRng(seed);
  const slabs: Slab[] = [];
  for (const [cx, cz, base, steps] of RANGES) {
    for (let i = 0; i < steps; i++) {
      const w = base * (1 - i / steps) + TOP_WIDTH;
      const tone = i >= steps - SNOW_STEPS ? "snow" : i < HILL_STEPS ? "hill" : "rock";
      slabs.push({
        x: cx + (rng() - 0.5) * SHIFT,
        y: i * STEP_HEIGHT + STEP_HEIGHT / 2,
        z: cz + (rng() - 0.5) * SHIFT,
        w,
        h: STEP_HEIGHT,
        d: w * (DEPTH_MIN + rng() * DEPTH_SPREAD),
        tone,
        alt: (i % 2) as 0 | 1,
      });
    }
  }
  return slabs;
}

/**
 * the sun by day and the moon by night: one flat block of this size, far off, over the low part of the sky the cameras see,
 * at this turn from straight ahead (toward -x) and this height above the horizon, both in radians
 */
export const SKY_BODY_DISTANCE = 450;
export const SKY_BODY_SIZE = 36;
export const SKY_BODY_TURN = 0.41;
export const SKY_BODY_RISE = 0.09;

export function skyBodyAt(): readonly [number, number, number] {
  return [-Math.sin(SKY_BODY_TURN) * Math.cos(SKY_BODY_RISE) * SKY_BODY_DISTANCE, Math.sin(SKY_BODY_RISE) * SKY_BODY_DISTANCE, -Math.cos(SKY_BODY_TURN) * Math.cos(SKY_BODY_RISE) * SKY_BODY_DISTANCE];
}

export type CloudBox ={ dx: number; dy: number; dz: number; w: number; h: number; d: number };
export type Cloud = { x: number; y: number; z: number; boxes: CloudBox[] };

/** how far the clouds go either way before they come round again, and how fast they drift in blocks a second */
export const CLOUD_RANGE = 90;
export const CLOUD_SPEED = 0.7;
const CLOUDS = 12;
const PUFFS_MIN = 3;
const PUFFS_SPREAD = 3;
const CLOUD_SPAN = 160;
const CLOUD_LOW = 12;
const CLOUD_RISE = 12;
const CLOUD_NEAR = -90;
const CLOUD_DEPTH = 70;
const PUFF_STEP = 3;
/** a puff is a little thicker than the one before it, so no two puffs of a cloud have their tops in one plane */
const PUFF_HEIGHT = 1.4;
const PUFF_THICKEN = 0.08;
const RAISED = 0.3;
const RAISE = 1.2;

export function clouds(seed: number): Cloud[] {
  const rng = makeRng(seed);
  const list: Cloud[] = [];
  for (let i = 0; i < CLOUDS; i++) {
    const n = PUFFS_MIN + Math.floor(rng() * PUFFS_SPREAD);
    const boxes: CloudBox[] = [];
    for (let k = 0; k < n; k++) {
      boxes.push({ dx: k * PUFF_STEP - n * (PUFF_STEP / 2), dy: rng() < RAISED ? RAISE : 0, dz: (rng() - 0.5) * PUFF_STEP, w: between(rng, 4, 9), h: PUFF_HEIGHT + k * PUFF_THICKEN, d: between(rng, 3, 6) });
    }
    list.push({ x: between(rng, -CLOUD_SPAN / 2, CLOUD_SPAN / 2), y: CLOUD_LOW + rng() * CLOUD_RISE, z: CLOUD_NEAR + rng() * CLOUD_DEPTH, boxes });
  }
  return list;
}

/** where a cloud that started at x is after the time: it drifts along x and comes round at the far side */
export function drift(x: number, time: number): number {
  const span = CLOUD_RANGE * 2;
  return ((((x + CLOUD_RANGE + time * CLOUD_SPEED) % span) + span) % span) - CLOUD_RANGE;
}

/** over how many blocks of its way a puff melts before the ground it may not hang over, and a cloud before the end of its way, where it goes over to the other end */
const MELTS = 10;
/** how much of a puff is there (0 to 1): the cloud is at x, the puff is `away` blocks from the ground it may not hang over. nothing of a cloud ever comes or goes at once */
export function puffShare(x: number, away: number): number {
  const t = Math.min(1, Math.max(0, Math.min(CLOUD_RANGE - Math.abs(x), away) / MELTS));
  return t * t * (3 - 2 * t);
}

/** the stars crowd the part of the sky the cameras see, a little above the horizon */
export const STARS = 900;
/** farther than every mountain (farBack.ts), so none shines through one */
const STAR_DISTANCE = 660;
export const STAR_LOW = 0.02;
export const STAR_HIGH = 0.5;

/** the places of the stars, x, y, z one after another, on a dome high above the ground */
export function stars(seed: number): Float32Array {
  const rng = makeRng(seed);
  const out = new Float32Array(STARS * 3);
  for (let i = 0; i < STARS; i++) {
    const turn = rng() * Math.PI * 2;
    const rise = between(rng, STAR_LOW, STAR_HIGH);
    out[i * 3] = Math.cos(turn) * Math.cos(rise) * STAR_DISTANCE;
    out[i * 3 + 1] = Math.sin(rise) * STAR_DISTANCE;
    out[i * 3 + 2] = Math.sin(turn) * Math.cos(rise) * STAR_DISTANCE;
  }
  return out;
}
