import { FIRST, GROUND, TEN, type Thing, type Tone } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { answerOf } from "../example";
import { asAnswer, thing, BAR_STEP, BAR_Y, placeColumns } from "../layout";
import { clickHundred, clickTen, countParts, endSay, layParts, partsOf, splitSay, valueParts, type Parts } from "../place";
import type { Head, Step, Way } from "../steps";

/**
 * tens and ones: 38 + 27. the bars go to the bars (3 + 2 = 5 tens), the cubes to the cubes (8 + 7 = 15). ten cubes gather and click into a bar: 6 tens and 5, 65. ten bars click
 * into a plate the same way, when there are ten of them. the numbers stand one behind another, and come together in the middle
 */
/**
 * two numbers one behind another this far apart: at 7 the ones that wait stood six blocks from the bars come together (99 + 99, 24.12.2026); at 4.5 the two rows stood 3.5 blocks
 * apart, two scenes and not one (the things of a step stand at most 2 apart: spread.ts)
 */
const ROW_GAP = 3;
const SIDE_GAP = 1.6;
const ROW_MOST = 22;
/** the empty ground between ten bars that gather into a plate and the bars that stand by */
const GATHER_GAP = 1.2;
const TONES: readonly Tone[] = ["a", "b", "c", "take"];
/** the names of the columns lie on the ground this far in front of them, clear of the cubes */
const HEAD_Z = 1.5;

/** the names of the columns of parts laid out about x = 0 (as layParts lays them) */
function headsOf(parts: Parts): Head[] {
  const width = placeColumns(parts.plates.length, parts.bars.length, parts.ones.length, 0).end;
  const cols = placeColumns(parts.plates.length, parts.bars.length, parts.ones.length, -width / 2);
  return [
    ...(parts.plates.length > 0 ? [{ key: "hundreds", at: [cols.plates + (TEN - 1) / 2, GROUND, HEAD_Z] as Vec3 }] : []),
    ...(parts.bars.length > 0 ? [{ key: "tens", at: [cols.bars + ((parts.bars.length - 1) * BAR_STEP) / 2, GROUND, HEAD_Z] as Vec3 }] : []),
    ...(parts.ones.length > 0 ? [{ key: "ones", at: [(cols.ones + cols.end) / 2 - 0.5, GROUND, HEAD_Z] as Vec3 }] : []),
  ];
}

/** a number in the row of numbers: its bars, then its ones as a wall four across, from its left edge */
const ROW_ONES = 4;
const ROW_PART_GAP = 1.2;
const barsWide = (p: Parts) => (p.bars.length > 0 ? (p.bars.length - 1) * BAR_STEP + 1 + (p.ones.length > 0 ? ROW_PART_GAP : 0) : 0);
const rowWidth = (p: Parts): number => barsWide(p) + Math.min(p.ones.length, ROW_ONES);
function layRow(p: Parts, left: number): Thing[] {
  const onesX = left + barsWide(p) + 0.5;
  return [
    ...p.bars.map((t, j): Thing => ({ ...t, at: [left + 0.5 + j * BAR_STEP, BAR_Y, 0] })),
    ...p.ones.map((t, k): Thing => ({ ...t, at: [onesX + (k % ROW_ONES), FIRST + Math.floor(k / ROW_ONES), 0] })),
  ];
}

export const way: Way = {
  id: "addTens",
  op: "add",
  // right after the towers: a number of two figures is first shown as tens and ones
  rank: 1.5,
  tens: true,
  // a number of two figures, or a sum of small ones past twenty, which the towers do not show
  fits: (ex) => ex.op === "add" && (Math.max(...ex.terms) >= TEN || answerOf(ex).value > 2 * TEN),
  steps(ex) {
    const c = answerOf(ex).value;
    const n = ex.terms.length;
    // each number in its own colour, its bars as its cubes (the owner, 23.12.2026: both numbers are seen, each split)
    const each = ex.terms.map((t, i) => valueParts(`n${i}`, t, TONES[i], TONES[i]));
    // the numbers stand side by side in one row when they fit in it, so no number lies over another's and the camera stays near (7 + 13 one behind the other laid the numbers
    // of the front over those of the back); larger ones stand one behind another
    // in the row the ones of each number stand four across, so the row is narrower and the camera nearer (7 + 13 on a phone held across)
    const widths = each.map((p) => rowWidth(p));
    const inRow = each.every((p) => p.plates.length === 0) && widths.reduce((s, w) => s + w, 0) + SIDE_GAP * (n - 1) <= ROW_MOST;
    const leftOf = (i: number) => -(widths.reduce((s, w) => s + w, 0) + SIDE_GAP * (n - 1)) / 2 + widths.slice(0, i).reduce((s, w) => s + w + SIDE_GAP, 0);
    const zOf = (i: number) => (i - (n - 1) / 2) * ROW_GAP;
    const steps: Step[] = [];
    let shown: Thing[] = [];
    each.forEach((p, i) => {
      // each number comes split into its places, "38 = 30 + 8", its bars apart from its ones, and keeps its count while it waits
      shown = [...shown, ...countParts(partsOf(inRow ? layRow(p, leftOf(i)) : layParts(p, 0, zOf(i))))];
      steps.push({ things: shown, say: splitSay(ex.terms[i]) });
    });
    const tensAll: Parts = { plates: each.flatMap((p) => p.plates), bars: each.flatMap((p) => p.bars), ones: [] };
    const tensCount = (p: Parts) => p.bars.length + p.plates.length * TEN;
    const all: Parts = { ...tensAll, ones: each.flatMap((p) => p.ones) };
    // the bars come together first, where they will stand, and are counted together. one behind another the cubes stay where they are, with their counts; in a row they close up
    // at the right of the bars, each number's wall apart: standing where they were, the bars came to the middle between them, into the cubes of the first number, and the second's
    // stood 3.4 blocks off (17 + 13, 24.12.2026)
    const laidAll = layParts(all, 0, 0);
    const onesLeft = Math.min(...laidAll.filter((t) => t.look === "cube").map((t) => t.at[0])) - 0.5;
    const laidOnes = inRow
      ? each.flatMap((p, i) => {
          const left = onesLeft + each.slice(0, i).reduce((s, q) => s + (q.ones.length > 0 ? Math.min(q.ones.length, ROW_ONES) + SIDE_GAP : 0), 0);
          return layRow({ plates: [], bars: [], ones: p.ones }, left).map((t) => ({ ...t, num: shown.find((s) => s.id === t.id)?.num }));
        })
      : shown.filter((t) => t.look === "cube");
    const tensLaid = countParts(partsOf(inRow ? laidAll.filter((t) => t.look !== "cube") : layParts(tensAll, 0, 0)));
    steps.push({ things: [...tensLaid, ...laidOnes], say: { key: "addTens.tens", params: { list: each.map(tensCount).join(" + "), t: tensCount(tensAll), tt: TEN * tensCount(tensAll) } } });
    // all on the picture, each column with its own count: the bars 10, 20; the cubes 1, 2, 3
    let current = countParts(partsOf(layParts(all, 0, 0)));
    steps.push({ things: current, say: { key: "addTens.ones", params: { list: each.map((p) => p.ones.length).join(" + "), o: all.ones.length } } });
    let parts = partsOf(current);
    const without = (things: readonly Thing[], gone: readonly Thing[]) => things.filter((t) => !gone.some((g) => g.id === t.id));
    // while ten gather, the bars and plates already go to where they stand once the ten have clicked, with the counts they have: they stood where they were, and the column of
    // the ten gathered more than 2 blocks from them (7 + 13, 24.12.2026). the cubes left over stay with their counts, and go to their place and count again at the click
    const goingTo = (things: readonly Thing[], laid: readonly Thing[]) => things.map((t) => (t.look === "cube" ? t : { ...t, at: laid.find((l) => l.id === t.id)?.at ?? t.at }));
    // ten cubes click into a bar, which stands after the bars, as many times as there are ten. the cubes gather with the counts they have, 1 to 10; the bar takes the next count of
    // the tens (20 for 7 + 13), and the cubes left over are counted again from 1 in their column
    for (let k = 0; parts.ones.length >= TEN; k++) {
      const gathering = parts.ones.slice(0, TEN);
      // the bar keeps the colours of the cubes it is made of, so it is seen that both numbers gave to it
      const cells = gathering.map((t) => t.tone);
      const bar = thing(`x${k}`, "ten", cells[0], [0, BAR_Y, 0], cells.every((tone) => tone === cells[0]) ? {} : { cells });
      const laid = countParts(partsOf(layParts({ plates: parts.plates, bars: [...parts.bars, bar], ones: parts.ones.slice(TEN) }, 0, 0)));
      const barAt = laid.find((t) => t.id === bar.id) as Thing;
      steps.push(...clickTen(gathering, barAt, goingTo(without(current, gathering), laid), without(laid, [bar]), { key: "addTens.gather" }, { key: "addTens.click" }));
      current = laid;
      parts = partsOf(laid);
    }
    // ten bars click into a plate the same way
    for (let k = 0; parts.bars.length >= TEN; k++) {
      const gathering = parts.bars.slice(0, TEN);
      const plate = thing(`y${k}`, "hundred", "hundred", [0, BAR_Y, 0]);
      const laid = countParts(partsOf(layParts({ plates: [...parts.plates, plate], bars: parts.bars.slice(TEN), ones: parts.ones }, 0, 0)));
      const plateAt = laid.find((t) => t.id === plate.id) as Thing;
      // the ten bars gather just at the left of the bars that stand by, which keep their places and counts while they gather; the plate clicks there and goes to its place (at the
      // plate's own place they gathered 2.35 blocks off the bars left, 99 + 99, 24.12.2026)
      const standing = without(current, gathering).filter((t) => t.look !== "hundred");
      const gatherAt: Vec3 = standing.length > 0 ? [Math.min(...standing.map((t) => t.at[0])) - 0.5 - GATHER_GAP - TEN / 2, BAR_Y, plateAt.at[2]] : plateAt.at;
      const [gather, click] = clickHundred(gathering, { ...plateAt, at: gatherAt }, without(current, gathering), without(laid, [plate]), { key: "addTens.gatherTens" }, { key: "addTens.clickTens" });
      steps.push(gather, { ...click, things: click.things.map((t) => (t.id === plate.id ? { ...t, at: plateAt.at, from: gatherAt } : t)) });
      current = laid;
      parts = partsOf(laid);
    }
    steps.push({ things: asAnswer(current), say: endSay(c) });
    // once all stand together, the columns are named on the ground in front of them: "сотни", "десятки", "единицы"
    const together = steps.findIndex((s) => s.say.key === "addTens.ones");
    return steps.map((s, i) => (i < together ? s : { ...s, heads: headsOf(partsOf(s.things.filter((t) => t.order === undefined))) }));
  },
};
