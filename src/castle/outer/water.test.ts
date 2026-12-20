import { describe, expect, it } from "vitest";
import { WATER_SHADES, WATER_THROUGH } from "./palette";
import { WATER_DEPTH, WATER_DROP } from "./place";
import { WATER_FRAMES, WATER_RATE, WATER_TILE, banksOf, createWater, waterFrame, waterFrameAt } from "./water";

/** the water of the river and of the moat: whole blocks, a little lower than the ground, a small picture in a few shades that changes in frames by the time of the world */

const CHANNELS = 4;

describe("The water", () => {
  it("is a picture of sixteen by sixteen in the few shades of the palette, each see-through", () => {
    expect(WATER_TILE).toBe(16);
    const shades = new Set<string>();
    for (let f = 0; f < WATER_FRAMES; f++) {
      const px = waterFrame(f);
      expect(px.length).toBe(WATER_TILE * WATER_TILE * CHANNELS);
      for (let i = 0; i < px.length; i += CHANNELS) shades.add(`${px[i]},${px[i + 1]},${px[i + 2]},${px[i + 3]}`);
    }
    expect(shades.size).toBeGreaterThan(1);
    expect(shades.size).toBeLessThanOrEqual(WATER_SHADES.length);
    expect(WATER_THROUGH.length).toBe(WATER_SHADES.length);
    for (const a of WATER_THROUGH) {
      expect(a).toBeGreaterThan(0.5);
      expect(a).toBeLessThan(1);
    }
  });

  it("moves in frames: each differs from the one before, the last goes into the first, and the same frame is the same picture", () => {
    for (let f = 0; f < WATER_FRAMES; f++) {
      expect(Array.from(waterFrame(f))).toEqual(Array.from(waterFrame(f)));
      expect(Array.from(waterFrame(f))).not.toEqual(Array.from(waterFrame((f + 1) % WATER_FRAMES)));
    }
    expect(Array.from(waterFrame(WATER_FRAMES))).toEqual(Array.from(waterFrame(0)));
  });

  it("takes its frame from the time it is given and from nothing else, and stands on the first when motion is reduced", () => {
    expect(waterFrameAt(0, false)).toBe(0);
    expect(waterFrameAt(1 / WATER_RATE + 0.01, false)).toBe(1);
    expect(waterFrameAt(7.3, false)).toBe(waterFrameAt(7.3, false));
    expect(waterFrameAt(WATER_FRAMES / WATER_RATE + 0.01, false)).toBe(0);
    for (const time of [0, 0.5, 3, 100.7]) expect(waterFrameAt(time, true)).toBe(0);
    for (let t = 0; t < 20; t += 0.07) {
      const f = waterFrameAt(t, false);
      expect(Number.isInteger(f) && f >= 0 && f < WATER_FRAMES).toBe(true);
    }
  });

  it("changes its picture only when the frame changes, and never when the world is still", () => {
    const water = createWater();
    const at = (time: number, still: boolean) => ({ time, dt: 0, still, night: 0 });
    expect(water.advance(at(0, false))).toBe(false);
    expect(water.advance(at(1 / WATER_RATE + 0.01, false))).toBe(true);
    expect(water.frame()).toBe(1);
    expect(water.advance(at(1 / WATER_RATE + 0.02, false))).toBe(false);
    expect(water.advance(at(50, true))).toBe(true);
    expect(water.frame()).toBe(0);
    expect(water.advance(at(60, true))).toBe(false);
    water.dispose();
  });

  it("lies in whole blocks a little under the ground: a channel is a bed with banks, the water and a cover, three draws", () => {
    expect(WATER_DEPTH).toBe(1);
    expect(WATER_DROP).toBeCloseTo(2 / 16);
    const water = createWater();
    const channel = water.channel([
      { x0: 0, x1: 4, z0: 0, z1: 3 },
      { x0: 4, x1: 7, z0: 0, z1: 3 },
    ]);
    expect(channel.draws).toBe(3);
    expect(channel.triangles).toBeGreaterThan(0);
    const names: string[] = [];
    channel.object.traverse((o) => {
      if (o.name) names.push(o.name);
    });
    expect(names.sort()).toEqual(["water.bed", "water.cover", "water.top"]);
    channel.dispose();
    water.dispose();
  });

  it("has a bank only where the water ends: the side two stretches share has none", () => {
    const one = banksOf([{ x0: 0, x1: 4, z0: 0, z1: 3 }]);
    const length = (list: ReturnType<typeof banksOf>): number => list.reduce((sum, b) => sum + Math.hypot(b.x1 - b.x0, b.z1 - b.z0), 0);
    expect(length(one)).toBeCloseTo(14);
    const two = banksOf([
      { x0: 0, x1: 4, z0: 0, z1: 3 },
      { x0: 4, x1: 7, z0: 0, z1: 3 },
    ]);
    expect(length(two)).toBeCloseTo(20);
  });
});
