import type * as THREE from "three";
import { describe, expect, it } from "vitest";
import { GROUND_TOP } from "@/world/vocabulary";
import { MOUNTAIN_FRONT, fromWalked, mountainHigh, roofAt } from "./mountain";
import { rockGeometries } from "./rock";

const MOST = 90_000;

describe("the mountain of the dragons as it is drawn", () => {
  const pieces = rockGeometries();

  it("is light", () => {
    const triangles = pieces.reduce((sum, g) => sum + (g.index?.count ?? 0) / 3, 0);
    expect(triangles).toBeGreaterThan(20_000);
    expect(triangles).toBeLessThan(MOST);
  });

  it("is counted once, and every world has shapes of its own to let go of", () => {
    const again = rockGeometries();
    expect(again).toHaveLength(pieces.length);
    again.forEach((g, n) => {
      const first = pieces[n];
      expect(g).not.toBe(first);
      for (const name of ["position", "normal", "color", "uv"]) {
        expect(g.attributes[name]).not.toBe(first.attributes[name]);
        expect((g.attributes[name] as THREE.BufferAttribute).array).toBe((first.attributes[name] as THREE.BufferAttribute).array);
      }
      expect(g.index?.array).toBe(first.index?.array);
      const counted = g.clone();
      counted.computeBoundingSphere();
      expect(g.boundingSphere).toEqual(counted.boundingSphere);
    });
  });

  it("near what is walked its tops are as high as its bodies", () => {
    let seen = 0;
    for (const g of pieces) {
      const { position, normal } = g.attributes;
      for (let i = 0; i < position.count; i += 4) {
        if (normal.getY(i) < 1) continue;
        const [x, z] = [0, 1, 2, 3].reduce(([a, b], k) => [a + position.getX(i + k) / 4, b + position.getZ(i + k) / 4], [0, 0]);
        const u = MOUNTAIN_FRONT - x;
        if (u < 0 || fromWalked(u, z) > 8) continue;
        seen++;
        const top = position.getY(i) - GROUND_TOP;
        // (over the shaft of the mine there are two tops: its floor and the rock above it)
        const off = Math.min(...[mountainHigh(u, z), roofAt(u, z)?.to ?? Infinity].map((high) => Math.abs(top - high)));
        expect(off, `${u} ${z}`).toBeLessThan(0.06);
      }
    }
    expect(seen).toBeGreaterThan(4000);
  });
});
