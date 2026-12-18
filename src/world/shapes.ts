import * as P from "./palette";
import type { FlowerVariety } from "./vocabulary";

/**
 * the models of the world that are made of coloured boxes and stand in many places (the rabbit and the flowers). a part
 * is a box: width, height, depth, where its middle is, its colour, and how far it is tipped. pure data, so a test can say
 * how thin the thinnest thing is; the picture turns it into a geometry (view.ts).
 */

export type Part = readonly [w: number, h: number, d: number, x: number, y: number, z: number, colour: number, tilt?: number];

/**
 * the thinnest side of a box of a flower, in blocks. the village camera at the width of a phone shows 13 pixels to a block,
 * so a pixel and a half is a seventh of a block: anything thinner than this shimmers as the camera moves, a pixel there and not the next
 */
export const THIN_LEAST = 0.14;

export const BUNNY: readonly Part[] = [
  [0.5, 0.45, 0.7, 0, 0.3, 0, P.WHITE],
  [0.42, 0.4, 0.4, 0, 0.62, 0.38, P.WHITE],
  [0.11, 0.42, 0.08, -0.12, 1.0, 0.36, P.WHITE],
  [0.11, 0.42, 0.08, 0.12, 1.0, 0.36, P.WHITE],
  [0.05, 0.3, 0.02, -0.12, 1.0, 0.41, P.PINK],
  [0.05, 0.3, 0.02, 0.12, 1.0, 0.41, P.PINK],
  [0.08, 0.06, 0.04, 0, 0.6, 0.6, P.PINK_DEEP],
  [0.06, 0.07, 0.03, -0.11, 0.7, 0.585, P.INK],
  [0.06, 0.07, 0.03, 0.11, 0.7, 0.585, P.INK],
  [0.18, 0.18, 0.14, 0, 0.4, -0.4, P.PINK],
];

/** the petals and the middle of each kind of flower: pink on yellow, white on pink, deep pink on yellow */
export const PETALS: Record<FlowerVariety, number> = { 0: P.PINK, 1: P.WHITE, 2: P.PINK_DEEP };
export const MIDDLE: Record<FlowerVariety, number> = { 0: P.YELLOW, 1: P.PINK, 2: P.YELLOW };

export const flowerParts = (variety: FlowerVariety): readonly Part[] => [
  [0.14, 0.5, 0.14, 0, 0.25, 0, P.STEM],
  [0.2, 0.14, 0.14, 0.12, 0.18, 0, P.STEM],
  [0.2, 0.14, 0.14, -0.12, 0.28, 0, P.STEM],
  [0.16, 0.16, 0.16, 0, 0.58, 0, MIDDLE[variety]],
  [0.18, 0.18, 0.18, 0.17, 0.58, 0, PETALS[variety]],
  [0.18, 0.18, 0.18, -0.17, 0.58, 0, PETALS[variety]],
  [0.18, 0.18, 0.18, 0, 0.58, 0.17, PETALS[variety]],
  [0.18, 0.18, 0.18, 0, 0.58, -0.17, PETALS[variety]],
  [0.14, 0.14, 0.14, 0, 0.72, 0, P.PINK_DEEP],
];

/** a small wild flower of the lawn: a stem and a head of the kind's petals, each part at least as thick as the thinnest thing may be */
export const wildParts = (variety: FlowerVariety): readonly Part[] => [
  [0.14, 0.3, 0.14, 0, 0.15, 0, P.STEM],
  [0.2, 0.16, 0.2, 0, 0.38, 0, PETALS[variety]],
  [0.14, 0.14, 0.14, 0, 0.53, 0, MIDDLE[variety]],
];
