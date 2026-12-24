import { FIRST, TEN, type Thing } from "@/world/example/scene";
import type { Vec3 } from "@/world/vocabulary";
import { answerOf } from "../example";
import { BAR_Y, LYING, cellsOfBar, cube, thing, without } from "../layout";
import { splitSay } from "../place";
import type { Step, Way } from "../steps";

/**
 * tens are shared: 72 : 3. the seven bars go to three mats, two to each; one bar is left and crumbles into ten cubes, and with the two cubes there are twelve, four to each. each
 * mat has two tens and four ones, 24. a hundred first comes apart into ten bars. the bars lie down here, so the mats in front do not hide the pile behind them. for a quotient of ten
 * or more and one to nine shares
 */
const SHARES = [1, 9] as const;
const MATS_ROW = 3;
/**
 * a bar lies along x, ten long; the bars of a pile or a mat lie one behind another, far enough apart that the numbers over them do not lie on each other ("10" over "20" at 1.15);
 * the ones stand as a wall three across to the right of the bars, at the front (they stood inside the lying bars, and in rows one behind another their numbers lay on each other,
 * 72 : 3, 23.12.2026)
 */
// 2.4: at 1.9 the numbers, never smaller than 19 px on the screen (guest.ts), still lay on each other when the camera stood far (24.12.2026)
const BAR_DEEP = 2.4;
const ONES_ACROSS = 3;
const ONES_LEFT = TEN + 0.5;
const MAT_PAD = 0.7;
const MAT_GAP = 1.2;
const MAT_HIGH = 0.12;
/** the empty ground between the front of the pile (its front bar and its ones) and the back of the mats: at 3 the ones of the pile stood 3 blocks behind the mats (72 : 3,
 * 99 : 9, 24.12.2026; the things of a step stand at most 2 apart: spread.ts) */
const PILE_GAP = 2;

/** the places in a heap laid flat from its back left corner: the bars one behind another, the ones in rows of two after them */
const barAt = (x: number, z: number, i: number): Vec3 => [x + TEN / 2, FIRST, z + i * BAR_DEEP + 0.5];
const oneAt = (x: number, z: number, i: number): Vec3 => [x + ONES_LEFT + (i % ONES_ACROSS) + 0.5, FIRST + Math.floor(i / ONES_ACROSS), z + 0.5];
const heapDeep = (bars: number): number => Math.max(bars * BAR_DEEP, 1);
/** the ones of the pile (up to eighty and more when bars crumble): a wall five across and five high, the next wall behind it */
const PILE_ACROSS = 5;
const pileOneAt = (x: number, z: number, i: number): Vec3 => {
  const k = i % (PILE_ACROSS * PILE_ACROSS);
  return [x + ONES_LEFT + (k % PILE_ACROSS) + 0.5, FIRST + Math.floor(k / PILE_ACROSS), z + 0.5 - Math.floor(i / (PILE_ACROSS * PILE_ACROSS))];
};
const HEAP_WIDE = ONES_LEFT + ONES_ACROSS;

export const way: Way = {
  id: "divTens",
  op: "div",
  rank: 7,
  tens: true,
  fits: (ex) => ex.op === "div" && ex.terms[1] >= SHARES[0] && ex.terms[1] <= SHARES[1] && answerOf(ex).value >= TEN,
  steps(ex) {
    const [a, b] = ex.terms;
    const { value: q, rest: r } = answerOf(ex);
    const qt = Math.floor(q / TEN);
    const qo = q % TEN;
    // the mats in rows of three, in front; the pile behind them, its middle over the middle of the mats
    const matW = HEAP_WIDE + MAT_PAD * 2;
    const matD = heapDeep(qt) + MAT_PAD * 2;
    const across = Math.min(b, MATS_ROW);
    const left = -(across * matW + (across - 1) * MAT_GAP) / 2;
    const matCorner = (k: number): [number, number] => [left + (k % MATS_ROW) * (matW + MAT_GAP), Math.floor(k / MATS_ROW) * (matD + MAT_GAP)];
    const mats: Thing[] = Array.from({ length: b }, (_, k) => {
      const [x, z] = matCorner(k);
      return thing(`m${k}`, "plank", "wood", [x + matW / 2, 0.5 + MAT_HIGH / 2, z + matD / 2], { size: [matW, MAT_HIGH, matD] });
    });
    const inMat = (k: number): [number, number] => {
      const [x, z] = matCorner(k);
      return [x + MAT_PAD, z + MAT_PAD];
    };
    const tens0 = Math.floor(a / TEN) % TEN;
    const plates = Math.floor(a / (TEN * TEN));
    const allTens = tens0 + plates * TEN;
    const pileX = -HEAP_WIDE / 2;
    // the front bar's front edge PILE_GAP behind the mats, as the ones' (a bar is a block deep, and the bars stand BAR_DEEP apart)
    const pileZ = -PILE_GAP - heapDeep(allTens) + (allTens > 0 ? BAR_DEEP - 1 : 0);
    // the ones of the pile stand at its front, near the mats: at its back they stood alone far behind them once the bars were dealt (72 : 3, 23.12.2026)
    const onesZ = -PILE_GAP - 1;
    const steps: Step[] = [];
    // the pile: bars and ones, numbered as a child counts them
    let bars: Thing[] = Array.from({ length: tens0 }, (_, i) => thing(`t${i}`, "ten", "ten", barAt(pileX, pileZ, i + plates * TEN), { spin: LYING }));
    let ones: Thing[] = Array.from({ length: a % TEN }, (_, i) => cube(`o${i}`, "a", pileOneAt(pileX, onesZ, i)));
    const counted = (list: Thing[], by: number, from: number) => list.map((t, i) => ({ ...t, num: from + by * (i + 1) }));
    if (plates > 0) {
      const plate = thing("h0", "hundred", "hundred", [0, BAR_Y, pileZ]);
      steps.push({ things: [...mats, { ...plate, num: TEN * TEN }, ...counted(bars, TEN, TEN * TEN), ...counted(ones, 1, a - ones.length)], say: { key: "divTens.start", params: { a, b } } });
      steps.push({ ...steps[0], say: splitSay(a) });
      const fresh = Array.from({ length: TEN }, (_, k) => thing(`q${k}`, "ten", "ten", barAt(pileX, pileZ, k), { spin: LYING, from: [plate.at[0], FIRST + k, plate.at[2]], order: k }));
      bars = [...fresh, ...bars];
      steps.push({ things: [...mats, ...bars.slice(TEN), ...fresh, ...ones], say: { key: "divTens.plate" }, leave: "crumble" });
      bars = bars.map((t) => without(t, "from", "order"));
    } else {
      steps.push({ things: [...mats, ...counted(bars, TEN, 0), ...counted(ones, 1, bars.length * TEN)], say: { key: "divTens.start", params: { a, b } } });
      // the number split into its places before a ten is dealt: "72 = десятков 7, единиц 2", the bars apart from the ones
      steps.push({ ...steps[0], say: splitSay(a) });
    }
    // the bars dealt: qt to each mat, round after round
    const given: Thing[] = [];
    let n = 0;
    for (let round = 0; round < qt; round++) {
      for (let k = 0; k < b; k++) {
        // from the back of the pile: the bar that is left stays at its front, by the ones and the mats (taken from the front, the last bar of 72 : 3 waited eleven blocks behind
        // them, 24.12.2026)
        const bar = bars.shift() as Thing;
        const [x, z] = inMat(k);
        given.push({ ...bar, at: barAt(x, z, round), order: n++, group: k, num: undefined });
      }
    }
    steps.push({ things: [...mats, ...given, ...bars, ...ones], say: { key: "divTens.tens", params: { t: qt } } });
    // what bars are left crumble, one after another, into ten cubes each that join the ones of the pile
    const settle = (list: readonly Thing[]): Thing[] => list.map((t) => without(t, "order", "num"));
    let shownGiven = settle(given);
    for (let i = 0; bars.length > 0; i++) {
      const bar = bars.pop() as Thing;
      const fresh = Array.from({ length: TEN }, (_, k) => cube(`c${i}_${k}`, "a", pileOneAt(pileX, onesZ, ones.length + k), { from: cellsOfBar(bar)[k], order: k }));
      steps.push({ things: [...mats, ...shownGiven, ...bars, ...ones, ...fresh], say: { key: "divTens.crumble", params: { n: ones.length + TEN } }, leave: "crumble" });
      ones = [...ones, ...fresh.map((t) => without(t, "from", "order"))];
    }
    // the ones dealt: qo to each mat
    const dealt: Thing[] = [];
    n = 0;
    for (let round = 0; round < qo; round++) {
      for (let k = 0; k < b; k++) {
        const one = ones.pop() as Thing;
        const [x, z] = inMat(k);
        // at the front of the mat, beside its bars
        dealt.push({ ...one, at: oneAt(x, z + heapDeep(qt) - 1, round), order: n++, group: k });
      }
    }
    if (qo > 0) steps.push({ things: [...mats, ...shownGiven, ...dealt, ...ones], say: { key: "divTens.ones", params: { o: qo } } });
    const rest = ones.map((t, i): Thing => ({ ...t, tone: "rest", rest: true, num: i + 1 }));
    if (r > 0) steps.push({ things: [...mats, ...shownGiven, ...settle(dealt), ...rest], say: { key: "divTens.rest", params: { r } } });
    // the end: the first mat counted, every share the answer
    shownGiven = shownGiven.map((t) => ({ ...t, answer: true as const }));
    const ends = [...shownGiven, ...settle(dealt).map((t) => ({ ...t, answer: true as const }))];
    let count = 0;
    const firstMat = ends.map((t) => (t.group === 0 ? { ...t, num: (count += t.look === "ten" ? TEN : 1) } : t));
    steps.push({ things: [...mats, ...firstMat, ...rest], say: { key: r > 0 ? "divTens.endRest" : "divTens.end", params: { q, r, t: qt, o: qo } } });
    return steps;
  },
};
