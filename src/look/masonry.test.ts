import { describe, expect, it } from "vitest";
import { BRICKS, Faces, blockFace, layTower, towerStrips, type RoundTower } from "./masonry";

const TOWER: RoundTower = { x: 5, z: -3, radius: 3.6, y0: 0, high: 17, windows: [{ way: [0, 1], y: 4 }], roof: { colour: 0x3fbfae, spire: 10 } };

describe("The masonry of the new look", () => {
  it("looks outward on every side of a block and lies no farther out than the block", () => {
    for (const n of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]] as const) {
      const faces = new Faces();
      blockFace(faces, [0, 0.5, 0], n, BRICKS, [true, true, true, true]);
      const g = faces.geometry();
      const [p, q] = [g.getAttribute("position"), g.getAttribute("normal")];
      for (let i = 0; i < p.count; i++) {
        expect(q.getX(i) * n[0] + q.getZ(i) * n[2]).toBeGreaterThan(0);
        expect(p.getX(i) * n[0] + p.getZ(i) * n[2]).toBeLessThanOrEqual(0.5 + 1e-6);
      }
    }
  });

  it("lays a round tower of whole numbers, within its budget", () => {
    const [stone, panes] = [new Faces(), new Faces()];
    layTower(stone, panes, TOWER);
    const g = stone.geometry();
    for (const name of ["position", "normal"]) expect(Array.from(g.getAttribute(name).array).every(Number.isFinite)).toBe(true);
    expect(stone.count * 2).toBeLessThan(26000);
    expect(panes.count).toBeGreaterThan(0);
  });

  it("gives the walk a body as round as the tower", () => {
    for (const s of towerStrips(TOWER)) expect(Math.hypot(Math.abs(s.x - TOWER.x) - s.sx / 2, s.sz / 2)).toBeLessThan(TOWER.radius + 0.01);
  });
});
