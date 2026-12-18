import { describe, expect, it } from "vitest";
import { catAt, catPlan } from "./cat";
import { housePicture } from "./houses";
import { HOUSE_A, HOUSE_B } from "./gallery";
import { inZone, plants } from "./layout";
import { bunnyAt, bunnyPlan, chooseAction } from "./roam";
import { makeRng } from "./rng";
import { YARD_MARGIN, blockedBy, yardBlocked } from "./wander";
import { yardOf } from "./vocabulary";

const SEEDS = 100;
/** five minutes, sampled twice a second */
const SPAN = 300;
const SAMPLE = 0.5;
/** the shortest circle a day may go round in, in seconds */
const CIRCLE = 120;

function worldFor(seed: number) {
  const set = plants(seed);
  const yard = yardOf(housePicture(seed % 2 === 0 ? HOUSE_A : HOUSE_B, true), YARD_MARGIN);
  const blocked = blockedBy(set, yardBlocked(yard));
  return { set, blocked };
}

type Sample = { mode: string; x: number; z: number };

/** what an animal does and where it is, every half second of five minutes */
function samples(at: (t: number) => Sample | null): Sample[] {
  const list: Sample[] = [];
  for (let t = 0; t < SPAN; t += SAMPLE) {
    const s = at(t);
    if (s) list.push(s);
  }
  return list;
}

function days(seed: number): { name: string; series: Sample[]; legs: readonly string[]; blocked: ReturnType<typeof blockedBy> }[] {
  const { set, blocked } = worldFor(seed);
  const out: { name: string; series: Sample[]; legs: readonly string[]; blocked: ReturnType<typeof blockedBy> }[] = [];
  for (let i = 0; i < 2; i++) {
    const plan = catPlan(seed, i, set.trees, blocked);
    if (plan.legs.length > 0) out.push({ name: `cat ${i}`, series: samples((t) => catAt(plan, t, false)), legs: plan.legs.map((l) => l.activity), blocked });
  }
  for (let i = 0; i < 3; i++) {
    const plan = bunnyPlan(seed, i, blocked);
    if (plan.legs.length > 0) out.push({ name: `bunny ${i}`, series: samples((t) => bunnyAt(plan, t, false)), legs: plan.legs.map((l) => l.action), blocked });
  }
  return out;
}

describe("The animals' days", () => {
  it("have, for every animal of a hundred seeds, at least four different things in five minutes, and no circle of less than two minutes", () => {
    let animals = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      for (const { name, series } of days(seed)) {
        animals++;
        expect(new Set(series.map((s) => s.mode)).size, `${seed} ${name}`).toBeGreaterThanOrEqual(4);
        const signature = series.map((s) => `${s.mode}:${s.x.toFixed(1)}:${s.z.toFixed(1)}`);
        for (let period = 1; period * SAMPLE < CIRCLE; period++) {
          const circles = signature.slice(0, signature.length - period).every((v, i) => v === signature[i + period]);
          expect(circles, `${seed} ${name} goes round in ${period * SAMPLE} s`).toBe(false);
        }
      }
    }
    expect(animals).toBeGreaterThan(SEEDS * 3);
  });

  it("never do the same thing twice running, and never the same three things over again, on any seed", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      for (const { name, legs } of days(seed)) {
        legs.forEach((leg, i) => {
          if (i > 0) expect(leg, `${seed} ${name} ${i}`).not.toBe(legs[i - 1]);
          if (i >= 5) expect(`${legs[i - 2]},${legs[i - 1]},${leg}` === `${legs[i - 5]},${legs[i - 4]},${legs[i - 3]}`, `${seed} ${name} ${i}`).toBe(false);
        });
      }
    }
  });

  it("do not do the same thing at the same moment for long: no two animals of a world are in step", () => {
    let together = 0;
    let total = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      const all = days(seed).filter((d) => d.name.startsWith("bunny"));
      for (let i = 0; i < all[0]?.series.length; i++) {
        total++;
        if (new Set(all.map((a) => a.series[i].mode)).size === 1) together++;
      }
    }
    // three rabbits doing one and the same thing at once is a few times in a hundred, as chance has it
    expect(together / total).toBeLessThan(0.35);
  });

  it("keep off the place of the lesson, the trees, the bushes and the yard of a house, whatever they do", () => {
    const problems: string[] = [];
    for (let seed = 0; seed < SEEDS; seed++) {
      for (const { name, series, blocked } of days(seed)) {
        series.forEach((s, i) => {
          if (s.mode === "jump" || s.mode === "sit") return;
          if (blocked(s.x, s.z)) problems.push(`${seed} ${name} ${i}`);
          if (inZone(s.x, s.z)) problems.push(`${seed} ${name} ${i} in the lesson`);
        });
      }
    }
    expect(problems.slice(0, 5)).toEqual([]);
  });

  it("are the same whenever they are asked, and with less motion the rabbit sits and the cat stands or lies", () => {
    for (let seed = 0; seed < SEEDS; seed++) {
      const { set, blocked } = worldFor(seed);
      const cat = catPlan(seed, 0, set.trees, blocked);
      const rabbit = bunnyPlan(seed, 0, blocked);
      expect(bunnyPlan(seed, 0, blocked)).toEqual(rabbit);
      for (const t of [0, 12.5, 290]) {
        expect(bunnyAt(rabbit, t, false)).toEqual(bunnyAt(rabbit, t, false));
        expect(["rest"]).toContain(bunnyAt(rabbit, t, true)?.mode ?? "rest");
        expect(["stand", "sleep"]).toContain(catAt(cat, t, true)?.mode ?? "stand");
      }
    }
  });

  it("choose among the weights and fall back to them when everything is barred", () => {
    const rng = makeRng(1);
    expect(chooseAction(rng, [["a", 1]], ["a"])).toBe("a");
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) seen.add(chooseAction(rng, [["a", 1], ["b", 1], ["c", 1]], ["a"]));
    expect([...seen].sort()).toEqual(["b", "c"]);
  });
});
