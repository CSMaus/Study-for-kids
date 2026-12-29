import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { takeAgain } from "./again";
import { byHeight, plainer, shadeTwin } from "./forms";
import { NO_SHADE } from "./light";

const trianglesOf = (g: THREE.BufferGeometry): number => (g.index?.count ?? g.attributes.position.count) / 3;

describe("the lighter form of a body", () => {
  it("has far fewer triangles, and is as large as the body", () => {
    const ball = new THREE.SphereGeometry(1, 48, 32);
    const light = plainer(ball, 0.2);
    expect(light).not.toBeNull();
    if (!light) return;
    expect(trianglesOf(light)).toBeLessThan(trianglesOf(ball) * 0.6);
    light.computeBoundingBox();
    const size = (light.boundingBox as THREE.Box3).getSize(new THREE.Vector3());
    for (const v of size.toArray()) expect(v).toBeGreaterThan(1.8);
  });

  it("is not given when it would be torn: loose pieces, each smaller than the cell, vanish when they are joined", () => {
    const pieces: number[] = [];
    for (let x = 0; x < 10; x++) for (let z = 0; z < 10; z++) pieces.push(x, 0, z, x + 0.1, 0, z, x, 0, z + 0.1);
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(pieces, 3));
    expect(plainer(g, 0.5)).toBeNull();
  });
});

describe("one more frame, for a picture that stands still", () => {
  it("is asked for while forms are made and when the choice changes, and no more after that", () => {
    const ball = new THREE.SphereGeometry(1, 48, 32);
    const mesh = new THREE.InstancedMesh(ball, new THREE.MeshLambertMaterial(), 1);
    mesh.computeBoundingSphere();
    // (another hook gives the mesh its whole shape on every frame, as the far shape of the plants does)
    mesh.onBeforeRender = () => void (mesh.geometry = ball);
    byHeight(mesh, { parts: [], min: new THREE.Vector3(-1, -1, -1), max: new THREE.Vector3(1, 1, 1) }, 1);
    const camera = new THREE.PerspectiveCamera();
    let frame = 100;
    const draw = (z: number): boolean => {
      camera.position.set(0, 0, z);
      const renderer = { info: { render: { frame: frame++ } }, getSize: (v: THREE.Vector2) => v.set(1280, 800) };
      (mesh.onBeforeRender as unknown as (...given: unknown[]) => void).call(mesh, renderer, null, camera);
      return takeAgain();
    };
    takeAgain();
    expect(draw(5000)).toBe(true);
    for (let n = 0; n < 10; n++) draw(5000);
    expect(draw(5000)).toBe(false);
    expect(draw(3)).toBe(true);
    expect(mesh.geometry).toBe(ball);
    expect(draw(3)).toBe(false);
  });
});

describe("the small map, which draws the same things from high above right before the picture of the game", () => {
  it("changes no form: with it everything small was left out of the picture of the game for one frame", () => {
    const ball = new THREE.SphereGeometry(1, 48, 32);
    const mesh = new THREE.InstancedMesh(ball, new THREE.MeshLambertMaterial(), 1);
    mesh.computeBoundingSphere();
    byHeight(mesh, { parts: [], min: new THREE.Vector3(-1, -1, -1), max: new THREE.Vector3(1, 1, 1) }, 1);
    const renderer = { info: { render: { frame: 0 } }, getSize: (v: THREE.Vector2) => v.set(1280, 800) };
    const draw = (camera: THREE.Camera): void => {
      renderer.info.render.frame++;
      (mesh.onBeforeRender as unknown as (...given: unknown[]) => void).call(mesh, renderer, null, camera);
    };
    const eye = new THREE.PerspectiveCamera();
    eye.position.set(0, 0, 4);
    for (let n = 0; n < 10; n++) draw(eye);
    expect(mesh.geometry).toBe(ball);
    const above = new THREE.OrthographicCamera(-50, 50, 50, -50, 0, 100);
    above.position.set(0, 90, 0);
    draw(above);
    expect(mesh.geometry).toBe(ball);
  });
});

describe("the twin that throws the shadow of a batch", () => {
  it("stands in the same places, takes a lighter form once it is made, and the batch throws none", () => {
    const ball = new THREE.SphereGeometry(1, 48, 32);
    const mesh = new THREE.InstancedMesh(ball, new THREE.MeshLambertMaterial(), 3);
    mesh.computeBoundingSphere();
    byHeight(mesh, { parts: [], min: new THREE.Vector3(-1, -1, -1), max: new THREE.Vector3(1, 1, 1) }, 1, { body: "seen" });
    const twin = shadeTwin(mesh);
    expect(mesh.userData[NO_SHADE]).toBe(true);
    expect(twin.instanceMatrix).toBe(mesh.instanceMatrix);
    expect(twin.count).toBe(3);

    const call = (hook: unknown, ...given: unknown[]): void => (hook as (...g: unknown[]) => void).call(mesh, ...given);
    call(twin.onBeforeShadow);
    expect(twin.geometry).toBe(ball);
    // one form is made in a frame of the renderer
    const camera = new THREE.PerspectiveCamera();
    camera.position.set(0, 0, 5);
    for (let frame = 1; frame <= 10; frame++) call(mesh.onBeforeRender, { info: { render: { frame } }, getSize: (v: THREE.Vector2) => v.set(1280, 800) }, null, camera);
    call(twin.onBeforeShadow);
    expect(trianglesOf(twin.geometry)).toBeLessThan(trianglesOf(ball) / 4);
  });
});
