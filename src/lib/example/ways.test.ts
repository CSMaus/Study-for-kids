import { describe, expect, it } from "vitest";
import { GROUND, TEN, TILE_SIZE, sizeOf, valueOf, type Thing } from "@/world/example/scene";
import { answerOf, parseExample, writeExample, type Example } from "./example";
import { introSteps } from "./intro";
import { THINGS, type Step, type Things, type Way } from "./steps";
import { WAYS, waysFor } from "./ways";

const read = (text: string): Example => {
  const parsed = parseExample(text);
  if (!parsed.ok) throw new Error(text);
  return parsed.example;
};

/** every example a child can type, or a wide sample of them where there are too many */
function typeable(): Example[] {
  const out: Example[] = [];
  for (let a = 1; a <= 100; a++) for (let b = 1; b <= 100; b++) out.push({ op: "add", terms: [a, b] });
  for (let a = 1; a <= 100; a++) for (let b = 1; b <= a; b++) out.push({ op: "sub", terms: [a, b] });
  for (let a = 1; a <= 99; a++) for (let b = 1; b <= 10 && a * b <= 300; b++) out.push({ op: "mul", terms: [a, b] }, { op: "mul", terms: [b, a] });
  for (let a = 1; a <= 100; a++) for (let b = 1; b <= 10; b++) out.push({ op: "div", terms: [a, b] });
  for (let a = 1; a <= 9; a += 2) for (let b = 1; b <= 30; b += 7) for (let c = 1; c <= 40; c += 13) out.push({ op: "add", terms: [a, b, c] }, { op: "add", terms: [a, b, c, a] });
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) for (let c = 1; c <= 6; c++) out.push({ op: "mul", terms: [a, b, c] });
  return out.filter((ex) => parseExample(writeExample(ex)).ok);
}

/** a sample to run each way on: every example that fits it up to a number of them, spread over all */
const SAMPLE = 160;
function sampleFor(way: Way, all: readonly Example[]): Example[] {
  const fit = all.filter((ex) => ex.op === way.op && way.fits(ex));
  const step = Math.max(1, Math.floor(fit.length / SAMPLE));
  return fit.filter((_, i) => i % step === 0);
}

/** the highest a scene may stand, in blocks over the ground (a tower of ten may stand on a thin plate) */
const TALLEST = 10;
const answerThings = (scene: readonly Thing[]) => scene.filter((t) => t.answer);
const sum = (list: readonly Thing[]) => list.reduce((s, t) => s + valueOf(t), 0);

/** what the last scene must hold: the answer, its shares, its remainder */
function checkEnd(way: Way, ex: Example, things: Things, steps: readonly Step[]) {
  const label = `${way.id} ${writeExample(ex)} ${things}`;
  const end = steps[steps.length - 1].things;
  const { value, rest } = answerOf(ex);
  const answer = answerThings(end);
  if (ex.op !== "div") {
    expect(sum(answer), label).toBe(value);
  } else {
    const groups = new Map<number, number>();
    for (const t of answer) if (t.group !== undefined) groups.set(t.group, (groups.get(t.group) ?? 0) + valueOf(t));
    const sizes = [...groups.values()];
    if (sizes.length > 0) {
      const [, b] = ex.terms;
      const shares = sizes.length === b && sizes.every((s) => s === value);
      const packs = sizes.length === value && sizes.every((s) => s === b);
      expect(shares || packs, `${label}: ${sizes.join(",")}`).toBe(true);
    } else expect(answer.length, label).toBe(value);
    expect(sum(end.filter((t) => t.rest)), label).toBe(rest);
  }
  // a way with tens ends with the number as plates, bars and cubes
  if (way.tens && (ex.op === "add" || ex.op === "sub")) {
    expect(answer.filter((t) => t.look === "hundred").length, label).toBe(Math.floor(value / (TEN * TEN)));
    expect(answer.filter((t) => t.look === "ten").length, label).toBe(Math.floor((value % (TEN * TEN)) / TEN));
    expect(answer.filter((t) => t.look === "cube").length, label).toBe(value % TEN);
  }
}

/** every scene: names once each, nothing in another's place, nothing under the ground, every number a number */
function checkScenes(label: string, steps: readonly Step[]) {
  expect(steps.length, label).toBeGreaterThan(1);
  steps.forEach((step, n) => {
    const ids = step.things.map((t) => t.id);
    expect(new Set(ids).size, `${label} step ${n}: a name twice`).toBe(ids.length);
    const solid = step.things.filter((t) => t.look === "cube" || t.look === "ten" || t.look === "hundred");
    const places = solid.map((t) => `${t.look === "cube" ? "c" : t.id}@${t.at.map((v) => v.toFixed(2)).join(",")}`);
    expect(new Set(places).size, `${label} step ${n}: two cubes in one place`).toBe(places.length);
    for (const t of step.things) {
      expect(t.at.every(Number.isFinite), `${label} step ${n}: ${t.id}`).toBe(true);
      if (t.spin === undefined || t.spin === 0) expect(t.at[1] - sizeOf(t)[1] / 2, `${label} step ${n}: ${t.id} under the ground`).toBeGreaterThanOrEqual(GROUND - 1e-6);
      // nothing stands higher than ten blocks: a bigger number goes on in a new column of ten beside (the owner, 23.12.2026: 9 + 4 as one tower of 13 left the screen)
      const [w, h] = sizeOf(t);
      const spin = t.spin ?? 0;
      expect(t.at[1] + (h * Math.abs(Math.cos(spin)) + w * Math.abs(Math.sin(spin))) / 2, `${label} step ${n}: ${t.id} higher than ten blocks`).toBeLessThanOrEqual(GROUND + TALLEST + TILE_SIZE[1] + 1e-6);
    }
  });
}

describe("the ways of showing an example", () => {
  const all = typeable();

  it("are each one file with a name of their own", () => {
    const ids = WAYS.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(WAYS.length).toBeGreaterThanOrEqual(28);
  });

  it("leave no example a child can type without a way", () => {
    const bare = all.filter((ex) => waysFor(ex).length === 0).map(writeExample);
    expect(bare.slice(0, 20)).toEqual([]);
  });

  for (const way of WAYS) {
    it(`${way.id}: the last scene holds the answer, for many examples`, () => {
      const sample = sampleFor(way, all);
      expect(sample.length, way.id).toBeGreaterThan(0);
      for (const ex of sample) {
        for (const things of way.things ? THINGS : (["blocks"] as const)) {
          const steps = way.steps(ex, things);
          checkScenes(`${way.id} ${writeExample(ex)} ${things}`, steps);
          checkEnd(way, ex, things, steps);
        }
      }
    });
  }

  it("give the owner's examples their right answers", () => {
    const cases: [string, string][] = [
      ["15-7", "subTake"],
      ["15-7", "subJumpBack"],
      ["15-7", "subWindow"],
      ["52-27", "subBorrow"],
      ["7+7", "addMirror"],
      ["7+7", "addFrame"],
      ["38+27", "addTens"],
      ["1+2+3+4", "addStairs"],
      ["7+7+7+7", "addContour"],
      ["23*4", "mulCut"],
      ["2*3*4", "mulBox"],
      ["12:3", "divShare"],
      ["12:3", "divCrates"],
      ["12:3", "divWall"],
      ["12:3", "divJumps"],
      ["12:3", "divFloor"],
      ["14:3", "divRemainder"],
      ["72:3", "divTens"],
    ];
    for (const [text, id] of cases) {
      const ex = read(text);
      const way = WAYS.find((w) => w.id === id);
      expect(way?.fits(ex), `${id} ${text}`).toBe(true);
      if (!way) continue;
      const steps = way.steps(ex, "blocks");
      checkEnd(way, ex, "blocks", steps);
    }
  });

  it("show 72 : 3 as two tens and four ones on each of three mats", () => {
    const way = WAYS.find((w) => w.id === "divTens") as Way;
    const end = way.steps(read("72:3"), "blocks").at(-1)?.things ?? [];
    for (let k = 0; k < 3; k++) {
      const share = end.filter((t) => t.group === k);
      expect(share.filter((t) => t.look === "ten").length).toBe(2);
      expect(share.filter((t) => t.look === "cube").length).toBe(4);
    }
  });

  it("crumble a bar when the ones are not enough, and not otherwise", () => {
    const way = WAYS.find((w) => w.id === "subBorrow") as Way;
    expect(way.steps(read("52-27"), "blocks").some((s) => s.leave === "crumble")).toBe(true);
    expect(way.steps(read("48-23"), "blocks").some((s) => s.leave === "crumble")).toBe(false);
    expect(way.name?.(read("52-27"))).toBe("subBorrow");
    expect(way.name?.(read("48-23"))).toBe("subTens");
  });

  it("click ten cubes into a bar when the ones pass ten", () => {
    const way = WAYS.find((w) => w.id === "addTens") as Way;
    const steps = way.steps(read("38+27"), "blocks");
    expect(steps.some((s) => s.leave === "merge")).toBe(true);
    expect(way.steps(read("32+25"), "blocks").some((s) => s.leave === "merge")).toBe(false);
  });

  it("meet the cube, the bar and the plate in the intro", () => {
    const steps = introSteps();
    checkScenes("intro", steps);
    const end = steps[steps.length - 1].things;
    expect(end.map((t) => t.look)).toEqual(["hundred"]);
    expect(steps.some((s) => s.things.length === 1 && s.things[0].look === "ten")).toBe(true);
  });
});
