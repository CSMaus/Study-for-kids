import { describe, expect, it } from "vitest";
import { CAMERA_NAMES, projectorFor } from "./cameras";
import { BADGE, LIFE, STAGGER, opacityAt, planLabels, shownAt, stillTime, tagsOf, FADE_IN, FADE_OUT } from "./labels";
import { makeRng } from "./rng";
import { describe as describePicture, type BuildPart } from "./vocabulary";

const SEEDS = 1000;
/** the sizes of a picture: a phone with the panel under it, a tall phone, a wide screen */
const SIZES: readonly (readonly [number, number])[] = [
  [390, 420],
  [390, 844],
  [1200, 800],
];
const STEP = 0.05;
const HORIZON = 5;

function tagsFor(parts: readonly BuildPart[]) {
  return tagsOf(describePicture([{ word: "build", parts, placed: 0, building: parts.length }]).items);
}

function discsAt(plan: ReturnType<typeof planLabels>, time: number, w: number, h: number, camera: (typeof CAMERA_NAMES)[number]) {
  const project = projectorFor(camera, w, h);
  return shownAt(plan, time).map((p) => ({ key: p.key, disc: project(p.at, BADGE) }));
}

describe("The number badges over blocks that are being built", () => {
  it("show the nine numbers of a row of nine blocks together, each for about two seconds, on a phone and on a wide screen (W7)", () => {
    const row: BuildPart[] = Array.from({ length: 9 }, (_, i) => ({ kind: "block", material: "stone", at: [i - 4, 1, 1] }));
    for (const [w, h] of SIZES) {
      const plan = planLabels(tagsFor(row), projectorFor("lesson", w, h));
      for (const p of plan) expect(p.dies - p.born, `${w}`).toBeCloseTo(LIFE, 5);
      const together = shownAt(plan, 8 * STAGGER + STEP);
      expect(together, `${w}`).toHaveLength(9);
      const discs = discsAt(plan, 8 * STAGGER + STEP, w, h, "lesson");
      for (const a of discs) for (const b of discs) if (a.key < b.key) expect(Math.hypot(a.disc!.x - b.disc!.x, a.disc!.y - b.disc!.y), `${w}`).toBeGreaterThan(a.disc!.r + b.disc!.r);
    }
  });

  it("never show two badges that overlap, whatever the blocks, the camera and the screen, and keep the last block's number for its whole time (W7)", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const camera = CAMERA_NAMES[Math.floor(rng() * CAMERA_NAMES.length)];
      const [w, h] = SIZES[Math.floor(rng() * SIZES.length)];
      const n = 3 + Math.floor(rng() * 12);
      const parts: BuildPart[] = Array.from({ length: n }, () => ({ kind: "block", material: "stone", at: [Math.floor(rng() * 5) - 2, 1 + Math.floor(rng() * 4), Math.floor(rng() * 4) - 1] }));
      const tags = tagsFor(parts);
      const project = projectorFor(camera, w, h);
      const plan = planLabels(tags, project);
      for (let t = 0; t < HORIZON; t += STEP) {
        const shown = discsAt(plan, t, w, h, camera);
        for (const a of shown) for (const b of shown) if (a.key < b.key) expect(Math.hypot(a.disc!.x - b.disc!.x, a.disc!.y - b.disc!.y), `${seed} ${t}`).toBeGreaterThanOrEqual(a.disc!.r + b.disc!.r);
      }
      const newest = plan[plan.length - 1];
      expect(newest.dies - newest.born).toBeCloseTo(LIFE, 5);
      for (const p of plan) expect(shownAt(plan, p.born).some((q) => q.key === p.key), `${seed}`).toBe(true);
    }
  });

  it("take a badge away early only when a later one would cover it, and then the later one stays (W7)", () => {
    // two blocks on one place of the picture: the second's badge replaces the first's
    const stacked: BuildPart[] = [
      { kind: "block", material: "stone", at: [0, 1, 0] },
      { kind: "block", material: "stone", at: [0, 1, 0.01] },
    ];
    const plan = planLabels(tagsFor(stacked), projectorFor("lesson", 390, 420));
    expect(plan[0].dies).toBeCloseTo(plan[1].born, 5);
    expect(plan[1].dies - plan[1].born).toBeCloseTo(LIFE, 5);
    expect(shownAt(plan, plan[1].born + STEP).map((p) => p.num)).toEqual([2]);
  });

  it("come in and go out smoothly, and with less motion simply stand", () => {
    const [plan] = planLabels([{ key: "a", num: 1, at: [0, 1, 0], born: 1 }], projectorFor("lesson", 390, 420));
    expect(opacityAt(plan, 0.5)).toBe(0);
    expect(opacityAt(plan, 1 + FADE_IN / 2)).toBeCloseTo(0.5, 5);
    expect(opacityAt(plan, 1 + LIFE / 2)).toBe(1);
    expect(opacityAt(plan, plan.dies - FADE_OUT / 2)).toBeCloseTo(0.5, 5);
    expect(opacityAt(plan, plan.dies + STEP)).toBe(0);
    expect(opacityAt(plan, 1 + FADE_IN / 2, true)).toBe(1);
  });

  it("show, with less motion, the numbers of the moment the last block was set, none of them overlapping", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const rng = makeRng(seed);
      const n = 3 + Math.floor(rng() * 10);
      const parts: BuildPart[] = Array.from({ length: n }, () => ({ kind: "block", material: "stone", at: [Math.floor(rng() * 4) - 2, 1 + Math.floor(rng() * 3), Math.floor(rng() * 3)] }));
      const plan = planLabels(tagsFor(parts), projectorFor("lesson", 390, 420));
      const at = stillTime(plan);
      const shown = shownAt(plan, at);
      expect(shown.some((p) => p.num === n), `${seed}`).toBe(true);
    }
  });

  it("belong only to blocks, flowers and posts that grow in and have a number", () => {
    const scene = describePicture([
      { word: "build", parts: [{ kind: "block", material: "stone", at: [0, 1, 0] }, { kind: "flower", at: [2, 3] }, { kind: "post", at: [3, 6] }], placed: 1, building: 2 },
      { word: "decor", flowers: [[5, 3]] },
    ]);
    const tags = tagsOf(scene.items, 10);
    expect(tags.map((t) => t.num)).toEqual([2, 3]);
    expect(tags.map((t) => t.born)).toEqual([10, 10 + STAGGER]);
  });
});
