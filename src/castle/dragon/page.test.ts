import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { circleFrame, arriveFrame } from "./flight";
import { CIRCLE_RADIUS, WIDE_FOV, roundView, wideLift } from "./page";

/** the wide view of the dragon's page holds the dragon in the picture all along its way in: the half circle and the straight way, on a wide page and on a tall one */
describe("The wide view of the dragon's page", () => {
  it("has every point of the half circle and of the straight way in, with the wings' reach, inside a picture of any shape", () => {
    const view = roundView("wide", [0, 0, 0]);
    const WINGS = 40;
    const points: THREE.Vector3[] = [];
    for (let tau = 0; tau <= 12; tau += 0.1) {
      const f = circleFrame(tau, CIRCLE_RADIUS, 1);
      points.push(new THREE.Vector3(f.fx, f.fy, f.fz));
    }
    for (let tau = 0; tau <= 4.2; tau += 0.1) {
      const f = arriveFrame(tau);
      points.push(new THREE.Vector3(f.fx, f.fy, f.fz));
    }
    for (const aspect of [1.6, 1.03, 0.6]) {
      const fov = WIDE_FOV;
      const camera = new THREE.PerspectiveCamera(fov, aspect, 1, 1200);
      camera.position.set(view.position[0], view.position[1] * wideLift(aspect), view.position[2]);
      camera.lookAt(...view.target);
      camera.updateMatrixWorld();
      for (const p of points) {
        for (const [dx, dz] of [[WINGS, 0], [-WINGS, 0], [0, WINGS], [0, -WINGS]] as const) {
          const q = p.clone().add(new THREE.Vector3(dx, 0, dz)).project(camera);
          expect(Math.abs(q.x) <= 1 && Math.abs(q.y) <= 1 && q.z < 1, `${fov}/${aspect} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBe(true);
        }
      }
    }
  });
});
