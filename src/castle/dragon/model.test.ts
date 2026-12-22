import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createDragon } from "./dragon";
import { buildRig, rigsMade, warmRig } from "./model";
import { makeStatuette } from "./statuette";

/**
 * the dragon's model is made from its blocks once for the page: the nest's dragon, the statuette of the vestibule and every dragon after them are copies of it (the same geometry, materials of
 * their own), and the first may be made a part at a time, so that a room made ahead never makes it in one long step.
 */

const STEP_MOST_MS = 40;
/** the longest part as a share of the whole model (made at once, it was all of it) */
const STEP_MOST_SHARE = 0.1;
/** the whole model, in ms, under which the checks are counted quiet enough for the time itself to be checked */
const WHOLE_QUIET_MS = 1000;
const WHOLE_LEAST_PARTS = 12;

const geometriesOf = (root: THREE.Object3D): Set<THREE.BufferGeometry> => {
  const out = new Set<THREE.BufferGeometry>();
  root.traverse((o) => void ((o as THREE.Mesh).isMesh && out.add((o as THREE.Mesh).geometry)));
  return out;
};

describe("The dragon's model", () => {
  it("is made a part at a time ahead of the first dragon, no part long, and then never again: the dragons and the statuette are copies of it", () => {
    expect(rigsMade()).toBe(0);
    const warm = warmRig(true);
    let parts = 0;
    let longest = 0;
    let whole = 0;
    for (;;) {
      const began = performance.now();
      const step = warm.next();
      const took = performance.now() - began;
      longest = Math.max(longest, took);
      whole += took;
      if (step.done) break;
      parts++;
    }
    expect(parts).toBeGreaterThanOrEqual(WHOLE_LEAST_PARTS);
    // the share holds when the machine is slow or busy with other checks; the time, when it is not
    expect(longest / whole, "the longest part, as a share of the whole").toBeLessThan(STEP_MOST_SHARE);
    if (whole < WHOLE_QUIET_MS) expect(longest, "the longest part, in ms").toBeLessThan(STEP_MOST_MS);
    expect(rigsMade()).toBe(1);
    const a = createDragon({ raw: true, leaves: true, seed: 11 });
    const b = createDragon({ raw: true, seed: 11 });
    const statuette = makeStatuette([0, 0, 0], 1, 0);
    expect(rigsMade()).toBe(1);
    // the same geometry, the materials each its own: the glows of one breathe without the other's
    const ga = geometriesOf(a.rig.root);
    const gb = [...geometriesOf(b.rig.root)].filter((g) => g.userData.shared === true);
    expect(gb.length).toBeGreaterThan(10);
    expect(gb.every((g) => ga.has(g))).toBe(true);
    expect(a.rig.look.body).not.toBe(b.rig.look.body);
    a.rig.look.glows[0].emissiveIntensity = 3;
    expect(b.rig.look.glows[0].emissiveIntensity).not.toBe(3);
    // a dragon that goes leaves the model whole for the others
    a.dispose();
    statuette.release?.();
    const c = buildRig(true);
    expect([...geometriesOf(c.root)].every((g) => g.getAttribute("position").count > 0 && g.userData.shared === true)).toBe(true);
    expect(rigsMade()).toBe(1);
    b.dispose();
    c.dispose();
  });

  it("copies every part the dragon moves: the links, the legs, the wings, the head, the jaw, the lids, the smoke and the glows are the copy's own", () => {
    const one = buildRig(true);
    const two = buildRig(true);
    const under = new Set<THREE.Object3D>();
    two.root.traverse((o) => void under.add(o));
    for (const o of [two.body, two.tailTip, two.headComp, two.headYaw, two.head, two.jaw, ...two.links, ...two.lids, ...two.smoke, ...two.halos, ...two.legs.flatMap((l) => l.j), ...two.wings.flatMap((w) => [w.g, w.hand, w.f])]) expect(under.has(o)).toBe(true);
    one.head.rotation.z = 1;
    expect(two.head.rotation.z).not.toBe(1);
    expect(two.legs.map((l) => l.len)).toEqual(one.legs.map((l) => l.len));
    one.dispose();
    two.dispose();
  });
});
