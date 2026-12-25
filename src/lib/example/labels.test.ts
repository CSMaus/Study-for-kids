import { describe, expect, it } from "vitest";
import { writeExample, type Example } from "./example";
import { HEAD_CLEAR, MANY_NUMBERS, clearHeads, countThings, declutterSteps } from "./labels";
import { THINGS } from "./steps";
import { WAYS } from "./ways";

/**
 * the numbers over a scene are never taken off by how they would touch (the owner, 23.12.2026: an earlier rule here took off the smaller of two numbers that would touch, as a made up
 * camera saw them, and a floor seen at a low angle lost half its count). what a way numbered keeps its number; what it left bare is counted on; a count of more than MANY_NUMBERS is
 * written by its rows (the owner, 24.12.2026)
 */
const SAMPLES: Example[] = [
  ...["7+7", "9+4", "38+27", "99+99", "1+2+3+4", "15+3", "90+90"].map((t): Example => ({ op: "add", terms: t.split("+").map(Number) })),
  ...[[15, 7], [100, 1], [52, 27], [12, 6], [13, 9]].map((terms): Example => ({ op: "sub", terms })),
  ...[[9, 9], [3, 4], [23, 4], [2, 3, 4], [10, 10]].map((terms): Example => ({ op: "mul", terms })),
  ...[[81, 9], [99, 9], [12, 3], [72, 3], [14, 3], [100, 10]].map((terms): Example => ({ op: "div", terms })),
];

describe("the numbers over a scene", () => {
  it("keep every number a way gave, for every way", () => {
    for (const ex of SAMPLES) {
      for (const way of WAYS.filter((w) => w.op === ex.op && w.fits(ex))) {
        for (const things of way.things ? THINGS.slice(0, 2) : (["blocks"] as const)) {
          const raw = way.steps(ex, things);
          declutterSteps(raw).forEach((step, n) => {
            step.things.forEach((t, i) => {
              const was = raw[n].things[i];
              if (was.num !== undefined) expect(t.num, `${way.id} ${writeExample(ex)} ${things} step ${n} ${t.id}`).toBe(was.num);
            });
          });
        }
      }
    }
  });

  it("count on what a way left bare: the ends of rows 6, 12 make 1 … 12; a share counts apart from the pile", () => {
    const at: [number, number, number] = [0, 1, 0];
    const row = Array.from({ length: 12 }, (_, i) => ({ id: `c${i}`, look: "cube" as const, tone: "a" as const, at, ...(i % 6 === 5 ? { num: i + 1 } : {}) }));
    expect(countThings(row).map((t) => t.num)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    const shared = [
      { id: "p0", look: "cube" as const, tone: "b" as const, at },
      { id: "s0", look: "cube" as const, tone: "b" as const, at, group: 0, num: 1 },
      { id: "p1", look: "cube" as const, tone: "b" as const, at },
      { id: "keeper", look: "bunny" as const, tone: "a" as const, at, value: 0 },
    ];
    expect(countThings(shared).map((t) => t.num)).toEqual([1, 1, 2, undefined]);
  });

  it("a big count is numbered by its rows: the first row whole, then the end of each row, and the whole at the last", () => {
    const wall = Array.from({ length: 81 }, (_, i) => ({ id: `c${i}`, look: "cube" as const, tone: "a" as const, at: [i % 9, 1 + Math.floor(i / 9), 0] as [number, number, number] }));
    const [step] = declutterSteps([{ things: wall, say: { key: "x" } }]);
    const nums = step.things.map((t) => t.num).filter((n) => n !== undefined);
    expect(nums).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 18, 27, 36, 45, 54, 63, 72, 81]);
    // a small count keeps every number
    const small = declutterSteps([{ things: wall.slice(0, MANY_NUMBERS), say: { key: "x" } }])[0];
    expect(small.things.every((t) => t.num !== undefined)).toBe(true);
  });

  it("a word on the ground stands clear in front of the things over it, and two words never on one place", () => {
    const row = Array.from({ length: 4 }, (_, i) => ({ id: `c${i}`, look: "cube" as const, tone: "a" as const, at: [i, 1, 2] as const }));
    const step = { things: row, say: { key: "x" }, heads: [{ key: "a", at: [1, 0, 2.5] as const }, { key: "b", at: [1.5, 0, 2.5] as const }, { key: "c", at: [1, 0, 2.5] as const }] };
    const heads = clearHeads(step).heads ?? [];
    for (const h of heads) expect(h.at[2]).toBeGreaterThanOrEqual(2.5 + HEAD_CLEAR - 1e-9);
    const zs = heads.map((h) => h.at[2]).sort((p, q) => p - q);
    for (let i = 1; i < zs.length; i++) expect(zs[i] - zs[i - 1]).toBeGreaterThan(1.2);
  });
});
