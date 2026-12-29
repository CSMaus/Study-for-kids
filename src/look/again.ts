/**
 * a thing that chooses its form by how far the camera is does it while it is drawn, so the form is seen from the next frame on. with less motion no next frame comes by itself, and a thing
 * that had just come near stayed as it was from afar, or was not there at all: whoever changes a form says it here, and the picture is drawn once more (world/view.ts)
 */
import type * as THREE from "three";

let asked = false;

/** one more frame is wanted */
export function askAgain(): void {
  asked = true;
}

/** gives a mesh another shape while it is drawn */
export function wear(mesh: { geometry: THREE.BufferGeometry }, shape: THREE.BufferGeometry): void {
  if (mesh.geometry === shape) return;
  mesh.geometry = shape;
  asked = true;
}

/** whether one more frame was asked for since this was last called */
export function takeAgain(): boolean {
  const was = asked;
  asked = false;
  return was;
}
