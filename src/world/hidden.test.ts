import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { STANDS } from "../look/models";
import { Hidden, behind } from "./hidden";
import { makeRng } from "./rng";
import type { Box3 } from "./vocabulary";

const WALL: Box3 = { x: [-18, 18], y: [0, 10], z: [-1, 1] };
const box = (x: number, y: number, z: number, half: number): THREE.Box3 => new THREE.Box3(new THREE.Vector3(x - half, y - half, z - half), new THREE.Vector3(x + half, y + half, z + half));

describe("what stands behind a wall", () => {
  const eye = { x: 0, y: 2, z: 14 };

  it("is hidden when all of it is behind, and seen when a part looks out", () => {
    expect(behind(eye, box(0, 2, -20, 2), WALL)).toBe(true);
    // over the wall, beside it, before it, and in it
    expect(behind(eye, box(0, 30, -20, 2), WALL)).toBe(false);
    expect(behind(eye, box(60, 2, -20, 2), WALL)).toBe(false);
    expect(behind(eye, box(0, 2, 8, 2), WALL)).toBe(false);
    expect(behind(eye, box(0, 2, 0, 3), WALL)).toBe(false);
    expect(behind({ x: 0, y: 2, z: 0 }, box(0, 2, -20, 2), WALL)).toBe(false);
  });

  it("never hides a thing with a point that can be seen, whatever the eye and the thing", () => {
    const rng = makeRng(7);
    const ray = new THREE.Ray();
    const wall = new THREE.Box3(new THREE.Vector3(-18, 0, -1), new THREE.Vector3(18, 10, 1));
    let hidden = 0;
    for (let n = 0; n < 1500; n++) {
      const from = new THREE.Vector3((rng() - 0.5) * 60, rng() * 14, 2 + rng() * 30);
      const thing = box((rng() - 0.5) * 80, rng() * 8, -4 - rng() * 60, 0.5 + rng() * 6);
      if (!behind(from, thing, WALL)) continue;
      hidden++;
      for (let k = 0; k < 20; k++) {
        const p = new THREE.Vector3(thing.min.x + rng() * (thing.max.x - thing.min.x), thing.min.y + rng() * (thing.max.y - thing.min.y), thing.min.z + rng() * (thing.max.z - thing.min.z));
        ray.set(from, p.clone().sub(from).normalize());
        const hit = ray.intersectBox(wall, new THREE.Vector3());
        expect(hit && hit.distanceTo(from) < p.distanceTo(from)).toBeTruthy();
      }
    }
    expect(hidden).toBeGreaterThan(100);
  });

  it("is left out of one drawing only, and never near the hero, where the shadows are", () => {
    const scene = new THREE.Scene();
    const put = (z: number): THREE.Mesh => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
      mesh.geometry.computeBoundingBox();
      mesh.position.set(0, 2, z);
      mesh.userData[STANDS] = true;
      scene.add(mesh);
      return mesh;
    };
    const [far, near] = [put(-40), put(-5)];
    scene.updateMatrixWorld(true);
    const eyes = new THREE.Layers();
    const hidden = new Hidden();
    hidden.hide(scene, eye, [WALL], eye, 25);
    expect([far.layers.test(eyes), near.layers.test(eyes)]).toEqual([false, true]);
    expect(hidden.show()).toBe(1);
    expect(far.layers.test(eyes)).toBe(true);
  });
});
