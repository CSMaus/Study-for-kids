import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { buildRig } from "./model";
import { makeStatuette } from "./statuette";

/**
 * what the dragon asks of the screen: the triangles and the meshes of the living dragon (the nest's, the world's: the same model) and of the statuette of the vestibule. the dragon was
 * 185 416 triangles in 117 meshes before its faces were merged (greedy, the colours in a texture) and its parts skinned on one skeleton; the statuette was the whole dragon
 */
const DRAGON_MOST_TRIANGLES = 90000;
const DRAGON_MOST_MESHES = 24;
const STATUETTE_MOST_TRIANGLES = 8000;
const STATUETTE_MOST_MESHES = 8;

/** the triangles and the meshes drawn of an object, the hidden parts left out */
function weigh(root: THREE.Object3D): { tris: number; meshes: number } {
  let tris = 0;
  let meshes = 0;
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshes++;
    tris += (mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.getAttribute("position").count) / 3;
  });
  return { tris, meshes };
}

describe("The weight of the dragon", () => {
  it("is at most a set number of triangles and meshes, flying and lying alike, and the statuette far less", () => {
    for (const raw of [true, false]) {
      const rig = buildRig(raw);
      const w = weigh(rig.root);
      expect(w.tris, `raw ${raw}: triangles`).toBeLessThanOrEqual(DRAGON_MOST_TRIANGLES);
      expect(w.meshes, `raw ${raw}: meshes`).toBeLessThanOrEqual(DRAGON_MOST_MESHES);
      rig.dispose();
    }
    const statuette = makeStatuette([0, 0, 0], 1.5, 0);
    const s = weigh(statuette.object);
    expect(s.tris).toBeGreaterThan(0);
    expect(s.tris).toBeLessThanOrEqual(STATUETTE_MOST_TRIANGLES);
    expect(s.meshes).toBeLessThanOrEqual(STATUETTE_MOST_MESHES);
    statuette.release?.();
  });
});
