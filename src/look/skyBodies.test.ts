import { describe, expect, it } from "vitest";
import { moonPoint, skyBodies, sunPoint } from "./skyBodies";

describe("the sun and the moon of the new look", () => {
  it("are round: the middle is painted, the corners of the picture are the sky", () => {
    for (const [point, reach] of [[sunPoint, 22], [moonPoint, 9]] as const) {
      expect(point(0, 0)).not.toBeNull();
      for (const x of [-reach, reach]) for (const y of [-reach, reach]) expect(point(x, y)).toBeNull();
    }
  });

  it("the moon has darker spots, the light round the sun is broken", () => {
    expect(moonPoint(3, -2)).not.toBe(moonPoint(0, 0));
    expect(sunPoint(11, 0)).not.toBeNull();
    expect(sunPoint(17, 0)).toBeNull();
    expect(sunPoint(18, 0)).not.toBeNull();
  });

  it("are two flat pictures of two triangles each", () => {
    const { sun, moon } = skyBodies();
    for (const mesh of [sun, moon]) expect(mesh.geometry.index?.count).toBe(6);
  });
});
