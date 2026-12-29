import { describe, expect, it } from "vitest";
import { timberGeometry } from "./timber";

describe("The wood of the new look", () => {
  it("is as large as the box it stands for, and looks outward everywhere", () => {
    const at = [3, 1, -2] as const;
    const size = [2, 0.2, 0.9] as const;
    const g = timberGeometry([{ at, size, dark: false }]);
    g.computeBoundingBox();
    const [p, n] = [g.getAttribute("position"), g.getAttribute("normal")];
    (["x", "y", "z"] as const).forEach((k, i) => {
      expect(g.boundingBox!.min[k]).toBeCloseTo(at[i] - size[i] / 2, 5);
      expect(g.boundingBox!.max[k]).toBeCloseTo(at[i] + size[i] / 2, 5);
    });
    for (let i = 0; i < p.count; i++) expect((p.getX(i) - at[0]) * n.getX(i) + (p.getY(i) - at[1]) * n.getY(i) + (p.getZ(i) - at[2]) * n.getZ(i)).toBeGreaterThan(0);
    // six faces, twelve cut edges, eight corners
    expect(p.count / 3).toBe(6 * 2 + 12 * 2 + 8);
  });
});
