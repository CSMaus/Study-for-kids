import * as THREE from "three";
import { afterAll, describe, expect, it } from "vitest";
import type { Tick } from "@/world/guest";
import { dragonCapsules, inBody, pushOut } from "./bodies";
import { createDragon, type Dragon } from "./dragon";
import { REST, type StateName } from "./states";

/** the bodies of the dragon for a walker (docs/story-pack-k2-cas/30-DRAGON.md, 8): they follow the pose, and one who is in them is moved to the nearest free place */

const tick = (time: number, dt = 0.05): Tick => ({ time, dt, still: false, night: 0 });
const WALKER = 0.35;

let shared: Dragon | null = null;
afterAll(() => shared?.dispose());
function held(state: StateName): Dragon {
  if (!shared) shared = createDragon({ raw: true, leaves: true });
  shared.place(new THREE.Vector3(0, 0.04, 0), 0, 1);
  shared.jump(state, state === "stretch" ? 4 : 8);
  shared.advance(tick(20));
  return shared;
}

describe("The bodies of the dragon", () => {
  it.each(REST)("are a capsule along the back, one for the head and one for each bone of each leg, in the state %s", (state) => {
    const caps = dragonCapsules(held(state));
    expect(caps.length).toBeGreaterThan(20);
    expect(caps.filter((c) => c.part === "back").length).toBeGreaterThan(5);
    expect(caps.filter((c) => c.part === "head")).toHaveLength(1);
    expect(caps.filter((c) => c.part === "front-leg").length).toBe(4);
    expect(caps.filter((c) => c.part === "back-leg").length).toBe(6);
    for (const c of caps) expect(c.radius).toBeGreaterThan(0);
  });

  it.each(REST)("take the walker out of them to the nearest free place, wherever he stood, in the state %s", (state) => {
    const caps = dragonCapsules(held(state));
    // a walker is put at each place of a grid across the nest; those in a body are moved, and nobody ends in one
    let moved = 0;
    for (let x = -18; x <= 14; x += 1.5)
      for (let z = -12; z <= 12; z += 1.5) {
        const was = inBody(caps, x, z, WALKER);
        const p = pushOut(caps, x, z, WALKER);
        expect(inBody(caps, p.x, p.z, WALKER), `${state} ${x},${z}`).toBe(false);
        if (was) {
          moved++;
          // to the nearest free place: not across the whole body
          expect(Math.hypot(p.x - x, p.z - z), `${state} ${x},${z}`).toBeLessThan(10);
        } else expect([p.x, p.z]).toEqual([x, z]);
      }
    expect(moved, state).toBeGreaterThan(0);
  });

  it("move with the pose: a lying dragon is on the ground where the belly of a standing one is over the head of a walker", () => {
    const stand = dragonCapsules(held("stand"));
    const lie = dragonCapsules(held("lie"));
    expect(inBody(lie, -3, 0, WALKER)).toBe(true);
    // the standing one is on its legs, and the way under the belly is free
    expect(inBody(stand, -3, 0, WALKER)).toBe(false);
    const leg = stand.find((c) => c.part === "front-leg" && c.b[1] < 1.5)!;
    expect(inBody(stand, leg.b[0], leg.b[2], WALKER)).toBe(true);
  });
});
