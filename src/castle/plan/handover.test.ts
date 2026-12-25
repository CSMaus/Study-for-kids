import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { Guest, Tick } from "@/world/guest";
import { atFirstMoment, swayAt, titlePose, type TitleFrame } from "./title";

/**
 * the moment the kept picture of the title gives way to the live one (TitleView.tsx, CastleBackdrop.tsx): both show the first moment of the picture, and the live one moves on from it
 * with no jump
 */

const frame: TitleFrame = { width: 1280, height: 800, clear: 150 };

function recorder(): { guest: Guest; told: Tick[] } {
  const told: Tick[] = [];
  return { told, guest: { id: "g", object: new THREE.Group(), footprints: [], advance: (tick) => (told.push(tick), true), dispose: () => {} } };
}

describe("The handover of the title picture", () => {
  it("tells a guest only its first moment while the picture stands at it: no time passed, in its moving pose", () => {
    const { guest, told } = recorder();
    const kept = atFirstMoment(guest, () => true);
    kept.advance({ time: 3.5, dt: 0.016, still: true, night: 1 });
    expect(told[0]).toEqual({ time: 0, dt: 0, still: false, night: 1 });
  });

  it("tells a guest the world's own time once the picture is let go, so it moves on from the first moment", () => {
    const { guest, told } = recorder();
    let standing = true;
    const kept = atFirstMoment(guest, () => standing);
    kept.advance({ time: 0, dt: 0.016, still: true, night: 0 });
    standing = false;
    const first: Tick = { time: 0.016, dt: 0.016, still: false, night: 0 };
    kept.advance(first);
    expect(told.map((t) => t.time)).toEqual([0, 0.016]);
    expect(told[1]).toBe(first);
  });

  it("keeps the guest's own object and ground", () => {
    const { guest } = recorder();
    const kept = atFirstMoment(guest, () => true);
    expect(kept.object).toBe(guest.object);
    expect(kept.footprints).toBe(guest.footprints);
  });

  it("puts the camera of the first moving frame where the kept picture's camera stood, and moves it on only a little in a frame", () => {
    const still = titlePose(frame, 0);
    const start = titlePose(frame, swayAt(0));
    expect(start.position).toEqual(still.position);
    expect(start.target).toEqual(still.target);
    const next = titlePose(frame, swayAt(1 / 60));
    const moved = Math.hypot(...next.position.map((v, i) => v - still.position[i]));
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThan(0.1);
  });
});
