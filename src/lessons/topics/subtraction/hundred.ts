import { fromCandidates } from "@/lessons/engine";
import type { DotFrame, Entry, KindSpec, Numbers, Picture, StepBuilder, TextRef } from "@/lessons/engine";
import { slipsOf } from "../addition/hundred";
import { borrowDiffGroup, oneDiffGroup, roundDiffGroup, tensDiffGroup } from "../tens/groups";
import { EARTH, STONE, onesFrame, rodsOf, tensColumn } from "../tens/pictures";
import { chest } from "./pictures";

/**
 * the differences within 100 of the training of subtraction (the owner, 23.12.2026), after the subtraction across ten within 20. four kinds, each with its own steps:
 *   round   70 − 40: the tens taken as tens (7 − 4), then the blocks
 *   tens    58 − 23: tens from tens (50 − 20), ones from ones (8 − 3), then the two together (30 + 5)
 *   one     41 − 3: the way of 15 − 7 with tens before it: 3 taken apart into the 1 of the frame and 2 more (1 + 2), then 40 − 2
 *   borrow  52 − 27: the tens first (52 − 20), then 7 taken apart into the 2 of the frame and 5 more (2 + 5), then 30 − 5 from a ten opened into the frame
 * every block is stone, and what is to be taken away is earth. a ten is a rod of ten blocks in the column behind the frame, a one is a block in the frame; a ten that is
 * opened stands in the frame as ten blocks (tens/pictures.ts). at the level of numbers the whole example is one question, and its hint opens step by step.
 */

const ref = (id: string, values?: Numbers): TextRef => (values ? { id, values } : { id });
const pick = (n: Numbers, ...names: string[]): Numbers => Object.fromEntries(names.map((name) => [name, n[name]]));
const tensOf = (n: number): number => Math.floor(n / 10);
const minus = (left: number, right: number): Entry => ({ left, op: "−", right, result: "?" });
const TURNED = { id: "slip.turned" };
const dots = (n: number): DotFrame[] => [{ rows: 2, cols: 5, filled: n }];

/** a column of `stone` rods of stone and, after them, `away` rods of earth that are to be taken away */
const column = (stone: number, away: number, shown: readonly string[]): Picture[number] => tensColumn([...rodsOf(stone, STONE), ...rodsOf(away, EARTH)], stone + away, shown);

// ---------- round: 70 − 40

const round = fromCandidates({
  kind: "round",
  bounds: [
    { name: "a", min: 20, max: 90, reason: "a round number of two digits" },
    { name: "b", min: 10, max: 80, reason: "a round number smaller than the first, at least what is left" },
    { name: "ta", min: 2, max: 9, reason: "the tens of the first number, a / 10" },
    { name: "tb", min: 1, max: 8, reason: "the tens of the second number, b / 10" },
    { name: "td", min: 1, max: 4, reason: "the tens that are left, no more than those taken" },
    { name: "diff", min: 10, max: 40, reason: "the difference of two round numbers" },
  ],
  group: roundDiffGroup,
});

const ROUND_NOTE = (n: Numbers) => ref("round.note", pick(n, "a", "b", "ta", "tb"));

const roundTens: StepBuilder = ({ numbers: n }) => ({
  asks: "td",
  record: ref("round.1.record", pick(n, "ta", "tb")),
  entry: minus(n.ta, n.tb),
  example: { a: n.a, op: "−", b: n.b },
  note: ROUND_NOTE(n),
  condition: ref("round.1.condition", pick(n, "ta", "tb")),
  question: ref("round.1.question"),
  hint: ref("round.1.hint"),
  before: [column(n.td, n.tb, ["ta", "tb", "td"])],
  hintPicture: null,
  after: [column(n.td, 0, ["td"])],
  summary: ref("round.1.summary", pick(n, "ta", "tb", "td")),
  slips: slipsOf({ count: { id: "round.slip.count1", picture: [column(n.td, n.tb, ["ta", "tb", "td"])] } }),
});

const roundWhole: StepBuilder = ({ numbers: n }) => ({
  asks: "diff",
  record: ref("round.2.record", pick(n, "a", "b")),
  entry: minus(n.a, n.b),
  note: ROUND_NOTE(n),
  condition: ref("round.2.condition", pick(n, "td")),
  question: ref("round.2.question"),
  hint: ref("round.2.hint"),
  before: [column(n.td, 0, ["td", "diff"])],
  hintPicture: null,
  after: [column(n.td, 0, ["td", "diff"])],
  summary: ref("round.2.summary", pick(n, "a", "b", "td", "diff")),
  slips: slipsOf({ ten: { id: "round.slip.ten", values: pick(n, "td"), picture: [column(n.td, 0, ["td", "diff"])] }, count: { id: "round.slip.count2" } }),
});

export const roundKind: KindSpec = { generator: round, steps: { visible: [roundTens, roundWhole] } };

// ---------- tens: 58 − 23

const tens = fromCandidates({
  kind: "tens",
  bounds: [
    { name: "a", min: 22, max: 99, reason: "the first number, two digits, its ones at least twice the second's" },
    { name: "b", min: 11, max: 84, reason: "the second number, two digits, its tens fewer than the first's" },
    { name: "at", min: 20, max: 90, reason: "the tens of the first number" },
    { name: "ua", min: 2, max: 9, reason: "the ones of the first number" },
    { name: "bt", min: 10, max: 80, reason: "the tens of the second number" },
    { name: "ub", min: 1, max: 4, reason: "the ones of the second number, at most half the first's: no ten is crossed" },
    { name: "tdiff", min: 10, max: 80, reason: "the tens that are left" },
    { name: "udiff", min: 1, max: 8, reason: "the ones that are left" },
    { name: "diff", min: 11, max: 88, reason: "the difference" },
  ],
  group: tensDiffGroup,
});

const NOTE = (n: Numbers) => ref("tens.note", pick(n, "a", "b", "at", "ua", "bt", "ub"));

const tensTens: StepBuilder = ({ numbers: n }) => {
  const before: Picture = [column(tensOf(n.tdiff), tensOf(n.bt), ["at", "bt", "tdiff"]), onesFrame(0, n.ua, STONE, ["ua"])];
  return {
    asks: "tdiff",
    record: ref("tens.1.record", pick(n, "at", "bt")),
    entry: minus(n.at, n.bt),
    example: { a: n.a, op: "−", b: n.b },
    note: NOTE(n),
    condition: ref("tens.1.condition", pick(n, "a", "b")),
    question: ref("tens.1.question"),
    hint: ref("tens.1.hint"),
    before,
    hintPicture: null,
    after: [column(tensOf(n.tdiff), 0, ["tdiff"]), onesFrame(0, n.ua, STONE, ["ua"])],
    summary: ref("tens.1.summary", pick(n, "at", "bt", "tdiff")),
    slips: slipsOf({ ten: { id: "tens.slip.ten1", picture: before } }),
  };
};

const tensOnes: StepBuilder = ({ numbers: n }) => {
  const before: Picture = [column(tensOf(n.tdiff), 0, ["tdiff"]), onesFrame(0, n.ua, STONE, ["ua", "ub", "udiff"], { markFrom: n.udiff, marked: EARTH })];
  return {
    asks: "udiff",
    record: ref("tens.2.record", pick(n, "ua", "ub")),
    entry: minus(n.ua, n.ub),
    example: { a: n.a, op: "−", b: n.b },
    note: NOTE(n),
    condition: ref("tens.2.condition", pick(n, "ua", "ub")),
    question: ref("tens.2.question"),
    hint: ref("tens.2.hint"),
    before,
    hintPicture: null,
    after: [column(tensOf(n.tdiff), 0, ["tdiff"]), onesFrame(0, n.udiff, STONE, ["udiff"])],
    summary: ref("tens.2.summary", pick(n, "ua", "ub", "udiff")),
    slips: slipsOf({ count: { id: "tens.slip.count2", picture: before } }),
  };
};

const tensWhole: StepBuilder = ({ numbers: n }) => {
  const done: Picture = [column(tensOf(n.tdiff), 0, ["tdiff"]), onesFrame(0, n.udiff, STONE, ["udiff"])];
  return {
    asks: "diff",
    record: ref("tens.3.record", pick(n, "tdiff", "udiff")),
    entry: { left: n.tdiff, op: "+", right: n.udiff, result: "?" },
    example: { a: n.a, op: "−", b: n.b },
    note: NOTE(n),
    condition: ref("tens.3.condition", pick(n, "tdiff", "udiff")),
    question: ref("tens.3.question"),
    hint: ref("tens.3.hint"),
    before: done,
    hintPicture: null,
    after: done,
    summary: ref("tens.3.summary", pick(n, "a", "b", "at", "bt", "ua", "ub", "tdiff", "udiff", "diff")),
    slips: slipsOf({ turned: TURNED, ten: { id: "tens.slip.ten3", values: pick(n, "tdiff"), picture: done }, count: { id: "tens.slip.count3", values: pick(n, "udiff"), picture: done } }),
  };
};

export const tensKind: KindSpec = { generator: tens, steps: { visible: [tensTens, tensOnes, tensWhole] } };

// ---------- the pictures of taking across ten

/** the tens and the ones in the frame, the ones to go marked as earth when `marked` */
const withOnes = (rods: number, ua: number, marked: boolean): Picture => [column(rods, 0, ["at"]), onesFrame(0, ua, STONE, ["ua"], marked ? { markFrom: 0, marked: EARTH } : {})];
/** the ones of the frame gone: the tens alone, a round number */
const roundOnly = (rods: number): Picture => [column(rods, 0, ["at"]), onesFrame(0, 0, STONE, [])];
/** a ten opened into the frame (its blocks just come in when `opening`), the last `k` of them earth */
const opened = (rods: number, k: number, opening: boolean): Picture => [column(rods, 0, []), onesFrame(0, 10, STONE, ["k"], { markFrom: 10 - k, marked: EARTH, ...(opening ? { grow: 0 } : {}) })];
/** what is left: the tens and the stone of the opened ten */
const leftOf = (rods: number, k: number): Picture => [column(rods, 0, []), onesFrame(0, 10 - k, STONE, [])];

// ---------- one: 41 − 3

const one = fromCandidates({
  kind: "one",
  bounds: [
    { name: "a", min: 21, max: 98, reason: "a number of two digits whose ones are fewer than what is taken, at least one; the tens 2 to 9" },
    { name: "b", min: 2, max: 9, reason: "one digit, more than the ones of the first number" },
    { name: "at", min: 20, max: 90, reason: "the tens of the first number" },
    { name: "ua", min: 1, max: 8, reason: "the ones of the first number" },
    { name: "k", min: 1, max: 8, reason: "what is still to take from a ten, b - ua" },
    { name: "diff", min: 12, max: 89, reason: "the difference, at - k" },
  ],
  group: oneDiffGroup,
});

const ONE_NOTE = (n: Numbers) => ref("one.note", pick(n, "a", "at", "ua"));

const oneSplit: StepBuilder = ({ numbers: n }) => ({
  asks: "k",
  record: ref("one.1.record", pick(n, "ua", "b")),
  entry: { left: n.ua, op: "+", right: "?", result: n.b },
  example: { a: n.a, op: "−", b: n.b },
  note: ONE_NOTE(n),
  condition: ref("one.1.condition", pick(n, "a", "ua", "b")),
  question: ref("one.1.question"),
  hint: ref("one.1.hint", pick(n, "b", "ua")),
  hintDots: dots(n.b),
  before: withOnes(tensOf(n.a), n.ua, true),
  hintPicture: null,
  after: roundOnly(tensOf(n.a)),
  summary: ref("one.1.summary", pick(n, "b", "ua", "k")),
  slips: slipsOf({ count: { id: "one.slip.count1", values: pick(n, "b", "ua") } }),
});

const oneTake: StepBuilder = ({ numbers: n }) => ({
  asks: "diff",
  record: ref("one.2.record", pick(n, "at", "k")),
  entry: minus(n.at, n.k),
  example: { a: n.a, op: "−", b: n.b },
  note: ref("one.2.note", pick(n, "a", "ua", "at")),
  condition: ref("one.2.condition", pick(n, "at", "k")),
  question: ref("one.2.question"),
  hint: ref("one.2.hint"),
  before: opened(tensOf(n.a) - 1, n.k, true),
  hintPicture: null,
  after: leftOf(tensOf(n.a) - 1, n.k),
  summary: ref("one.2.summary", pick(n, "a", "b", "ua", "k", "at", "diff")),
  slips: slipsOf({
    turned: TURNED,
    cross: { id: "one.slip.cross2", values: pick(n, "k"), picture: opened(tensOf(n.a) - 1, n.k, false) },
    ten: { id: "one.slip.ten2", values: pick(n, "at"), picture: opened(tensOf(n.a) - 1, n.k, false) },
    count: { id: "one.slip.count2", values: pick(n, "k"), picture: opened(tensOf(n.a) - 1, n.k, false) },
  }),
});

const oneChests: StepBuilder = ({ numbers: n }) => ({
  asks: "diff",
  record: ref("one.numbers.record", pick(n, "a", "b")),
  entry: minus(n.a, n.b),
  condition: ref("one.numbers.condition", pick(n, "a", "b")),
  opened: ref("one.numbers.opened", pick(n, "a", "b")),
  question: ref("one.numbers.question"),
  hint: ref("one.numbers.hint.1", pick(n, "a", "at", "ua")),
  hintPicture: withOnes(tensOf(n.a), n.ua, true),
  hints: [
    { text: ref("one.numbers.hint.2", pick(n, "a", "ua", "at", "b")), picture: roundOnly(tensOf(n.a)), dots: dots(n.b) },
    { text: ref("one.numbers.hint.3", pick(n, "b", "ua", "k", "at")), picture: opened(tensOf(n.a) - 1, n.k, true) },
  ],
  before: [chest],
  after: leftOf(tensOf(n.a) - 1, n.k),
  summary: ref("one.2.summary", pick(n, "a", "b", "ua", "k", "at", "diff")),
  slips: slipsOf({
    turned: TURNED,
    cross: { id: "one.slip.cross", values: pick(n, "ua", "b", "k", "at"), picture: opened(tensOf(n.a) - 1, n.k, false) },
    ten: { id: "one.slip.ten", values: pick(n, "a", "ua", "at"), picture: roundOnly(tensOf(n.a)) },
    count: { id: "one.slip.count", values: pick(n, "b", "ua", "k"), picture: opened(tensOf(n.a) - 1, n.k, false) },
  }),
});

export const oneKind: KindSpec = { generator: one, steps: { visible: [oneSplit, oneTake], numbers: [oneChests] } };

// ---------- borrow: 52 − 27

const borrow = fromCandidates({
  kind: "borrow",
  bounds: [
    { name: "a", min: 31, max: 98, reason: "the first number, two digits, its ones fewer than the second's and at least one" },
    { name: "b", min: 12, max: 79, reason: "the second number, two digits, its tens at least two fewer than the first's" },
    { name: "at", min: 30, max: 90, reason: "the tens of the first number" },
    { name: "ua", min: 1, max: 8, reason: "the ones of the first number" },
    { name: "bt", min: 10, max: 70, reason: "the tens of the second number" },
    { name: "ub", min: 2, max: 9, reason: "the ones of the second number, more than the first's: a ten is crossed" },
    { name: "mid", min: 21, max: 88, reason: "what is left once the tens are taken, a - bt" },
    { name: "tmid", min: 20, max: 80, reason: "the round number once the ones of the first are taken too" },
    { name: "k", min: 1, max: 8, reason: "what is still to take from a ten, ub - ua" },
    { name: "diff", min: 12, max: 79, reason: "the difference, tmid - k" },
  ],
  group: borrowDiffGroup,
});

const borrowTens: StepBuilder = ({ numbers: n }) => {
  const before: Picture = [column(tensOf(n.tmid), tensOf(n.bt), ["at", "bt"]), onesFrame(0, n.ua, STONE, ["ua"])];
  return {
    asks: "mid",
    record: ref("borrow.1.record", pick(n, "a", "bt")),
    entry: minus(n.a, n.bt),
    example: { a: n.a, op: "−", b: n.b },
    note: NOTE(n),
    condition: ref("borrow.1.condition", pick(n, "a", "bt")),
    question: ref("borrow.1.question"),
    hint: ref("borrow.1.hint"),
    before,
    hintPicture: null,
    after: withOnes(tensOf(n.tmid), n.ua, false),
    summary: ref("borrow.1.summary", pick(n, "a", "bt", "mid")),
    slips: slipsOf({ turned: TURNED, ten: { id: "tens.slip.ten1", picture: before }, count: { id: "slip.count", picture: before } }),
  };
};

const borrowSplit: StepBuilder = ({ numbers: n }) => ({
  asks: "k",
  record: ref("borrow.2.record", pick(n, "ua", "ub")),
  entry: { left: n.ua, op: "+", right: "?", result: n.ub },
  example: { a: n.a, op: "−", b: n.b },
  note: NOTE(n),
  condition: ref("borrow.2.condition", pick(n, "ua", "ub")),
  question: ref("one.1.question"),
  hint: ref("borrow.2.hint", pick(n, "ub", "ua")),
  hintDots: dots(n.ub),
  before: withOnes(tensOf(n.tmid), n.ua, true),
  hintPicture: null,
  after: roundOnly(tensOf(n.tmid)),
  summary: ref("borrow.2.summary", pick(n, "ub", "ua", "k")),
  slips: slipsOf({ count: { id: "borrow.slip.count2", values: pick(n, "ub", "ua") } }),
});

const borrowTake: StepBuilder = ({ numbers: n }) => ({
  asks: "diff",
  record: ref("borrow.3.record", pick(n, "tmid", "k")),
  entry: minus(n.tmid, n.k),
  example: { a: n.a, op: "−", b: n.b },
  note: ref("borrow.3.note", pick(n, "mid", "ua", "tmid")),
  condition: ref("borrow.3.condition", pick(n, "tmid", "k")),
  question: ref("one.2.question"),
  hint: ref("one.2.hint"),
  before: opened(tensOf(n.tmid) - 1, n.k, true),
  hintPicture: null,
  after: leftOf(tensOf(n.tmid) - 1, n.k),
  summary: ref("borrow.3.summary", pick(n, "a", "b", "bt", "ua", "k", "mid", "tmid", "diff")),
  slips: slipsOf({
    turned: TURNED,
    cross: { id: "one.slip.cross2", values: pick(n, "k"), picture: opened(tensOf(n.tmid) - 1, n.k, false) },
    ten: { id: "borrow.slip.ten3", values: pick(n, "tmid"), picture: opened(tensOf(n.tmid) - 1, n.k, false) },
    count: { id: "one.slip.count2", values: pick(n, "k"), picture: opened(tensOf(n.tmid) - 1, n.k, false) },
  }),
});

const borrowChests: StepBuilder = ({ numbers: n }) => ({
  asks: "diff",
  record: ref("one.numbers.record", pick(n, "a", "b")),
  entry: minus(n.a, n.b),
  condition: ref("one.numbers.condition", pick(n, "a", "b")),
  opened: ref("one.numbers.opened", pick(n, "a", "b")),
  question: ref("one.numbers.question"),
  hint: ref("borrow.numbers.hint.1", pick(n, "a", "b", "bt", "ub")),
  hintPicture: [column(tensOf(n.tmid), tensOf(n.bt), ["at", "bt"]), onesFrame(0, n.ua, STONE, ["ua"])],
  hints: [
    { text: ref("borrow.numbers.hint.2", pick(n, "a", "bt", "mid", "ub", "ua")), picture: withOnes(tensOf(n.tmid), n.ua, true) },
    { text: ref("borrow.numbers.hint.3", pick(n, "mid", "ua", "tmid", "k")), picture: opened(tensOf(n.tmid) - 1, n.k, true) },
  ],
  before: [chest],
  after: leftOf(tensOf(n.tmid) - 1, n.k),
  summary: ref("borrow.3.summary", pick(n, "a", "b", "bt", "ua", "k", "mid", "tmid", "diff")),
  slips: slipsOf({
    turned: TURNED,
    cross: { id: "borrow.slip.cross", values: pick(n, "ua", "ub", "k", "tmid"), picture: opened(tensOf(n.tmid) - 1, n.k, false) },
    ten: { id: "borrow.slip.ten", values: pick(n, "a", "bt", "mid"), picture: withOnes(tensOf(n.tmid), n.ua, false) },
    count: { id: "borrow.slip.count", values: pick(n, "ub", "ua", "k"), picture: opened(tensOf(n.tmid) - 1, n.k, false) },
  }),
});

export const borrowKind: KindSpec = { generator: borrow, steps: { visible: [borrowTens, borrowSplit, borrowTake], numbers: [borrowChests] } };
