import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { finer } from "./wind";

describe("a cloth cut fine enough to bend", () => {
  const cloth = new THREE.PlaneGeometry(0.9, 0.56);
  const fine = finer(cloth, 0.1);
  const at = fine.attributes.position;
  const corner = (i: number): THREE.Vector3 => new THREE.Vector3().fromBufferAttribute(at as THREE.BufferAttribute, fine.index!.getX(i));

  it("has no long side, and covers what it covered", () => {
    let surface = 0;
    for (let i = 0; i < fine.index!.count; i += 3) {
      const [a, b, c] = [corner(i), corner(i + 1), corner(i + 2)];
      for (const [p, q] of [[a, b], [b, c], [c, a]]) expect(Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y))).toBeLessThanOrEqual(0.1);
      surface += b.sub(a).cross(c.sub(a)).z / 2;
    }
    expect(surface).toBeCloseTo(0.9 * 0.56, 5);
  });

  it("leaves the pole as it was: what does not bend is not cut", () => {
    const pole = new THREE.BoxGeometry(0.1, 3.4, 0.1);
    expect(finer(pole, 0.1, 0.06).index!.count).toBe(pole.index!.count);
  });

  it("has no gap: every side within it belongs to two triangles", () => {
    const sides = new Map<string, number>();
    for (let i = 0; i < fine.index!.count; i += 3)
      for (let k = 0; k < 3; k++) {
        const [a, b] = [fine.index!.getX(i + k), fine.index!.getX(i + ((k + 1) % 3))];
        const key = a < b ? `${a}:${b}` : `${b}:${a}`;
        sides.set(key, (sides.get(key) ?? 0) + 1);
      }
    for (const [key, times] of sides) {
      if (times === 2) continue;
      const [a, b] = key.split(":").map(Number);
      const onEdge = (axis: "getX" | "getY", edge: number): boolean => [a, b].every((p) => Math.abs(Math.abs(at[axis](p)) - edge) < 1e-6);
      expect(onEdge("getX", 0.45) || onEdge("getY", 0.28)).toBe(true);
    }
  });
});
