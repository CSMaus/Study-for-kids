import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createOuterCastle } from "../outer/castle/castle";
import { PART_IDS } from "../outer/castle/data";
import { createSite } from "../outer/site/site";
import { sidedBox } from "../outer/site/materials";

/**
 * the calls to the screen of the court of the walk (fix F2, item 3): the guests of the walk's world that the page counts without a browser. a mesh with an array of materials is one call for each
 * group of its faces, so a box with six materials is six calls; the browser's count of the whole court (the village, the site, the castle and the dragon) is in docs/KIDS-CASTLE-MAP.md.
 */

const callsOf = (root: THREE.Object3D): number => {
  let calls = 0;
  root.traverseVisible((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    calls += Array.isArray(mesh.material) ? mesh.geometry.groups.length : 1;
  });
  return calls;
};

/** the room the court leaves for the village and the dragon under the 220 calls of the page: the site and the castle together take no more than this */
const GUESTS_MOST = 60;

describe("The calls to the screen of the court's guests", () => {
  it("are the site and the castle, all built, in no more than 60 calls together", () => {
    const castle = createOuterCastle();
    castle.setBuilt(PART_IDS, false);
    const site = createSite();
    site.setBuilt(PART_IDS);
    const calls = callsOf(castle.object) + callsOf(site.object);
    expect(calls).toBeLessThanOrEqual(GUESTS_MOST);
    expect(site.stats().draws).toBe(callsOf(site.object));
    castle.dispose();
    site.dispose();
  });

  it("draw every mesh with an array of materials in one call for each material, none for a group that is not used", () => {
    const site = createSite();
    site.object.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !Array.isArray(mesh.material)) return;
      expect(mesh.geometry.groups.map((g) => g.materialIndex)).toEqual(mesh.material.map((_, i) => i));
    });
    site.dispose();
  });

  it("have a block of the world's material in three groups: the four sides, the top and the bottom, each with its own face", () => {
    const box = sidedBox(1, 1, 1);
    expect(box.groups).toEqual([
      { start: 0, count: 24, materialIndex: 0 },
      { start: 24, count: 6, materialIndex: 1 },
      { start: 30, count: 6, materialIndex: 2 },
    ]);
    const normal = box.getAttribute("normal");
    const index = box.getIndex() as THREE.BufferAttribute;
    const normalAt = (slot: number) => [0, 1, 2].map((k) => normal.getComponent(index.getX(slot), k));
    for (let slot = 0; slot < 24; slot += 6) expect(normalAt(slot)[1]).toBe(0);
    expect(normalAt(24)).toEqual([0, 1, 0]);
    expect(normalAt(30)).toEqual([0, -1, 0]);
    // the same six faces, each once
    expect(new Set(Array.from({ length: 36 }, (_, i) => index.getX(i))).size).toBe(24);
  });
});
