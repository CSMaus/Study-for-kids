import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { buildRig } from "./model";
import { JointedSkin } from "./skin";

describe("the skin of the dragon", () => {
  it("has bounds that hold every corner of it, wherever its joints are", () => {
    const rig = buildRig(false);
    const scene = new THREE.Scene();
    scene.add(rig.root);
    rig.root.scale.setScalar(0.3);
    const v = new THREE.Vector3();
    let skins = 0;
    for (const [far, turned] of [[0, 0], [40, 0.6], [-90, -1.1]] as const) {
      rig.root.position.set(far, 5, far / 2);
      rig.root.rotation.y = turned;
      rig.headYaw.rotation.y = turned;
      rig.wings.forEach((w) => (w.g.rotation.x = turned));
      scene.updateMatrixWorld(true);
      rig.skeleton.update();
      rig.root.traverse((o) => {
        if (!(o instanceof JointedSkin)) return;
        skins++;
        expect(o.frustumCulled).toBe(true);
        expect(o.boundingSphere).toBeNull();
        o.computeBoundingSphere();
        const ball = (o.boundingSphere as unknown as THREE.Sphere).clone().applyMatrix4(o.matrixWorld);
        const { position } = o.geometry.attributes;
        let out = 0;
        for (let c = 0; c < position.count; c += 7) out = Math.max(out, ball.distanceToPoint(o.getVertexPosition(c, v).applyMatrix4(o.matrixWorld)));
        expect(out).toBeLessThan(1e-2);
        // (and not far wider than the dragon is: a ball round the whole of it)
        expect(ball.radius).toBeLessThan(40);
      });
    }
    expect(skins).toBeGreaterThan(0);
    rig.dispose();
  });

  it("is drawn in larger blocks from afar, as large as it was and with far fewer triangles, and whole again near", () => {
    const rig = buildRig(false);
    const scene = new THREE.Scene();
    scene.add(rig.root);
    const skins: JointedSkin[] = [];
    rig.root.traverse((o) => void (o instanceof JointedSkin && skins.push(o)));
    const camera = new THREE.PerspectiveCamera(70, 1.6, 0.1, 2000);
    const renderer = { getSize: (v: THREE.Vector2) => v.set(1280, 800) } as unknown as THREE.WebGLRenderer;
    const seenFrom = (away: number): { triangles: number; size: THREE.Vector3 } => {
      camera.position.set(0, 0, away);
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      const box = new THREE.Box3();
      let triangles = 0;
      for (const s of skins) {
        s.computeBoundingSphere();
        s.onBeforeRender(renderer, scene, camera);
        triangles += (s.geometry.index as THREE.BufferAttribute).count / 3;
        s.geometry.computeBoundingBox();
        box.union(s.geometry.boundingBox as THREE.Box3);
      }
      return { triangles, size: box.getSize(new THREE.Vector3()) };
    };
    const [near, middle, far] = [seenFrom(20), seenFrom(110), seenFrom(400)];
    expect(middle.triangles).toBeLessThan(near.triangles * 0.4);
    expect(far.triangles).toBeLessThan(near.triangles * 0.12);
    // (in whole blocks: a form is wider or narrower than the dragon by one of its own blocks at the most on each side)
    for (const k of ["x", "y", "z"] as const) expect(Math.abs(far.size[k] - near.size[k])).toBeLessThanOrEqual(8);
    expect(seenFrom(20).triangles).toBe(near.triangles);
    // (the dragon of a room has none)
    const room = buildRig(true);
    room.root.traverse((o) => void (o instanceof JointedSkin && expect(o.forms).toEqual([])));
    room.dispose();
    rig.dispose();
  });
});
