import { describe, expect, it, vi } from "vitest";
import { SEA } from "@/world/far";
import { GROUND_TOP } from "@/world/vocabulary";
import { LAND, MOUNTAIN_FRONT } from "../outer/dragons/mountain";
import { HIGH, outerLimits, WORLD_AIM } from "./chosen";
import { createEditorCamera } from "./editor-camera";
import { createFlyDriver, FIELD, poseOf } from "./fly-view";
import { outOfFrame } from "./frame";
import { moved, orbitOfPose } from "./orbit";

// the new look from the start: the world decides what is in it once, when it is loaded
vi.mock("@/look/mode", async (real) => ({ ...(await real<typeof import("@/look/mode")>()), lookMode: () => "new" }));

/** the view from above of the new look: the whole map in it, with the dragons and the sea */
describe("The view from above of the new look", () => {
  const tick = { time: 0, dt: 0.016, still: false, night: 0 };

  it("opens with the mountain of the dragons, the village, the castle and the sea in the picture, on a wide screen and on a phone", () => {
    for (const aspect of [1280 / 800, 844 / 390]) {
      const pose = poseOf(WORLD_AIM, aspect);
      for (const [name, x, z] of [
        ["the front of the mountain", MOUNTAIN_FRONT, 0],
        ["the mine", MOUNTAIN_FRONT - 53, -27],
        ["the back of the mountain", MOUNTAIN_FRONT - LAND.deep * 0.9, 0],
        ["the village", 0, 17],
        ["the castle", -14, -54],
        ["the sea", SEA.west + 25, 0],
      ] as const)
        expect(outOfFrame([x, GROUND_TOP, z], pose, aspect), `${name} at ${aspect.toFixed(2)}`).toBeLessThan(1);
    }
  });

  it("lets the point of the camera go over the mountain and over the sea, and the camera as far off as it opens", () => {
    const limits = outerLimits();
    expect(limits.low[0]).toBeLessThanOrEqual(MOUNTAIN_FRONT - LAND.deep);
    expect(limits.high[0]).toBeGreaterThan(SEA.west + 50);
    expect(limits.distance[1]).toBeGreaterThan(orbitOfPose(poseOf(WORLD_AIM, 1.6)).distance);
  });

  it("sees it clear: the haze and the planes go back with the camera, and are as on the ground when it is near", () => {
    const camera = createEditorCamera({ limits: outerLimits(), near: 0.5, far: 600, fov: FIELD, high: HIGH });
    camera.lead(createFlyDriver(WORLD_AIM));
    const f = camera.frame(tick, 1.6);
    const off = orbitOfPose({ position: f.position, target: f.target }).distance;
    expect(f.haze).toBeCloseTo(off / HIGH, 6);
    expect(f.far).toBeGreaterThan(off * 2);
    camera.apply({ kind: "zoom", by: 0.1 });
    const near = camera.frame(tick, 1.6);
    expect(near.haze).toBeUndefined();
    expect([near.near, near.far]).toEqual([0.5, 600]);
  });

  it("comes nearer to the point under the pointer, which stays where it was in the picture, and does not slide on when it is as near as it may be", () => {
    const limits = outerLimits();
    const start = orbitOfPose(poseOf(WORLD_AIM, 1.6));
    const to = [MOUNTAIN_FRONT - 60, GROUND_TOP, 10] as const;
    const next = moved(start, { kind: "zoom", by: 0.5, to: [...to] }, limits, FIELD);
    expect(next.distance).toBeCloseTo(start.distance / 2, 6);
    expect(next.target[0] - to[0]).toBeCloseTo((start.target[0] - to[0]) / 2, 6);
    expect(next.target[2] - to[2]).toBeCloseTo((start.target[2] - to[2]) / 2, 6);
    const nearest = { ...next, distance: limits.distance[0] };
    expect(moved(nearest, { kind: "zoom", by: 0.5, to: [...to] }, limits, FIELD).target).toEqual(nearest.target);
  });
});
