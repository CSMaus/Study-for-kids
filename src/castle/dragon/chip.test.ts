import * as THREE from "three";
import { afterAll, describe, expect, it } from "vitest";
import type { Tick } from "@/world/guest";
import { BURN_CRUMBLE, BURN_FROM, BURN_LASTS, BURN_SCORCH, BURN_TO, createDragon } from "./dragon";
import { MEND_LOOK, dragonGuest, type ChipMoment } from "./guest";

/**
 * the chips of the dragon that watches by the field of a house (.local/sandbox/spec-table-dragon.md 2.3 "Разрушение", work A subtask 4): a short fire at the blocks (the flame and its
 * lamp only while it burns, the blocks scorched in it and crumbling after), a push of the paw (they crumble at it), and the mend (it draws its paw back and looks away a moment)
 */

const tick = (time: number, dt = 0.05, still = false): Tick => ({ time, dt, still, night: 0 });
const WATCHER = { turn: 1.1, tilt: 0.5 };
const made: { dispose(): void }[] = [];
afterAll(() => made.forEach((d) => d.dispose()));
const lying = (watcher: typeof WATCHER | null = WATCHER) => {
  const d = createDragon({ raw: true, leaves: false, ...(watcher ? { watcher } : {}) });
  d.place(new THREE.Vector3(0, 0, 0), 0, 1);
  d.set("lie");
  made.push(d);
  let t = 0;
  for (let n = 0; n < 40; n++) d.advance(tick((t += 0.05)));
  return { d, at: () => t, step: (dt = 0.05, still = false) => d.advance(tick((t += dt), dt, still)) };
};
const POINT = new THREE.Vector3(16, 0.4, 2);

describe("The short fire of the dragon that watches", () => {
  it(`scorches at ${BURN_SCORCH} s and crumbles at ${BURN_CRUMBLE} s, once each, and is lying again by ${BURN_LASTS} s`, () => {
    const { d, at, step } = lying();
    const from = at();
    const told: [string, number][] = [];
    expect(d.burn(POINT, () => told.push(["scorch", at() - from]), () => told.push(["crumble", at() - from]))).toBe(true);
    expect(d.state()).toBe("burn");
    let lieAt = -1;
    for (let n = 0; n < 60; n++) {
      step();
      if (lieAt < 0 && d.state() === "lie") lieAt = at() - from;
    }
    expect(told.map((x) => x[0])).toEqual(["scorch", "crumble"]);
    expect(told[0][1]).toBeCloseTo(BURN_SCORCH, 1);
    expect(told[1][1]).toBeCloseTo(BURN_CRUMBLE, 1);
    expect(lieAt).toBeGreaterThan(0);
    expect(lieAt).toBeLessThanOrEqual(BURN_LASTS + 0.06);
  });

  it(`breathes fire only from ${BURN_FROM} s to ${BURN_TO} s (no more than 1.5 s), and its lamp is lit only while the flame is there`, () => {
    const { d, at, step } = lying();
    expect(d.flame.light.visible).toBe(false);
    const from = at();
    d.burn(POINT);
    const firing: number[] = [];
    let litAfter = -1;
    for (let n = 0; n < 100; n++) {
      step();
      const s = d.inspect();
      if (s.firing) firing.push(at() - from);
      if (d.flame.light.visible) litAfter = at() - from;
    }
    expect(firing.length).toBeGreaterThan(0);
    expect(Math.min(...firing)).toBeGreaterThanOrEqual(BURN_FROM - 0.06);
    expect(Math.max(...firing)).toBeLessThanOrEqual(BURN_TO + 0.06);
    expect(Math.max(...firing) - Math.min(...firing)).toBeLessThanOrEqual(1.5);
    // the lamp goes out with the last of the flame, a second or so after
    expect(litAfter).toBeGreaterThan(BURN_FROM);
    expect(litAfter).toBeLessThan(BURN_TO + 1.5);
    expect(d.flame.light.visible).toBe(false);
  });

  it("keeps its paws on the ground while it burns", () => {
    const { d, step } = lying();
    d.burn(POINT);
    let up = -Infinity;
    for (let n = 0; n < 40; n++) {
      step();
      up = Math.max(up, d.inspect().pawUp);
    }
    expect(up).toBeLessThan(0.15);
  });

  it("with less motion: no fire, the blocks told scorched and crumbled at once, lying", () => {
    const { d, step } = lying();
    step(0.05, true);
    const told: string[] = [];
    expect(d.burn(POINT, () => told.push("scorch"), () => told.push("crumble"))).toBe(true);
    expect(told).toEqual(["scorch", "crumble"]);
    expect(d.state()).toBe("lie");
    step(0.05, true);
    expect(d.inspect().firing).toBe(false);
  });

  it("is not done by the tower's dragon, nor by one that is not lying", () => {
    expect(lying(null).d.burn(POINT)).toBe(false);
    const w = lying();
    w.d.set("stand");
    expect(w.d.burn(POINT)).toBe(false);
  });
});

describe("The chips and the mend of the guest of a house's field", () => {
  const perch = { at: [0, 0, 0] as const, yaw: 0 };
  const watcherGuest = () => {
    const g = dragonGuest({ perch, scale: 1, watcher: WATCHER, seed: 7 });
    made.push(g);
    g.lie();
    let t = 0;
    const run = (seconds: number) => {
      for (let n = 0; n < seconds / 0.05; n++) g.advance(tick((t += 0.05)));
    };
    run(1);
    return { g, run, at: () => t };
  };

  it("by fire: the breath with the flame, then scorched, then crumbled, within 2 s, each once; its lamp is offered to be made ahead", () => {
    const { g, run, at } = watcherGuest();
    expect(g.lamps).toEqual([g.dragon.flame.light]);
    const from = at();
    const told: [ChipMoment, number][] = [];
    expect(g.chip("fire", [16, 0.4, 2], (m) => told.push([m, at() - from]))).toBe(true);
    // one chip at a time
    expect(g.chip("paw", [16, 0.4, 2], () => {})).toBe(false);
    run(2.5);
    expect(told.map((x) => x[0])).toEqual(["breath", "scorch", "crumble"]);
    expect(told[0][1]).toBeCloseTo(BURN_FROM, 1);
    expect(told[2][1]).toBeLessThanOrEqual(2);
  });

  it("by the paw: crumbled at the push, within 2 s, once", () => {
    const { g, run, at } = watcherGuest();
    const from = at();
    const told: [ChipMoment, number][] = [];
    expect(g.chip("paw", [16, 0.4, 2], (m) => told.push([m, at() - from]))).toBe(true);
    run(2.5);
    expect(told.map((x) => x[0])).toEqual(["crumble"]);
    expect(told[0][1]).toBeLessThanOrEqual(2);
  });

  it("an answer cuts a chip short: what is left of it is told at once, in its order", () => {
    const { g, run } = watcherGuest();
    const told: ChipMoment[] = [];
    g.chip("fire", [16, 0.4, 2], (m) => told.push(m));
    run(0.1);
    g.calm();
    expect(told).toEqual(["breath", "scorch", "crumble"]);
    run(2.5);
    expect(told).toEqual(["breath", "scorch", "crumble"]);
    expect(g.dragon.state()).toBe("lie");
  });

  it(`at a mend it turns its head away for ${MEND_LOOK} s and then watches the building again`, () => {
    const { g, run } = watcherGuest();
    g.watchAt([16, 0.4, 2]);
    run(1);
    const toward = g.dragon.rig.headYaw.rotation.y;
    g.mend();
    run(MEND_LOOK * 0.7);
    const away = g.dragon.rig.headYaw.rotation.y;
    expect(Math.abs(away - toward)).toBeGreaterThan(0.1);
    run(MEND_LOOK + 1.5);
    // (the head of a lying dragon is never quite still: it is back much nearer the building than away)
    expect(Math.abs(g.dragon.rig.headYaw.rotation.y - toward)).toBeLessThan(Math.abs(away - toward) / 3);
  });

  it("the tower's guest offers no lamp to make ahead (its lamp is always in the world)", () => {
    const g = dragonGuest({ perch, scale: 1, seed: 7 });
    made.push(g);
    expect(g.lamps).toEqual([]);
  });
});
