import { describe, expect, it } from "vitest";
import { blurOf, depthOf, lensAllowed, mostOf, type Lens } from "./lens";

const LENS: Lens = { at: [0, 0, 0], band: 10, near: 20, far: 40, most: 0.01, farShare: 0.5 };

describe("The lens of a picture", () => {
  it("counts the depth of a point along the line the camera looks along, not the distance to it", () => {
    expect(depthOf([0, 0, 10], [0, 0, 0], [0, 0, 0])).toBeCloseTo(10);
    // a point off to the side at the same depth is as deep
    expect(depthOf([0, 0, 10], [0, 0, 0], [7, 3, 0])).toBeCloseTo(10);
    expect(depthOf([0, 0, 10], [0, 0, 0], [0, 0, 20])).toBeCloseTo(-10);
    // a camera that looks down a slope
    expect(depthOf([0, 30, 40], [0, 0, 0], [0, 0, 0])).toBeCloseTo(50);
  });

  it("keeps sharp what lies in the band round the sharp depth, on both sides of it", () => {
    for (const depth of [90, 95, 100, 105, 110]) expect(blurOf(depth, 100, LENS), String(depth)).toBe(0);
  });

  it("blurs what is nearer the more the nearer it is, up to the whole of the most", () => {
    expect(blurOf(80, 100, LENS)).toBeCloseTo(0.5);
    expect(blurOf(70, 100, LENS)).toBeCloseTo(1);
    expect(blurOf(5, 100, LENS)).toBe(1);
    expect(blurOf(85, 100, LENS)).toBeLessThan(blurOf(75, 100, LENS));
  });

  it("blurs what is farther the more the farther it is, up to the far side's share of the most", () => {
    expect(blurOf(130, 100, LENS)).toBeCloseTo(0.25);
    expect(blurOf(150, 100, LENS)).toBeCloseTo(0.5);
    expect(blurOf(5000, 100, LENS)).toBe(0.5);
    expect(blurOf(120, 100, LENS)).toBeLessThan(blurOf(140, 100, LENS));
  });

  it("never blurs wider than the most, which is a share of the height of the picture", () => {
    expect(mostOf(LENS, 800)).toBeCloseTo(8);
    expect(mostOf(LENS, 1600)).toBeCloseTo(16);
    for (let depth = 0; depth < 600; depth += 7) {
      const share = blurOf(depth, 100, LENS);
      expect(share).toBeGreaterThanOrEqual(0);
      expect(share).toBeLessThanOrEqual(1);
    }
  });

  it("is left out under a quality that draws fewer points than the page has, and kept otherwise", () => {
    expect(lensAllowed(null)).toBe(true);
    expect(lensAllowed({ pixelRatio: 2, clouds: 1, wildflowers: 1, blades: 1 })).toBe(true);
    expect(lensAllowed({ pixelRatio: 1, clouds: 0.5, wildflowers: 0.5, blades: 0.5 })).toBe(true);
    expect(lensAllowed({ pixelRatio: 0.75, clouds: 0.5, wildflowers: 0.5, blades: 0.5 })).toBe(false);
  });
});
