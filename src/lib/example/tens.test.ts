import { describe, expect, it } from "vitest";
import { valueOf, type Thing } from "@/world/example/scene";
import { answerOf, writeExample, type Example } from "./example";
import { declutterSteps } from "./labels";
import * as S from "./session";
import { THINGS, type Step } from "./steps";
import { WAYS, wayById } from "./ways";

const sub = (a: number, b: number): Example => ({ op: "sub", terms: [a, b] });
const keys = (steps: readonly Step[]) => steps.map((s) => s.say.key);
const value = (things: readonly Thing[]) => things.reduce((s, t) => s + valueOf(t), 0);
const ofTone = (things: readonly Thing[], tone: string) => things.filter((t) => t.tone === tone);

/** every example of taking away a child can type that the way of ice and fire fits, and a spread of them */
function subtractions(): Example[] {
  const out: Example[] = [];
  for (let a = 10; a <= 100; a++) for (let b = 1; b <= a; b += a > 40 ? 3 : 1) out.push(sub(a, b));
  return out;
}

/** a split line says what it splits: its hundreds, tens and ones add up to the number */
function checkSplit(step: Step, n: number, label: string) {
  const p = step.say.params ?? {};
  expect(p.n, label).toBe(n);
  expect(Number(p.hh) + Number(p.tt) + Number(p.o), label).toBe(n);
}

describe("the ways with tens", () => {
  it("split the numbers they use into tens and ones at their first steps, with the line saying so", () => {
    const samples: Example[] = [
      { op: "add", terms: [38, 27] },
      { op: "add", terms: [9, 4, 15] },
      { op: "add", terms: [99, 99] },
      sub(20, 12),
      sub(33, 29),
      sub(100, 1),
      { op: "mul", terms: [23, 4] },
      { op: "mul", terms: [4, 30] },
      { op: "div", terms: [72, 3] },
      { op: "div", terms: [100, 4] },
    ];
    for (const ex of samples) {
      for (const way of WAYS.filter((w) => w.tens && w.op === ex.op && w.fits(ex))) {
        const steps = way.steps(ex, "blocks");
        const label = `${way.id} ${writeExample(ex)}`;
        const splits = steps.filter((s) => /^(split|subBorrow\.ice|subBorrow\.fire)\./.test(s.say.key));
        // the numbers split are the numbers of two figures the way lays out, and they come before anything is added, taken, cut or dealt
        const numbers = way.id === "mulCut" ? [Math.max(...ex.terms)] : way.id === "divTens" ? [ex.terms[0]] : ex.terms;
        expect(splits.map((s) => s.say.params?.n), label).toEqual(numbers);
        splits.forEach((s, i) => checkSplit(s, numbers[i], label));
        const last = steps.indexOf(splits[splits.length - 1]);
        expect(last, label).toBeLessThanOrEqual(numbers.length);
      }
    }
  });

  it("take away by ice and fire: the pairs gone are the number taken, the ice left is the answer, in the order of the book", () => {
    const way = wayById("subBorrow");
    if (!way) throw new Error("subBorrow");
    for (const ex of subtractions().filter((e) => way.fits(e))) {
      const [a, b] = ex.terms;
      const steps = way.steps(ex, "blocks");
      const label = writeExample(ex);
      checkSplit(steps[0], a, label);
      checkSplit(steps[1], b, label);
      expect(value(ofTone(steps[0].things, "ice")), label).toBe(a);
      expect(value(ofTone(steps[1].things, "fire")), label).toBe(b);
      // what goes in steam goes in pairs, a fire for an ice of the same worth, and all of it is the number taken
      let iceGone = 0;
      let fireGone = 0;
      steps.forEach((step, n) => {
        if (step.leave !== "steam") return;
        const now = new Set(step.things.map((t) => t.id));
        const gone = steps[n - 1].things.filter((t) => !now.has(t.id));
        const ice = ofTone(gone, "ice");
        const fire = ofTone(gone, "fire");
        expect(ice.length, `${label} step ${n}`).toBe(fire.length);
        for (const f of fire) expect(ice.some((i) => i.order === f.order && valueOf(i) === valueOf(f)), `${label} step ${n} ${f.id}`).toBe(true);
        iceGone += value(ice);
        fireGone += value(fire);
      });
      expect(iceGone, label).toBe(b);
      expect(fireGone, label).toBe(b);
      const end = steps[steps.length - 1];
      expect(value(ofTone(end.things, "ice")), label).toBe(answerOf(ex).value);
      expect(ofTone(end.things, "fire"), label).toEqual([]);
      expect(end.say.params, label).toEqual({ a, b, c: a - b });
      // the order: the tens meet first, then the ones; a ten crumbles only when fire ones are left with no ice ones
      const order = keys(steps).filter((k) => /Meet|crumble|short/.test(k));
      const tensAt = order.indexOf("subBorrow.tensMeet");
      const onesAt = order.indexOf("subBorrow.onesMeet");
      if (tensAt >= 0 && onesAt >= 0) expect(tensAt, label).toBeLessThan(onesAt);
      const crumbles = b % 10 > a % 10;
      expect(keys(steps).includes("subBorrow.crumble"), label).toBe(crumbles);
      if (crumbles) expect(keys(steps).indexOf("subBorrow.short"), label).toBeLessThan(keys(steps).indexOf("subBorrow.crumble"));
    }
  });

  it("show 20 − 12 and 33 − 29 step by step as the owner wrote them", () => {
    const way = wayById("subBorrow");
    if (!way) throw new Error("subBorrow");
    expect(keys(way.steps(sub(20, 12), "blocks"))).toEqual([
      "subBorrow.ice.tens",
      "subBorrow.fire.tens",
      "subBorrow.tensMeet",
      "subBorrow.tensGone",
      "subBorrow.short",
      "subBorrow.crumble",
      "subBorrow.onesMeet",
      "subBorrow.onesGone",
      "subBorrow.end",
    ]);
    const steps = way.steps(sub(33, 29), "blocks");
    expect(keys(steps)).toEqual([
      "subBorrow.ice.tens",
      "subBorrow.fire.tens",
      "subBorrow.tensMeet",
      "subBorrow.tensGone",
      "subBorrow.onesMeet",
      "subBorrow.onesGone",
      "subBorrow.short",
      "subBorrow.crumble",
      // a fire one stands on top of its ice one, so the ones meet a row of the ice wall at a time (five across): five, then one
      "subBorrow.onesMeet",
      "subBorrow.onesGone",
      "subBorrow.onesMeet",
      "subBorrow.onesGone",
      "subBorrow.end",
    ]);
    expect(steps.map((s) => s.say.params)).toEqual([
      { n: 33, h: 0, t: 3, o: 3, hh: 0, tt: 30 },
      { n: 29, h: 0, t: 2, o: 9, hh: 0, tt: 20 },
      { n: 2 },
      { have: 3, need: 2, left: 1 },
      { n: 3 },
      { have: 3, need: 3, left: 0 },
      { fire: 6 },
      { t: 0, o: 10 },
      { n: 5 },
      { have: 10, need: 5, left: 5 },
      { n: 1 },
      { have: 5, need: 1, left: 4 },
      { a: 33, b: 29, c: 4 },
    ]);
    // the columns: the tens at the left of the ones, and the words of the columns on the ground in front
    const heads = steps[0].heads ?? [];
    expect(heads.map((h) => h.key)).toEqual(["tens", "ones"]);
    expect(heads[0].at[0]).toBeLessThan(heads[1].at[0]);
    const bars = steps[0].things.filter((t) => t.look === "ten" && t.tone === "ice");
    const ones = steps[0].things.filter((t) => t.look === "cube" && t.tone === "ice");
    expect(Math.max(...bars.map((t) => t.at[0]))).toBeLessThan(Math.min(...ones.map((t) => t.at[0])));
  });

  it("add in two colours, and ten cubes of both numbers click into a bar of both colours", () => {
    const way = wayById("addTens");
    if (!way) throw new Error("addTens");
    const steps = way.steps({ op: "add", terms: [38, 27] }, "blocks");
    checkSplit(steps[0], 38, "38");
    checkSplit(steps[1], 27, "27");
    expect(new Set(steps[1].things.map((t) => t.tone))).toEqual(new Set(["a", "b"]));
    const end = steps[steps.length - 1].things;
    const mixed = end.filter((t) => t.cells);
    expect(mixed).toHaveLength(1);
    expect(new Set(mixed[0].cells)).toEqual(new Set(["a", "b"]));
    expect(value(end)).toBe(65);
  });

  it("meet only the cube and the bar before an example with no hundred, and the plate too before one with a hundred", () => {
    const count = (s: S.Session) => S.stepsOf(s).filter((step) => step.say.key.startsWith("intro.")).map((step) => step.say.key);
    const low = S.start(S.newSession(), sub(20, 12), "subBorrow");
    expect(low.intro).toBe(true);
    expect(count(low)).not.toContain("intro.hundred");
    expect(count(low)).toContain("intro.ten");
    const high = S.start(S.newSession(), { op: "add", terms: [99, 99] }, "addTens");
    expect(count(high)).toContain("intro.hundred");
    const ending = S.start(S.newSession(), sub(100, 1), "subBorrow");
    expect(count(ending)).toContain("intro.hundred");
  });
});

describe("the numbers over the things", () => {
  /** what a count belongs to: the share it was given to, else the number it is part of (by the colour of its things: the ice, the fire, the first number, the second) */
  const groupOf = (t: Thing, step: Step): string => {
    // ice and fire that meet are one pair while they meet (a step that goes on by itself): the number of the ice stands over both
    if (step.auto && t.order !== undefined && (t.tone === "ice" || t.tone === "fire")) return "pairs";
    // the tiles of a number line are one line, whatever colour a tile is lit
    if (t.look === "tile") return "line";
    return t.group !== undefined ? `g${t.group}` : t.rest ? "rest" : t.tone === "ten" || t.tone === "hundred" ? "a" : t.tone;
  };

  it("stay on what they count from step to step: a number that has a count keeps one while it is there", () => {
    const samples: Example[] = [
      sub(33, 29),
      sub(20, 12),
      sub(52, 27),
      sub(48, 23),
      sub(100, 1),
      sub(15, 7),
      { op: "add", terms: [38, 27] },
      { op: "add", terms: [9, 4] },
      { op: "add", terms: [99, 99] },
      { op: "add", terms: [3, 5, 3, 5] },
      // multiplication and division are shown anew once the owner chooses how (.local/sandbox-ideas.md); their counts are held to this then
    ];
    const lost = new Set<string>();
    for (const ex of samples) {
      for (const way of WAYS.filter((w) => w.op === ex.op && w.fits(ex))) {
        for (const things of way.things ? THINGS.slice(0, 1) : (["blocks"] as const)) {
          const steps = declutterSteps(way.steps(ex, things));
          for (let n = 1; n < steps.length; n++) {
            const before = new Map<string, boolean>();
            for (const t of steps[n - 1].things) if (t.num !== undefined) before.set(groupOf(t, steps[n - 1]), true);
            // a group that stays is the things that stay where they were; things that go elsewhere (join, turn, are packed) make another group, which counts anew
            const was = new Map(steps[n - 1].things.map((t) => [t.id, t] as const));
            const after = new Map<string, { any: boolean; signed: boolean }>();
            for (const t of steps[n].things) {
              const old = was.get(t.id);
              if (!old || old.at.some((v, k) => Math.abs(v - t.at[k]) > 1e-6)) continue;
              const key = groupOf(t, steps[n]);
              const g = after.get(key) ?? { any: false, signed: false };
              after.set(key, { any: true, signed: g.signed || t.num !== undefined });
            }
            for (const [group] of before) {
              const now = after.get(group);
              if (!now?.any) continue;
              if (!now.signed) lost.add(`${way.id} ${writeExample(ex)} ${things} step ${n}: the count of ${group} went`);
            }
          }
        }
      }
    }
    expect([...lost]).toEqual([]);
  });
});
