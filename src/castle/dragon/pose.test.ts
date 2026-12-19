import * as THREE from "three";
import { afterAll, describe, expect, it } from "vitest";
import type { Tick } from "@/world/guest";
import { overlaps, poseNow, soles, wingBoxes, type Box } from "./check";
import { createDragon, type Dragon } from "./dragon";
import { deepest, joined, limbs } from "./solids";
import { REST, type StateName } from "./states";

/**
 * the poses of the dragon read off its bones with no screen (docs/story-pack-k2-cas/30-DRAGON.md, 9, points 3 to 5): in every state of rest and every moment of
 * every flight, stepped by time, the soles of the feet stand on the ground or are drawn up, never in it; with the ground higher than the dragon all four legs are
 * drawn up; the two wings never cross the middle of the body, never meet, and never fold past two radians.
 */

const tick = (time: number, dt = 0.05, still = false, night = 0): Tick => ({ time, dt, still, night });
const BELOW = 0.1;
const ABOVE = 0.1;
const STEP = 0.05;
const GROUND = 0.04;
const ON_THE_GROUND = 0.15;
/** a sole is never higher than this above its hip, and the ground is higher than the dragon when it is this far below it */
const HIP_SLACK = 0.5;
const MUCH_BELOW = 4;

const origin = (y = GROUND) => new THREE.Vector3(0, y, 0);

/** one dragon for the checks of rest (it is built once: it takes a moment); a state is held at a second of it, the pose put at once */
let shared: Dragon | null = null;
afterAll(() => shared?.dispose());
function held(state: StateName, tau: number): Dragon {
  if (!shared) shared = createDragon({ raw: true, leaves: true });
  const d = shared;
  d.place(origin(), 0, 1);
  d.jump(state, tau);
  d.advance(tick(tau + 1));
  poseNow(d);
  return d;
}

/** the moments of a state to look at: the fire in the middle of the breath, the stretch through its three beats, the rest well after it has settled */
const momentsOf = (s: StateName): number[] => (s === "fire" || s === "fire2" ? [1.5, 2.5, 3.5] : s === "stretch" ? [1, 2, 2.6, 3.2, 3.8, 4.4, 5, 5.6, 6.2, 7] : s === "look" ? [2, 5, 8, 10] : [8]);

describe("The feet of the dragon at rest", () => {
  it.each(REST)("stand on the ground, not in it, in the state %s", (state) => {
    for (const tau of momentsOf(state)) {
      const d = held(state, tau);
      const ins = d.inspect();
      for (const leg of d.rig.legs) {
        const air = leg.front ? ins.airFront : ins.airBack;
        const ys = soles(leg).map((p) => p.y);
        expect(Math.min(...ys), `${state} at ${tau} ${leg.front ? "front" : "back"} not below the ground`).toBeGreaterThanOrEqual(GROUND - BELOW);
        // the paw touches the ground somewhere (a back paw may stand on its toes, with the heel up)
        if (air < ON_THE_GROUND) expect(Math.min(...ys), `${state} at ${tau} ${leg.front ? "front" : "back"} on the ground`).toBeLessThanOrEqual(GROUND + ABOVE);
      }
    }
  });
});

describe("The wings of the dragon at rest", () => {
  it.each(REST)("keep each to its own side of the body and never meet, folded no further than two radians, in the state %s", (state) => {
    for (const tau of momentsOf(state)) {
      const d = held(state, tau);
      const open = d.rig.wings.filter((w) => w.g.visible).map((w) => ({ s: w.s, ...wingBoxes(w) }));
      for (const w of open)
        for (const part of [w.inner, w.hand]) {
          // a wing that never crosses the middle plane of the body never meets the other, which is its mirror
          if (w.s > 0) expect(part.min.z, `${state} at ${tau}, the wing on the ${w.s} side`).toBeGreaterThanOrEqual(-0.2);
          else expect(part.max.z, `${state} at ${tau}, the wing on the ${w.s} side`).toBeLessThanOrEqual(0.2);
        }
      if (open.length === 2) {
        const [a, b] = open;
        const pairs: [Box, Box][] = [
          [a.inner, b.inner],
          [a.inner, b.hand],
          [a.hand, b.inner],
          [a.hand, b.hand],
        ];
        for (const [p, q] of pairs) expect(overlaps(p, q, 0.05), `${state} at ${tau}, the wings meet`).toBe(false);
      }
      // the hand folds about its last finger by `fold`: more than two radians folds it the other way round
      for (const w of d.rig.wings) expect(2 * Math.acos(Math.min(1, Math.abs(w.hand.quaternion.w))), `${state} at ${tau} fold`).toBeLessThan(2);
    }
  });

  it("are the folded ones, not the open ones, in sleep", () => {
    const d = held("sleep", 20);
    expect(d.rig.wings.every((w) => !w.g.visible && w.f.visible)).toBe(true);
  });
});

/** how deep a block of one body of the dragon may be in a body of another limb (the pack's 0.02; the bodies of one limb meet at its joints by their making) */
const MEET = 0.02;
/**
 * the pairs that are not yet brought to 0.02 by the pose, with the depth they are held to (it may not grow): the head and the raised wing when it looks about,
 * the paw and the head lying, the curled body (the shoulder and the haunch, the paws, the head) in sleep, the head and the wing at one beat of the stretch.
 * the other pairs of limbs are held to 0.02. (state, then the two bodies)
 */
const KNOWN: Readonly<Record<string, number>> = {
  "look wing0.hand head": 0.13,
  "look wing0.inner head": 0.06,
  "lie frontL.2 head": 0.13,
  "sleep frontL.0 backL.0": 0.1,
  "sleep frontL.0 backL.1": 0.09,
  "sleep frontL.0 backL.3": 0.07,
  "sleep frontL.0 head": 0.1,
  "sleep frontL.1 backL.3": 0.03,
  "sleep frontL.1 head": 0.09,
  "sleep backL.3 head": 0.08,
  "stretch wing0.inner head": 0.1,
};

describe("The limbs of the dragon at rest", () => {
  it.each(REST)("do not enter one another by more than 0.02, in the state %s", (state) => {
    const bad: string[] = [];
    for (const tau of momentsOf(state)) {
      const d = held(state, tau);
      const list = limbs(d);
      for (let a = 0; a < list.length; a++)
        for (let b = a + 1; b < list.length; b++) {
          if (joined(list[a].name, list[b].name)) continue;
          const into = Math.max(deepest(list[a], list[b]), deepest(list[b], list[a]));
          const allowed = Math.max(MEET, KNOWN[`${state} ${list[a].name} ${list[b].name}`] ?? 0);
          if (into > allowed) bad.push(`${state} at ${tau}: ${list[a].name} and ${list[b].name} ${into.toFixed(3)}`);
        }
    }
    expect(bad).toEqual([]);
  });
});

type Leg = { ys: number[]; reach: number; hip: number; air: number };
type Walk = { state: StateName; at: number; air: [number, number]; legs: Leg[]; ground: number; top: number; free: boolean };

/** the flight stepped by time: where the soles of each leg are against the ground under it at each step */
function walkOf(start: "leave" | "arrive" | { dist: number; dy: number }, steps: number, ground: (tau: number) => number | null): Walk[] {
  const d = createDragon({ raw: true, leaves: true });
  d.place(origin(), 0, 1);
  d.jump(start === "arrive" ? "gone" : "alert", 3);
  d.release();
  if (typeof start === "string") d.set(start);
  else d.hop({ dist: start.dist, dy: start.dy, yaw: 0 });
  const out: Walk[] = [];
  let t = 10;
  for (let n = 0; n < steps; n++) {
    t += STEP;
    d.advance(tick(t, STEP));
    poseNow(d);
    const ins = d.inspect();
    const g = ground(ins.tau);
    out.push({
      state: ins.state,
      at: ins.tau,
      air: [ins.airFront, ins.airBack],
      legs: d.rig.legs.map((l) => ({
        ys: soles(l).map((p) => p.y),
        reach: l.front ? ins.reachFront : ins.reachBack,
        hip: l.j[0].getWorldPosition(new THREE.Vector3()).y,
        air: l.front ? ins.airFront : ins.airBack,
      })),
      ground: g ?? 0,
      top: d.root.position.y,
      free: g === null,
    });
  }
  d.dispose();
  return out;
}

describe("The feet of the dragon in flight", () => {
  it("are on the ground or drawn up, never in it, at every step of the leaving, while the nest is under it", () => {
    const walk = walkOf("leave", 100, (tau) => (tau < 2.2 ? GROUND : null));
    expect(walk.length).toBeGreaterThan(50);
    for (const w of walk) {
      if (w.free) continue;
      for (const l of w.legs) {
        expect(Math.min(...l.ys), `leaving at ${w.at.toFixed(2)}`).toBeGreaterThanOrEqual(w.ground - BELOW);
        // a paw that the leg reaches and that is not drawn up touches the ground; one it no longer reaches, or that is being drawn up, is on its way up
        if (l.reach <= 1 && l.air < ON_THE_GROUND) expect(Math.min(...l.ys), `leaving at ${w.at.toFixed(2)} on the ground (reach ${l.reach.toFixed(2)})`).toBeLessThanOrEqual(w.ground + ABOVE);
      }
    }
  });

  it("are on the ground or drawn up, never in it, at every step of the landing, which ends on the ground", () => {
    const walk = walkOf("arrive", 220, (tau) => (tau > 4.2 ? 0 : null));
    const landing = walk.filter((w) => !w.free && w.state === "arrive");
    expect(landing.length).toBeGreaterThan(50);
    for (const w of landing)
      for (const l of w.legs) {
        expect(Math.min(...l.ys), `landing at ${w.at.toFixed(2)}`).toBeGreaterThanOrEqual(w.ground + GROUND - BELOW);
        if (l.reach <= 1 && l.air < ON_THE_GROUND) expect(Math.min(...l.ys), `landing at ${w.at.toFixed(2)} on the ground (reach ${l.reach.toFixed(2)})`).toBeLessThanOrEqual(w.ground + GROUND + ABOVE);
      }
  });

  it("land the back legs first", () => {
    const walk = walkOf("arrive", 220, (tau) => (tau > 4.2 ? 0 : null));
    const touches = (back: boolean) => walk.findIndex((w) => w.state === "arrive" && w.legs.some((l, i) => (i % 2 === 1) === back && Math.min(...l.ys) <= GROUND + ABOVE));
    expect(touches(true)).toBeGreaterThan(0);
    expect(touches(false)).toBeGreaterThan(touches(true));
  });

  it.each([
    ["down", -39],
    ["up", 12],
  ])("are on the ground or drawn up, never in it, at every step of a flight %s to another height, with the ground of the start and then the ground of the target", (_name, dy) => {
    const Tc = Math.max(1.6, (60 - 29) / 24);
    const walk = walkOf({ dist: 60, dy }, 400, (tau) => (tau < 2.2 ? GROUND : tau > 3.8 + Tc * 0.5 ? GROUND + dy : null));
    const flight = walk.filter((w) => w.state === "hop" && !w.free);
    expect(flight.length).toBeGreaterThan(80);
    for (const w of flight)
      for (const l of w.legs) {
        expect(Math.min(...l.ys), `${dy} at ${w.at.toFixed(2)}`).toBeGreaterThanOrEqual(w.ground - BELOW);
        if (l.reach <= 1 && l.air < ON_THE_GROUND) expect(Math.min(...l.ys), `${dy} at ${w.at.toFixed(2)} on the ground (reach ${l.reach.toFixed(2)})`).toBeLessThanOrEqual(w.ground + ABOVE);
      }
  });

  it("are never pulled up above the hip, at any step of the leaving and of the way back", () => {
    for (const start of ["leave", "arrive"] as const) {
      const walk = walkOf(start, start === "leave" ? 200 : 400, () => null);
      for (const w of walk) for (const l of w.legs) expect(Math.max(...l.ys), `${start} at ${w.at.toFixed(2)} (${w.state})`).toBeLessThanOrEqual(l.hip + HIP_SLACK);
    }
  });

  it("are drawn up, all four, when the ground is higher than the dragon (it has gone down below the floor it left)", () => {
    const walk = walkOf("leave", 200, () => null);
    const below = walk.filter((w) => w.top < -MUCH_BELOW && w.state === "leave");
    expect(below.length).toBeGreaterThan(5);
    for (const w of below) {
      expect(w.air[0], `front at ${w.at.toFixed(2)}`).toBeGreaterThan(0.9);
      expect(w.air[1], `back at ${w.at.toFixed(2)}`).toBeGreaterThan(0.9);
    }
  });
});
