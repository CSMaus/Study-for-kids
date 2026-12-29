import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { recordRoom } from "../../kit/builder";
import type { Live } from "../../types";
import { room } from "./index";
import { makeGarden } from "./parts";
import { PLANTS, type PlantKey } from "./pictures";

vi.mock("@/look/mode", async (real) => ({ ...(await real<typeof import("@/look/mode")>()), lookMode: () => "new" }));

const trianglesOf = (mesh: THREE.InstancedMesh): number => (mesh.geometry.attributes.position.count / 3) * mesh.count;
const batchesOf = (live: Live): THREE.InstancedMesh[] => live.object.children as THREE.InstancedMesh[];

describe("The plants of the greenhouse in the new look", () => {
  it("are shapes of real leaves that keep to the place of the old picture and stand on its foot", () => {
    for (const key of Object.keys(PLANTS) as PlantKey[]) {
      const live = makeGarden([{ key, x: 0, y: 0, z: 0, width: 1, height: 1 }], []);
      const [mesh] = batchesOf(live);
      mesh.geometry.computeBoundingBox();
      const box = mesh.geometry.boundingBox as THREE.Box3;
      expect(box.max.y - box.min.y, `${key} high`).toBeGreaterThan(0.5);
      expect(box.max.y - box.min.y, `${key} high`).toBeLessThan(1.45);
      for (const side of [box.min.x, box.max.x, box.min.z, box.max.z]) expect(Math.abs(side), `${key} wide`).toBeLessThan(0.8);
      for (const value of mesh.geometry.attributes.position.array) expect(Number.isFinite(value), key).toBe(true);
      live.release?.();
    }
  });

  it("cost the room no more than a hundred and fifty thousand triangles, in one batch for each kind", () => {
    let triangles = 0;
    for (const item of recordRoom(room).items) {
      if (item.kind !== "custom" || !["plants", "basket-plants"].includes(item.part)) continue;
      const live = item.make(THREE) as Live;
      const batches = batchesOf(live);
      expect(new Set(batches.map((mesh) => mesh.name)).size).toBe(batches.length);
      for (const mesh of batches) triangles += trianglesOf(mesh);
      live.release?.();
    }
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThan(150_000);
  });
});
