import { describe, expect, it } from "vitest";
import { clearOf, type Area } from "@kit/components/bubble";

const field: Area = { left: 0, top: 0, right: 844, bottom: 390 };
const map: Area = { left: 100, top: 10, right: 240, bottom: 150 };
const place: Area = { left: 98, top: 160, right: 330, bottom: 208 };
const prompt: Area = { left: 328, top: 92, right: 516, bottom: 140 };
const cloud = (left: number, top: number, wide = 220, high = 60): Area => ({ left, top, right: left + wide, bottom: top + high });
const moved = (c: Area, things: readonly Area[]): Area => {
  const [dx, dy] = clearOf(c, field, things);
  return { left: c.left + dx, right: c.right + dx, top: c.top + dy, bottom: c.bottom + dy };
};
const meets = (a: Area, b: Area): boolean => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

describe("The cloud of what a person says", () => {
  it("stands where it is asked when nothing is in its way", () => {
    expect(clearOf(cloud(560, 200), field, [map, place, prompt])).toEqual([0, 0]);
  });

  it("goes off the map, the name of the place and the prompt, and stays in the picture", () => {
    for (let left = -100; left <= 800; left += 60)
      for (let top = -60; top <= 340; top += 40) {
        const c = moved(cloud(left, top), [map, place, prompt]);
        for (const thing of [map, place, prompt]) expect(meets(c, thing), `from ${left}, ${top}`).toBe(false);
        expect(c.left >= 0 && c.right <= field.right && c.top >= 0 && c.bottom <= field.bottom, `from ${left}, ${top}`).toBe(true);
      }
  });
});
