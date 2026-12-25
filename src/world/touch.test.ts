import { describe, expect, it } from "vitest";
import { OUT_LASTS, outAt, SWAY_LASTS, SWAY_MOST, swayAngle, swayAxis } from "./touch";

/** the touch of a building (touch.ts): a sway that tips it away from the touch, smaller each swing and still at the end, and a block that slides out of its place and back */
describe("The touch of a building", () => {
  it("sways away from the touch first, never more than its most, and is still at the end and before", () => {
    expect(swayAngle(0, 1)).toBe(0);
    expect(swayAngle(-1, 1)).toBe(0);
    expect(swayAngle(SWAY_LASTS, 1)).toBe(0);
    expect(swayAngle(0.05, 1)).toBeGreaterThan(0);
    let most = 0;
    for (let t = 0; t < SWAY_LASTS; t += 0.01) most = Math.max(most, Math.abs(swayAngle(t, 1)));
    expect(most).toBeLessThanOrEqual(SWAY_MOST);
    expect(most).toBeGreaterThan(SWAY_MOST * 0.5);
    // a lazy touch sways half as much as a strong one
    expect(swayAngle(0.05, 0.5)).toBeCloseTo(swayAngle(0.05, 1) / 2, 9);
    // the swings get smaller
    expect(Math.abs(swayAngle(0.8, 1))).toBeLessThan(Math.abs(swayAngle(0.08, 1)));
  });

  it("tips about a level axis across the way from the touch to the foot", () => {
    const [x, y, z] = swayAxis([0, 0], [-4, 0]);
    expect(y).toBe(0);
    expect(Math.hypot(x, y, z)).toBeCloseTo(1, 9);
    // the way is along +x: the axis is along z
    expect(Math.abs(z)).toBeCloseTo(1, 9);
    expect(swayAxis([1, 1], [1, 1])).toEqual([1, 0, 0]);
  });

  it("slides a block where it is asked, eased, there at the end, and at once with less motion", () => {
    expect(outAt([0, 0, 0], [0.5, 0, 0], 0, false)).toEqual([0, 0, 0]);
    expect(outAt([0, 0, 0], [0.5, 0, 0], OUT_LASTS / 2, false)[0]).toBeCloseTo(0.25, 9);
    expect(outAt([0, 0, 0], [0.5, 0, 0], OUT_LASTS, false)).toEqual([0.5, 0, 0]);
    expect(outAt([0, 0, 0], [0.5, 0, 0], 0, true)).toEqual([0.5, 0, 0]);
  });
});
