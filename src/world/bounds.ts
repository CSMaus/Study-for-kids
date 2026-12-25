import type * as THREE from "three";

/**
 * what is behind the camera is not drawn (three.js culls a mesh whose bounds are out of the camera's sight). a batch of instances is culled by bounds counted from where its instances
 * stand (`InstancedMesh.computeBoundingSphere`), counted the first time they are asked for and kept; so a batch whose instances move, grow or shrink has its bounds counted again each
 * time they are written, or a block that grew out of the old bounds would vanish at the edge of the screen.
 */

/** the instances of a batch were written anew: the screen is sent their places, and the bounds the batch is culled by are counted again from them when they are next asked for */
export function instancesMoved(mesh: THREE.InstancedMesh): void {
  mesh.instanceMatrix.needsUpdate = true;
  mesh.boundingSphere = null;
  mesh.boundingBox = null;
}
