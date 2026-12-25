import * as THREE from "three";
import { afterAll, describe, expect, it } from "vitest";
import type { Tick } from "@/world/guest";
import { boxOf, cornersOf } from "./check";
import { BURN_LASTS, GESTURE_LASTS, TOUCH_AT, type Strength } from "./dragon";
import { dragonGuest, type DragonGuest } from "./guest";
import { GESTURES, type Gesture } from "./states";

/**
 * the head of the dragon that watches by the field of a house (the owner, 26.12.2026: "why is the dragon's head almost always half in the ground? why, when it pokes with its paw, is
 * the head as low as ever and the paw goes right through the head, so you cannot tell what is happening?"): read off its blocks with no screen, every 50 ms,
 * - every block corner of the head and of the jaw, and their joints, are over the ground under it lying (watching blocks low and high), in every gesture of both strengths, in the chip
 *   by the paw, in the short fire, in the mend, in the look at the panel and at the end of the house;
 * - lying, it rests with its head raised: the lowest point of the head well over the grass;
 * - in the poke of the claw and the push of the paw the paw (and its forearm) and the head never meet: no block of the head in the box of the paw, the blocks farther apart than the
 *   paw is thick, at the touch a block apart (the head up and away from the paw), and the claw at the end of the paw comes to the wall.
 * the dragon lies as on the page of a house (src/components/houseDragon.ts, `HOUSE_DRAGON`: the numbers are put here, castle does not import the page)
 */

const AT = [-8.8, 0.5, 5.2] as const;
const GROUND = AT[1];
const SCALE = 0.3;
const perch = { at: AT, yaw: Math.atan2(-(3.5 - 5.2), -4.5 + 8.8) };
/** the point of the walls nearest its nose (the front left corner of the house, at the height of the nose: `houseTouchOf`), a block it may nudge, the middle of blocks it chips */
const ROCK = [-4.5, 1.07, 3.5] as const;
const LOOSE = [-4, 1, 4] as const;
const CHIPS: readonly (readonly [number, number, number])[] = [
  [-4, 1, 3],
  [-4, 3.5, 3],
  [-2, 4.2, 3.2],
];
/** what it watches lying: blocks that grow low by it and far off, high on the walls and on the roof, the middle of the house at the end, and the panel (the camera, high) */
const WATCHED: readonly (readonly [number, number, number])[] = [
  [-4, 1, 3],
  [-4, 1, 4.5],
  [0, 1, 3],
  [4, 1, 3],
  [-4, 4, 3],
  [0, 6.5, 0],
  [0, 3, 0],
  [14, 16, 18],
];
const STRENGTHS: readonly Strength[] = ["lazy", "strong"];
const STEP = 0.05;

const made: DragonGuest[] = [];
afterAll(() => made.forEach((g) => g.dispose()));
const tick = (time: number): Tick => ({ time, dt: STEP, still: false, night: 0 });

function lyingGuest() {
  const g = dragonGuest({ perch, scale: SCALE, watcher: { turn: 1.1, tilt: 0.5 }, seed: 7 });
  made.push(g);
  g.lie();
  let t = 0;
  const run = (seconds: number, each?: () => void) => {
    for (let n = 0; n < Math.round(seconds / STEP); n++) {
      g.advance(tick((t += STEP)));
      // a pose that went wrong (not a number) would pass every "at least" below: it is a failure of its own
      expect(Number.isFinite(g.dragon.rig.headComp.position.y) && Number.isFinite(g.dragon.rig.head.rotation.z), `the pose at ${t.toFixed(2)} s`).toBe(true);
      each?.();
    }
  };
  run(1);
  return { g, run };
}

/** the corners of every block face of a part, in the world */
const worldCorners = (part: THREE.Object3D): THREE.Vector3[] => {
  part.updateWorldMatrix(true, false);
  return cornersOf(part).at.map((p) => p.applyMatrix4(part.matrixWorld));
};
/** the head with its jaw: its block corners and its joints */
const headPoints = (g: DragonGuest): THREE.Vector3[] => {
  const r = g.dragon.rig;
  r.root.updateMatrixWorld(true);
  return [...worldCorners(r.head), ...worldCorners(r.jaw), r.head.getWorldPosition(new THREE.Vector3()), r.jaw.getWorldPosition(new THREE.Vector3())];
};
const lowestOf = (g: DragonGuest): number => Math.min(...headPoints(g).map((p) => p.y)) - GROUND;

/** a box that turns with a part: its middle in the world, its three ways (the part's own) and how far it reaches along each, half */
type Obb = { c: THREE.Vector3; axes: THREE.Vector3[]; h: number[] };
/** the box of the blocks of some parts in the frame of one of them (the head with its jaw in the head's, the paw with its claw in the paw's) */
function obbOf(frame: THREE.Object3D, points: readonly THREE.Vector3[]): Obb {
  const inv = frame.matrixWorld.clone().invert();
  const local = boxOf(points.map((p) => p.clone().applyMatrix4(inv)));
  const x = new THREE.Vector3();
  const y = new THREE.Vector3();
  const z = new THREE.Vector3();
  frame.matrixWorld.extractBasis(x, y, z);
  const size = local.max.clone().sub(local.min).multiplyScalar(0.5);
  const h = [size.x * x.length(), size.y * y.length(), size.z * z.length()];
  return { c: local.min.clone().add(local.max).multiplyScalar(0.5).applyMatrix4(frame.matrixWorld), axes: [x.normalize(), y.normalize(), z.normalize()], h };
}
/** whether a point is in a turning box */
const inObb = (o: Obb, p: THREE.Vector3): boolean => {
  const d = p.clone().sub(o.c);
  return o.axes.every((ax, i) => Math.abs(d.dot(ax)) <= o.h[i]);
};
/**
 * how far the blocks of the paw and of its forearm stay from the blocks of the head and the jaw at the least, in units of the body: more than the paw is thick (1.4: its box is 1.4 high).
 * (the box of the head is no measure here: its horns sweep 6 units back over the neck, so it holds the shoulder lying)
 */
const APART = 1.5;
/** the corners with the ones that are the same taken once (the faces of neighbouring blocks share corners) */
const unique = (ps: readonly THREE.Vector3[]): THREE.Vector3[] => {
  const seen = new Map<string, THREE.Vector3>();
  for (const p of ps) seen.set(`${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`, p);
  return [...seen.values()];
};
/** the least distance between a corner of one and a corner of the other */
const closest = (a: readonly THREE.Vector3[], b: readonly THREE.Vector3[]): number => {
  let best = Infinity;
  for (const p of a) for (const q of b) best = Math.min(best, p.distanceToSquared(q));
  return Math.sqrt(best);
};
/** the box of the paw that strikes (the right front: its paw with its one claw out). the blocks of a bone of a leg hang on the one group under its joint (model.ts, `part`; solids.ts reads them so) */
const pawObb = (g: DragonGuest): Obb => {
  const L = g.dragon.rig.legs[0];
  const hand = L.j[2].children[0];
  return obbOf(hand, [...worldCorners(hand), ...(g.dragon.rig.talon.scale.x > 0.05 ? worldCorners(g.dragon.rig.talon.children[0]) : [])]);
};

/** the lowest the head comes over a run, and where */
type Low = { low: number; where: string };
const lower = (a: Low, low: number, where: string): Low => (low < a.low ? { low, where } : a);

describe("The head of the dragon that watches by a house", () => {
  it("rests with its head raised lying: the lowest point of the head and the jaw well over the grass, whatever block it watches", () => {
    let seen: Low = { low: Infinity, where: "" };
    for (const p of WATCHED) {
      const { g, run } = lyingGuest();
      g.watchAt(p);
      run(4, () => (seen = lower(seen, lowestOf(g), `watching ${p.join(",")}`)));
    }
    // a unit of the body is 0.3 of a block: the chin is held some half a unit over the grass at the least
    expect(seen.low, seen.where).toBeGreaterThan(0.1);
  });

  for (const name of GESTURES)
    for (const strength of STRENGTHS)
      it(`keeps the head over the ground all through the ${strength} ${name}`, () => {
        const { g, run } = lyingGuest();
        g.watchAt(ROCK);
        run(1);
        g.aim(ROCK, LOOSE);
        expect(g.act(name, strength)).toBe(true);
        let seen: Low = { low: Infinity, where: "" };
        let n = 0;
        run(GESTURE_LASTS[strength] + 0.6, () => (seen = lower(seen, lowestOf(g), `${(n++ * STEP).toFixed(2)} s`)));
        expect(seen.low, seen.where).toBeGreaterThanOrEqual(0);
      });

  it("keeps the head over the ground in the chip by the paw and in the short fire, at blocks low and high, in the mend, the look at the panel and the end of the house", () => {
    let seen: Low = { low: Infinity, where: "" };
    for (const c of CHIPS)
      for (const how of ["paw", "fire"] as const) {
        const { g, run } = lyingGuest();
        g.watchAt(c);
        run(1);
        expect(g.chip(how, c, () => {})).toBe(true);
        let n = 0;
        run(BURN_LASTS + 0.8, () => (seen = lower(seen, lowestOf(g), `${how} at ${c.join(",")} ${(n++ * STEP).toFixed(2)} s`)));
      }
    const { g, run } = lyingGuest();
    g.watchAt(ROCK);
    run(1);
    g.mend();
    run(3, () => (seen = lower(seen, lowestOf(g), "mend")));
    g.glance([14, 16, 18]);
    run(4, () => (seen = lower(seen, lowestOf(g), "glance")));
    g.watchAt([0, 3, 0]);
    g.dragon.puff();
    run(4, () => (seen = lower(seen, lowestOf(g), "end")));
    expect(seen.low, seen.where).toBeGreaterThanOrEqual(0);
  });

  for (const name of ["claw", "paw"] as const satisfies readonly Gesture[])
    for (const strength of STRENGTHS)
      it(`keeps the head up and away from the paw all through the ${strength} ${name}: the box of the paw holds no block of the head, the paw and its forearm stay farther from it than the paw is thick, and the paw comes to the wall`, () => {
        const { g, run } = lyingGuest();
        g.watchAt(ROCK);
        run(1);
        g.aim(ROCK, null);
        expect(g.act(name, strength)).toBe(true);
        const bad: string[] = [];
        let nearest = Infinity;
        let atTouch = Infinity;
        let gapAtTouch = 0;
        let n = 0;
        const rock = new THREE.Vector3(...ROCK);
        const touchAt = GESTURE_LASTS[strength] * TOUCH_AT[strength];
        run(GESTURE_LASTS[strength] + 0.3, () => {
          const at = ++n * STEP;
          const r = g.dragon.rig;
          const hp = unique([...worldCorners(r.head), ...worldCorners(r.jaw)]);
          const pp = unique([...worldCorners(r.legs[0].j[2].children[0]), ...(r.talon.scale.x > 0.05 ? worldCorners(r.talon.children[0]) : [])]);
          const fp = unique(worldCorners(r.legs[0].j[1].children[0]));
          const paw = pawObb(g);
          // the box of the paw (with its claw out) holds no block of the head or the jaw
          if (hp.some((p) => inObb(paw, p))) bad.push(`${at.toFixed(2)} s: a block of the head is in the box of the paw`);
          // the blocks of the paw and of its forearm are farther from the blocks of the head than the paw is thick
          const gap = Math.min(closest(hp, pp), closest(hp, fp)) / SCALE;
          nearest = Math.min(nearest, gap);
          if (gap < APART) bad.push(`${at.toFixed(2)} s: the paw or the forearm ${gap.toFixed(2)} from the head`);
          if (Math.abs(at - touchAt) < STEP / 2 + 1e-6) {
            gapAtTouch = gap;
            // the claw: its tip; the paw: the nearest point of its box
            if (name === "claw") atTouch = new THREE.Vector3(...g.dragon.inspect().talonTip).distanceTo(rock);
            else {
              const d = rock.clone().sub(paw.c);
              const out = paw.axes.map((ax, i) => Math.max(0, Math.abs(d.dot(ax)) - paw.h[i]));
              atTouch = Math.hypot(out[0], out[1], out[2]);
            }
          }
        });
        expect(bad).toEqual([]);
        expect(nearest).toBeGreaterThanOrEqual(APART);
        // at the touch the head is well away: some three units of the body (a block) from the paw
        expect(gapAtTouch).toBeGreaterThan(2.5);
        // at the touch the claw's tip (or the paw) is at the corner of the walls, within half a block
        expect(atTouch).toBeLessThan(0.5);
      });
});
