import { describe, expect, it } from "vitest";
import { valueOf, type Thing } from "@/world/example/scene";
import { parseExample, writeExample, type Example } from "./example";
import type { Step } from "./steps";
import { WAYS } from "./ways";

/**
 * the numbers over the things are counts, and a child reads them so: a number says how many there are so far, never more than there is on the picture, and a count does not start
 * again from below while nothing was taken away (the owner, 23.12.2026: "Десятки и единицы" for 7 + 13 counted up to 30 and then from 1 to 10 again)
 */
const EXAMPLES = ["7+13", "9+4", "7+7", "38+27", "99+99", "45+55", "1+2+3+4", "7+7+7+7", "20-12", "33-29", "52-27", "15-7", "100-1", "48-23", "4*3", "3*4", "23*4", "4*23", "9*9", "2*3*4", "12:3", "72:3", "14:4", "81:9", "99:9", "14:3", "20:5"];
const ex = (text: string): Example => {
  const p = parseExample(text);
  if (!p.ok) throw new Error(text);
  return p.example;
};
/** the ghosts (a square to compare with, a place left empty) are counted apart from what is really there */
const ghostly = (t: Thing) => t.look === "ghost" || t.tone === "ghost";
const totalOf = (things: readonly Thing[], ghost: boolean) => things.filter((t) => ghostly(t) === ghost).reduce((s, t) => s + valueOf(t), 0);

/**
 * what is wrong with the counts of the steps of a way: a count over what there is (a number over a tile of a number line is the place on the line, not a count, and is left out);
 * a thing whose count goes down from one step to the next while it keeps its colour and nothing is taken away, so the counting starts again where the child does not expect it
 */
export function countFaults(steps: readonly Step[]): string[] {
  const out: string[] = [];
  let before: Map<string, Thing> = new Map();
  let beforeTotal = 0;
  steps.forEach((step, i) => {
    const all = totalOf(step.things, false);
    // a step that marks a part (a window taken out of a wall turns red) splits the whole in two, and each part is counted afresh: the child sees why
    const marks = step.things.some((t) => {
      const was = before.get(t.id);
      return was !== undefined && (was.tone !== t.tone || was.look !== t.look);
    });
    for (const t of step.things) {
      if (t.num === undefined || valueOf(t) === 0) continue;
      // a ghost counts what is there with it: the count-up of 20 − 12 goes on over the ghosts from 12 (13, 14 … 20)
      const most = ghostly(t) ? all + totalOf(step.things, true) : all;
      if (t.num > most) out.push(`step ${i + 1} (${step.say.key}): ${t.id} counts ${t.num} with ${most} on the picture`);
      const was = before.get(t.id);
      const moved = was !== undefined && was.at.some((v, k) => Math.abs(v - t.at[k]) > 1e-6);
      if (was?.num !== undefined && !marks && !moved && t.num < was.num && all >= beforeTotal) out.push(`step ${i + 1} (${step.say.key}): ${t.id} counts ${t.num} after ${was.num}`);
    }
    before = new Map(step.things.map((t) => [t.id, t]));
    beforeTotal = all;
  });
  return out;
}

describe("the counts over the things", () => {
  it("never say more than there is, and never start again while nothing is taken away, at every step of every way", () => {
    const faults: string[] = [];
    for (const text of EXAMPLES) {
      const e = ex(text);
      for (const way of WAYS) {
        if (!way.fits(e)) continue;
        for (const things of way.things ? (["blocks", "bunnies"] as const) : (["blocks"] as const)) {
          for (const f of countFaults(way.steps(e, things))) faults.push(`${way.id} ${writeExample(e)} ${things}: ${f}`);
        }
      }
    }
    expect(faults).toEqual([]);
  });

  it("in the ways with tens each place has its own count: cubes 1, 2, 3 without a gap, bars 10, 20, plates 100, 200; a count changes only on a thing that moved or changed", () => {
    const TENS = ["addTens", "subBorrow"];
    const examples: Example[] = [];
    for (let a = 1; a <= 99; a += 4) for (let b = 1; b <= 99; b += 6) examples.push({ op: "add", terms: [a, b] }, ...(a > b ? [{ op: "sub" as const, terms: [a, b] }] : []));
    for (const text of ["7+13", "17+13", "38+27", "99+99", "45+55", "7+7+7+7", "20-12", "33-29", "52-27", "100-1", "100-35", "60-7"]) examples.push(ex(text));
    const faults: string[] = [];
    for (const e of examples) {
      for (const id of TENS) {
        const way = WAYS.find((w) => w.id === id)!;
        if (!way.fits(e)) continue;
        const steps = way.steps(e, "blocks");
        let before = new Map<string, Thing>();
        steps.forEach((step, i) => {
          const where = `${id} ${writeExample(e)} step ${i + 1} (${step.say.key})`;
          // the columns: a look, ice apart from fire, a row of its own (a number waiting in its row); a thing on its way (gathering, meeting) is left to the next check
          const kinds = new Map<string, Thing[]>();
          for (const t of step.things) {
            if (t.num === undefined || t.order !== undefined) continue;
            const key = `${t.look} ${t.tone === "ice" || t.tone === "fire" ? t.tone : ""}`;
            kinds.set(key, [...(kinds.get(key) ?? []), t]);
          }
          // the rows of one kind are told apart by the room between them: a gap of more than two blocks front to back; and in a row, the numbers that stand side by side by a gap
          // of more than 2.4 blocks across (the cubes of a wall stand one apart, the bars 1.35, the bars of ice with a fire bar's gap 2.3)
          const columns = new Map<string, Thing[]>();
          for (const [key, list] of kinds) {
            const sorted = [...list].sort((p, q) => p.at[2] - q.at[2]);
            let row = 0;
            const rows = new Map<number, Thing[]>();
            sorted.forEach((t, k) => {
              if (k > 0 && t.at[2] - sorted[k - 1].at[2] > 2) row++;
              rows.set(row, [...(rows.get(row) ?? []), t]);
            });
            for (const [r, inRow] of rows) {
              const across = [...inRow].sort((p, q) => p.at[0] - q.at[0]);
              let part = 0;
              across.forEach((t, k) => {
                if (k > 0 && t.at[0] - across[k - 1].at[0] > 2.4) part++;
                columns.set(`${key} row ${r} part ${part}`, [...(columns.get(`${key} row ${r} part ${part}`) ?? []), t]);
              });
            }
          }
          // while ten gather (or fire meets ice) nothing is counted again: what waits keeps the count it had, 11, 12 after the ten that gathers; the next step counts afresh
          for (const [key, list] of step.auto ? [] : columns) {
            const by = list[0].look === "hundred" ? 100 : list[0].look === "ten" ? 10 : 1;
            const nums = list.map((t) => t.num as number).sort((p, q) => p - q);
            const want = nums.map((_, k) => by * (k + 1));
            if (nums.join() !== want.join()) faults.push(`${where}: ${key} counts ${nums.join(",")}`);
          }
          for (const t of step.things) {
            const was = before.get(t.id);
            if (!was || was.num === undefined || t.num === undefined || was.num === t.num) continue;
            const moved = was.at.some((v, k) => Math.abs(v - t.at[k]) > 1e-6) || was.tone !== t.tone;
            if (!moved) faults.push(`${where}: ${t.id} counted ${was.num}, then ${t.num}, and did not move`);
          }
          before = new Map(step.things.map((t) => [t.id, t]));
        });
      }
    }
    expect(faults.slice(0, 30)).toEqual([]);
  });
});
