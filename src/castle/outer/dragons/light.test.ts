import { readFileSync } from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import { lighter, plainer } from "@/look/forms";
import type { Model } from "@/look/models";
import { scaleBeasts, sunkAt } from "@/look/scaleBeast";

/** how many triangles the heavy things of the dwelling are drawn with, near and far: a model made heavier later is caught here */

/** the distance (blocks), and the most triangles of one sitting dragon at it */
const BEAST: readonly (readonly [number, number])[] = [[5, 46_000], [60, 46_000], [100, 33_000], [200, 15_000]];
/** the most triangles of an empty nest in its middle form and its far one (look/forms.ts, `FORMS`: the cells of 1/34 and 1/12) */
const NEST = { cells: [1 / 34, 1 / 12], most: [2600, 600] } as const;

async function modelOf(name: string): Promise<Model> {
  const file = readFileSync(`src/assets/look/${name}.glb`);
  // (the loader knows only a buffer of the page's own world, and the file is read in another one: its bytes are copied over)
  const bytes = new ArrayBuffer(file.byteLength);
  new Uint8Array(bytes).set(file);
  const { scene } = await new GLTFLoader().parseAsync(bytes, "");
  const parts: Model["parts"][number][] = [];
  scene.traverse((o) => {
    // (the blocks of a beast are points, a thing is a mesh)
    const { geometry, material } = o as THREE.Mesh;
    if (geometry) parts.push({ geometry, material: material as THREE.MeshLambertMaterial });
  });
  const box = new THREE.Box3();
  for (const p of parts) {
    p.geometry.computeBoundingBox();
    if (p.geometry.boundingBox) box.union(p.geometry.boundingBox);
  }
  return { parts, min: box.min, max: box.max } as unknown as Model;
}
const trianglesOf = (g: THREE.BufferGeometry): number => (g.index?.count ?? g.getAttribute("position").count) / 3;

describe("The heavy things of the dwelling of the dragons", () => {
  it("draw a sitting dragon with fewer triangles the farther it is, and its scales sink little by little before they are left out", async () => {
    const kind = scaleBeasts(await modelOf("dragon-perched"), { from: 4.2, to: 6.2, x: 0.6, turn: 0, rate: 1, breath: 0, breast: [2.6, 1.3] });
    const beast = kind.stand([0, 0, 0], 1, 0, 0);
    beast.object.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera();
    const drawn = BEAST.map(([away]) => {
      camera.position.set(away, 0, 0);
      let sum = 0;
      beast.object.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.onBeforeRender(null as never, null as never, camera, null as never, null as never, null as never);
        sum += trianglesOf(mesh.geometry);
      });
      return sum;
    });
    // a step of a block never takes more than a small part of a scale away
    for (let away = 0; away < 200; away++) expect(sunkAt(away + 1) - sunkAt(away)).toBeLessThan(0.04);
    console.log("a sitting dragon:", BEAST.map(([away], i) => `${away} blocks: ${drawn[i]}`).join(", "));
    BEAST.forEach(([away, most], i) => {
      expect(drawn[i], `${away} blocks`).toBeGreaterThan(0);
      expect(drawn[i], `${away} blocks`).toBeLessThan(most);
    });
    kind.dispose();
  });

  it("draw a nest far away with a few hundred triangles", async () => {
    const m = await modelOf("dragon-nest");
    const size = Math.max(m.max.x - m.min.x, m.max.y - m.min.y, m.max.z - m.min.z);
    const whole = m.parts.reduce((sum, p) => sum + trianglesOf(p.geometry), 0);
    const forms = NEST.cells.map((cell) => m.parts.reduce((sum, p) => sum + trianglesOf(plainer(p.geometry, cell * size) ?? lighter(p.geometry, cell, size)), 0));
    console.log(`a nest: whole ${whole}, then ${forms.join(", ")}`);
    forms.forEach((n, i) => expect(n, `form ${i}`).toBeLessThan(NEST.most[i]));
  });
});
