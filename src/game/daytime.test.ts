import { describe, expect, it } from "vitest";
import { DAYTIME, clockAt, nightOf, phaseAt, shownNight, timeOf, turnedTo, withRunning } from "./daytime";

describe("The time of day of the game", () => {
  it("goes a whole round in about twenty minutes, the number in one place", () => {
    expect(DAYTIME.cycleSeconds).toBeGreaterThanOrEqual(15 * 60);
    expect(DAYTIME.cycleSeconds).toBeLessThanOrEqual(25 * 60);
    const clock = withRunning(clockAt("day", 0), true, 0);
    expect(phaseAt(clock, DAYTIME.cycleSeconds)).toBeCloseTo(DAYTIME.points.day, 6);
    expect(phaseAt(clock, DAYTIME.cycleSeconds / 2)).toBeCloseTo(DAYTIME.points.day + 0.5, 6);
  });

  it("is day, then dusk, then night, then dawn, with no jump anywhere on the round", () => {
    expect(nightOf(DAYTIME.points.day)).toBe(0);
    expect(nightOf(DAYTIME.points.night)).toBe(1);
    expect(timeOf(DAYTIME.points.day)).toBe("day");
    expect(timeOf(DAYTIME.points.night)).toBe("night");
    let seenDay = false;
    let seenNight = false;
    const STEPS = 2400;
    for (let n = 0; n < STEPS; n++) {
      const a = nightOf(n / STEPS);
      const b = nightOf((n + 1) / STEPS);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
      // half a second of the game never moves the light by more than a hundredth
      expect(Math.abs(b - a), `at ${n / STEPS}`).toBeLessThan(0.01);
      if (a === 0) seenDay = true;
      if (a === 1) seenNight = true;
    }
    expect(seenDay && seenNight).toBe(true);
  });

  it("stands while it does not run, and goes on from where it stood", () => {
    let clock = clockAt("day", 10);
    expect(phaseAt(clock, 500)).toBe(DAYTIME.points.day);
    clock = withRunning(clock, true, 500);
    expect(phaseAt(clock, 500 + DAYTIME.cycleSeconds / 10)).toBeCloseTo(DAYTIME.points.day + 0.1, 6);
    // a pause: it stands at the point it came to, however long the pause is
    clock = withRunning(clock, false, 500 + DAYTIME.cycleSeconds / 10);
    expect(phaseAt(clock, 9999)).toBeCloseTo(DAYTIME.points.day + 0.1, 6);
    clock = withRunning(clock, true, 9999);
    expect(phaseAt(clock, 9999 + DAYTIME.cycleSeconds / 10)).toBeCloseTo(DAYTIME.points.day + 0.2, 6);
  });

  it("comes to the night by a button over a couple of seconds, smoothly, from what was shown", () => {
    const day = clockAt("day", 0);
    const turned = turnedTo(day, "night", 100);
    expect(DAYTIME.turnSeconds).toBeGreaterThan(1);
    expect(DAYTIME.turnSeconds).toBeLessThan(4);
    expect(shownNight(turned, 100)).toBe(0);
    const mid = shownNight(turned, 100 + DAYTIME.turnSeconds / 2);
    expect(mid).toBeGreaterThan(0.3);
    expect(mid).toBeLessThan(0.7);
    expect(shownNight(turned, 100 + DAYTIME.turnSeconds)).toBe(1);
    let before = 0;
    for (let k = 0; k <= 20; k++) {
      const now = shownNight(turned, 100 + (DAYTIME.turnSeconds * k) / 20);
      expect(now).toBeGreaterThanOrEqual(before);
      before = now;
    }
    // pressed again halfway: it turns back from where it was, with no jump
    const half = 100 + DAYTIME.turnSeconds / 2;
    const back = turnedTo(turned, "day", half);
    expect(shownNight(back, half)).toBeCloseTo(mid, 6);
    expect(shownNight(back, half + DAYTIME.turnSeconds)).toBe(0);
    // with less motion it is there at once
    expect(shownNight(turned, 100, 0)).toBe(1);
  });

  it("runs on from the chosen point when it ran, and stands on it when it stood", () => {
    const ran = turnedTo(withRunning(clockAt("day", 0), true, 0), "night", 50);
    expect(ran.running).toBe(true);
    expect(phaseAt(ran, 50)).toBe(DAYTIME.points.night);
    expect(phaseAt(ran, 50 + 60)).toBeGreaterThan(DAYTIME.points.night);
    const stood = turnedTo(clockAt("day", 0), "night", 50);
    expect(phaseAt(stood, 5000)).toBe(DAYTIME.points.night);
    // the night that is chosen lasts: the dawn is minutes away from the point of the button
    expect(nightOf(DAYTIME.points.night + 300 / DAYTIME.cycleSeconds)).toBe(1);
    expect(nightOf(DAYTIME.points.day + 300 / DAYTIME.cycleSeconds)).toBe(0);
  });
});
