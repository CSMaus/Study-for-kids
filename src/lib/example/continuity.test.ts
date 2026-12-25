import { describe, expect, it } from "vitest";
import type { Look, Thing } from "@/world/example/scene";
import { writeExample, type Example } from "./example";
import { showingOf } from "./session";
import { THINGS, type Step } from "./steps";
import { WAYS } from "./ways";

/**
 * the things of a showing are the same things from step to step (the owner, 23.12.2026: "два шага показывают начальное значение, а потом заново перестраивают все" in every way of
 * division): both numbers are shown once, and the way goes on with those very things, which move and are not built anew. so between two steps a look never has things going and
 * new things of that look coming at once (a cube that crumbles from a bar or a bar that clicks from cubes is of another look), and no step shows the same as the step before it
 */
const SAMPLES: Example[] = [
  ...["9+4", "11+2", "7+13", "38+27", "99+99", "1+2+3+4", "7+7+7+7"].map((t): Example => ({ op: "add", terms: t.split("+").map(Number) })),
  ...[[9, 4], [15, 7], [20, 12], [33, 29], [52, 27], [48, 23], [100, 1]].map((terms): Example => ({ op: "sub", terms })),
  ...[[3, 4], [6, 4], [5, 4], [9, 9], [23, 4], [2, 3, 4]].map((terms): Example => ({ op: "mul", terms })),
  ...[[24, 4], [12, 3], [14, 3], [72, 3], [81, 9], [99, 9], [20, 5]].map((terms): Example => ({ op: "div", terms })),
];

const COUNTED_LOOKS: ReadonlySet<Look> = new Set<Look>(["cube", "ten", "hundred", "bunny", "cat", "carrot", "fish", "apple", "tile"]);
const sameScene = (a: Step, b: Step): boolean => {
  const key = (t: Thing) => `${t.id}@${t.at.map((v) => v.toFixed(2)).join(",")}#${t.num ?? ""}${t.tone}${t.answer ? "!" : ""}`;
  return a.things.map(key).sort().join("|") === b.things.map(key).sort().join("|");
};

/** the faults of one showing: a look built anew between two steps, a step that shows the same as the one before */
export function continuityFaults(steps: readonly Step[], where: string): string[] {
  const faults: string[] = [];
  for (let n = 1; n < steps.length; n++) {
    const before = steps[n - 1];
    const now = steps[n];
    const was = new Set(before.things.map((t) => t.id));
    const is = new Set(now.things.map((t) => t.id));
    for (const look of COUNTED_LOOKS) {
      const gone = before.things.filter((t) => t.look === look && !is.has(t.id)).length;
      const come = now.things.filter((t) => t.look === look && !was.has(t.id)).length;
      if (gone > 0 && come > 0) faults.push(`${where} step ${n + 1} (${now.say.key}): ${gone} ${look} gone and ${come} new`);
    }
    if (sameScene(before, now)) faults.push(`${where} step ${n + 1} (${now.say.key}): the same as the step before`);
  }
  return faults;
}

describe("the things of a showing", () => {
  it("stay the same things from step to step, and no step repeats the one before", () => {
    const faults: string[] = [];
    for (const ex of SAMPLES)
      for (const way of WAYS.filter((w) => w.op === ex.op && w.fits(ex)))
        for (const things of way.things ? THINGS : (["blocks"] as const)) faults.push(...continuityFaults(showingOf(way, ex, things), `${way.id} ${writeExample(ex)} ${things}`));
    expect(faults.slice(0, 40)).toEqual([]);
  });
});
