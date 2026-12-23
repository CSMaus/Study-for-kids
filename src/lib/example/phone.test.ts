import { describe, expect, it } from "vitest";
import { LABEL_LIFT, LABEL_RADIUS, LABEL_SIZE, labelPoint } from "@/world/example/scene";
import { cameraFor, makeProjector, withBands, type Bands } from "@/world/cameras";
import type { Box3 } from "@/world/vocabulary";
import { parseExample } from "./example";
import { declutterSteps } from "./labels";
import { showingOf } from "./session";
import { boxOfParts, extentOfSteps, partsOfStep, type Step } from "./steps";
import { wayById } from "./ways";

/**
 * the numbers over the blocks on a phone held across (the owner, 23.12.2026: on 844x390 they could not be read). the picture there is 454x372 and the page keeps a strip at the top
 * and a column at the left clear (sandbox-panel.css); the browser measures the real page (scripts/browser/sandbox-example.mjs, "fit"), this measures the camera alone
 */
const W = 454;
const H = 372;
const PHONE: Bands = { left: 84, right: 0, top: 54, bottom: 0 };
/** the smallest number of each step before, in pixels, as the browser measured it on 844x390 when the camera held the box of all the steps under two wide bands (23.12.2026) */
const WAS: Record<string, number[]> = {
  "9+4": [7.7, 7.9, 7.9, 7.9, 7.9],
  "11+2": [8.3, 8.2, 8.2, 8.2, 8.2],
  "7+13": [7.4, 6.7, 6.7, 6.7, 7.4, 7.8, 8.7, 8.7],
  "33-29": [6.2, 6.1, 6.1, 6.1, 6.1, 6.1, 6.7, 6.7, 6.1, 6.1, 6.1, 6.1],
  "9-4": [18.2, 18.2, 18.2, 18.2],
  "6*4": [12, 12, 12, 12],
  "24:4": [9.1, 0, 8.1, 8.1, 8.1, 8.1, 8.1, 8.1, 10.2, 10.2],
};
const CASES: [string, string][] = [
  ["9+4", "addTowers"],
  ["11+2", "addTowers"],
  ["7+13", "addTens"],
  ["33-29", "subBorrow"],
  ["9-4", "subTake"],
  ["6*4", "mulWall"],
  ["24:4", "divShare"],
];

const stepsOf = (text: string, id: string): Step[] => {
  const parsed = parseExample(text);
  if (!parsed.ok) throw new Error(text);
  return declutterSteps(showingOf(wayById(id)!, parsed.example, "blocks"));
};

/** the smallest circle of a number of the step, in pixels across, as the camera holding `parts` (or the box round all the steps) puts it on the phone */
function least(step: Step, bands: Bands, parts: Box3[] | null, all: Box3): number {
  const box = parts ? boxOfParts(parts)! : { x: all.x, y: [all.y[0], all.y[1] + LABEL_LIFT + LABEL_SIZE] as [number, number], z: all.z };
  const project = makeProjector(cameraFor("example", W / H, box, withBands({ left: 0, right: 0, top: 0, bottom: 0 }, bands, W, H), null, parts), W, H);
  const sizes = step.things.filter((t) => t.num !== undefined).map((t) => 2 * project(labelPoint(t), 2 * LABEL_RADIUS)!.r);
  return sizes.length ? Math.min(...sizes) : Infinity;
}

describe("the camera of the example on a phone held across", () => {
  it("holds each step part by part, and its numbers are hardly ever smaller than when it held the box of all the steps, and most a good deal larger", () => {
    let larger = 0;
    let count = 0;
    for (const [text, id] of CASES) {
      const steps = stepsOf(text, id);
      const all = extentOfSteps(steps)!;
      for (const [i, step] of steps.entries()) {
        const was = WAS[text][i];
        const now = least(step, PHONE, partsOfStep(step), all);
        if (now === Infinity) continue;
        // a long low row (9 − 4 at its first step) is held by the width, and the column of buttons at the left takes a little of it: such a step may lose a twentieth
        expect(now, `${text} ${id} step ${i + 1}`).toBeGreaterThanOrEqual(was * 0.95);
        count++;
        if (now >= was * 1.3) larger++;
      }
    }
    expect(larger / count).toBeGreaterThan(0.7);
  });

  it("holds every number of a step inside the part of the picture the page leaves free", () => {
    for (const [text, id] of CASES) {
      for (const [i, step] of stepsOf(text, id).entries()) {
        const parts = partsOfStep(step);
        const project = makeProjector(cameraFor("example", W / H, boxOfParts(parts)!, withBands({ left: 0, right: 0, top: 0, bottom: 0 }, PHONE, W, H), null, parts), W, H);
        for (const t of step.things.filter((thing) => thing.num !== undefined)) {
          const d = project(labelPoint(t), 2 * LABEL_RADIUS)!;
          const inside = d.x - d.r >= PHONE.left && d.x + d.r <= W && d.y - d.r >= PHONE.top && d.y + d.r <= H;
          expect(inside, `${text} ${id} step ${i + 1} number ${t.num}`).toBe(true);
        }
      }
    }
  });
});
