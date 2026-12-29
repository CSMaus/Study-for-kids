import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { describe, expect, it } from "vitest";
import { farShape } from "./farShape";

const RED = [0.8, 0.1, 0.1] as const;
const plain = (g: THREE.BufferGeometry, colour: readonly number[] = RED): THREE.BufferGeometry => {
  const flat = g.index ? g.toNonIndexed() : g;
  flat.deleteAttribute("uv");
  const n = flat.attributes.position.count;
  flat.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: n }, () => colour).flat(), 3));
  return flat;
};
const count = (g: THREE.BufferGeometry | null): number => (g?.attributes.position.count ?? 0) / 3;
const boxOf = (g: THREE.BufferGeometry): THREE.Box3 => new THREE.Box3().setFromBufferAttribute(g.attributes.position as THREE.BufferAttribute);

describe("a plant from afar", () => {
  const leaves = Array.from({ length: 40 }, (_, i) => plain(new THREE.PlaneGeometry(0.2, 0.3)).translate(Math.cos(i) * 2, i * 0.1, Math.sin(i) * 2));
  const heart = plain(new THREE.SphereGeometry(1.5, 8, 6));

  it("keeps one leaf in three, larger, and the whole heart of the crown", () => {
    const far = farShape(mergeGeometries([heart, ...leaves, ...leaves.map((l) => l.clone().translate(0, 9, 0))]));
    expect(count(far)).toBe(count(heart) + Math.ceil(80 / 3) * 2);
  });

  it("draws a small round thing as a crystal of its size, place and colour", () => {
    const petal = plain(new THREE.SphereGeometry(0.2, 12, 8)).translate(3, 1, 2);
    const far = farShape(petal) as THREE.BufferGeometry;
    expect(count(far)).toBe(8);
    const [a, b] = [boxOf(petal), boxOf(far)];
    expect(a.min.distanceTo(b.min)).toBeLessThan(0.02);
    expect(a.max.distanceTo(b.max)).toBeLessThan(0.02);
    expect(far.attributes.color.getX(0)).toBeCloseTo(RED[0]);
  });

  it("leaves alone what wears a picture and what would save too little", () => {
    expect(farShape(new THREE.SphereGeometry(0.2, 12, 8))).toBeNull();
    expect(farShape(heart)).toBeNull();
  });
});
