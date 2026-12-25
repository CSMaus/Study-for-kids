import { GROUND, TEN, type Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { BAR_STEP, BAR_Y, ONES_ACROSS, asAnswer, cellsOfBar, cube, oneSpot, placeColumns, plateSpot, thing, without } from "../layout";
import { countParts, splitSay, type Parts } from "../place";
import type { Head, Step, Way } from "../steps";

/**
 * ice and fire (the owner, 23.12.2026: 20 − 12 by a ten that just went was not seen; both numbers are seen, each split into its tens and ones). the number is ice, what is taken is
 * fire, in front of it. the tens stand in their column at the left and the ones in theirs at the right, as in the book, with the words "десятки" and "единицы" on the ground under
 * them. 33 − 29: ice 33 = 30 + 3, fire 29 = 20 + 9. the fire tens meet as many ice tens and both are gone in a puff of steam; the fire ones meet the ice ones there are, and are
 * gone with them; the fire ones that are left have no ice to meet, so an ice ten crumbles into ten ice ones, and they meet them. what ice is left is the answer, 4. when the ice
 * ones are enough (48 − 23), nothing crumbles, and the way is called tens and ones. a plate of ice crumbles into ten bars first when bars are wanted. every count stays over its
 * number at every step, so no number goes off the picture and comes back
 */

/**
 * the fire ones stand as a wall (two rows at most) this far in front of the ice, before the bars of ice and not before the ice ones: the numbers over the bars are high, so the
 * fire's numbers lie over none, and the picture is not deep (a phone held across). the words of the columns lie on the ground just in front of what stands in them (the
 * words of the tens in front of the fire ones), and no further, which made the picture deeper
 */
const HEAD_OUT = 1.3;
/** with plates the words lie this far in front */
const HEAD_Z = 2.7;
const ROW = 1.1;
/**
 * the bars of ice stand this far apart, and a fire bar waits in the gap at the left of its ice bar, in the row of the ice, and comes up to it when they meet. so the number over a
 * fire bar is never over an ice bar's (a tall bar in front rises on the picture as high as the bar behind it, and goes aside as the camera looks from the side)
 */
const ICE_BAR_STEP = 2.3;
const BESIDE = -1.15;
const MEET = -1;
const BARS_ROW = 0;

export const way: Way = {
  id: "subBorrow",
  op: "sub",
  // right after taking away: a number of two figures is first shown as tens and ones
  rank: 1.5,
  tens: true,
  fits: (ex) => ex.op === "sub" && ex.terms[0] >= TEN,
  name: (ex) => (ex.terms[1] % TEN > ex.terms[0] % TEN ? "subBorrow" : "subTens"),
  steps(ex) {
    const [a, b] = ex.terms;
    const c = a - b;
    const fireOnesAll = b % TEN;
    const fireTensAll = Math.floor(b / TEN);
    const hundreds = Math.floor(a / (TEN * TEN));
    const tensA = Math.floor((a % (TEN * TEN)) / TEN);
    const onesA = a % TEN;
    const borrow = fireOnesAll > onesA;
    // the columns are laid once, wide enough for every bar and one there will be, so nothing moves sideways from step to step
    const plateFirst = hundreds > 0 && (fireTensAll > tensA || (borrow && tensA === 0));
    const mostBars = tensA + (plateFirst ? TEN : 0);
    const mostOnes = Math.max(onesA + (borrow ? TEN : 0), fireOnesAll);
    // the plate that will crumble stands where its ten bars will stand, in the middle of the column of the tens: in a column of its own it left that column empty, a gap of
    // twenty blocks between the plate and the ones (100 − 1, the owner, 23.12.2026: "предметы разносятся")
    const base = placeColumns(hundreds - (plateFirst ? 1 : 0), mostBars, mostOnes, 0);
    const extra = mostBars > 0 ? (mostBars - 1) * (ICE_BAR_STEP - BAR_STEP) : 0;
    // room at the left of the first ice bar when a fire bar is to stand beside it
    const lead = fireTensAll >= tensA && fireTensAll > 0 ? -BESIDE : 0;
    const width = base.end + extra + lead;
    const cols = { plates: base.plates - width / 2, bars: base.bars + lead - width / 2, ones: base.ones + lead + extra - width / 2, end: base.end + lead + extra - width / 2 };
    const barAt = (i: number, z: number): Vec3 => [cols.bars + i * ICE_BAR_STEP, BAR_Y, z];
    // the fire ones end where the bars of ice end, and reach to the left of them as far as they need; those left after a meeting close up to the right, toward the ice ones (left
    // where they stood, the last two of 15 − 7 waited 4.2 blocks from the ice a bar crumbled into, 24.12.2026)
    // while a plate waits to crumble in the middle of the column of the tens, they end at its right edge (under the last bar to come they stood 4.85 blocks from it, 100 − 1)
    const barsEnd = cols.bars + Math.max(0, mostBars - 1) * ICE_BAR_STEP + 1;
    const fireOnesFrom = (count: number) => (plateWaits() ? Math.min(barsEnd, crumbleX + TEN / 2 + 0.5) : barsEnd) - Math.min(count, ONES_ACROSS);
    const fireOnesX = barsEnd - Math.min(fireOnesAll, ONES_ACROSS);

    let ice: Parts = {
      plates: Array.from({ length: hundreds }, (_, i) => thing(`ip${i}`, "hundred", "ice", [0, BAR_Y, 0])),
      bars: Array.from({ length: tensA }, (_, i) => thing(`it${i}`, "ten", "ice", [0, BAR_Y, 0])),
      ones: Array.from({ length: onesA }, (_, i) => cube(`io${i}`, "ice", [0, 1, 0])),
    };
    let fireBars: Thing[] = Array.from({ length: fireTensAll }, (_, i) => thing(`ft${i}`, "ten", "fire", [0, BAR_Y, BARS_ROW]));
    let fireOnes: Thing[] = Array.from({ length: fireOnesAll }, (_, i) => cube(`fo${i}`, "fire", [0, 1, ROW]));
    const crumbleX = cols.bars + ((mostBars - 1) * ICE_BAR_STEP) / 2;
    // behind the bars of that column when there are bars in it, so it stands in none of them
    const crumbleZ = tensA > 0 || fireTensAll > 0 ? -1.6 : 0;
    /** the plate that is to crumble is still there (the last plate) */
    const plateWaits = () => plateFirst && ice.plates.length === hundreds;
    /** the ice, laid in its columns and counted as a child counts it */
    const iceLaid = (): Thing[] =>
      countParts({
        plates: ice.plates.map((t, i) => ({ ...t, at: plateWaits() && i === ice.plates.length - 1 ? ([crumbleX, BAR_Y, crumbleZ] as Vec3) : plateSpot(i, cols.plates, 0) })),
        // the bars of ice stand at the right of their column, against the ones: when the last of them go, the rest close up to the right with their counts, and no gap opens
        // between the tens and the ones (52 − 27 left eight blocks there, 24.12.2026)
        bars: ice.bars.map((t, i) => ({ ...t, at: barAt(mostBars - ice.bars.length + i, 0) })),
        ones: ice.ones.map((t, i) => ({ ...t, at: oneSpot(i, cols.ones, 0) })),
      });
    /** the fire in front: each bar in front of the gap at the right of the ice bar it will meet, its ones in the column of the ones, counted */
    const fireLaid = (): Thing[] =>
      countParts({
        plates: [],
        bars: fireBars.map((t, i) => {
          // beside the last ice bars, the ones it will meet
          const at = barAt(mostBars - fireBars.length + i, BARS_ROW);
          return { ...t, at: [at[0] + BESIDE, at[1], at[2]] as Vec3 };
        }),
        ones: fireOnes.map((t, i) => ({ ...t, at: oneSpot(i, fireOnesFrom(fireOnes.length), ROW) })),
      });
    // the words of the tens at the left of all that stands in their column (the fire ones may reach further left than the bars), the ones' at the right of the ones; with plates,
    // the words lie in front of the columns, where there is room for all three
    const tensLeft = Math.min(cols.bars - 0.5 - lead, fireOnesAll > 0 ? fireOnesX - 0.5 : Infinity);
    // with the plate that waits in the column of the tens, the word under that column is "hundreds" while no bar stands in it
    const headsNow = (): Head[] =>
      hundreds > 0
        ? [
            ...(ice.plates.length > (plateWaits() ? 1 : 0) ? [{ key: "hundreds", at: [cols.plates + (TEN - 1) / 2, GROUND, HEAD_Z] as Vec3 }] : []),
            ...(mostBars > 0 ? [{ key: plateWaits() && ice.bars.length === 0 ? "hundreds" : "tens", at: [crumbleX, GROUND, HEAD_Z] as Vec3 }] : []),
            ...(mostOnes > 0 ? [{ key: "ones", at: [(cols.ones + cols.end) / 2 - 0.5, GROUND, HEAD_Z] as Vec3 }] : []),
          ]
        : heads;
    const heads: Head[] =
      hundreds > 0
        ? []
        : [
            ...(mostBars > 0 ? [{ key: "tens", at: [(tensLeft + cols.bars + (mostBars - 1) * ICE_BAR_STEP + 0.5) / 2, GROUND, fireOnesAll > 0 ? ROW + HEAD_OUT : HEAD_OUT] as Vec3 }] : []),
            ...(mostOnes > 0 ? [{ key: "ones", at: [(cols.ones + cols.end) / 2 - 0.5, GROUND, HEAD_OUT] as Vec3 }] : []),
          ];
    const steps: Step[] = [];
    const push = (step: Omit<Step, "heads">) => steps.push({ ...step, heads: headsNow() });
    const scene = (): Thing[] => [...iceLaid(), ...fireLaid()];

    // 1, 2: the ice and the fire, each split into its places
    push({ things: iceLaid(), say: splitSay(a, "subBorrow.ice") });
    push({ things: scene(), say: splitSay(b, "subBorrow.fire") });

    /** a plate of ice crumbles into ten bars of ice that stand in the column of the tens */
    const crumblePlate = () => {
      const plate = iceLaid().filter((t) => t.look === "hundred").pop() as Thing;
      const fresh = Array.from({ length: TEN }, (_, k): Thing => thing(`iq${k}`, "ten", "ice", [0, BAR_Y, 0]));
      // the new bars come at the left of those there are, which stay where they stand
      ice = { plates: ice.plates.slice(0, -1), bars: [...fresh, ...ice.bars], ones: ice.ones };
      const things = scene().map((t) => (t.id.startsWith("iq") ? { ...t, from: [plate.at[0] - (TEN - 1) / 2 + Number(t.id.slice(2)), BAR_Y, plate.at[2]] as Vec3, order: Number(t.id.slice(2)) } : t));
      push({ things, say: { key: "subBorrow.plate" }, leave: "crumble" });
    };
    /** pairs of ice and fire meet (the fire goes to its ice, one after another), and then are gone together in a puff of steam */
    const meet = (iceGo: readonly Thing[], fireGo: readonly Thing[], to: (ice: Thing) => Vec3, say: Step["say"], gone: Step["say"]) => {
      const pairOf = new Map<string, number>();
      iceGo.forEach((t, k) => pairOf.set(t.id, k));
      fireGo.forEach((t, k) => pairOf.set(t.id, k));
      const iceAt = new Map(iceGo.map((t) => [t.id, t] as const));
      // the fire ones that do not meet close up to the right at once, toward the ice (one left behind stood 5.2 blocks from all the rest, 33 − 29)
      const stay = fireOnes.filter((t) => !pairOf.has(t.id));
      const stayAt = new Map(stay.map((t, i) => [t.id, oneSpot(i, fireOnesFrom(stay.length), ROW)] as const));
      const met = scene().map((t): Thing => {
        const k = pairOf.get(t.id);
        if (k === undefined) return stayAt.has(t.id) ? { ...t, at: stayAt.get(t.id) as Vec3 } : t;
        if (iceAt.has(t.id)) return { ...t, order: k };
        return { ...t, at: to(iceGo[k]), order: k };
      });
      push({ things: met, say, auto: true });
      const gone_ = new Set(pairOf.keys());
      ice = { plates: ice.plates, bars: ice.bars.filter((t) => !gone_.has(t.id)), ones: ice.ones.filter((t) => !gone_.has(t.id)) };
      fireBars = fireBars.filter((t) => !gone_.has(t.id));
      fireOnes = fireOnes.filter((t) => !gone_.has(t.id));
      push({ things: scene(), say: gone, leave: "steam" });
    };

    // 3: the tens meet the tens
    if (fireBars.length > 0) {
      if (fireBars.length > ice.bars.length && ice.plates.length > 0) crumblePlate();
      const have = ice.bars.length;
      const laid = iceLaid().filter((t) => t.look === "ten");
      const iceGo = laid.slice(laid.length - fireBars.length);
      const fireGo = fireLaid().filter((t) => t.look === "ten");
      meet(iceGo, fireGo, (t) => [t.at[0] + MEET, BAR_Y, t.at[2]], { key: "subBorrow.tensMeet", params: { n: fireGo.length } }, { key: "subBorrow.tensGone", params: { have, need: fireGo.length, left: have - fireGo.length } });
    }
    /**
     * the ones that can meet: as many as there are of the fewer; the last ice ones, from the top of their wall, and the last fire ones. a fire one stands on top of its ice one, so
     * both numbers are seen (a fire one in front laid its number over the ice's), and so they meet a row of the wall at a time, from the top row down
     */
    const onesMeet = () => {
      const have = ice.ones.length;
      const n = Math.min(have, fireOnes.length);
      if (n === 0) return;
      let done = 0;
      while (done < n) {
        const iceOnes = iceLaid().filter((t) => t.look === "cube");
        const fire = fireLaid().filter((t) => t.look === "cube");
        const top = iceOnes[iceOnes.length - 1].at[1];
        const row = iceOnes.filter((t) => t.at[1] === top).slice(-(n - done));
        const iceGo = row.slice().reverse();
        const fireGo = fire.slice(fire.length - iceGo.length).reverse();
        const left = have - done - iceGo.length;
        meet(iceGo, fireGo, (t) => [t.at[0], t.at[1] + 1, t.at[2]], { key: "subBorrow.onesMeet", params: { n: iceGo.length } }, { key: "subBorrow.onesGone", params: { have: have - done, need: iceGo.length, left } });
        done += iceGo.length;
      }
    };
    // 4: the ones meet the ones there are
    onesMeet();
    // 5: fire is left and no ice ones: a ten of ice crumbles into ten ice ones, and they meet the rest
    if (fireOnes.length > 0) {
      push({ things: scene(), say: { key: "subBorrow.short", params: { fire: fireOnes.length } } });
      if (ice.bars.length === 0) crumblePlate();
      const bar = iceLaid().filter((t) => t.look === "ten").pop() as Thing;
      const cells = cellsOfBar(bar);
      const fresh = Array.from({ length: TEN }, (_, k): Thing => cube(`iu${k}`, "ice", [0, 1, 0]));
      ice = { plates: ice.plates, bars: ice.bars.filter((t) => t.id !== bar.id), ones: [...ice.ones, ...fresh] };
      const things = scene().map((t) => (t.id.startsWith("iu") ? { ...t, from: cells[Number(t.id.slice(2))], order: Number(t.id.slice(2)) } : t));
      push({ things, say: { key: "subBorrow.crumble", params: { t: ice.bars.length, o: ice.ones.length } }, leave: "crumble" });
      onesMeet();
    }
    // the answer: what ice is left
    push({ things: asAnswer(iceLaid().map((t) => without(t, "order"))), say: { key: "subBorrow.end", params: { a, b, c } } });
    return steps;
  },
};
