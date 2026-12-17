import { describe, expect, it } from "vitest";
import { CAMERA_NAMES, FOV, MARGIN_X, MARGIN_Y, PRESETS, anchorSpots, cameraFor, screenOf, type CameraName, type CameraPose } from "./cameras";
import { clouds, mountains } from "./sky";
import type { Vec3 } from "./vocabulary";

/** the width over the height of the pictures the cameras are looked through: a phone with its panel, a tall phone, a wide screen */
const ASPECTS = [390 / 420, 390 / 844, 1200 / 800, 1];
/** the pictures the page really has: the world beside its panel at a width of 1200, and over its panel at a width of 390, and a wide one */
const PAGE_ASPECTS = [760 / 835, 390 / 350, 1.8];
const GROUND = 0.5;
const FAR_AWAY = 3000;

const corners = (name: CameraName): Vec3[] =>
  PRESETS[name].keep.flatMap((box) => box.x.flatMap((x) => box.y.flatMap((y) => box.z.map((z): Vec3 => [x, y, z]))));

/** where the flat ground meets the sky straight ahead, as a share of the picture's height from the top */
function horizon(pose: CameraPose, aspect: number): number {
  const ahead: Vec3 = [pose.target[0] - pose.position[0], 0, pose.target[2] - pose.position[2]];
  const length = Math.hypot(ahead[0], ahead[2]);
  const far: Vec3 = [pose.position[0] + (ahead[0] / length) * FAR_AWAY, GROUND, pose.position[2] + (ahead[2] / length) * FAR_AWAY];
  const spot = screenOf(pose, aspect, 1)(far);
  return spot ? spot.y : Number.NaN;
}

describe("The cameras", () => {
  it("keep the whole place of the lesson in the picture on every screen, with a little room round it (W4)", () => {
    for (const name of CAMERA_NAMES) {
      for (const aspect of ASPECTS) {
        const screen = screenOf(cameraFor(name, aspect), aspect, 1);
        for (const at of corners(name)) {
          const spot = screen(at);
          expect(spot, `${name} ${aspect}`).not.toBeNull();
          if (!spot) continue;
          expect(spot.x / aspect, `${name} ${aspect} ${at}`).toBeGreaterThanOrEqual(MARGIN_X - 1e-6);
          expect(spot.x / aspect, `${name} ${aspect} ${at}`).toBeLessThanOrEqual(1 - MARGIN_X + 1e-6);
          expect(spot.y, `${name} ${aspect} ${at}`).toBeGreaterThanOrEqual(MARGIN_Y - 1e-6);
          expect(spot.y, `${name} ${aspect} ${at}`).toBeLessThanOrEqual(1 - MARGIN_Y + 1e-6);
        }
      }
    }
  });

  it("bring the lesson camera as near as the two frames and the blocks beside them allow: their width fills the picture", () => {
    for (const aspect of ASPECTS) {
      const screen = screenOf(cameraFor("lesson", aspect), aspect, 1);
      const spots = corners("lesson").map((at) => screen(at));
      const across = spots.map((s) => (s ? s.x / aspect : 0));
      const down = spots.map((s) => (s ? s.y : 0));
      const wide = Math.max(...across) - Math.min(...across);
      const tall = Math.max(...down) - Math.min(...down);
      expect(Math.max(wide, tall), `${aspect}`).toBeGreaterThan(0.7);
      // on a phone's picture, where the width is what limits, the frames fill it
      if (aspect < 1.1) expect(wide, `${aspect}`).toBeGreaterThan(0.85);
    }
  });

  it("put the lesson's blocks, on the phone's picture, round the middle and not much lower, so the top of the picture is left to the sky and the hills", () => {
    const aspect = 390 / 350;
    const screen = screenOf(cameraFor("lesson", aspect), aspect, 1);
    const ys = [0.5, 1, 1.5].map((y) => screen([0, y, 1.5])?.y ?? 1);
    expect(Math.max(...ys), `${ys}`).toBeLessThan(0.62);
  });

  it("show the horizon in the upper part of the picture from every camera, so there is room for the sky and the far hills over it (W4)", () => {
    for (const name of CAMERA_NAMES) {
      for (const aspect of ASPECTS) {
        const y = horizon(cameraFor(name, aspect), aspect);
        expect(y, `${name} ${aspect}`).toBeGreaterThan(0.08);
        expect(y, `${name} ${aspect}`).toBeLessThan(0.4);
      }
    }
  });

  it("look down enough at the place that a child can count what is on it", () => {
    for (const name of CAMERA_NAMES) expect(PRESETS[name].pitch, name).toBeGreaterThanOrEqual(0.4);
    expect(FOV).toBeGreaterThan(0);
  });

  it("have a grey range with white peaks in the sky part of the picture, and clouds, from every camera on every screen (W4)", () => {
    const slabs = mountains(7);
    const puffs = clouds(7).flatMap((c) => c.boxes.map((b): Vec3 => [c.x + b.dx, c.y + b.dy, c.z + b.dz]));
    for (const name of CAMERA_NAMES) {
      for (const aspect of PAGE_ASPECTS) {
        const pose = cameraFor(name, aspect);
        const screen = screenOf(pose, aspect, 1);
        const line = horizon(pose, aspect);
        const peaks = slabs
          .filter((s) => s.tone === "snow")
          .map((s) => screen([s.x, s.y + s.h / 2, s.z]))
          .filter((spot) => spot !== null && spot.x >= 0 && spot.x <= aspect && spot.y >= 0 && spot.y < line);
        expect(peaks.length, `${name} ${aspect} peaks`).toBeGreaterThan(0);
        const seen = puffs.map((p) => screen(p)).filter((spot) => spot !== null && spot.x >= 0 && spot.x <= aspect && spot.y >= 0 && spot.y < line);
        expect(seen.length, `${name} ${aspect} clouds`).toBeGreaterThan(0);
      }
    }
  });

  it("have no green step in the range: rock below and snow on top", () => {
    const tones = new Set(mountains(7).map((s) => s.tone));
    expect(tones.has("hill")).toBe(false);
    expect(tones.has("rock") && tones.has("snow")).toBe(true);
  });

  it("say where each anchor lands on the screen, and whether it is in the picture", () => {
    const pose = cameraFor("village", 1.5);
    const screen = screenOf(pose, 600, 400);
    const spots = anchorSpots(pose, 600, 400, [
      { id: "middle", at: [0, 1.5, 0] },
      { id: "behind", at: [pose.position[0] * 3, 1, pose.position[2] * 3] },
      { id: "off", at: [400, 1, 0] },
    ]);
    const middle = screen([0, 1.5, 0]);
    expect(spots[0]).toEqual({ id: "middle", x: middle?.x, y: middle?.y, visible: true });
    expect(spots[1].visible).toBe(false);
    expect(spots[2].visible).toBe(false);
    // the same place twice is the same spot
    expect(anchorSpots(pose, 600, 400, [{ id: "middle", at: [0, 1.5, 0] }])[0]).toEqual(spots[0]);
  });
});
