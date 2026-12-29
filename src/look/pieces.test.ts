import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { piecesOf } from "./pieces";

const triangles = (g: THREE.BufferGeometry): string[] => {
  const { position } = g.attributes;
  const corners = g.index?.count ?? position.count;
  const out: string[] = [];
  for (let i = 0; i < corners; i += 3) out.push([0, 1, 2].map((k) => { const p = g.index ? g.index.getX(i + k) : i + k; return [position.getX(p), position.getY(p), position.getZ(p)].map((v) => v.toFixed(3)).join(","); }).join(" "));
  return out.sort();
};

describe("a large shape taken apart", () => {
  const ground = new THREE.PlaneGeometry(40, 40, 20, 20).rotateX(-Math.PI / 2);
  for (const [name, whole] of [["with a list of triangles", ground], ["without one", ground.toNonIndexed()]] as const) {
    it(`keeps every triangle once, ${name}`, () => {
      const pieces = piecesOf(whole, 16);
      expect(pieces.length).toBeGreaterThan(3);
      expect(pieces.flatMap(triangles).sort()).toEqual(triangles(whole));
    });
  }

  it("holds each piece in its own bounds, no wider than its square and a triangle", () => {
    for (const piece of piecesOf(ground, 16)) {
      const size = (piece.boundingBox as THREE.Box3).getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.z)).toBeLessThanOrEqual(16 + 2 * 2);
      expect(piece.boundingSphere?.radius).toBeGreaterThan(0);
    }
  });
});
