import { describe, expect, it } from "vitest";
import { GROUND, sizeOf, type Thing } from "@/world/example/scene";
import { cube } from "./layout";
import { parseExample } from "./example";
import { declutterSteps, signProjector, signsTouch } from "./labels";
import { showingOf } from "./session";
import { MOST_GAP, widestGap } from "./spread";
import { THINGS, boxOfParts, showingParts } from "./steps";
import { waysFor } from "./ways";

/**
 * the things of one step stand together (the owner, 24.12.2026): the heaps of a step are at most 2 blocks apart, so an example is read at one look on 1280 and on 844. the browser
 * measures the drawn scene too (scripts/browser/sandbox-example.mjs, "solve", the line "разрыв"); this measures the steps as data, every way of every example the check walks
 */
const EXAMPLES = ["9+4", "7+7", "11+2", "7+13", "17+13", "38+27", "99+99", "1+2+3+4", "7+7+7+7", "9-4", "15-7", "20-12", "33-29", "52-27", "48-23", "100-1", "3*4", "5*4", "6*4", "9*9", "23*4", "2*3*4", "12:3", "14:3", "24:4", "20:5", "72:3", "81:9", "99:9", "24:2", "25:4", "10:5", "60:6", "65:6", "18:3", "7:2", "2:2"];

/** the box of a thing as it stands, unturned (the fire and the ice are cubes and bars) */
const boxOf = (t: Thing) => {
  const [w, h, d] = sizeOf(t);
  return { x: [t.at[0] - w / 2, t.at[0] + w / 2], y: [t.at[1] - h / 2, t.at[1] + h / 2], z: [t.at[2] - d / 2, t.at[2] + d / 2] };
};
const overlap = (a: readonly number[], b: readonly number[]) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 0.05;
const touch = (a: readonly number[], b: readonly number[]) => Math.abs(a[0] - b[1]) < 0.05 || Math.abs(b[0] - a[1]) < 0.05;

/**
 * the fire of taking away does not hang in the air over the ice (48 − 23, the owner's list of 24.12.2026: "огонь стоит над льдом"; the fire of the window hung 2.5 blocks in front
 * of the wall as high as the window, and its numbers lay over the numbers of the ice): a fire thing stands on the ground, on top of a thing, or face to face against one; and in a
 * step that stands (not one that goes on by itself) no number of the fire lies on a number of the ice, as the camera holding the showing sees them
 */
/** two numbers lie on each other when their circles come closer than this part of their radii together: the cubes of one tower touch at the edge, as the browser's check has it */
const SIGN_ROOM = 0.9;

describe("the fire of taking away", () => {
  const SUBS = EXAMPLES.filter((t) => t.includes("-"));
  it("stands on something, never in the air, and its numbers never lie on the numbers of the ice in a step that stands", () => {
    const faults: string[] = [];
    for (const text of SUBS) {
      const parsed = parseExample(text);
      if (!parsed.ok) throw new Error(text);
      for (const way of waysFor(parsed.example)) {
        const steps = declutterSteps(showingOf(way, parsed.example, "blocks"));
        const box = boxOfParts(showingParts(steps));
        if (!box) continue;
        const project = signProjector(box);
        steps.forEach((step, i) => {
          const where = `${text} ${way.id} step ${i + 1} (${step.say.key})`;
          const fire = step.things.filter((t) => t.tone === "fire");
          for (const f of fire) {
            const fb = boxOf(f);
            const onGround = Math.abs(fb.y[0] - GROUND) < 0.05;
            const held = step.things.some((o) => {
              if (o === f) return false;
              const ob = boxOf(o);
              const onTop = Math.abs(fb.y[0] - ob.y[1]) < 0.05 && overlap(fb.x, ob.x) && overlap(fb.z, ob.z);
              const against = overlap(fb.y, ob.y) && ((touch(fb.x, ob.x) && overlap(fb.z, ob.z)) || (touch(fb.z, ob.z) && overlap(fb.x, ob.x)));
              return onTop || against;
            });
            if (!onGround && !held) faults.push(`${where}: ${f.id} in the air at ${f.at.join(",")}`);
          }
          if (step.auto) return;
          const ice = step.things.filter((t) => t.tone === "ice" && t.num !== undefined);
          for (const f of fire.filter((t) => t.num !== undefined)) for (const c of ice) if (signsTouch(f, c, project, SIGN_ROOM)) faults.push(`${where}: the number of ${f.id} on the number of ${c.id}`);
        });
      }
    }
    expect(faults.slice(0, 20).join("\n")).toBe("");
  });
});

describe("the widest gap of a step", () => {
  it("is the longest link that joins all the things, not the gap of their shadows on one axis", () => {
    expect(widestGap([])).toBe(0);
    expect(widestGap([cube("a", "a", [0, 1, 0]), cube("b", "a", [1, 1, 0])])).toBe(0);
    expect(widestGap([cube("a", "a", [0, 1, 0]), cube("b", "a", [3, 1, 0])])).toBe(2);
    // a chain of heaps two apart is joined link by link
    expect(widestGap([cube("a", "a", [0, 1, 0]), cube("b", "a", [3, 1, 0]), cube("c", "a", [6, 1, 0])])).toBe(2);
    // apart along the slant: the gap is straight across the empty ground
    expect(widestGap([cube("a", "a", [0, 1, 0]), cube("b", "a", [4, 1, 4])])).toBeCloseTo(Math.hypot(3, 3));
  });

  it(`is at most ${MOST_GAP} blocks in every step of every way of every example`, () => {
    const wide: string[] = [];
    for (const text of EXAMPLES) {
      const parsed = parseExample(text);
      if (!parsed.ok) throw new Error(text);
      for (const way of waysFor(parsed.example))
        for (const things of way.things ? THINGS : (["blocks"] as const))
          for (const [i, step] of declutterSteps(showingOf(way, parsed.example, things)).entries()) {
            const gap = widestGap(step.things);
            if (gap > MOST_GAP + 0.01) wide.push(`${text} ${way.id} ${things} step ${i + 1}: ${gap.toFixed(2)}`);
          }
    }
    expect(wide.join("\n")).toBe("");
  });
});
