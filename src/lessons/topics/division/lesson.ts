import { fromCandidates } from "@/lessons/engine";
import type { Bound, Generator, KindSpec, Lesson, LessonSpec, Numbers, Picture, PlanEntry, StepBuilder, TextRef } from "@/lessons/engine";
import { slipsOf } from "../addition/hundred";
import { BRICK, STONE, WOOD, bands, chest, countedButLast, endOf, heap, rowPlaces, shared } from "../multiplication/grid";
import type { Band, Drawn } from "../multiplication/grid";
import { FORMER_BY2, FORMER_BY3, FORMER_BY4TO6, compareGroup, divisionGroup, formerGroup, hardDivisionGroup, restGroup } from "./groups";
import { allRows, lidOverGrouped, lidOverShared } from "./pictures";

/**
 * the training of division: the whole table, p : d for d and the answer 2 to 9 (the owner, 23.12.2026), in both of its meanings, with a remainder, and beside it the comparison
 * of two numbers. the kinds:
 *   share  (and shareHard)  "поровну на d": p blocks laid one in each of d rows, round after round; how many in a row? the rounds are the answer
 *   group  (and groupHard)  "по d": p blocks laid d to a row; how many rows?
 *   rest   17 : 5: rows of 5 while there are blocks for a whole row (5 · 3 = 15), then what is left (17 − 15 = 2)
 *   compare  a blocks beside b: "на сколько больше" (a − b) and then "во сколько раз больше" (a : b), the two questions on the same picture one after the other
 * the check of a division is written with both products: "12 : 3 = 4, потому что 3 · 4 = 12 и 4 · 3 = 12". at visible the blocks lie in a heap and the hint shows them
 * laid out, a step of the way at a level, the last level counting all but the last round or row; at covered they are laid out under a lid, at numbers in the chest.
 * the texts: src/explain/division/lesson.*.json
 */

const ID = "division/lesson";

const ref = (id: string, values?: Numbers): TextRef => (values ? { id, values } : { id });
const pick = (n: Numbers, ...names: string[]): Numbers => Object.fromEntries(names.map((name) => [name, n[name]]));
const bound = (name: string, min: number, max: number, reason: string): Bound => ({ name, min, max, reason });

const tableBounds = (d: [number, number]): Bound[] => [
  bound("p", 2 * d[0], 9 * d[1], "the blocks there are, d · q"),
  bound("d", d[0], d[1], "the divisor: the rows of a sharing, the blocks of a row of a grouping"),
  bound("q", 2, 9, "the answer, never the divisor itself"),
];

const tableKind = (kind: string, d: [number, number], group: typeof divisionGroup): Generator => fromCandidates({ kind, bounds: tableBounds(d), group });

// ---------- the pictures

const ALL = ["p", "d", "q"];

/** the rows of a grouping: q rows of d, round the middle */
const groupBand = (n: Numbers): Band => ({ rows: n.q, perRow: n.d, material: STONE, alternate: WOOD });
const stand = (band: Band, shown: readonly string[] = []): Drawn => ({ band, look: "stand", shown });
const grow = (band: Band, shown: readonly string[] = []): Drawn => ({ band, look: "grow", shown });

// ---------- share: поровну на d

const NOTE_SHARE = (n: Numbers): TextRef => ref("share.note", pick(n, "p", "d"));
const NOTE_GROUP = (n: Numbers): TextRef => ref("group.note", pick(n, "p", "d"));
const SUMMARY = (n: Numbers): TextRef => ref("div.summary", pick(n, "p", "d", "q"));

/** the heap and the places of the rows, nothing laid yet */
const shareStart = (n: Numbers): Picture => [heap(n.p, ["p"]), rowPlaces(n.d)];
/** the first round laid, one block in each row */
const shareFirst = (n: Numbers): Picture => [heap(n.p - n.d, []), rowPlaces(n.d), shared(n.d, 1, 0, ["d"])];
/** every round but the last laid, each round counted; the heap holds one round */
const shareButLast = (n: Numbers): Picture => [heap(n.d, []), rowPlaces(n.d), shared(n.d, n.q - 1, 0, ["d"])];
/** every round laid, counted */
const shareAll = (n: Numbers): Picture => [rowPlaces(n.d), shared(n.d, n.q, 0, ALL)];

const shareStep =
  (level: "visible" | "covered" | "numbers"): StepBuilder =>
  ({ numbers: n }) => ({
    asks: "q",
    record: ref("div.record", pick(n, "p", "d")),
    entry: { left: n.p, op: ":", right: n.d, result: "?" },
    note: NOTE_SHARE(n),
    condition: ref(`share.${level}.condition`, pick(n, "p", "d")),
    ...(level === "visible" ? {} : { opened: ref("share.opened", pick(n, "p", "d")) }),
    question: ref("share.question"),
    hint: ref("share.hint.1", pick(n, "d")),
    hintPicture: shareFirst(n),
    hints: [{ text: ref("share.hint.2", pick(n, "p", "d")), picture: shareButLast(n) }],
    before: level === "visible" ? shareStart(n) : level === "covered" ? [allRows(n.d, n.q, []), lidOverShared(n.d)] : [chest],
    after: shareAll(n),
    summary: SUMMARY(n),
    slips: slipsOf({
      row: { id: "div.slip.row", values: pick(n, "p", "d"), picture: shareFirst(n) },
      count: { id: "share.slip.count", values: pick(n, "p", "d"), picture: shareFirst(n) },
    }),
  });

const shareKind = (generator: Generator): KindSpec => ({ generator, steps: { visible: [shareStep("visible")], covered: [shareStep("covered")], numbers: [shareStep("numbers")] } });

// ---------- group: по d

/** the rows of a grouping stand from the front backwards, row after row, so that where they stand tells nothing of how many there are */
const FROM_FRONT = true;

/** the heap, nothing laid yet */
const groupStart = (n: Numbers): Picture => [heap(n.p, ["p"])];
/** the first row of d taken from the heap */
const groupFirst = (n: Numbers): Picture => [heap(n.p - n.d, []), ...bands([grow({ ...groupBand(n), rows: 1 }, ["d"])], FROM_FRONT)];
/** every row of d laid, counted but the last */
const groupButLast = (n: Numbers): Picture => bands(countedButLast(groupBand(n), ["d"]), FROM_FRONT);
const groupAll = (n: Numbers): Picture => bands([grow(groupBand(n), ALL)], FROM_FRONT);

const groupStep =
  (level: "visible" | "covered" | "numbers"): StepBuilder =>
  ({ numbers: n }) => ({
    asks: "q",
    record: ref("div.record", pick(n, "p", "d")),
    entry: { left: n.p, op: ":", right: n.d, result: "?" },
    note: NOTE_GROUP(n),
    condition: ref(`group.${level}.condition`, pick(n, "p", "d")),
    ...(level === "visible" ? {} : { opened: ref("group.opened", pick(n, "p", "d")) }),
    question: ref("group.question"),
    hint: ref("group.hint.1", pick(n, "d")),
    hintPicture: groupFirst(n),
    hints: [{ text: ref("group.hint.2", pick(n, "p", "d")), picture: groupButLast(n) }],
    before: level === "visible" ? groupStart(n) : level === "covered" ? [allRows(n.q, n.d, []), lidOverGrouped(n.d)] : [chest],
    after: groupAll(n),
    summary: SUMMARY(n),
    slips: slipsOf({
      row: { id: "div.slip.row", values: pick(n, "p", "d"), picture: groupFirst(n) },
      count: { id: "group.slip.count", values: pick(n, "p", "d"), picture: groupFirst(n) },
    }),
  });

const groupKind = (generator: Generator): KindSpec => ({ generator, steps: { visible: [groupStep("visible")], covered: [groupStep("covered")], numbers: [groupStep("numbers")] } });

// ---------- rest: 17 : 5 = 3, the remainder 2

const rest = fromCandidates({
  kind: "rest",
  bounds: [
    bound("p", 9, 23, "the blocks there are, d · q and what is left"),
    bound("d", 3, 5, "the blocks of a row"),
    bound("q", 2, 6, "the whole rows, never as many as the blocks of a row"),
    bound("m", 8, 20, "the blocks of the whole rows, d · q"),
    bound("rem", 1, 4, "what is left, less than a row"),
  ],
  group: restGroup,
});

const restBand = (n: Numbers): Band => ({ rows: n.q, perRow: n.d, material: STONE, alternate: WOOD });
const restStart = (n: Numbers): Picture => [heap(n.p, ["p"])];
const restFirst = (n: Numbers): Picture => [heap(n.p - n.d, []), ...bands([grow({ ...restBand(n), rows: 1 }, ["d"])], FROM_FRONT)];
const restButLast = (n: Numbers): Picture => [heap(n.rem, ["rem"]), ...bands(countedButLast(restBand(n), ["d"]), FROM_FRONT)];
const restRows = (n: Numbers, counted: boolean): Picture => [heap(n.rem, ["rem"]), ...bands([counted ? grow(restBand(n), ["d", "q", "m"]) : stand(restBand(n), ["d", "q", "m"])], FROM_FRONT)];

const NOTE_REST = (n: Numbers): TextRef => ref("rest.note", pick(n, "p", "d"));

const restRowsStep: StepBuilder = ({ numbers: n }) => ({
  asks: "q",
  record: ref("rest.1.record", pick(n, "d", "m")),
  entry: { left: n.d, op: "·", right: "?", result: n.m },
  example: { a: n.p, op: ":", b: n.d },
  note: NOTE_REST(n),
  condition: ref("rest.1.condition", pick(n, "p", "d", "m")),
  question: ref("rest.1.question"),
  hint: ref("rest.1.hint", pick(n, "d")),
  hintPicture: restFirst(n),
  hints: [{ text: ref("rest.1.hint.2", pick(n, "d", "m")), picture: restButLast(n) }],
  before: restStart(n),
  after: restRows(n, true),
  summary: ref("rest.1.summary", pick(n, "d", "q", "m")),
  slips: slipsOf({ count: { id: "rest.slip.count1", values: pick(n, "d", "m"), picture: restFirst(n) } }),
});

const restLeftStep: StepBuilder = ({ numbers: n }) => ({
  asks: "rem",
  record: ref("rest.2.record", pick(n, "p", "m")),
  entry: { left: n.p, op: "−", right: n.m, result: "?" },
  example: { a: n.p, op: ":", b: n.d },
  note: NOTE_REST(n),
  condition: ref("rest.2.condition", pick(n, "p", "m")),
  question: ref("rest.2.question"),
  hint: ref("rest.2.hint", pick(n, "p", "m", "d")),
  hintPicture: null,
  before: restRows(n, false),
  after: restRows(n, false),
  summary: ref("rest.summary", pick(n, "p", "d", "q", "rem")),
  slips: slipsOf({
    // the ten of the whole rows not taken away (17 − 15 as 12): a remainder never as big as a row
    ten: { id: "rest.slip.ten", values: pick(n, "d"), picture: restRows(n, false) },
    count: { id: "rest.slip.count2", values: pick(n, "p", "m"), picture: restRows(n, false) },
  }),
});

const restKind: KindSpec = { generator: rest, steps: { visible: [restRowsStep, restLeftStep] } };

// ---------- compare: на сколько больше, во сколько раз больше

const compare = fromCandidates({
  kind: "compare",
  bounds: [
    bound("a", 6, 40, "the larger number, k · b"),
    bound("b", 2, 9, "the smaller number"),
    bound("k", 3, 5, "how many times the larger is the smaller"),
    bound("dd", 4, 32, "how many more the larger is, a − b"),
  ],
  group: compareGroup,
});

/**
 * the comparison drawn: the smaller number in front, a row of wood; behind it the larger one, of stone, in rows as long as the row of wood. `pairs` the stone row next to the
 * wood is its pair and the stone over it brick (the difference); `counted` the stone rows come in counted, each as long as the wood (the times)
 */
function comparePicture(n: Numbers, look: "plain" | "pairs" | "pairsCounted" | "counted" | "countedBut"): Picture {
  const wood: Drawn = stand({ rows: 1, perRow: n.b, material: WOOD }, ["b"]);
  const big: Band = { rows: n.k, perRow: n.b, material: STONE };
  if (look === "plain") return bands([stand(big, ["a"]), wood]);
  if (look === "counted") return bands([grow(big, ["a", "k"]), wood]);
  if (look === "countedBut") return bands([...countedButLast(big, ["a"]), wood]);
  const over: Band = { rows: n.k - 1, perRow: n.b, material: BRICK };
  const pair: Band = { rows: 1, perRow: n.b, material: STONE, joined: true };
  if (look === "pairs") return bands([stand(over, ["dd"]), stand(pair, ["a"]), wood]);
  return bands([...countedButLast(over, []), stand(pair, ["a"]), wood]);
}

/** whether the comparison of an example is asked as "less" (the wood than the stone) and not as "more" (the stone than the wood): about half of them, by the example */
const less = (n: Numbers): boolean => (n.b + n.k) % 2 === 1;
const side = (n: Numbers): "more" | "less" => (less(n) ? "less" : "more");
/** "в 3 раза", "в 5 раз": the form of the word by the number */
const timesForm = (k: number): "few" | "many" => (k <= 4 ? "few" : "many");

const compareMore: StepBuilder = ({ numbers: n }) => ({
  asks: "dd",
  record: ref("compare.1.record", pick(n, "a", "b")),
  entry: { left: n.a, op: "−", right: n.b, result: "?" },
  confused: n.k,
  condition: ref("compare.condition", pick(n, "a", "b")),
  question: ref(`compare.1.question.${side(n)}`),
  hint: ref("compare.1.hint"),
  hintPicture: comparePicture(n, "pairs"),
  hints: [{ text: ref("compare.1.hint.2", pick(n, "b")), picture: comparePicture(n, "pairsCounted") }],
  before: comparePicture(n, "plain"),
  after: comparePicture(n, "pairs"),
  summary: ref(`compare.1.summary.${side(n)}`, pick(n, "a", "b", "dd")),
  slips: slipsOf({
    op: { id: "compare.slip.times", values: pick(n, "a", "b"), picture: comparePicture(n, "pairs") },
    count: { id: "compare.slip.count1", picture: comparePicture(n, "pairs") },
  }),
});

const compareTimes: StepBuilder = ({ numbers: n }) => ({
  asks: "k",
  record: ref("compare.2.record", pick(n, "a", "b")),
  entry: { left: n.a, op: ":", right: n.b, result: "?" },
  confused: n.dd,
  condition: ref("compare.condition", pick(n, "a", "b")),
  question: ref(`compare.2.question.${side(n)}`),
  hint: ref("compare.2.hint", pick(n, "a", "b")),
  hintPicture: comparePicture(n, "plain"),
  hints: [{ text: ref("compare.2.hint.2", pick(n, "b")), picture: comparePicture(n, "countedBut") }],
  before: comparePicture(n, "pairs"),
  after: comparePicture(n, "counted"),
  summary: ref(`compare.2.summary.${side(n)}.${timesForm(n.k)}`, pick(n, "a", "b", "k")),
  slips: slipsOf({
    op: { id: "compare.slip.more", values: pick(n, "a", "b", "dd"), picture: comparePicture(n, "pairs") },
    count: { id: "compare.slip.count2", values: pick(n, "b"), picture: comparePicture(n, "countedBut") },
  }),
});

const compareKind: KindSpec = { generator: compare, steps: { visible: [compareMore, compareTimes] } };

// ---------- the training

/**
 * eight tasks: at visible the two meanings of a division by 2 to 5 (sharing, then grouping), a division with a remainder and a comparison; at covered the two meanings of a
 * division by 6 to 9 under a lid; at numbers a sharing by 2 to 5 and a grouping by 6 to 9, in the chest
 */
const PLAN_23_12: readonly PlanEntry[] = [
  { kind: "share", level: "visible" },
  { kind: "group", level: "visible" },
  { kind: "rest", level: "visible" },
  { kind: "compare", level: "visible" },
  { kind: "shareHard", level: "covered" },
  { kind: "groupHard", level: "covered" },
  { kind: "share", level: "numbers" },
  { kind: "groupHard", level: "numbers" },
];

/** the plan the training had before 23.12.2026: into 2 rows, into 3 rows, into 4 to 6 rows, each at the three levels. a run begun under it goes on in it */
export const FORMER_PLAN: readonly PlanEntry[] = [
  { kind: "by2", level: "visible" },
  { kind: "by3", level: "visible" },
  { kind: "by4to6", level: "visible" },
  { kind: "by2", level: "covered" },
  { kind: "by3", level: "covered" },
  { kind: "by4to6", level: "covered" },
  { kind: "by2", level: "numbers" },
  { kind: "by3", level: "numbers" },
  { kind: "by4to6", level: "numbers" },
];

/** the kinds of the plan before: the examples of then, shared as the sharing of now */
const former = (kind: string, examples: readonly Numbers[], d: [number, number]): Generator =>
  fromCandidates({ kind, bounds: [bound("p", 6, 30, "the blocks there are, d · q"), bound("d", d[0], d[1], "the rows of the plan before"), bound("q", 2, 9, "the answer")], candidates: () => examples, group: formerGroup });

export const divisionLesson: LessonSpec = {
  id: ID,
  form: "lesson",
  kinds: {
    share: shareKind(tableKind("share", [2, 5], divisionGroup)),
    group: groupKind(tableKind("group", [2, 5], divisionGroup)),
    shareHard: shareKind(tableKind("shareHard", [6, 9], hardDivisionGroup)),
    groupHard: groupKind(tableKind("groupHard", [6, 9], hardDivisionGroup)),
    rest: restKind,
    compare: compareKind,
    by2: shareKind(former("by2", FORMER_BY2, [2, 2])),
    by3: shareKind(former("by3", FORMER_BY3, [3, 3])),
    by4to6: shareKind(former("by4to6", FORMER_BY4TO6, [4, 6])),
  },
  plan: PLAN_23_12,
  older: [FORMER_PLAN],
};

/** the picture of the end of the training: the rows of its last example, and flowers */
export const divisionEnd = (lesson: Lesson): Picture => {
  const { d, q } = lesson.tasks[lesson.tasks.length - 1].numbers;
  return endOf(q, d);
};
