import { describe, expect, it } from "vitest";
import { labelPoint } from "@/world/example/scene";
import { writeExample, type Example } from "./example";
import { bothStep, showsAll } from "./both";
import { MANY_NUMBERS, declutterSteps, isCounted } from "./labels";
import { showingOf } from "./session";
import { THINGS } from "./steps";
import { WAYS } from "./ways";

/**
 * every counted thing has its number at every step of every way, and the counts go on without a gap (the owner, 23.12.2026: 11 + 2 by towers read 1, 3, 5 … and "10" in the
 * air; a division added cubes with no numbers at all). the steps are taken as the page takes them (session.ts stepsOf)
 */
const SAMPLES: Example[] = [];
for (let a = 1; a <= 19; a++) for (let b = 1; a + b <= 20; b++) SAMPLES.push({ op: "add", terms: [a, b] });
SAMPLES.push(
  ...["38+27", "99+99", "1+2+3+4", "3+5+3+5", "7+7+7+7"].map((t): Example => ({ op: "add", terms: t.split("+").map(Number) })),
  ...[[15, 7], [52, 27], [12, 6], [100, 1], [20, 12], [33, 29], [13, 9]].map((terms): Example => ({ op: "sub", terms })),
  ...[[6, 4], [3, 4], [23, 4], [9, 9], [2, 3, 4], [10, 10], [7, 7]].map((terms): Example => ({ op: "mul", terms })),
  ...[[24, 4], [12, 3], [14, 3], [72, 3], [81, 9], [99, 9], [100, 10], [20, 5]].map((terms): Example => ({ op: "div", terms })),
);

describe("the numbers on the things", () => {
  it("are on every counted thing at every step, and each count goes 1, 2, 3 without a gap", () => {
    const faults: string[] = [];
    for (const ex of SAMPLES) {
      for (const way of WAYS.filter((w) => w.op === ex.op && w.fits(ex))) {
        for (const things of way.things ? THINGS : (["blocks"] as const)) {
          declutterSteps(showingOf(way, ex, things)).forEach((step, n) => {
            const where = `${way.id} ${writeExample(ex)} ${things} step ${n + 1} (${step.say.key})`;
            const all = step.things.filter(isCounted);
            // a count of more than MANY_NUMBERS is written by its rows (labels.ts, `thinCount`; the owner, 24.12.2026): its last number is its whole, and it is not checked one by one
            const keyOf = (t: (typeof all)[number]) => (t.group !== undefined ? `g${t.group}` : "all");
            const sizes = new Map<string, number>();
            for (const t of all) sizes.set(keyOf(t), (sizes.get(keyOf(t)) ?? 0) + 1);
            for (const [key, size] of sizes) {
              if (size <= MANY_NUMBERS) continue;
              const most = Math.max(...all.filter((t) => keyOf(t) === key).map((t) => t.num ?? 0));
              if (most !== size) faults.push(`${where}: a big count of ${size} ends at ${most}`);
            }
            const counted = all.filter((t) => (sizes.get(keyOf(t)) ?? 0) <= MANY_NUMBERS);
            const bare = counted.filter((t) => t.num === undefined);
            if (bare.length) faults.push(`${where}: ${bare.length} of ${counted.length} without a number`);
            // a bar counts ten and a plate a hundred: 10, 20 on the bars, then 21, 22 on the cubes
            const tens = step.things.filter((t) => (t.look === "ten" || t.look === "hundred") && t.num !== undefined);
            const nums = new Set([...counted, ...tens].map((t) => t.num as number));
            for (const t of tens) for (let v = t.num as number; v > (t.num as number) - (t.look === "ten" ? 10 : 100) && v > 0; v--) nums.add(v);
            const gap = [...nums].filter((v) => v > 1 && !nums.has(v - 1));
            if (gap.length) faults.push(`${where}: no ${gap.map((v) => v - 1).join(", ")} before ${gap.join(", ")}`);
          });
        }
      }
    }
    expect(faults.slice(0, 30)).toEqual([]);
  });

  it("of both numbers of the example stand on the scene as things from the first step, each with its word (both.ts)", () => {
    const faults: string[] = [];
    for (const ex of SAMPLES) {
      for (const way of WAYS.filter((w) => w.op === ex.op && w.fits(ex))) {
        for (const things of way.things ? THINGS : (["blocks"] as const)) {
          const first = showingOf(way, ex, things)[0];
          const where = `${way.id} ${writeExample(ex)} ${things}`;
          if (!showsAll(first, ex)) faults.push(`${where}: the first step does not show every number or its words do not name them`);
        }
      }
    }
    expect(faults.slice(0, 30)).toEqual([]);
  });

  it("of the first step of both numbers: each group says its number on the ground", () => {
    for (const ex of [{ op: "add", terms: [9, 4] }, { op: "sub", terms: [33, 29] }, { op: "mul", terms: [6, 4] }, { op: "div", terms: [24, 4] }] as Example[]) {
      const step = bothStep(ex, "blocks");
      expect(step.heads?.map((h) => h.params?.n)).toEqual(ex.op === "mul" ? [6, 4] : ex.terms);
      expect(showsAll(step, ex)).toBe(true);
    }
  });

  it("of a cube stand on the cube itself, so in a tower each number is on its own cube", () => {
    const at = labelPoint({ id: "c", look: "cube", tone: "a", at: [2, 5, 0] });
    expect(at[0]).toBe(2);
    expect(at[1]).toBe(5);
    expect(at[2]).toBeGreaterThan(0.5);
    expect(at[2]).toBeLessThan(0.7);
  });
});
