import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { softBoxes } from "./softBox";

describe("the boxes of the new look", () => {
  const boxes = [
    { at: [3, 1, -2] as const, size: [2, 0.1, 4] as const },
    { at: [-5, 0, 0] as const, size: [1, 1, 1] as const },
  ];
  const g = softBoxes(boxes);
  const at = g.attributes.position;
  const each = at.count / boxes.length;

  it("fill the room of the plain boxes and no more", () => {
    boxes.forEach((b, n) => {
      const bounds = new THREE.Box3();
      for (let i = 0; i < each; i++) bounds.expandByPoint(new THREE.Vector3().fromBufferAttribute(at, n * each + i));
      expect(bounds.min.toArray().map((v) => Number(v.toFixed(4)))).toEqual([b.at[0] - b.size[0] / 2, b.at[1], b.at[2] - b.size[2] / 2]);
      expect(bounds.max.toArray().map((v) => Number(v.toFixed(4)))).toEqual([b.at[0] + b.size[0] / 2, Number((b.at[1] + b.size[1]).toFixed(4)), b.at[2] + b.size[2] / 2]);
    });
  });

  it("have every piece turned out, the way its normal looks, and the picture within its bounds", () => {
    const index = g.index as THREE.BufferAttribute;
    const [a, b, c, n] = [0, 1, 2, 3].map(() => new THREE.Vector3());
    for (let k = 0; k < index.count; k += 3) {
      a.fromBufferAttribute(at, index.getX(k));
      b.fromBufferAttribute(at, index.getX(k + 1));
      c.fromBufferAttribute(at, index.getX(k + 2));
      n.fromBufferAttribute(g.attributes.normal, index.getX(k));
      expect(b.sub(a).cross(c.sub(a)).dot(n)).toBeGreaterThan(0);
    }
    for (const v of g.attributes.uv.array) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
});
