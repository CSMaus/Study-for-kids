import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { Tick } from "@/world/guest";
import { createDragon, PUFF } from "./dragon";

/**
 * the dragon that lies and watches (the field of a house's page, .local/sandbox/spec-table-dragon.md 2.1): the stillness leaves it lying where the tower's sits on guard, its head
 * follows the point it watches wider than the tower's and tilts to it, and a breath of smoke comes once and goes. the tower's dragon is not changed (dragon.test.ts, pose.test.ts)
 */

const tick = (time: number, dt = 0.05, still = false): Tick => ({ time, dt, still, night: 0 });
const WATCHER = { turn: 1.1, tilt: 0.5 };
const lying = (watcher?: typeof WATCHER) => {
  const d = createDragon({ raw: true, leaves: false, ...(watcher ? { watcher } : {}) });
  d.place(new THREE.Vector3(0, 0, 0), 0, 1);
  d.set("lie");
  return d;
};
const settleFor = (d: ReturnType<typeof createDragon>, from: number, seconds: number): number => {
  let t = from;
  for (let n = 0; n < seconds / 0.05; n++) {
    t += 0.05;
    d.advance(tick(t));
  }
  return t;
};

describe("The dragon that watches", () => {
  it("lies on through less motion or a standing clock, where the tower's dragon sits on guard", () => {
    const w = lying(WATCHER);
    const tower = lying();
    settleFor(w, 0, 2);
    settleFor(tower, 0, 2);
    w.advance(tick(2.05, 0.05, true));
    tower.advance(tick(2.05, 0.05, true));
    expect(w.state()).toBe("lie");
    expect(tower.state()).toBe("alert");
    // the next frames of the stillness are not drawn: it lies still
    expect(w.advance(tick(2.1, 0.05, true))).toBe(false);
    w.dispose();
    tower.dispose();
  });

  it("turns its lying head further than the tower's (0.3) toward a point at its side, and tilts it down to a point below its head", () => {
    const w = lying(WATCHER);
    const tower = lying();
    // a point ahead and well to the right of the body (the front is +x, the right is +z for a turn of 0), on the ground
    const side = new THREE.Vector3(6, 0, 8);
    w.watch(side);
    tower.watch(side);
    settleFor(w, 0, 8);
    settleFor(tower, 0, 8);
    const turnW = Math.abs(w.rig.headYaw.rotation.y);
    const turnT = Math.abs(tower.rig.headYaw.rotation.y);
    expect(turnT).toBeLessThanOrEqual(0.3 + 1e-6);
    expect(turnW).toBeGreaterThan(0.6);
    expect(turnW).toBeLessThanOrEqual(WATCHER.turn + 1e-6);
    // the point is lower than the head: the head tilts down, as far as the tilt allows; the tower's lies with its head level
    expect(w.rig.head.rotation.z).toBeLessThan(-0.05);
    expect(w.rig.head.rotation.z).toBeGreaterThanOrEqual(-WATCHER.tilt - 1e-6);
    expect(Math.abs(tower.rig.head.rotation.z)).toBeLessThan(1e-3);
    w.dispose();
    tower.dispose();
  });

  it("breathes one smoke: thicker for a while, then as thin as before", () => {
    const d = lying(WATCHER);
    let t = settleFor(d, 0, 1);
    const thickest = () => Math.max(...d.rig.smoke.map((s) => (s.material as THREE.MeshBasicMaterial).opacity));
    const before = thickest();
    d.puff();
    let most = 0;
    for (let n = 0; n < PUFF / 0.05; n++) {
      t += 0.05;
      d.advance(tick(t));
      most = Math.max(most, thickest());
    }
    expect(most).toBeGreaterThan(before * 2);
    settleFor(d, t, 1);
    expect(thickest()).toBeLessThanOrEqual(0.16 + 1e-6);
    d.dispose();
  });
});
