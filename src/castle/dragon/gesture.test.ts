import * as THREE from "three";
import { afterAll, describe, expect, it } from "vitest";
import { makeRng } from "@/world/rng";
import type { Tick } from "@/world/guest";
import { createDragon, GESTURE_LASTS, TOUCH_AT, type Strength } from "./dragon";
import { BACK_AFTER, BACK_SPREAD, GLANCE_LOOK, THINK_AFTER, dragonGuest, type DragonTouch } from "./guest";
import { TALON_HIDDEN } from "./model";
import { chooseGesture, FIRST_STEP, GESTURES, type Gesture } from "./states";

/**
 * the gestures of the dragon that watches by the field of a house (.local/sandbox/spec-table-dragon.md 2.3, work A subtasks 2 and 3): a poke of the nose, a nibble, a smoke, a block
 * nudged out, a poke of the one claw and a push of the paw, each lazy (a long think: lids half shut, once) or strong (after a wrong answer: the head raised, quicker). each touches
 * once, within 1.5 s, and ends lying; an answer cuts it short smoothly; with less motion it is one frame. only the claw and the paw lift a paw off the ground
 */

const tick = (time: number, dt = 0.05, still = false): Tick => ({ time, dt, still, night: 0 });
const WATCHER = { turn: 1.1, tilt: 0.5 };
const STRENGTHS: readonly Strength[] = ["lazy", "strong"];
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
// a point ahead of the lying body and a little to its right, low on the ground (the front is +x, the right +z for a turn of 0): in reach of the creeping body, the neck and the paw
const POINT = new THREE.Vector3(16, 0.4, 2);

describe("The gestures of the dragon that watches", () => {
  for (const name of GESTURES) {
    for (const strength of STRENGTHS) {
      it(`${name}, ${strength}: touches once, within 1.5 s, and is lying again`, () => {
        const { d, at, step } = lying();
        const from = at();
        let touches = 0;
        let touchedAt = -1;
        expect(d.gesture(name, strength, POINT, () => ((touches += 1), (touchedAt = at())))).toBe(true);
        expect(d.state()).toBe(name);
        let endedAt = -1;
        for (let n = 0; n < 60; n++) {
          step();
          if (endedAt < 0 && d.state() === "lie") endedAt = at();
        }
        expect(touches).toBe(1);
        expect(touchedAt - from).toBeCloseTo(GESTURE_LASTS[strength] * TOUCH_AT[strength], 1);
        expect(endedAt - from).toBeLessThanOrEqual(1.5 + 0.06);
        expect(d.state()).toBe("lie");
      });
    }
  }

  it("lazy shuts the lids by half; strong keeps the eyes open and raises the head higher, sooner", () => {
    const most = (strength: Strength) => {
      const { d, step } = lying();
      d.gesture("poke", strength, POINT);
      let lids = 0;
      let raise = -Infinity;
      for (let n = 0; n < 10; n++) {
        step();
        lids = Math.max(lids, d.inspect().lids);
        raise = Math.max(raise, d.inspect().headPitch);
      }
      return { lids, raise };
    };
    const lazy = most("lazy");
    const strong = most("strong");
    expect(lazy.lids).toBeCloseTo(0.5, 5);
    expect(strong.lids).toBe(0);
    expect(strong.raise).toBeGreaterThan(lazy.raise + 0.15);
  });

  it("is cut short by an answer: lying at once, the parts easing back with no jump", () => {
    const { d, step } = lying();
    d.gesture("claw", "strong", POINT);
    for (let n = 0; n < 10; n++) step();
    const before = d.inspect();
    expect(before.talon).toBeGreaterThan(0.5);
    d.calm();
    expect(d.state()).toBe("lie");
    step();
    const after = d.inspect();
    // one frame of 50 ms takes off well under half of what was out
    expect(before.talon - after.talon).toBeLessThan(before.talon * 0.6);
    expect(Math.abs(before.lean - after.lean)).toBeLessThan(Math.max(0.5, before.lean * 0.6));
    for (let n = 0; n < 40; n++) step();
    expect(d.inspect().talon).toBeLessThan(0.01);
    expect(d.rig.talon.scale.x).toBeCloseTo(TALON_HIDDEN, 3);
    expect(d.inspect().lean).toBeLessThan(0.01);
  });

  it("lifts the right front paw off the ground only to claw and to push; in the other gestures and lying it stays on the ground", () => {
    const highest = (name: Gesture | null) => {
      const { d, step } = lying();
      if (name) d.gesture(name, "strong", POINT);
      let up = -Infinity;
      for (let n = 0; n < 30; n++) {
        step();
        up = Math.max(up, d.inspect().pawUp);
      }
      return up;
    };
    for (const name of ["claw", "paw"] as const) expect(highest(name)).toBeGreaterThan(0.8);
    for (const name of ["poke", "bite", "smoke", "nudge", null] as const) expect(highest(name)).toBeLessThan(0.15);
  });

  it("keeps the one claw hidden but in the poke of the claw", () => {
    const { d, step } = lying();
    expect(d.rig.talon.scale.x).toBeCloseTo(TALON_HIDDEN, 6);
    for (const name of ["poke", "bite", "smoke", "nudge", "paw"] as const) {
      d.gesture(name, "lazy", POINT);
      for (let n = 0; n < 40; n++) {
        step();
        expect(d.rig.talon.scale.x).toBeCloseTo(TALON_HIDDEN, 6);
      }
    }
    d.gesture("claw", "lazy", POINT);
    let out = 0;
    for (let n = 0; n < 40; n++) {
      step();
      out = Math.max(out, d.rig.talon.scale.x);
    }
    expect(out).toBeGreaterThan(0.9);
    expect(d.rig.talon.scale.x).toBeCloseTo(TALON_HIDDEN, 3);
  });

  it("with less motion: no gesture, the touch at once and the head turned to the point in the one frame drawn", () => {
    const { d, step } = lying();
    step(0.05, true);
    let touches = 0;
    expect(d.gesture("bite", "strong", POINT, () => (touches += 1))).toBe(true);
    expect(touches).toBe(1);
    expect(d.state()).toBe("lie");
    expect(step(0.05, true)).toBe(true);
    const turned = d.rig.headYaw.rotation.y;
    // the point is to the right (+z): the head turns to it, which is a turn below 0 about y
    expect(turned).toBeLessThan(-0.05);
    expect(step(0.05, true)).toBe(false);
  });

  it("is not done by the tower's dragon, nor by one that is not lying", () => {
    const tower = lying(null);
    expect(tower.d.gesture("poke", "lazy", POINT)).toBe(false);
    const w = lying();
    w.d.set("stand");
    expect(w.d.gesture("poke", "lazy", POINT)).toBe(false);
  });

  it("goes on with the small life between: the tail tip sways while it lies after a gesture", () => {
    const { d, step } = lying();
    d.gesture("poke", "lazy", POINT);
    for (let n = 0; n < 40; n++) step();
    const tip = d.rig.links[0];
    const zs: number[] = [];
    for (let n = 0; n < 40; n++) {
      step();
      zs.push(tip.position.z);
    }
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(0.05);
  });
});

describe("The choice of a gesture of the first step", () => {
  it("over 1000 seeds: never the same twice running, a nudge only when a block may be nudged, never the smoke, and every gesture of the step comes", () => {
    const seen = new Set<Gesture>();
    for (let seed = 1; seed <= 1000; seed++) {
      const rng = makeRng(seed);
      let last: Gesture | null = null;
      for (let n = 0; n < 6; n++) {
        const canNudge = n % 2 === 0;
        const g = chooseGesture(rng, last, canNudge);
        expect(g).not.toBe(last);
        expect(FIRST_STEP).toContain(g);
        if (!canNudge) expect(g).not.toBe("nudge");
        seen.add(g);
        last = g;
      }
    }
    expect([...seen].sort()).toEqual([...FIRST_STEP].sort());
    expect(seen.has("smoke")).toBe(false);
  });
});

describe("The touches of the guest of a house's field", () => {
  const perch = { at: [0, 0, 0] as const, yaw: 0 };
  const watcherGuest = () => {
    const g = dragonGuest({ perch, scale: 1, watcher: WATCHER, seed: 7 });
    made.push(g);
    g.lie();
    const seen: DragonTouch[] = [];
    g.onTouch((t) => seen.push(t));
    let t = 0;
    const run = (seconds: number, still = false, growing = false) => {
      for (let n = 0; n < seconds / 0.05; n++) g.advance({ ...tick((t += 0.05), 0.05, still), growing });
    };
    run(1);
    return { g, seen, run, at: () => t };
  };

  it("draws the loose block out and, after a long think, pushes it back itself 3 to 4 s later; after a wrong answer it stays out", () => {
    const lazy = watcherGuest();
    lazy.g.aim([16, 0.4, 2], [16, 0.5, 1]);
    expect(lazy.g.act("nudge", "lazy")).toBe(true);
    lazy.run(1.5);
    expect(lazy.seen.map((s) => s.kind)).toEqual(["out"]);
    expect(lazy.g.isOut()).toBe(true);
    // a second nudge while one is out is not done
    expect(lazy.g.act("nudge", "strong")).toBe(false);
    const outAt = lazy.at();
    lazy.run(BACK_AFTER + BACK_SPREAD + 1.5);
    expect(lazy.seen.map((s) => s.kind)).toEqual(["out", "in"]);
    expect(lazy.g.isOut()).toBe(false);
    expect(lazy.at() - outAt).toBeGreaterThan(BACK_AFTER - 1.5);

    const strong = watcherGuest();
    strong.g.aim([16, 0.4, 2], [16, 0.5, 1]);
    strong.g.act("nudge", "strong");
    strong.run(10);
    expect(strong.seen.map((s) => s.kind)).toEqual(["out"]);
    // a right answer puts it back (the page), and the guest no longer waits to
    strong.g.shiftDone();
    expect(strong.g.isOut()).toBe(false);
    strong.run(6);
    expect(strong.seen.map((s) => s.kind)).toEqual(["out"]);
  });

  it("reacts with a gesture of the first step, never the same twice running, and rocks the building at its touch", () => {
    const { g, seen, run } = watcherGuest();
    g.aim([16, 0.4, 2], null);
    let last: Gesture | null = null;
    for (let n = 0; n < 8; n++) {
      const name = g.react(n % 2 ? "strong" : "lazy");
      expect(name).not.toBeNull();
      expect(name).not.toBe(last);
      // no loose block: never a nudge
      expect(name).not.toBe("nudge");
      last = name;
      run(2);
    }
    expect(seen).toHaveLength(8);
    expect(seen.every((s) => s.kind === "rock")).toBe(true);
  });

  it(`does a lazy gesture after ${THINK_AFTER} s of its own clock with no touch, once an example; never while the count stands, the clock stands, the blocks grow, or with no example`, () => {
    const { g, seen, run } = watcherGuest();
    g.aim([16, 0.4, 2], null);
    g.ponder("a", false);
    run(THINK_AFTER - 2);
    expect(seen).toHaveLength(0);
    // a touch of the child: the count begins again
    g.stir();
    run(THINK_AFTER - 2);
    expect(seen).toHaveLength(0);
    run(3);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ kind: "rock", strength: "lazy" });
    // once an example
    run(THINK_AFTER * 2);
    expect(seen).toHaveLength(1);
    // a new example with the hint open: no count
    g.ponder("b", true);
    run(THINK_AFTER + 5);
    // the clock standing (less motion, a pause, a hidden tab), and the blocks growing: no count
    g.ponder("b", false);
    run(THINK_AFTER + 5, true);
    run(THINK_AFTER + 5, false, true);
    expect(seen).toHaveLength(1);
    run(THINK_AFTER + 1);
    expect(seen).toHaveLength(2);
    expect(seen[1].strength).toBe("lazy");
    // no example asked (the answer is in): no count
    g.ponder(null, false);
    run(THINK_AFTER * 2);
    expect(seen).toHaveLength(2);
  });

  it(`looks at the panel (the camera) for ${GLANCE_LOOK} s after the gesture going on, then at the building again; with the clock standing it looks till the child touches the page`, () => {
    const { g, run } = watcherGuest();
    const looks: (number[] | null)[] = [];
    const watch = g.dragon.watch;
    g.dragon.watch = (p) => {
      looks.push(p ? p.toArray().map((v) => Math.round(v)) : null);
      watch(p);
    };
    g.aim([16, 0.4, 2], null);
    g.watchAt([1, 2, 3]);
    expect(g.act("poke", "strong")).toBe(true);
    g.glance([30, 10, 20]);
    run(0.3);
    // the gesture goes on: the look waits
    expect(looks).toEqual([[1, 2, 3]]);
    run(1.5);
    expect(looks).toEqual([[1, 2, 3], [30, 10, 20]]);
    run(GLANCE_LOOK + 0.2);
    expect(looks.at(-1)).toEqual([1, 2, 3]);
    g.glance([30, 10, 20]);
    run(1, true);
    run(GLANCE_LOOK + 2, true);
    expect(looks.at(-1)).toEqual([30, 10, 20]);
    g.stir();
    expect(looks.at(-1)).toEqual([1, 2, 3]);
  });

  it("is reset at a new beginning: a block out is in its place, a gesture going on ends at once, and it does not push the block back itself", () => {
    const { g, seen, run } = watcherGuest();
    g.aim([16, 0.4, 2], [16, 0.5, 1]);
    g.act("nudge", "lazy");
    run(1.5);
    expect(g.isOut()).toBe(true);
    g.reset();
    expect(g.isOut()).toBe(false);
    expect(g.dragon.state()).toBe("lie");
    run(BACK_AFTER + BACK_SPREAD + 2);
    expect(seen.map((s) => s.kind)).toEqual(["out"]);
  });

  it("does nothing with no point to touch", () => {
    const { g } = watcherGuest();
    expect(g.act("poke", "lazy")).toBe(false);
    expect(g.react("strong")).toBeNull();
  });
});
