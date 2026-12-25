import { fromCandidates } from "@/lessons/engine";
import type { Entry, KindSpec, Numbers, Picture, SlipKind, SlipSpec, StepBuilder, TextRef } from "@/lessons/engine";
import { carrySumGroup, oneSumGroup, roundSumGroup, tensSumGroup } from "../tens/groups";
import { STONE, WOOD, onesFrame, rodOfFrame, rodsOf, tensColumn, waitingOnes, waitingRods } from "../tens/pictures";
import { twoChests } from "./pictures";

/**
 * the sums within 100 of the training of addition (the owner, 23.12.2026), after the sums across ten within 20. four kinds, each with its own steps, met in this order:
 *   round  40 + 30: the tens added as tens (4 + 3), then the blocks
 *   tens   34 + 25: tens to tens (30 + 20), ones to ones (4 + 5), then the two together (50 + 9)
 *   one    47 + 5: the way of 8 + 5 with tens before it: 47 up to 50 (47 + 3), 5 taken apart (3 + 2), then 50 + 2
 *   carry  38 + 27: tens to tens (30 + 20), the ones across ten (8 + 7 = 8 + 2 + 5), then the full frame is a new ten (50 + 15)
 * the first number is stone and the second wood. a ten is a rod of ten blocks in the column behind the frames, a one is a block in a frame (tens/pictures.ts). at the level
 * of numbers the whole example is one question, and its hint opens step by step: each level tells only the next step of the way.
 */

const ref = (id: string, values?: Numbers): TextRef => (values ? { id, values } : { id });
const pick = (n: Numbers, ...names: string[]): Numbers => Object.fromEntries(names.map((name) => [name, n[name]]));
const tensOf = (n: number): number => Math.floor(n / 10);
const sum = (left: number, right: number): Entry => ({ left, op: "+", right, result: "?" });

/** the slips a step is told by, each with its own words and the step where it went wrong drawn again */
export const slipsOf = (spec: Partial<Record<SlipKind, { id: string; values?: Numbers; picture?: Picture }>>): Partial<Record<SlipKind, SlipSpec>> =>
  Object.fromEntries(Object.entries(spec).map(([kind, slip]) => [kind, { text: ref(slip.id, slip.values), ...(slip.picture ? { picture: slip.picture } : {}) }]));

/** the figures written the other way round: the same words for every step that asks for a number of two digits */
const TURNED = { id: "slip.turned" };

// ---------- round: 40 + 30

const round = fromCandidates({
  kind: "round",
  bounds: [
    { name: "a", min: 10, max: 80, reason: "a round number of two digits, the larger of the two" },
    { name: "b", min: 10, max: 40, reason: "a round number no larger than the first, the two under 100 together" },
    { name: "ta", min: 1, max: 8, reason: "the tens of the first number, a / 10" },
    { name: "tb", min: 1, max: 4, reason: "the tens of the second number, b / 10" },
    { name: "ts", min: 2, max: 9, reason: "the tens together, under ten so that the sum is under 100" },
    { name: "sum", min: 20, max: 90, reason: "the sum of two round numbers under 100" },
  ],
  group: roundSumGroup,
});

const roundBefore = (n: Numbers): Picture => [tensColumn(rodsOf(n.ta, STONE), n.ta, ["a", "ta"]), waitingRods(n.tb, WOOD, ["b", "tb"])];
const roundAll = (n: Numbers, standing: number): Picture => [tensColumn([...rodsOf(n.ta, STONE), ...rodsOf(n.tb, WOOD)], standing, ["a", "b", "ta", "tb", "ts", "sum"])];

const roundTens: StepBuilder = ({ numbers: n }) => ({
  asks: "ts",
  record: ref("round.1.record", pick(n, "ta", "tb")),
  entry: sum(n.ta, n.tb),
  example: { a: n.a, op: "+", b: n.b },
  note: ref("round.note", pick(n, "a", "b", "ta", "tb")),
  condition: ref("round.1.condition", pick(n, "ta", "tb")),
  question: ref("round.1.question"),
  hint: ref("round.1.hint"),
  before: roundBefore(n),
  hintPicture: null,
  after: roundAll(n, n.ta),
  summary: ref("round.1.summary", pick(n, "ta", "tb", "ts")),
  slips: slipsOf({ count: { id: "round.slip.count1", picture: roundBefore(n) } }),
});

const roundWhole: StepBuilder = ({ numbers: n }) => ({
  asks: "sum",
  record: ref("round.2.record", pick(n, "a", "b")),
  entry: sum(n.a, n.b),
  note: ref("round.note", pick(n, "a", "b", "ta", "tb")),
  condition: ref("round.2.condition", pick(n, "ts")),
  question: ref("round.2.question"),
  hint: ref("round.2.hint"),
  before: roundAll(n, n.ta + n.tb),
  hintPicture: null,
  after: roundAll(n, n.ta + n.tb),
  summary: ref("round.2.summary", pick(n, "a", "b", "ts", "sum")),
  slips: slipsOf({ ten: { id: "round.slip.ten", values: pick(n, "ts"), picture: roundAll(n, n.ta + n.tb) }, count: { id: "round.slip.count2" } }),
});

export const roundKind: KindSpec = { generator: round, steps: { visible: [roundTens, roundWhole] } };

// ---------- the pictures of a sum of two numbers of two digits

/** the column of the first number's tens, its ones in the first frame, and the second number waiting in front */
const apart = (n: Numbers): Picture => [
  tensColumn(rodsOf(tensOf(n.a), STONE), tensOf(n.a), ["at"]),
  onesFrame(0, n.ua, STONE, ["ua"]),
  waitingRods(tensOf(n.b), WOOD, ["bt"]),
  waitingOnes(n.ub, WOOD, tensOf(n.b), ["ub"]),
];

/** the tens of both in the column (the second's coming in when `growing`), the first's ones in the frame, the second's ones still waiting */
const tensJoined = (n: Numbers, growing: boolean): Picture => [
  tensColumn([...rodsOf(tensOf(n.a), STONE), ...rodsOf(tensOf(n.b), WOOD)], growing ? tensOf(n.a) : tensOf(n.a) + tensOf(n.b), ["at", "bt", "tsum"]),
  onesFrame(0, n.ua, STONE, ["ua"]),
  waitingOnes(n.ub, WOOD, 0, ["ub"]),
];

const tensColumnOf = (n: Numbers): Picture[number] => tensColumn([...rodsOf(tensOf(n.a), STONE), ...rodsOf(tensOf(n.b), WOOD)], tensOf(n.a) + tensOf(n.b), ["at", "bt", "tsum"]);

// ---------- tens: 34 + 25

const tens = fromCandidates({
  kind: "tens",
  bounds: [
    { name: "a", min: 21, max: 88, reason: "the first number, two digits, its tens more than the second's and its ones no fewer" },
    { name: "b", min: 11, max: 44, reason: "the second number, two digits" },
    { name: "at", min: 20, max: 80, reason: "the tens of the first number" },
    { name: "ua", min: 1, max: 8, reason: "the ones of the first number, at least one" },
    { name: "bt", min: 10, max: 40, reason: "the tens of the second number" },
    { name: "ub", min: 1, max: 4, reason: "the ones of the second number, at least one and no more than the first's" },
    { name: "tsum", min: 30, max: 90, reason: "the tens together" },
    { name: "usum", min: 2, max: 9, reason: "the ones together, under ten: no ten is crossed" },
    { name: "sum", min: 32, max: 99, reason: "the sum, under 100" },
  ],
  group: tensSumGroup,
});

const NOTE = (n: Numbers) => ref("tens.note", pick(n, "a", "b", "at", "ua", "bt", "ub"));

/** step 1 of a sum of two numbers of two digits: the tens together. the same for 34 + 25 and for 38 + 27 */
const addTens: StepBuilder = ({ numbers: n }) => ({
  asks: "tsum",
  record: ref("tens.1.record", pick(n, "at", "bt")),
  entry: sum(n.at, n.bt),
  example: { a: n.a, op: "+", b: n.b },
  note: NOTE(n),
  condition: ref("tens.1.condition", pick(n, "a", "b")),
  question: ref("tens.1.question"),
  hint: ref("tens.1.hint"),
  before: apart(n),
  hintPicture: null,
  after: tensJoined(n, true),
  summary: ref("tens.1.summary", pick(n, "at", "bt", "tsum")),
  slips: slipsOf({ ten: { id: "tens.slip.ten1", picture: apart(n) } }),
});

const tensOnes: StepBuilder = ({ numbers: n }) => ({
  asks: "usum",
  record: ref("tens.2.record", pick(n, "ua", "ub")),
  entry: sum(n.ua, n.ub),
  example: { a: n.a, op: "+", b: n.b },
  note: NOTE(n),
  condition: ref("tens.2.condition", pick(n, "ua", "ub")),
  question: ref("tens.2.question"),
  hint: ref("tens.2.hint"),
  before: tensJoined(n, false),
  hintPicture: null,
  after: [tensColumnOf(n), onesFrame(0, n.usum, STONE, ["ua", "ub", "usum"], { markFrom: n.ua, marked: WOOD, grow: n.ua })],
  summary: ref("tens.2.summary", pick(n, "ua", "ub", "usum")),
  slips: slipsOf({ count: { id: "tens.slip.count2", picture: tensJoined(n, false) } }),
});

const tensWhole: StepBuilder = ({ numbers: n }) => {
  const done: Picture = [tensColumnOf(n), onesFrame(0, n.usum, STONE, ["ua", "ub", "usum"], { markFrom: n.ua, marked: WOOD })];
  return {
    asks: "sum",
    record: ref("tens.3.record", pick(n, "tsum", "usum")),
    entry: sum(n.tsum, n.usum),
    example: { a: n.a, op: "+", b: n.b },
    note: NOTE(n),
    condition: ref("tens.3.condition", pick(n, "tsum", "usum")),
    question: ref("tens.3.question"),
    hint: ref("tens.3.hint"),
    before: done,
    hintPicture: null,
    after: done,
    summary: ref("tens.3.summary", pick(n, "a", "b", "at", "bt", "ua", "ub", "tsum", "usum", "sum")),
    slips: slipsOf({ turned: TURNED, ten: { id: "tens.slip.ten3", values: pick(n, "tsum"), picture: done }, count: { id: "tens.slip.count3", values: pick(n, "usum"), picture: done } }),
  };
};

export const tensKind: KindSpec = { generator: tens, steps: { visible: [addTens, tensOnes, tensWhole] } };

// ---------- one: 47 + 5

const one = fromCandidates({
  kind: "one",
  bounds: [
    { name: "a", min: 22, max: 89, reason: "a number of two digits whose ones are 2 to 9, the tens 2 to 8" },
    { name: "b", min: 2, max: 9, reason: "one digit, enough to go across ten and leave something over" },
    { name: "at", min: 20, max: 80, reason: "the tens of the first number" },
    { name: "ua", min: 2, max: 9, reason: "the ones of the first number" },
    { name: "k", min: 1, max: 8, reason: "what fills the ones of the first number to ten, 10 - ua" },
    { name: "r", min: 1, max: 8, reason: "what is left of the second number, b - k: at least 1" },
    { name: "up", min: 30, max: 90, reason: "the round number the first is filled up to, at + 10" },
    { name: "sum", min: 31, max: 98, reason: "the sum, under 100" },
  ],
  group: oneSumGroup,
});

/** the tens of the first number, its ones in the first frame, the wood in a row in front */
const oneApart = (n: Numbers): Picture => [tensColumn(rodsOf(tensOf(n.a), STONE), tensOf(n.a), ["at"]), onesFrame(0, n.ua, STONE, ["ua"]), waitingOnes(n.b, WOOD, 0, ["b"])];
/** the first frame full (the wood just put in when `growing`), what is left of the wood in front */
const oneFull = (n: Numbers, growing: boolean): Picture => [
  tensColumn(rodsOf(tensOf(n.a), STONE), tensOf(n.a), ["at"]),
  onesFrame(0, 10, STONE, ["ua", "k"], { markFrom: n.ua, marked: WOOD, ...(growing ? { grow: n.ua } : {}) }),
  waitingOnes(n.r, WOOD, 0, ["r"]),
];
/** the full frame is a new ten in the column, and the wood that was left stands in the second frame */
const oneTen = (n: Numbers, growing: boolean): Picture => [
  tensColumn([...rodsOf(tensOf(n.a), STONE), rodOfFrame(n.ua)], growing ? tensOf(n.a) : tensOf(n.a) + 1, ["at", "up"]),
  onesFrame(1, n.r, WOOD, ["r"], growing ? { grow: 0 } : {}),
];

const ONE_NOTE = (n: Numbers) => ref("one.note", pick(n, "a", "at", "ua"));

const oneFill: StepBuilder = ({ numbers: n }) => ({
  asks: "k",
  record: ref("one.1.record", pick(n, "a", "up")),
  entry: { left: n.a, op: "+", right: "?", result: n.up },
  example: { a: n.a, op: "+", b: n.b },
  note: ONE_NOTE(n),
  condition: ref("one.1.condition", pick(n, "a", "ua", "b")),
  question: ref("one.1.question"),
  hint: ref("one.1.hint"),
  before: oneApart(n),
  hintPicture: null,
  after: oneFull(n, true),
  summary: ref("one.1.summary", pick(n, "a", "k", "up")),
  slips: slipsOf({ count: { id: "one.slip.count1", picture: oneApart(n) } }),
});

const oneLeft: StepBuilder = ({ numbers: n }) => ({
  asks: "r",
  record: ref("one.2.record", pick(n, "k", "b")),
  entry: { left: n.k, op: "+", right: "?", result: n.b },
  example: { a: n.a, op: "+", b: n.b },
  note: ONE_NOTE(n),
  condition: ref("one.2.condition", pick(n, "b", "k")),
  question: ref("one.2.question"),
  hint: ref("one.2.hint"),
  before: oneFull(n, false),
  hintPicture: null,
  after: oneTen(n, true),
  summary: ref("one.2.summary", pick(n, "b", "k", "r")),
  slips: slipsOf({ count: { id: "one.slip.count2", picture: oneFull(n, false) } }),
});

const oneWhole: StepBuilder = ({ numbers: n }) => ({
  asks: "sum",
  record: ref("one.3.record", pick(n, "up", "r")),
  entry: sum(n.up, n.r),
  example: { a: n.a, op: "+", b: n.b },
  note: ONE_NOTE(n),
  condition: ref("one.3.condition", pick(n, "up", "r")),
  question: ref("one.3.question"),
  hint: ref("one.3.hint", pick(n, "up")),
  before: oneTen(n, false),
  hintPicture: null,
  after: oneTen(n, false),
  summary: ref("one.3.summary", pick(n, "a", "b", "k", "r", "up", "sum")),
  slips: slipsOf({ turned: TURNED, ten: { id: "one.slip.ten3", values: pick(n, "up"), picture: oneTen(n, false) }, count: { id: "one.slip.count3", values: pick(n, "up"), picture: oneTen(n, false) } }),
});

/** the level of numbers: the whole sum asked at once, both numbers in chests; the hint opens in three levels, the steps of the way in turn */
const oneChests: StepBuilder = ({ numbers: n }) => ({
  asks: "sum",
  record: ref("one.numbers.record", pick(n, "a", "b")),
  entry: sum(n.a, n.b),
  condition: ref("one.numbers.condition", pick(n, "a", "b")),
  opened: ref("one.numbers.opened", pick(n, "a", "b")),
  question: ref("one.numbers.question"),
  hint: ref("one.numbers.hint.1", pick(n, "a", "up")),
  hintPicture: oneApart(n),
  hints: [
    { text: ref("one.numbers.hint.2", pick(n, "a", "b", "k", "up")), picture: oneFull(n, true) },
    { text: ref("one.numbers.hint.3", pick(n, "b", "k", "r", "up")), picture: oneTen(n, true) },
  ],
  before: twoChests,
  after: oneTen(n, true),
  summary: ref("one.3.summary", pick(n, "a", "b", "k", "r", "up", "sum")),
  slips: slipsOf({
    turned: TURNED,
    cross: { id: "one.slip.cross", values: pick(n, "a", "k", "up"), picture: oneTen(n, true) },
    ten: { id: "one.slip.ten", values: pick(n, "a", "k", "up"), picture: oneTen(n, false) },
    count: { id: "one.slip.count", values: pick(n, "b", "k", "r"), picture: oneFull(n, false) },
  }),
});

export const oneKind: KindSpec = { generator: one, steps: { visible: [oneFill, oneLeft, oneWhole], numbers: [oneChests] } };

// ---------- carry: 38 + 27

const carry = fromCandidates({
  kind: "carry",
  bounds: [
    { name: "a", min: 26, max: 79, reason: "the first number, two digits, its ones 6 to 9 and its tens 2 to 7" },
    { name: "b", min: 12, max: 39, reason: "the second number, two digits, its ones no more than the first's" },
    { name: "at", min: 20, max: 70, reason: "the tens of the first number" },
    { name: "ua", min: 6, max: 9, reason: "the ones of the first number: with the second's they go across ten" },
    { name: "bt", min: 10, max: 30, reason: "the tens of the second number, fewer than the first's" },
    { name: "ub", min: 2, max: 9, reason: "the ones of the second number" },
    { name: "tsum", min: 30, max: 80, reason: "the tens together, at most 80 so that the ten of the ones keeps the sum under 100" },
    { name: "usum", min: 11, max: 18, reason: "the ones together, over ten" },
    { name: "k", min: 1, max: 4, reason: "what fills the ones of the first number to ten, 10 - ua" },
    { name: "r", min: 1, max: 8, reason: "what is left of the ones of the second, ub - k: at least 1" },
    { name: "sum", min: 41, max: 98, reason: "the sum, under 100" },
  ],
  group: carrySumGroup,
});

/** the ones across ten: the first frame full (the wood just put in when `growing`) and what is left in the second frame */
const carryFrames = (n: Numbers, growing: boolean): Picture => [
  tensColumnOf(n),
  onesFrame(0, 10, STONE, ["ua", "k"], { markFrom: n.ua, marked: WOOD, ...(growing ? { grow: n.ua } : {}) }),
  onesFrame(1, n.r, WOOD, ["r"], growing ? { grow: 0 } : {}),
];
/** the full frame is a new ten, at the end of the column (coming in when `growing`) */
const carryTen = (n: Numbers, growing: boolean): Picture => [
  tensColumn([...rodsOf(tensOf(n.a), STONE), ...rodsOf(tensOf(n.b), WOOD), rodOfFrame(n.ua)], tensOf(n.a) + tensOf(n.b) + (growing ? 0 : 1), ["tsum"]),
  onesFrame(1, n.r, WOOD, ["r"]),
];

const carryOnes: StepBuilder = ({ numbers: n }) => ({
  asks: "usum",
  record: ref("tens.2.record", pick(n, "ua", "ub")),
  entry: sum(n.ua, n.ub),
  example: { a: n.a, op: "+", b: n.b },
  note: NOTE(n),
  condition: ref("carry.2.condition", pick(n, "ua", "ub")),
  question: ref("tens.2.question"),
  hint: ref("carry.2.hint"),
  before: tensJoined(n, false),
  hintPicture: null,
  after: carryFrames(n, true),
  summary: ref("carry.2.summary", pick(n, "ua", "ub", "k", "r", "usum")),
  slips: slipsOf({
    turned: TURNED,
    cross: { id: "carry.slip.cross2", picture: carryFrames(n, true) },
    count: { id: "carry.slip.count2", values: pick(n, "ua", "k"), picture: carryFrames(n, true) },
  }),
});

const carryWhole: StepBuilder = ({ numbers: n }) => ({
  asks: "sum",
  record: ref("tens.3.record", pick(n, "tsum", "usum")),
  entry: sum(n.tsum, n.usum),
  example: { a: n.a, op: "+", b: n.b },
  note: NOTE(n),
  condition: ref("carry.3.condition", pick(n, "tsum", "usum")),
  question: ref("tens.3.question"),
  hint: ref("carry.3.hint", pick(n, "usum")),
  before: carryFrames(n, false),
  hintPicture: null,
  after: carryTen(n, true),
  summary: ref("carry.3.summary", pick(n, "a", "b", "tsum", "usum", "sum")),
  slips: slipsOf({
    turned: TURNED,
    ten: { id: "carry.slip.ten3", values: pick(n, "tsum", "usum"), picture: carryTen(n, true) },
    count: { id: "tens.slip.count3", values: pick(n, "usum"), picture: carryFrames(n, false) },
  }),
});

const carryChests: StepBuilder = ({ numbers: n }) => ({
  asks: "sum",
  record: ref("one.numbers.record", pick(n, "a", "b")),
  entry: sum(n.a, n.b),
  condition: ref("one.numbers.condition", pick(n, "a", "b")),
  opened: ref("one.numbers.opened", pick(n, "a", "b")),
  question: ref("one.numbers.question"),
  hint: ref("carry.numbers.hint.1", pick(n, "a", "b", "at", "ua", "bt", "ub")),
  hintPicture: apart(n),
  hints: [
    { text: ref("carry.numbers.hint.2", pick(n, "at", "bt", "tsum", "ua", "k")), picture: tensJoined(n, true) },
    { text: ref("carry.numbers.hint.3", pick(n, "ua", "ub", "usum", "tsum")), picture: carryFrames(n, true) },
  ],
  before: twoChests,
  after: carryTen(n, true),
  summary: ref("carry.3.summary", pick(n, "a", "b", "tsum", "usum", "sum")),
  slips: slipsOf({
    turned: TURNED,
    cross: { id: "carry.slip.cross", values: pick(n, "ua", "ub", "usum"), picture: carryTen(n, true) },
    ten: { id: "carry.slip.ten", values: pick(n, "at", "bt", "tsum"), picture: tensJoined(n, false) },
    count: { id: "carry.slip.count", values: pick(n, "ua", "ub", "usum"), picture: carryFrames(n, false) },
  }),
});

export const carryKind: KindSpec = { generator: carry, steps: { visible: [addTens, carryOnes, carryWhole], numbers: [carryChests] } };
