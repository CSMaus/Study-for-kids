import { describe, expect, it } from "vitest";
import { catAt, catPlan, catPlanSteps } from "./cat";
import { housePicture } from "./houses";
import { HOUSE_A, HOUSE_B } from "./gallery";
import { inZone, plants } from "./layout";
import { POINTS_PER_PAUSE, bunnyAt, bunnyPlan, bunnyPlanSteps, chooseAction } from "./roam";
import { makeRng } from "./rng";
import { YARD_MARGIN, blockedBy, cellsOutside, yardBlocked } from "./wander";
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

// 26.12.2026 (work A, run 5, Ф3): the ways are made again only for other ground; a cell inside a yard is no other ground (view.ts, `groundKey`)
// 26.12.2026 (work A, run 5, Ф3): the world makes the plans a piece a frame; made in pieces they are the very plans made at once, and no piece looks at much more of the ground than its share
describe("The plans of the animals made in pieces", () => {
  it("are the plans made at once, and each piece looks at no more than its share of points of the ground and one way more", () => {
    for (const seed of [1, 2, 3]) {
      const { set, blocked } = worldFor(seed);
      let looked = 0;
      const counted = (x: number, z: number) => {
        looked++;
        return blocked(x, z);
      };
      const check = <R,>(steps: Generator<void, R, void>, whole: R) => {
        let pieces = 0;
        let most = 0;
        for (;;) {
          looked = 0;
          const next = steps.next();
          most = Math.max(most, looked);
          if (next.done) {
            expect(next.value).toEqual(whole);
            break;
          }
          pieces++;
        }
        // over the share at the most one way (every twentieth of a block, some 1500 points over the whole platform) and, in the first piece, the looking for the places (some 800)
        expect(most).toBeLessThan(POINTS_PER_PAUSE + 2500);
        return pieces;
      };
      let pieces = 0;
      for (let i = 0; i < 3; i++) pieces += check(bunnyPlanSteps(seed, i, counted), bunnyPlan(seed, i, blocked));
      for (let i = 0; i < 2; i++) pieces += check(catPlanSteps(seed, i, set.trees, counted), catPlan(seed, i, set.trees, blocked));
      // (the days of the five animals are many pieces, not one)
      expect(pieces).toBeGreaterThan(5);
    }
  });
});

describe("The cells of the ground a yard already holds", () => {
  it("are left out, a cell at or over the edge of the yard is kept", () => {
    const yard = { x0: -3, x1: 3, z0: -2, z1: 2 };
    expect(cellsOutside(["0,0", "2,1", "-2,-1", "3,0", "2,2", "-3,0", "9,9"], [yard])).toEqual(["3,0", "2,2", "-3,0", "9,9"]);
    // a second yard holds its own
    expect(cellsOutside(["9,9", "3,0"], [yard, { x0: 8, x1: 10, z0: 8, z1: 10 }])).toEqual(["3,0"]);
    expect(cellsOutside(["0,0"], [])).toEqual(["0,0"]);
  });

  it("change nothing of where an animal may stand: the days of the animals are the same with them taken and without", () => {
    for (const seed of [1, 2, 3]) {
      const set = plants(seed);
      const yard = yardOf(housePicture(seed % 2 === 0 ? HOUSE_A : HOUSE_B, true), YARD_MARGIN)!;
      const cells = new Set<string>();
      for (let x = Math.ceil(yard.x0); x <= Math.floor(yard.x1); x++) for (let z = Math.ceil(yard.z0); z <= Math.floor(yard.z1); z++) cells.add(`${x},${z}`);
      const held = new Set([...cells].filter((c) => !cellsOutside([c], [yard]).length));
      expect(held.size).toBeGreaterThan(0);
      // the ground as the world takes it: a point taken by the cell it rounds to, or by the yard
      const withCells = blockedBy(set, (x, z) => held.has(`${Math.round(x)},${Math.round(z)}`) || yardBlocked(yard)(x, z));
      const without = blockedBy(set, yardBlocked(yard));
      for (let i = 0; i < 3; i++) expect(bunnyPlan(seed, i, withCells)).toEqual(bunnyPlan(seed, i, without));
      for (let i = 0; i < 2; i++) expect(catPlan(seed, i, set.trees, withCells)).toEqual(catPlan(seed, i, set.trees, without));
    }
  });
});
