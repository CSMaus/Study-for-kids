import { describe, expect, it } from "vitest";
import { followBehind, newRig } from "./camera";
import { newControl } from "./driver";
import { CAMERA_DISTANCE, CAMERA_FOLLOW_DELAY, CAMERA_FOLLOW_MOST } from "./tuning";
import { walkerAt, type Walker } from "./walker";

/**
 * the view the walk begins in, and the camera of the third person that comes round behind the hero's back as it goes: after the child last turned the look by hand, smoothly, never while
 * the child turns it, never while the hero stands, and not when the hero goes toward the camera.
 */

const FRAME = 1 / 60;

/** a hero that goes to its right (the body faces a quarter turn from the look) */
const going = (): Walker => ({ ...walkerAt({ x: 0, z: 0, floor: 0, yaw: 0 }), facing: -Math.PI / 2, gait: "walk" });

const run = (w: Walker, rig: ReturnType<typeof newRig>, seconds: number, turned = false, still = false): void => {
  for (let t = 0; t < seconds; t += FRAME) followBehind(w, rig, turned, FRAME, still);
};

describe("The view of the walk", () => {
  it("begins in the first person", () => {
    expect(newControl().view).toBe("first");
  });
});

describe("The camera behind the hero", () => {
  it("comes round toward the way the hero goes, smoothly, after the look was last turned by hand", () => {
    const w = going();
    const rig = newRig(CAMERA_DISTANCE);
    run(w, rig, CAMERA_FOLLOW_DELAY / 2);
    expect(w.yaw).toBe(0);
    let before = w.yaw;
    for (let t = 0; t < 1; t += FRAME) {
      followBehind(w, rig, false, FRAME, false);
      // it turns toward the body (to the right is a smaller yaw) and never faster than its most
      expect(w.yaw).toBeLessThanOrEqual(before);
      expect(before - w.yaw).toBeLessThanOrEqual(CAMERA_FOLLOW_MOST * FRAME + 1e-9);
      before = w.yaw;
    }
    expect(w.yaw).toBeLessThan(-0.3);
    // in the end it is behind the hero's back
    w.facing = w.yaw - 0.5;
    const face = w.facing;
    run(w, rig, 5);
    expect(Math.abs(w.yaw - face)).toBeLessThan(0.01);
  });

  it("does not pull against the child who turns the look, and waits again after it", () => {
    const w = going();
    const rig = newRig(CAMERA_DISTANCE);
    run(w, rig, 2, true);
    expect(w.yaw).toBe(0);
    run(w, rig, CAMERA_FOLLOW_DELAY / 2);
    expect(w.yaw).toBe(0);
  });

  it("does not turn while the hero stands, goes toward the camera, or with less motion", () => {
    const standing = { ...going(), gait: "stand" as const };
    const back = { ...going(), facing: Math.PI };
    const still = going();
    const rigs = [newRig(CAMERA_DISTANCE), newRig(CAMERA_DISTANCE), newRig(CAMERA_DISTANCE)];
    run(standing, rigs[0], 3);
    run(back, rigs[1], 3);
    run(still, rigs[2], 3, false, true);
    expect([standing.yaw, back.yaw, still.yaw]).toEqual([0, 0, 0]);
  });
});
