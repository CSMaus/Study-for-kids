import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { lightAfar, wattleGeometry } from "./wattle";

type Range = { start: number; count: number };

/** the box round what a range of the index draws */
function boxOf(g: THREE.BufferGeometry, { start, count }: Range): THREE.Box3 {
  const box = new THREE.Box3();
  const at = new THREE.Vector3();
  for (let i = start; i < start + count; i++) box.expandByPoint(at.fromBufferAttribute(g.attributes.position as THREE.BufferAttribute, g.index!.getX(i)));
  return box;
}

describe("the wattle fence of a house", () => {
  it("its light form is less than half as heavy and stands in the same place", () => {
    const g = wattleGeometry(3, true, 0);
    const light = g.userData.light as Range;
    expect(light.count).toBeLessThan(g.drawRange.count / 2);
    expect(light.start + light.count).toBe(g.index!.count);
    const [whole, small] = [boxOf(g, g.drawRange), boxOf(g, light)];
    expect(small.min.distanceTo(whole.min)).toBeLessThan(0.05);
    expect(small.max.distanceTo(whole.max)).toBeLessThan(0.05);
  });

  it("near the camera it is drawn whole, from afar and in the shadow light, and whole again after each", () => {
    const g = wattleGeometry(3, true, 0);
    const whole = g.drawRange.count;
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial(), 1);
    mesh.computeBoundingSphere();
    lightAfar(mesh);
    const camera = new THREE.PerspectiveCamera();
    const call = (hook: unknown): void => (hook as (...given: unknown[]) => void).call(mesh, null, null, camera);
    camera.position.set(0, 1, 5);
    call(mesh.onBeforeRender);
    expect(g.drawRange.count).toBe(whole);
    camera.position.set(0, 1, 60);
    for (const [before, after] of [[mesh.onBeforeRender, mesh.onAfterRender], [mesh.onBeforeShadow, mesh.onAfterShadow]]) {
      call(before);
      expect(g.drawRange.count).toBeLessThan(whole);
      call(after);
      expect(g.drawRange).toMatchObject({ start: 0, count: whole });
    }
  });
});
