import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { BRICKS, Faces, blockFace } from "./masonry";
import { piecesNearAndFar, piecesOf } from "./pieces";

const triangles = (g: THREE.BufferGeometry): string[] => {
  const { position } = g.attributes;
  const corners = g.index?.count ?? position.count;
  const out: string[] = [];
  for (let i = 0; i < corners; i += 3) out.push([0, 1, 2].map((k) => { const p = g.index ? g.index.getX(i + k) : i + k; return [position.getX(p), position.getY(p), position.getZ(p)].map((v) => v.toFixed(3)).join(","); }).join(" "));
  return out.sort();
};

describe("a large shape taken apart", () => {
  const ground = new THREE.PlaneGeometry(40, 40, 20, 20).rotateX(-Math.PI / 2);
  for (const [name, whole] of [["with a list of triangles", ground], ["without one", ground.toNonIndexed()]] as const) {
    it(`keeps every triangle once, ${name}`, () => {
      const pieces = piecesOf(whole, 16);
      expect(pieces.length).toBeGreaterThan(3);
      expect(pieces.flatMap(triangles).sort()).toEqual(triangles(whole));
    });
  }

  it("is cut by numbers as it was by words: the same pieces in the same order, with the same names, triangles and bounds", () => {
    /** the way it was cut before (30.12.2026): a word and a list for every square */
    const slowly = (whole: THREE.BufferGeometry, cell: number, tall?: number) => {
      const { position } = whole.attributes;
      const anchor = whole.userData.anchor as Float32Array | undefined;
      const cells = new Map<string, number[]>();
      for (let i = 0; i < (whole.index?.count ?? position.count); i += 3) {
        const corners = [i, i + 1, i + 2].map((c) => whole.index?.getX(c) ?? c);
        const middle = (k: number, side: number) => {
          const [a, b, c] = corners.map((p) => (anchor ? anchor[p * 3 + k] : position.getComponent(p, k)));
          return Math.floor((a + b + c) / 3 / side);
        };
        const key = `${middle(0, cell)}:${middle(2, cell)}${tall === undefined ? "" : `:${middle(1, tall)}`}`;
        cells.set(key, [...(cells.get(key) ?? []), ...corners]);
      }
      return [...cells].map(([name, list]) => {
        const box = new THREE.Box3();
        for (const p of list) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(position, p));
        return { name, list, box: [box.min.toArray(), box.max.toArray()] };
      });
    };
    const faces = new Faces();
    for (let x = -20; x < 20; x++) for (let y = 0; y < 9; y++) blockFace(faces, [x + 0.5, y + 0.5, (x * 7) % 23], [0, 0, 1], BRICKS, [true, false, true, true]);
    const tower = new THREE.CylinderGeometry(3, 3, 24, 12, 12, true).translate(-8, 3, 8);
    for (const [whole, cell, tall] of [[faces.geometry(), 12, 6], [faces.geometry(), 16], [tower, 5, 4], [ground, 16], [ground.toNonIndexed(), 7, 3]] as [THREE.BufferGeometry, number, number?][]) {
      const quick = piecesOf(whole, cell, tall).map((g) => ({ name: g.name, list: Array.from(g.index?.array ?? []), box: [g.boundingBox?.min.toArray(), g.boundingBox?.max.toArray()] }));
      expect(quick).toEqual(slowly(whole, cell, tall));
    }
  });

  it("is drawn lighter from afar and whole from near, and lets go of both shapes together", () => {
    const whole = ground.clone();
    const light = new THREE.BufferAttribute(new Uint32Array(Array.from((whole.index as THREE.BufferAttribute).array).slice(0, 600)), 1);
    const meshes = piecesNearAndFar(whole, light, 40, new THREE.MeshBasicMaterial(), { far: 20, near: 15 });
    const mesh = meshes.find((m) => m.geometry.name === "-1:-1") as THREE.Mesh;
    const near = mesh.geometry;
    const camera = new THREE.PerspectiveCamera();
    const lookFrom = (high: number): THREE.BufferGeometry => {
      camera.position.set(-10, high, -10);
      mesh.onBeforeRender(null as never, null as never, camera, near, mesh.material as THREE.Material, null as never);
      return mesh.geometry;
    };
    expect(lookFrom(10)).toBe(near);
    const far = lookFrom(30);
    expect(far.index?.count).toBeLessThan(near.index?.count ?? 0);
    // (between the two bounds it stays as it is, so it does not flicker)
    expect(lookFrom(17)).toBe(far);
    expect(lookFrom(10)).toBe(near);
    const gone: string[] = [];
    near.addEventListener("dispose", () => gone.push("near"));
    far.addEventListener("dispose", () => gone.push("far"));
    lookFrom(30).dispose();
    expect(gone).toContain("near");
    expect(gone).toContain("far");
  });

  it("is cut by height too when it is asked, so the top of a tower takes its own way", () => {
    const tower = new THREE.CylinderGeometry(3, 3, 24, 12, 12, true).translate(8, 12, 8);
    expect(piecesOf(tower, 16)).toHaveLength(1);
    const storeys = piecesOf(tower, 16, 6);
    expect(storeys).toHaveLength(4);
    expect(storeys.flatMap(triangles).sort()).toEqual(triangles(tower));
    const meshes = piecesNearAndFar(tower, new THREE.BufferAttribute(new Uint32Array(Array.from((tower.index as THREE.BufferAttribute).array).filter((_, i) => i % 6 < 3)), 1), 16, new THREE.MeshBasicMaterial(), { far: 10, near: 8 }, 6);
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(8, 2, 13);
    const nears = meshes.map((m) => m.geometry);
    for (const m of meshes) m.onBeforeRender(null as never, null as never, camera, m.geometry, m.material as THREE.Material, null as never);
    expect(meshes.map((m, k) => m.geometry === nears[k]).sort()).toEqual([false, false, true, true]);
  });

  it("never parts the bricks of one block from their joints, so no slit opens where a near piece meets a far one", () => {
    const faces = new Faces();
    // (two blocks, one on each side of the border at x = 16: the bricks of both reach to it)
    for (const x of [15.5, 16.5]) blockFace(faces, [x, 5.5, 4], [0, 0, 1], BRICKS, [true, true, true, true]);
    const near = piecesOf(faces.geometry(), 16, 6);
    expect(near.map((g) => g.name).sort()).toEqual(["0:0:0", "1:0:0"]);
    // three bricks with a face each, and the bevels: the same in both
    expect(near[0].index?.count).toBe(near[1].index?.count);
    const [box] = near.filter((g) => g.name === "0:0:0").map((g) => g.boundingBox as THREE.Box3);
    expect([box.min.x, box.max.x]).toEqual([15, 16]);
  });

  it("holds each piece in its own bounds, no wider than its square and a triangle", () => {
    for (const piece of piecesOf(ground, 16)) {
      const size = (piece.boundingBox as THREE.Box3).getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.z)).toBeLessThanOrEqual(16 + 2 * 2);
      expect(piece.boundingSphere?.radius).toBeGreaterThan(0);
    }
  });
});
