import { fromCandidates, sumIsSlip } from "@/lessons/engine";
import type { Bound, Entry, Generator, KindSpec, Lesson, LessonSpec, Numbers, Picture, PlanEntry, StepBuilder, TextRef } from "@/lessons/engine";
import { slipsOf } from "../addition/hundred";
import { BRICK, STONE, WOOD, bands, chest, countedButLast, endOf } from "./grid";
import type { Band, Drawn } from "./grid";
import { WAY, formerGroup, hardGroup, middleGroup, multiplicationGroup } from "./groups";
import { allRows, lidOverRows } from "./pictures";

/**
 * the training of multiplication: the whole table, 2 to 9 by 2 to 9 (the owner, 23.12.2026). "r · c" is r rows of c blocks, and after the answer it is written both ways, as
 * the sandbox and the houses write it: "3 ряда по 4: 3 · 4 = 4 · 3 = 12". three kinds of task, met in this order at every level, from what is known to what is built on it:
 *   rows  a factor 2 or 5: the rows are added one to another, counted row by row
 *   mid   a factor 3 or 4: 3 rows are 2 rows and one more, 4 rows are 2 rows twice
 *   hard  6 to 9 by 6 to 9: through a known neighbour (6 · 7 = 5 · 7 + 7), by doubling (8 · 7 = 4 · 7 + 4 · 7), the nines (9 · 7 = 7 · 10 − 7)
 * at visible an example of parts has two steps, the part from the table the child knows and then the whole, each with the band of its rows coming in counted row by row; at
 * numbers the whole example is asked at once, and its hint opens the way a level at a time. the hint never says the answer of its step: where its last level counts rows, it
 * counts them but the last one, which the child adds.
 * the numbers: r rows, c blocks in a row, p the whole; r1 and r2 the rows of the two parts, p1 and p2 their blocks (groups.ts). the texts: src/explain/multiplication/lesson.*.json
 */

const ID = "multiplication/lesson";

const ref = (id: string, values?: Numbers): TextRef => (values ? { id, values } : { id });
const pick = (n: Numbers, ...names: string[]): Numbers => Object.fromEntries(names.map((name) => [name, n[name]]));
const times = (left: number, right: number): Entry => ({ left, op: "·", right, result: "?" });
/** "3 ряда" and "5 рядов": the form of the word by the number of rows */
const form = (rows: number): "few" | "many" => (rows <= 4 ? "few" : "many");

const bound = (name: string, min: number, max: number, reason: string): Bound => ({ name, min, max, reason });
const partsBounds = (r: [number, number], c: [number, number], p: [number, number]): Bound[] => [
  bound("r", r[0], r[1], "the rows of the example"),
  bound("c", c[0], c[1], "the blocks in a row"),
  bound("p", p[0], p[1], "the whole, r · c"),
  bound("way", 1, 3, "the way of the example: 1 a known part and more rows, 2 two halves, 3 the nines"),
  bound("r1", 2, 9, "the rows of the first part (for the nines every row, each of ten)"),
  bound("p1", 6, 90, "the blocks of the first part, r1 · c (for the nines 10 · r)"),
  bound("r2", 1, 9, "the rows of the second part (for the nines the blocks taken away, one in each row)"),
  bound("p2", 3, 32, "the blocks of the second part, r2 · c (for the nines r)"),
];

// ---------- the kinds

const rowsGen = fromCandidates({
  kind: "rows",
  bounds: [bound("r", 2, 5, "2 rows or 5 rows: the factor 2 or 5"), bound("c", 2, 9, "a row of 2 to 9 blocks"), bound("p", 4, 45, "the whole, r · c")],
  group: multiplicationGroup,
});
const midGen = fromCandidates({ kind: "mid", bounds: partsBounds([3, 4], [3, 9], [9, 36]), group: middleGroup });
const hardGen = fromCandidates({ kind: "hard", bounds: partsBounds([6, 9], [6, 9], [36, 81]), group: hardGroup });

// ---------- the pictures

const ALL = ["r", "c", "p"];
const stand = (band: Band, shown: readonly string[] = []): Drawn => ({ band, look: "stand", shown });
const grow = (band: Band, shown: readonly string[] = []): Drawn => ({ band, look: "grow", shown });

/** the rows of a plain example in one band, two rows side by side of stone and wood */
const plain = (n: Numbers): Band => ({ rows: n.r, perRow: n.c, material: STONE, alternate: WOOD });
const plainStanding = (n: Numbers): Picture => bands([stand(plain(n), ALL)]);

/** the first part of an example of parts, stone; for the nines the rows of ten, the tenth block of brick */
const firstBand = (n: Numbers): Band => (n.way === WAY.nines ? { rows: n.r, perRow: 10, material: STONE, tail: BRICK } : { rows: n.r1, perRow: n.c, material: STONE });
/** the second part, wood */
const secondBand = (n: Numbers): Band => ({ rows: n.r2, perRow: n.c, material: WOOD });
/** the nines once the brick is taken away: rows of nine */
const ninesLeft = (n: Numbers): Band => ({ rows: n.r, perRow: n.c, material: STONE });

/**
 * the pictures of an example of parts, by what is counted: `none` both parts standing; `first` the first part coming in counted; `firstBut` counted but its last row; `second`
 * the first standing and the second coming in counted (for the nines the brick taken away); `both` each part counted on its own (for the nines the rows of nine counted)
 */
type Count = "none" | "first" | "firstBut" | "second" | "both";
function partsPicture(n: Numbers, count: Count): Picture {
  if (n.way === WAY.nines) {
    const ten = firstBand(n);
    if (count === "first") return bands([grow(ten, ["r", "r1", "p1"])]);
    if (count === "firstBut") return bands(countedButLast(ten, ["r", "r1"]));
    if (count === "second") return bands([stand(ninesLeft(n), ["r", "c"])]);
    if (count === "both") return bands([grow(ninesLeft(n), ALL)]);
    return bands([stand(ten, ["r", "r1", "p2"])]);
  }
  const one = firstBand(n);
  const two = secondBand(n);
  const first: Drawn[] = count === "first" || count === "both" ? [grow(one, ["r1", "c", "p1"])] : count === "firstBut" ? countedButLast(one, ["r1", "c"]) : [stand(one, ["r1", "c"])];
  const second: Drawn[] = count === "second" || count === "both" ? [grow(two, ["r2", "p2"])] : [stand(two, ["r2"])];
  return bands([...first, ...second]);
}

// ---------- the steps of a fact of 2 or 5: the rows counted one after another

const NOTE = (n: Numbers): TextRef => ref(`mult.note.${form(n.r)}`, pick(n, "r", "c"));
const SUMMARY = (n: Numbers): TextRef => ref(`mult.summary.${form(n.r)}`, pick(n, "r", "c", "p"));

/** the slips of a step that asks a whole r · c, each with the picture where it went wrong: the rows (row, sum) or the two parts put together (count) */
const wholeSlips = (n: Numbers, standing: Picture, parts?: Picture) =>
  slipsOf({
    row: { id: "mult.slip.row", values: pick(n, "r", "c"), picture: standing },
    ...(sumIsSlip(n.r, n.c) ? { sum: { id: "mult.slip.sum", values: pick(n, "r", "c"), picture: standing } } : {}),
    count: parts ? { id: "parts.slip.count", values: pick(n, "p1", "p2"), picture: parts } : { id: "mult.slip.count", values: pick(n, "c"), picture: standing },
  });

/** a step that asks a whole r · c of the rows: the same at every level but for its condition and its picture before the answer */
const rowsStep =
  (level: "visible" | "covered" | "numbers"): StepBuilder =>
  ({ numbers: n }) => ({
    asks: "p",
    record: ref("mult.record", pick(n, "r", "c")),
    entry: times(n.r, n.c),
    note: NOTE(n),
    condition: ref(`mult.${level}.condition`, pick(n, "r", "c")),
    ...(level === "visible" ? {} : { opened: ref(`mult.${level}.opened`, pick(n, "r", "c")) }),
    question: ref("mult.question"),
    // the rows and what a row holds; then the rows counted, a row after another, but the last one
    hint: ref("mult.hint.rows", pick(n, "r", "c")),
    hintPicture: level === "visible" ? null : plainStanding(n),
    hints: [{ text: ref("mult.hint.count", pick(n, "c")), picture: bands(countedButLast(plain(n), ALL)) }],
    // at covered the nearest row is open, so its c blocks can be counted, and the other rows are under one solid lid; at numbers every block is in the chest
    before: level === "visible" ? plainStanding(n) : level === "covered" ? [allRows(n.r, n.c, ["c"]), lidOverRows(n.r, n.c)] : [chest],
    after: bands([grow(plain(n), ALL)]),
    summary: SUMMARY(n),
    slips: wholeSlips(n, plainStanding(n)),
  });

const rowsKind = (generator: Generator): KindSpec => ({ generator, steps: { visible: [rowsStep("visible")], covered: [rowsStep("covered")], numbers: [rowsStep("numbers")] } });

// ---------- the steps of the parts: 3 · 7 = 2 · 7 + 7, 8 · 7 = 4 · 7 + 4 · 7, 9 · 7 = 7 · 10 − 7

/** the name of the way of an example in the ids of its lines */
const wayOf = (n: Numbers): "more" | "double" | "nines" => (n.way === WAY.nines ? "nines" : n.way === WAY.double ? "double" : "more");

/** the line under every step of an example of parts: the way, written whole from the start (6 · 7 = 5 · 7 + 1 · 7) */
const PARTS_NOTE = (n: Numbers): TextRef => ref(`parts.note.${wayOf(n)}`, pick(n, "r", "c", "r1", "r2"));
const PARTS_SUMMARY = (n: Numbers): TextRef => ref(`parts.summary.${wayOf(n)}.${form(n.r)}`, pick(n, "r", "c", "p", "p1", "p2"));

/** step 1: the first part, from the table the child knows (2 · 7, 5 · 7, 4 · 7), or the rows of ten (7 · 10) */
const partOne: StepBuilder = ({ numbers: n }) => {
  const way = wayOf(n);
  const nines = way === "nines";
  const own = nines ? pick(n, "r1") : pick(n, "r1", "c");
  return {
    asks: "p1",
    record: ref(nines ? "nines.1.record" : "parts.1.record", own),
    entry: nines ? times(n.r1, 10) : times(n.r1, n.c),
    example: { a: n.r, op: "·", b: n.c },
    note: PARTS_NOTE(n),
    condition: ref(`${way}.1.condition`, own),
    question: ref(`${way}.1.question`),
    hint: ref(nines ? "nines.1.hint" : "parts.1.hint", own),
    hintPicture: null,
    hints: [{ text: nines ? ref("nines.hint.count") : ref("mult.hint.count", pick(n, "c")), picture: partsPicture(n, "firstBut") }],
    before: partsPicture(n, "none"),
    after: partsPicture(n, "first"),
    summary: ref(nines ? "nines.1.summary" : "parts.1.summary", nines ? pick(n, "r1", "p1") : pick(n, "r1", "c", "p1")),
    slips: slipsOf({
      row: { id: "parts.slip.row", values: pick(n, "r1"), picture: partsPicture(n, "none") },
      // the rows and the blocks of a row added (2 · 4 as 6); not at the rows of ten, where the sum is far from the product
      ...(!nines && sumIsSlip(n.r1, n.c) ? { sum: { id: "parts.slip.sum", values: pick(n, "r1", "c"), picture: partsPicture(n, "none") } } : {}),
      count: { id: "parts.slip.count1", picture: partsPicture(n, "none") },
    }),
  };
};

/** step 2: the two parts put together (35 + 7, 28 + 28), or the brick taken away (70 − 7) */
const partsWhole: StepBuilder = ({ numbers: n }) => {
  const way = wayOf(n);
  const nines = way === "nines";
  const before = partsPicture(n, nines ? "none" : "second");
  return {
    asks: "p",
    record: ref(nines ? "nines.2.record" : "parts.2.record", pick(n, "p1", "p2")),
    entry: { left: n.p1, op: nines ? "−" : "+", right: n.p2, result: "?" },
    example: { a: n.r, op: "·", b: n.c },
    note: PARTS_NOTE(n),
    condition: ref(`${way}.2.condition`, pick(n, "p1", "p2")),
    question: ref(`${way}.2.question`),
    hint: ref(nines ? "nines.2.hint" : "parts.2.hint", pick(n, "p1", "p2")),
    hintPicture: null,
    before,
    after: partsPicture(n, nines ? "second" : "both"),
    summary: PARTS_SUMMARY(n),
    slips: slipsOf({
      turned: { id: "slip.turned" },
      cross: { id: nines ? "nines.slip.cross" : "parts.slip.cross", values: pick(n, "p1", "p2"), picture: before },
      ten: { id: "parts.slip.ten", picture: before },
      count: { id: "parts.slip.count", values: pick(n, "p1", "p2"), picture: before },
    }),
  };
};

/** the level of numbers: the whole example asked at once, in the chest; the hint opens the way a level at a time and never says the whole */
const partsNumbers: StepBuilder = ({ numbers: n }) => {
  const way = wayOf(n);
  return {
    asks: "p",
    record: ref("mult.record", pick(n, "r", "c")),
    entry: times(n.r, n.c),
    // the note reads the entry only: the way into parts is the hint's to open, a level at a time
    note: NOTE(n),
    condition: ref("mult.numbers.condition", pick(n, "r", "c")),
    opened: ref("mult.numbers.opened", pick(n, "r", "c")),
    question: ref("mult.question"),
    hint: ref(`${way}.numbers.hint.1`, pick(n, "r", "c", "r1", "r2")),
    hintPicture: partsPicture(n, "none"),
    hints: [
      { text: ref(`${way}.numbers.hint.2`, pick(n, "r1", "c", "p1")), picture: partsPicture(n, "first") },
      { text: ref(`${way}.numbers.hint.3`, pick(n, "r2", "c", "p1", "p2")), picture: partsPicture(n, "second") },
    ],
    before: [chest],
    after: partsPicture(n, "both"),
    summary: PARTS_SUMMARY(n),
    slips: wholeSlips(n, partsPicture(n, "none"), partsPicture(n, "both")),
  };
};

const partsKind = (generator: Generator): KindSpec => ({ generator, steps: { visible: [partOne, partsWhole], numbers: [partsNumbers] } });

// ---------- the training

/**
 * eight tasks: at visible a fact of 2 or 5, a fact of 3 or 4 and two of the hard ones, each part of the way a step; at covered a fact of 2 or 5 with one row open; at numbers one
 * of each group, the whole example asked at once (the owner, 23.12.2026: the whole table, met gradually, from the easy facts to the hard)
 */
const PLAN_23_12: readonly PlanEntry[] = [
  { kind: "rows", level: "visible" },
  { kind: "mid", level: "visible" },
  { kind: "hard", level: "visible" },
  { kind: "hard", level: "visible" },
  { kind: "rows", level: "covered" },
  { kind: "rows", level: "numbers" },
  { kind: "mid", level: "numbers" },
  { kind: "hard", level: "numbers" },
];

/** the plan the training had before 23.12.2026: 2 rows of 2 to 9 (on2), 3 rows of 2 to 5 (on3), 2 to 9 rows of 5 (on5), each at the three levels. a run begun under it goes on in it */
export const FORMER_PLAN: readonly PlanEntry[] = [
  { kind: "on2", level: "visible" },
  { kind: "on3", level: "visible" },
  { kind: "on5", level: "visible" },
  { kind: "on2", level: "covered" },
  { kind: "on3", level: "covered" },
  { kind: "on5", level: "covered" },
  { kind: "on2", level: "numbers" },
  { kind: "on3", level: "numbers" },
  { kind: "on5", level: "numbers" },
];

/** the kinds of the plan before, with the examples and the names of then (2 · 3 and 3 · 5 were the kind on 3's) and the steps of the rows of now */
const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const formerOf = (r: number, c: number): Numbers => ({ r, c, p: r * c });
const former = (kind: string, examples: () => readonly Numbers[], r: [number, number], c: [number, number]): Generator =>
  fromCandidates({
    kind,
    bounds: [bound("r", r[0], r[1], "the rows of the kind in the plan before"), bound("c", c[0], c[1], "a row of the kind in the plan before"), bound("p", 4, 45, "the whole, r · c")],
    candidates: examples,
    group: formerGroup,
  });
const on2 = former("on2", () => range(2, 9).filter((c) => c !== 3).map((c) => formerOf(2, c)), [2, 2], [2, 9]);
const on3 = former("on3", () => range(2, 5).map((c) => formerOf(3, c)), [3, 3], [2, 5]);
const on5 = former("on5", () => range(2, 9).filter((r) => r !== 3).map((r) => formerOf(r, 5)), [2, 9], [5, 5]);

export const multiplicationLesson: LessonSpec = {
  id: ID,
  form: "lesson",
  kinds: { rows: rowsKind(rowsGen), mid: partsKind(midGen), hard: partsKind(hardGen), on2: rowsKind(on2), on3: rowsKind(on3), on5: rowsKind(on5) },
  plan: PLAN_23_12,
  older: [FORMER_PLAN],
};

/** the picture of the end of the training: the rows of its last example, and flowers */
export const multiplicationEnd = (lesson: Lesson): Picture => {
  const { r, c } = lesson.tasks[lesson.tasks.length - 1].numbers;
  return endOf(r, c);
};
