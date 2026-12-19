import * as THREE from "three";
import { describe, expect, it } from "vitest";
import type { Tick } from "@/world/guest";
import { makeRng } from "@/world/rng";
import { Flame, FLAME_MAX, FLAME_RATE } from "./fire";
import { arriveFrame, circleFrame, hopFrame, leaveFrame, wayTime, type FlightFrame } from "./flight";
import { createDragon } from "./dragon";
import { NEXT, REST, STATES, followsOf, lastsOf, type StateName } from "./states";

/**
 * the rules of the dragon (docs/story-pack-k2-cas/30-DRAGON.md): the order of the phases from sleep to the landing, the states that follow one another by chance
 * (a property over a thousand seeds), the stillness, the fire counted by time, the flights as functions of time without jumps.
 */

const tick = (time: number, dt = 0.05, still = false, night = 0): Tick => ({ time, dt, still, night });
const at = (y = 0.04) => new THREE.Vector3(0, y, 0);
const STEP = 0.05;

describe("A sleeping dragon that is asked to fly down", () => {
  it("wakes and stretches, stands, crouches, pushes off, climbs, flies to the meadow, brakes, lands back legs first, stands up and sits, in this order", () => {
    const d = createDragon({ raw: true, leaves: false });
    d.place(at(), 0, 1);
    d.jump("sleep", 5);
    d.release();
    expect(d.state()).toBe("sleep");
    let done = 0;
    expect(d.hop({ dist: 60, dy: -20, yaw: 0, done: () => done++ })).toBe(true);
    const seen: string[] = [];
    let t = 10;
    for (let n = 0; n < 1600 && (n < 2 || d.state() !== "alert"); n++) {
      t += STEP;
      d.advance(tick(t));
      const ins = d.inspect();
      const label = ins.state === "hop" ? ins.pose : ins.state;
      if (seen[seen.length - 1] !== label) seen.push(label);
    }
    expect(seen).toEqual(["stretch", "stand", "crouch", "fly", "flare", "crouch", "stand", "up", "alert"]);
    expect(done).toBe(1);
    // it has flown 60 along the way it faced and 20 down
    expect(d.root.position.x).toBeCloseTo(60, 0);
    expect(d.root.position.y).toBeCloseTo(0.04 - 20, 0);
    d.dispose();
  });

  it("is not asked again while it is in the air, and a dragon that is away does not fly", () => {
    const d = createDragon({ raw: true, leaves: false });
    d.place(at(), 0, 1);
    expect(d.hop({ dist: 60, dy: 0, yaw: 0 })).toBe(true);
    d.advance(tick(1));
    expect(d.hop({ dist: 60, dy: 0, yaw: 0 })).toBe(false);
    d.dispose();
  });
});

describe("The states of rest that follow one another by chance", () => {
  const SEEDS = 1000;
  it("are always a state its table allows, last as long as its table says, and never leave when the dragon is not to, over a thousand seeds", () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const rng = makeRng(seed);
      let state: StateName = "alert";
      for (let n = 0; n < 40; n++) {
        const next = followsOf(state, rng, false);
        expect(next, `seed ${seed} from ${state}`).not.toBe("leave");
        const allowed = NEXT[state].map((s) => (s === "leave" ? "look" : s));
        expect(allowed, `seed ${seed} from ${state}`).toContain(next);
        const last = lastsOf(next, rng);
        expect(last).toBeGreaterThanOrEqual(STATES[next].dur[0]);
        expect(last).toBeLessThanOrEqual(STATES[next].dur[1]);
        // after sleep, always the stretch
        if (state === "sleep") expect(next).toBe("stretch");
        state = next;
      }
    }
  });

  it("are the same for the same seed and not for another", () => {
    const run = (seed: number): StateName[] => {
      const rng = makeRng(seed);
      const out: StateName[] = [];
      let s: StateName = "alert";
      for (let n = 0; n < 30; n++) out.push((s = followsOf(s, rng, true)));
      return out;
    };
    expect(run(5)).toEqual(run(5));
    expect(run(5)).not.toEqual(run(6));
  });

  it("have times that the table of the pack gives (9 to 14, 8 to 12, 11 to 12, 12 to 18, 16 to 24, 8, 4.8)", () => {
    const want: Record<string, readonly [number, number]> = { alert: [9, 14], stand: [8, 12], look: [11, 12], lie: [12, 18], sleep: [16, 24], stretch: [8, 8], fire: [4.8, 4.8], fire2: [4.8, 4.8] };
    for (const s of REST) expect([...STATES[s].dur], s).toEqual([...want[s]]);
  });

  it("go from one to the next by themselves when the time is up (the clock of the frames, nothing else)", () => {
    const d = createDragon({ raw: true, leaves: false, seed: 3 });
    d.place(at(), 0, 1);
    const seen = new Set<string>();
    let t = 0;
    for (let n = 0; n < 4000; n++) {
      t += 0.1;
      d.advance(tick(t, 0.1));
      seen.add(d.state());
    }
    expect(seen.size).toBeGreaterThan(3);
    expect(seen.has("leave")).toBe(false);
    d.dispose();
  });
});

describe("With less motion or a clock that stands", () => {
  it("the dragon sits on guard, no state changes, no fire, no flight, and a flight that was on is done at once", () => {
    const d = createDragon({ raw: true, leaves: false });
    d.place(at(), 0, 1);
    d.set("fire");
    let done = 0;
    d.advance(tick(3));
    d.advance(tick(3.1, 0.1, true));
    expect(d.state()).toBe("alert");
    expect(d.flame.alive()).toBe(0);
    expect(d.inspect().firing).toBe(false);
    d.advance(tick(3.2, 0.1, true));
    // a flight asked for while still is a move of the place, at once
    expect(d.hop({ dist: 40, dy: 5, yaw: Math.PI / 2, done: () => done++ })).toBe(true);
    expect(d.advance(tick(3.3, 0.1, true))).toBe(true);
    expect(done).toBe(1);
    expect(d.state()).toBe("alert");
    expect(d.root.position.z).toBeCloseTo(-40, 0);
    expect(d.root.position.y).toBeCloseTo(5.04, 1);
    // the stillness is drawn once, then nothing moves, so the frame is not asked for
    expect(d.advance(tick(3.4, 0.1, true))).toBe(false);
    for (let n = 0; n < 50; n++) {
      d.advance(tick(4 + n, 1, true));
      expect(d.state()).toBe("alert");
    }
    d.dispose();
  });

  it("the dragon that was moving goes on moving when the stillness ends", () => {
    const d = createDragon({ raw: true, leaves: false });
    d.place(at(), 0, 1);
    d.advance(tick(1, 0.1, true));
    expect(d.advance(tick(1.1, 0.1))).toBe(true);
    d.dispose();
  });
});

describe("The fire", () => {
  it("is counted by time: the same number of blocks a second at 60 frames a second and at 20", () => {
    const count = (dt: number): number => {
      const flame = new Flame(makeRng(1), true);
      const mouth = new THREE.Vector3();
      const ahead = new THREE.Vector3(1, 0, 0);
      for (let t = 0; t < 1 - 1e-9; t += dt) flame.step(dt, true, mouth, ahead, 1);
      const n = flame.launched;
      flame.dispose();
      return n;
    };
    for (const dt of [1 / 60, 1 / 30, 0.05]) expect(Math.abs(count(dt) - FLAME_RATE), `dt ${dt}`).toBeLessThanOrEqual(2);
  });

  it("is one batch of at most 240 blocks and one light, and puts out every block in a second or so", () => {
    const flame = new Flame(makeRng(2), true);
    expect(flame.mesh.count).toBe(FLAME_MAX);
    expect(FLAME_MAX).toBe(240);
    for (let n = 0; n < 40; n++) flame.step(0.05, true, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 1);
    expect(flame.alive()).toBeGreaterThan(50);
    expect(flame.alive()).toBeLessThanOrEqual(FLAME_MAX);
    for (let n = 0; n < 30; n++) flame.step(0.05, false, new THREE.Vector3(), new THREE.Vector3(1, 0, 0), 1);
    expect(flame.alive()).toBe(0);
    flame.dispose();
  });

  it("is the prototype's fireStep: the same blocks in the same places, the same colours and sizes, with the same chance, over a sweep of the head", () => {
    // the prototype's step (castle-inner.html, `fireStep`), written out here with the chance taken from the same generator in the same order
    const seed = 21;
    const rng = makeRng(seed);
    const ref: { l: number; p: THREE.Vector3; v: THREE.Vector3; r: number }[] = [];
    for (let i = 0; i < FLAME_MAX; i++) ref.push({ l: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), r: rng() });
    let fi = 0;
    let facc = 0;
    const refStep = (dt: number, on: boolean, mp: THREE.Vector3, md: THREE.Vector3): void => {
      if (on) {
        facc += dt * 130;
        const ne = Math.min(14, Math.floor(facc));
        facc -= ne;
        for (let n = 0; n < ne; n++) {
          const o = ref[fi];
          fi = (fi + 1) % FLAME_MAX;
          o.l = 0;
          o.p.copy(mp).addScaledVector(md, (n / ne) * 17 * dt);
          o.v.copy(md).multiplyScalar(17 + rng() * 5);
          o.v.x += (rng() - 0.5) * 2.4;
          o.v.y += (rng() - 0.5) * 2.4;
          o.v.z += (rng() - 0.5) * 2.4;
        }
        rng();
      }
      for (const o of ref) {
        if (o.l >= 1) continue;
        o.l += dt / (0.8 + o.r * 0.3);
        o.p.addScaledVector(o.v, dt);
        o.v.multiplyScalar(1 - Math.min(0.9, dt * 1.5));
        o.v.y += 4 * dt;
      }
    };
    const flame = new Flame(makeRng(seed), true);
    for (let i = 0; i < 2 * 60; i++) {
      const a = -0.7 * Math.cos((i / 60 / 2.8) * Math.PI * 2);
      const mouth = new THREE.Vector3(4.7, 3, 0);
      const ahead = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
      flame.step(1 / 60, true, mouth, ahead, 1);
      refStep(1 / 60, true, mouth, ahead);
    }
    const matrix = new THREE.Matrix4();
    const place = new THREE.Vector3();
    let far = 0;
    for (let i = 0; i < FLAME_MAX; i++) {
      flame.mesh.getMatrixAt(i, matrix);
      place.setFromMatrixPosition(matrix);
      if (ref[i].l >= 1) continue;
      expect(place.distanceTo(ref[i].p), `block ${i}`).toBeLessThan(1e-4);
      far = Math.max(far, place.x - 4.7);
    }
    expect(flame.alive()).toBe(ref.filter((o) => o.l < 1).length);
    expect(far).toBeGreaterThan(10);
    flame.dispose();
  });

  it("breathes out for the prototype's 2.8 s (130 blocks a second from 0.9 s to 3.7 s) in fire and in fire2, however the page holds the dragon at a second", () => {
    for (const state of ["fire", "fire2"] as const) {
      const d = createDragon({ raw: true, leaves: false, seed: 4 });
      d.place(at(), 0, 1);
      d.jump(state, 4);
      const launched = d.flame.launched;
      expect(launched, state).toBeGreaterThan(130 * 2.8 - 20);
      expect(launched, state).toBeLessThan(130 * 2.8 + 8);
      // and the held dragon, drawn again and again, breathes no more and no less
      for (let n = 0; n < 30; n++) d.advance(tick(10 + n * 0.016, 0.016));
      expect(d.flame.launched, state).toBe(launched);
      d.dispose();
    }
  });

  it("burns in the breath of the states fire and fire2 only, straight and swept", () => {
    for (const state of ["fire", "fire2"] as const) {
      const d = createDragon({ raw: true, leaves: false });
      d.place(at(), 0, 1);
      d.jump(state, 0);
      d.release();
      d.set(state);
      let peak = 0;
      let t = 0;
      let breathing = 0;
      for (let n = 0; n < 120; n++) {
        t += 0.05;
        d.advance(tick(t));
        peak = Math.max(peak, d.flame.alive());
        if (d.inspect().firing) breathing++;
      }
      expect(peak, state).toBeGreaterThan(30);
      expect(breathing * 0.05, state).toBeGreaterThan(2);
      expect(breathing * 0.05, state).toBeLessThan(3.2);
      d.dispose();
    }
  });
});

const frames = (f: (tau: number) => FlightFrame, to: number, step = 0.01): FlightFrame[] => {
  const out: FlightFrame[] = [];
  for (let tau = 0; tau < to; tau += step) out.push(f(tau));
  return out;
};

describe("The flights as functions of time", () => {
  /** the largest step of position the body makes in 0.01 s: about 50 units a second at the fastest, so 0.6 is a move and 3 is a jump */
  const jump = (list: FlightFrame[]): number => list.slice(1).reduce((m, f, i) => Math.max(m, Math.abs(f.fx - list[i].fx), Math.abs(f.fy - list[i].fy)), 0);

  it("make no jump in position at any change of phase: leaving, arriving, hopping down and up", () => {
    expect(jump(frames(leaveFrame, 9.1))).toBeLessThan(1);
    expect(jump(frames(arriveFrame, 8.3))).toBeLessThan(1);
    for (const [D, H] of [
      [60, -39],
      [60, 20],
      [34, 0],
      [120, -10],
    ]) {
      const Tc = wayTime(D);
      expect(jump(frames((tau) => hopFrame(tau, D, H, Tc), 3.8 + Tc + 4.1)), `hop ${D} ${H}`).toBeLessThan(1.5);
    }
  });

  it("have the phases of the pack, with their times: stands 0.9, crouches 0.6, the push 0.4, the climb 1.9; braking 1.4, the touch 0.7, stands 1, sits 1.1", () => {
    const at = (tau: number) => hopFrame(tau, 60, 0, wayTime(60));
    expect(at(0.5).pose).toBe("stand");
    expect(at(1.2).pose).toBe("crouch");
    expect(at(1.7).pose).toBe("fly");
    expect(at(1.7).flying).toBe(false);
    expect(at(2.5).flying).toBe(true);
    expect(at(3.7).flying).toBe(true);
    const Tc = wayTime(60);
    const land = 3.8 + Tc;
    expect(at(land + 0.7).pose).toBe("flare");
    expect(at(land + 1.7).pose).toBe("crouch");
    expect(at(land + 2.6).pose).toBe("stand");
    expect(at(land + 3.6).pose).toBe("up");
    expect(at(land + 4.3).end).toBe("alert");
  });

  it("have a way down with the wings open and still in the glide when it is long and falls steeply", () => {
    const Tc = wayTime(120);
    expect(hopFrame(3.8 + Tc * 0.5, 120, -40, Tc).glide).toBe(true);
    expect(hopFrame(3.8 + Tc * 0.5, 120, 0, Tc).glide).toBe(false);
  });

  it("have a half circle that ends where the straight way in begins, with the same height and the same heading", () => {
    for (const side of [1, -1] as const) {
      const radius = 150;
      const span = (Math.PI * radius) / 48.6;
      const end = circleFrame(span, radius, side);
      const start = arriveFrame(0);
      expect(end.end).toBe("arrive");
      expect(end.fx).toBeCloseTo(start.fx, 3);
      expect(end.fy).toBeCloseTo(start.fy, 3);
      expect(end.fz).toBeCloseTo(0, 3);
      expect(end.yaw).toBeCloseTo(0, 3);
      expect(end.glide).toBe(start.glide);
      // it is a half circle: at its beginning it heads the other way, and at no step does the heading turn by more than a hair
      const list = frames((tau) => circleFrame(tau, radius, side), span, 0.02) as (FlightFrame & { yaw: number })[];
      expect(Math.abs(list[0].yaw)).toBeCloseTo(Math.PI, 1);
      for (let i = 1; i < list.length; i++) expect(Math.abs(list[i].yaw - list[i - 1].yaw)).toBeLessThan(0.1);
      // and it swings to the side it was told to
      expect(Math.max(...list.map((f) => f.fz * side))).toBeGreaterThan(radius);
    }
  });
});
