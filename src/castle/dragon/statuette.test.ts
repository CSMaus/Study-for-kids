import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { pointsOf } from "./check";
import { createDragon } from "./dragon";
import { makeStatuette } from "./statuette";

/**
 * the statuette of the dragon in the vestibule (the owner's word of 22.12.2026: "the statuette must show the dragon as it is by its model, but with no animations"): it is the dragon's own model
 * in its pose on guard, every face of it, baked into a few meshes, scaled down to the asked length, and it has no frame, so nothing of it moves.
 */

const AT = [0, 1.25, 2.7] as const;
const LENGTH = 1.5;

/** the faces that are drawn of an object, counted by the corners of their triangles */
function drawnCorners(root: THREE.Object3D): number {
  let n = 0;
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) n += mesh.geometry.index ? mesh.geometry.index.count : mesh.geometry.getAttribute("position").count;
  });
  return n;
}

/** the most triangles the statuette may be (the owner's word of 22.12.2026: the simple blocks were chosen to be light; the dragon itself is some eighty thousand) */
const STATUETTE_MOST_TRIANGLES = 8000;
/** how far the statuette's proportions may be from the dragon's, as a part of each side (its blocks are larger) */
const SHAPE_SLACK = 0.08;

describe("The statuette of the dragon", () => {
  it("is the dragon's own model on guard cast in larger blocks: its proportions, its glows, no smoke, no fire, and few triangles", () => {
    const statuette = makeStatuette(AT, LENGTH, 0);
    const dragon = createDragon({ raw: true, seed: 11 });
    dragon.place(new THREE.Vector3(), 0, 1);
    dragon.advance({ time: 0, dt: 0, still: true, night: 0 });
    expect(dragon.state()).toBe("alert");
    for (const s of dragon.rig.smoke) s.visible = false;
    dragon.flame.mesh.visible = false;
    const triangles = drawnCorners(statuette.object) / 3;
    console.info(`the statuette is ${triangles} triangles`);
    expect(triangles).toBeLessThanOrEqual(STATUETTE_MOST_TRIANGLES);
    // the box of the dragon in its pose and that of the statuette have the same proportions
    const posed = new THREE.Box3().setFromPoints(pointsOf(dragon.root)).getSize(new THREE.Vector3());
    statuette.object.updateMatrixWorld(true);
    const cast = new THREE.Box3();
    statuette.object.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh) cast.expandByObject(o);
    });
    const size = cast.getSize(new THREE.Vector3());
    const long = Math.max(posed.x, posed.z);
    for (const axis of ["x", "y", "z"] as const) expect(Math.abs(size[axis] / LENGTH - posed[axis] / long), axis).toBeLessThan(SHAPE_SLACK);
    // the eyes, the embers of the horns and the tail, the claws and the scales glow on it too; the fire's light is none of its
    const materials = new Set<THREE.Material>();
    let lights = 0;
    statuette.object.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) materials.add((o as THREE.Mesh).material as THREE.Material);
      if ((o as THREE.Light).isLight) lights++;
    });
    expect(materials.size).toBe(dragon.rig.look.glows.length + 1);
    expect(lights).toBe(0);
    dragon.dispose();
    statuette.release?.();
  });

  it("has no frame: it neither breathes nor blinks nor turns", () => {
    const statuette = makeStatuette(AT, LENGTH, 0);
    expect(statuette.frame).toBeUndefined();
    statuette.release?.();
  });

  it("is as long as asked along its longest side, stands with its foot on the point it is put at, its middle over it", () => {
    const statuette = makeStatuette(AT, LENGTH, 0);
    statuette.object.updateMatrixWorld(true);
    const box = new THREE.Box3();
    statuette.object.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh) box.expandByObject(o);
    });
    const size = box.getSize(new THREE.Vector3());
    expect(Math.max(size.x, size.z)).toBeCloseTo(LENGTH, 6);
    expect(box.min.y).toBeCloseTo(AT[1], 6);
    const middle = box.getCenter(new THREE.Vector3());
    expect(middle.x).toBeCloseTo(AT[0], 6);
    expect(middle.z).toBeCloseTo(AT[2], 6);
    statuette.release?.();
  });

  it("asks the screen for few things: one mesh for each material of the dragon, and its few glows", () => {
    const statuette = makeStatuette(AT, LENGTH, 0);
    let meshes = 0;
    let sprites = 0;
    statuette.object.traverseVisible((o) => {
      if ((o as THREE.Mesh).isMesh) meshes++;
      if ((o as THREE.Sprite).isSprite) sprites++;
    });
    console.info(`the statuette is ${meshes} meshes and ${sprites} glows`);
    expect(meshes).toBeLessThanOrEqual(8);
    expect(sprites).toBeLessThanOrEqual(8);
    statuette.release?.();
  });
});
