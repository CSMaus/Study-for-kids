import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { AMBIENT_DAY_LEVEL, SUN_DAY_LEVEL } from "@/castle/kit/roomStage";
import * as P from "@/castle/palette";
import { HERO_ROOM_GAIN } from "@/castle/walk/heroBody";
import look from "@/game/look.json";
import { lightAt } from "@/world/daylight";
import * as W from "@/world/palette";

/**
 * the colours the child chose for the hero read the same in a room of the castle as in the village (the owner, 22.12.2026: some colours looked quite other in the castle than in the editor).
 * a room is drawn in the old way of three.js: what a material gives is written to the screen as it is. the village is drawn in the world's way: a colour is made linear, lit, and turned to the
 * screen's at the end. the hero's material does the world's way in a room by itself (src/castle/walk/heroBody.ts), lit HERO_ROOM_GAIN more. here the colour of a face is worked out from the
 * lights' numbers, as the shader of a lambert material sums them, for every colour of every palette of the editor.
 */

const BYTE = 255;
/** the most a channel of a colour in a room may be from the same colour in the village, in steps of 255 */
const SAME_WITHIN = 14;
/** how much of the sun a face takes: one turned away, one aslant, one that faces it */
const FACES: readonly number[] = [0, 0.5, 1];
/** how much farther than SAME_WITHIN a pale colour was before */
const BEFORE_FAR = 4;

/** the screen's colour made linear, as three.js does (sRGBTransferEOTF) */
const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
/** linear to the screen's, as the shader's sRGBTransferOETF, and no more than the screen shows */
const toScreen = (c: number): number => Math.min(1, c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const channels = (hex: string): number[] => {
  const c = new THREE.Color(hex);
  const to = { r: 0, g: 0, b: 0 };
  c.getRGB(to, THREE.SRGBColorSpace);
  return [to.r, to.g, to.b];
};
/** a colour of a palette of the castle as a room takes it: its numbers as they are (castle/kit/library.ts `raw`) */
const rawOf = (n: number): number[] => {
  const c = new THREE.Color().setHex(n, THREE.LinearSRGBColorSpace);
  return [c.r, c.g, c.b];
};

/** the light on a face of a room by day, per channel: the ambient and the sun (in parts of π, as the lambert material divides by π) */
const roomLight = (sun: number): number[] => rawOf(P.AMBIENT_DAY).map((a, i) => AMBIENT_DAY_LEVEL * a + SUN_DAY_LEVEL * sun * rawOf(P.SUN)[i]);
/** the light on a face of the village by day: the world's light at noon, its colours made linear */
const villageLight = (sun: number): number[] => {
  const l = lightAt(0);
  const ambient = new THREE.Color(l.ambientColour);
  const shine = new THREE.Color(W.SUN);
  return [ambient.r, ambient.g, ambient.b].map((a, i) => l.ambient * a + l.sun * sun * [shine.r, shine.g, shine.b][i]);
};

/** the hero's colour on a face of the village: made linear, lit, turned to the screen's */
const inVillage = (hex: string, sun: number): number[] => channels(hex).map((c, i) => toScreen(toLinear(c) * villageLight(sun)[i]));
/** the hero's colour on a face of a room now: made linear, lit, times the gain, turned to the screen's by its own material */
const inRoom = (hex: string, sun: number): number[] => channels(hex).map((c, i) => toScreen(toLinear(c) * roomLight(sun)[i] * HERO_ROOM_GAIN));
/** the hero's colour in a room before: its numbers times the light, as the room's own boxes are drawn */
const inRoomBefore = (hex: string, sun: number): number[] => channels(hex).map((c, i) => Math.min(1, c * roomLight(sun)[i]));

const ALL: readonly (readonly [string, string])[] = Object.entries(look.palettes).flatMap(([part, colours]) =>
  Object.entries(colours as Record<string, string>)
    .filter(([, hex]) => hex !== "")
    .map(([id, hex]) => [`${part}.${id}`, hex] as const),
);
const apart = (a: readonly number[], b: readonly number[]): number => Math.max(...a.map((x, i) => Math.abs(x - b[i]))) * BYTE;

describe("The colours of the hero in a room of the castle", () => {
  it("are, for every colour of the editor and every face, within a few steps of the same colour in the village", () => {
    expect(ALL.length).toBeGreaterThan(0);
    const far = ALL.flatMap(([id, hex]) => FACES.map((sun) => ({ id, sun, apart: Math.round(apart(inRoom(hex, sun), inVillage(hex, sun))) }))).filter((x) => x.apart > SAME_WITHIN);
    expect(far).toEqual([]);
  });

  it("were dark and grey before: the numbers of a pale top times the light of the room were far from the village's", () => {
    expect(apart(inRoomBefore(look.palettes.top.pink, 0), inVillage(look.palettes.top.pink, 0))).toBeGreaterThan(SAME_WITHIN * BEFORE_FAR);
  });
});
