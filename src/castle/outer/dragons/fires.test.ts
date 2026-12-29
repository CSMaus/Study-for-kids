import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { GROUND_TOP } from "@/world/vocabulary";
import { aliveAt, createDragonFires } from "./fires";
import { FIRES, xOf } from "./plan";

/** the fires of the dragons change between the living flame and the far one with no jump (a flicker while one goes slowly by) */
describe("The fires of the dragons", () => {
  it("do not go to and fro when the eye sways at the border, nor when two are as far", () => {
    const at = (away: number, now: number[]) => aliveAt([away], new Set(now));
    expect(at(32.5, [])).toEqual([]);
    expect(at(31.5, [])).toEqual([0]);
    expect(at(32.5, [0])).toEqual([0]);
    expect(at(37, [0])).toEqual([]);
    // the seventh comes a little nearer than one of the six that live: they stay
    expect(aliveAt([10, 11, 12, 13, 14, 20, 19.5], new Set([0, 1, 2, 3, 4, 5])).sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("give way to one another little by little, frame by frame", () => {
    const fires = createDragonFires();
    const tongues = fires.object.getObjectByName("dragons.tongues") as THREE.InstancedMesh;
    const camera = new THREE.PerspectiveCamera();
    const matrix = new THREE.Matrix4();
    const sizes = (): number[] =>
      Array.from({ length: tongues.count }, (_, n) => {
        tongues.getMatrixAt(n, matrix);
        return matrix.getMaxScaleOnAxis();
      });
    const dt = 1 / 60;
    let time = 0;
    const frame = (x: number): void => {
      camera.position.set(x, GROUND_TOP + FIRES[0].y, FIRES[0].z);
      camera.updateMatrixWorld(true);
      tongues.onBeforeRender(null as never, null as never, camera, null as never, null as never, null as never);
      fires.advance({ time: (time += dt), dt, still: false, night: 0 });
    };
    // come from afar to the first fire, stand there, and go away again
    const near = xOf(FIRES[0].u) + 3;
    for (let n = 0; n < 3; n++) frame(near + 500);
    let was = sizes();
    const whole = was[0];
    let least = whole;
    for (const x of [near, near + 500])
      for (let n = 0; n < 120; n++) {
        frame(x);
        const is = sizes();
        is.forEach((s, k) => expect(Math.abs(s - was[k])).toBeLessThan(0.05));
        least = Math.min(least, is[0]);
        was = is;
      }
    // it was the living one there, and is the far one again
    expect(least).toBeLessThan(0.01);
    expect(was[0]).toBeCloseTo(whole, 3);
    fires.dispose();
  });
});
