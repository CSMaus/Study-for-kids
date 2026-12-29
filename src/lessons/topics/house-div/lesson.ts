import { buildLesson, choose, factOf } from "@/lessons/engine";
import type { Bound, Generator, Group, Item, KindSpec, LessonSpec, Numbers, Param, Source, StepBuilder, Task } from "@/lessons/engine";
import { DEFAULT_BAND, forBand, type Band, type ByBand } from "@/world/band";
import { extentOf } from "@/world/vocabulary";
import type { BuildPart, BuildWord, Picture as WorldPicture, Vec2, Word } from "@/world/vocabulary";
import { ROOF_BLOCKS, YARD_REACH, blocksGrowing, finishedWords, frameChippable, frameWord, houseBlocks, namedWord, piece, standingWord } from "../big-house/plan";
import type { Chain, Style } from "../big-house/plan";
import { DEFAULT_GARDENS, FAMILY, FRONT_ROW, FRONT_ROWS, GARDEN_ROWS, GARDEN_SIZES, KIND_IDS, LAST_PIECE, PART_KINDS, ROW, SMALL_ROWS, SMALL_SIZES, WALL_ROWS, chainsOf, gardenRows, partOfKind, smallRows } from "../house-mult/plans";
import type { Family, PartKind, Which } from "../house-mult/plans";

/**
 * the houses of division (28.12.2026): the house of the village's size, built in the seven parts of the house of
 * multiplication (../house-mult/plans.ts: the walls in two pieces, the front, the roof in two pieces, the big garden and the small one), each part a division within the table.
 * the house a divides by 2, 5 and 10, the house b by 3, 4, 6, 7, 8 and 9. a task tells how many blocks the part needs (the dividend) and the divisor, and asks for the
 * quotient, in one of two forms, as division is met in life:
 *   measure  the blocks come in carts of d each (the flowers stand d in a row): how many carts (rows)? the picture then puts up q groups of d;
 *   share    the blocks come in d carts, the same in each (the flowers stand in d equal rows): how many in one? the picture puts up d groups of q.
 * the right answer puts the part up group after group, with a pause between the groups, the number over the last block of each saying how many stand by then.
 *
 * the walls between the logs are 45 blocks and the front slope of the roof 55: the first piece of each is a number of blocks that divides in the house and leaves a rest that
 * divides too, the last piece is the rest. the front is 12 blocks. the gardens are true rows (two of 3, 4 or 7 flowers, three of 2 or 3), so their groups are their rows.
 * every dividend of a house is another. after a slip the example is replaced (the engine's `swapExample`): another piece, another divisor of the same piece, or the same piece
 * with some of its blocks laid by the rabbits already (`k`), so the child divides what is left.
 *
 * the numbers of a task: whole (the blocks of the piece), k (those the rabbits laid), total (whole - k, the dividend), d (the divisor), q (the quotient, the answer), form
 * (0 measure, 1 share), c (the blocks of a group as the picture lays them: d for measure, q for share) and r (the groups, total / c).
 */

const ID = (which: Which): string => `division/house-${which}`;

/** the look of each house of division (../big-house/plan.ts, `LOOK`) */
const STYLE: Readonly<Record<Which, Style>> = { a: "divA", b: "divB" };

/** the divisors of each house, and the least and the most a quotient may be: within the table, and never one */
export const DIVISORS: Readonly<Record<Which, readonly number[]>> = { a: [2, 5, 10], b: [3, 4, 6, 7, 8, 9] };
const QUOTIENT_LEAST = 2;
const QUOTIENT_MOST = 10;

export const MEASURE = 0;
export const SHARE = 1;
const FORM_NAMES = ["measure", "share"] as const;

/** the blocks of the walls between the logs and of the front, and the least blocks of a piece of the walls or of the roof */
export const WALLS_TOTAL = WALL_ROWS * ROW;
export const FRONT_TOTAL = FRONT_ROWS * FRONT_ROW;
const PIECE_LEAST = 10;
/** the blocks of a family the tasks share out in two pieces */
const SHARED: Readonly<Partial<Record<Family, number>>> = { walls: WALLS_TOTAL, roof: ROOF_BLOCKS };
/** the rows of a garden, which are its groups */
const GARDEN_ROWS_OF: Readonly<Partial<Record<Family, number>>> = { garden: GARDEN_ROWS, small: SMALL_ROWS };
const GARDEN_SIZES_OF: Readonly<Partial<Record<Family, readonly number[]>>> = { garden: GARDEN_SIZES, small: SMALL_SIZES };
const FAMILIES: readonly Family[] = ["walls", "front", "roof", "garden", "small"];

/** the numbers of a task from its piece, what is laid of it, the divisor and the form */
function numbers(family: Family, whole: number, k: number, d: number, form: number): Numbers {
  const total = whole - k;
  const q = total / d;
  const c = form === MEASURE ? d : q;
  return { whole, k, total, d, q, form, c, r: total / c, family: FAMILIES.indexOf(family) };
}

const inTable = (total: number, d: number): boolean => total % d === 0 && total / d >= QUOTIENT_LEAST && total / d <= QUOTIENT_MOST;

/** the divisions of a number of blocks a house has: each of its divisors that divides it within the table. the form goes by the quotient, so both forms are met in a house */
function blockWays(which: Which, total: number): { d: number; form: number }[] {
  return DIVISORS[which].filter((d) => inTable(total, d)).map((d) => ({ d, form: (total / d) % 2 === 0 ? MEASURE : SHARE }));
}

/** the divisions of the rows of a garden left to plant, `rows` of `c` flowers: by the flowers of a row (how many rows?), by the rows (how many in a row?) */
function gardenWays(which: Which, rows: number, c: number): { d: number; form: number }[] {
  const ways: { d: number; form: number }[] = [];
  if (DIVISORS[which].includes(c) && rows >= QUOTIENT_LEAST) ways.push({ d: c, form: MEASURE });
  if (DIVISORS[which].includes(rows) && c >= QUOTIENT_LEAST && !(rows === c && ways.length > 0)) ways.push({ d: rows, form: SHARE });
  return ways;
}

/** whether a number of blocks can be a piece of the walls or the roof of a house: big enough, and divided by the house */
const pieceOk = (which: Which, whole: number): boolean => whole >= PIECE_LEAST && blockWays(which, whole).length > 0;

/** the blocks a piece of a family may have, new (nothing laid): of the walls and the roof those that leave a piece too, the front whole, a garden by its sizes */
function wholesOf(which: Which, family: Family): number[] {
  const shared = SHARED[family];
  if (shared !== undefined) return Array.from({ length: shared }, (_, n) => n + 1).filter((whole) => pieceOk(which, whole) && pieceOk(which, shared - whole));
  if (family === "front") return [FRONT_TOTAL];
  return (GARDEN_SIZES_OF[family] ?? []).map((c) => c * (GARDEN_ROWS_OF[family] ?? 1));
}

/** the name of the group of the examples of a house: the account tells an example by it and by its key */
const NAME: Readonly<Record<Which, string>> = { a: "house-div-a", b: "house-div-b" };

/** the group of the examples of a house: every division a new house may ask, told by the family of its part, its dividend and its divisor */
function groupOf(which: Which): Group {
  return {
    name: NAME[which],
    list: () => PART_KINDS.flatMap((part) => examplesOf(which, part).flatMap((task) => (task.numbers.k === 0 ? [task.numbers] : []))),
    key: (n) => `${FAMILIES[n.family]}:${n.total}:${n.d}`,
    triple: (n) => `${n.total}:${n.d}`,
    operands: (n) => [n.total, n.total],
  };
}

/** the group of all the examples of a house, for the tests */
export const houseGroup = (which: Which): Group => groupOf(which);

/** the examples of a part: every piece it may be with every division of it, and the same pieces with blocks laid by the rabbits (`k`), which only stand in after a slip */
function examplesOf(which: Which, part: PartKind): Task[] {
  const family = FAMILY[part];
  const kind = KIND_IDS[part];
  const rows = GARDEN_ROWS_OF[family];
  const out: Task[] = [];
  const group = groupOf(which);
  const push = (whole: number, k: number, d: number, form: number) => {
    const n = numbers(family, whole, k, d, form);
    const key = `${kind}:${whole - k}:${d}${k > 0 ? `-${k}` : ""}${rows === undefined ? "" : `r${whole / rows}`}`;
    // an example of a new house is in the group of the house, so the engine chooses among all of them and goes back when a later part has none left; one with blocks laid is not
    out.push(k === 0 ? { kind, numbers: n, key, fact: factOf(group, n) } : { kind, numbers: n, key });
  };
  for (const whole of wholesOf(which, family)) {
    if (rows !== undefined) {
      const c = whole / rows;
      for (let laid = 0; rows - laid >= QUOTIENT_LEAST || laid === 0; laid++) for (const way of gardenWays(which, rows - laid, c)) push(whole, laid * c, way.d, way.form);
      continue;
    }
    for (const way of blockWays(which, whole)) push(whole, 0, way.d, way.form);
    // a first piece is never one with blocks laid: after a slip it is another piece
    if (SHARED[family] !== undefined && !LAST_PIECE[part]) continue;
    for (let k = 1; whole - k >= QUOTIENT_LEAST * QUOTIENT_LEAST; k++) for (const way of blockWays(which, whole - k)) push(whole, k, way.d, way.form);
  }
  return out;
}

const REASONS: Readonly<Record<Family, string>> = {
  walls: "the walls between the logs are 45 blocks, in two pieces of 10 blocks or more that the house divides",
  front: "the front is 12 blocks, two each side of the door on three layers",
  roof: "the front slope of the roof is 55 blocks, in two pieces of 10 blocks or more that the house divides",
  garden: "the big garden is two rows along the right wall, of 3, 4 or 7 flowers",
  small: "the small garden is three rows in front of the house, of 2 or 3 flowers",
};

function generatorOf(which: Which, part: PartKind): Generator {
  let all: readonly Task[] | null = null;
  const list = (): readonly Task[] => (all ??= examplesOf(which, part));
  const family = FAMILY[part];
  const kind = KIND_IDS[part];
  const span = (name: string) => ({ min: Math.min(...list().map((t) => t.numbers[name])), max: Math.max(...list().map((t) => t.numbers[name])) });
  const bounds: Bound[] = [
    { name: "whole", ...span("whole"), reason: `the blocks of the piece: ${REASONS[family]}` },
    { name: "k", ...span("k"), reason: "the blocks the rabbits have laid already: none in a new house, some after a slip, so that what is left divides" },
    { name: "total", ...span("total"), reason: "the dividend, whole - k: a number the house divides within the table" },
    { name: "d", min: Math.min(...DIVISORS[which]), max: Math.max(...DIVISORS[which]), reason: `the divisor: the house ${which} divides by ${DIVISORS[which].join(", ")}` },
    { name: "q", min: QUOTIENT_LEAST, max: QUOTIENT_MOST, reason: "the quotient, the answer: within the table, never one" },
    { name: "form", min: MEASURE, max: SHARE, reason: "0 for 'groups of d: how many groups', 1 for 'd equal groups: how many in one'" },
    { name: "c", ...span("c"), reason: "the blocks of a group as the picture lays them: d for the form measure, q for share" },
    { name: "r", ...span("r"), reason: "the groups the picture lays, total / c" },
    { name: "family", min: 0, max: FAMILIES.length - 1, reason: "the family of the part: the walls, the front, the roof, the big and the small garden" },
  ];
  // an example asked for outright is never one with blocks laid already: those only stand in after a slip
  return { kind, bounds, list, make: (rng, given) => choose(kind, list().filter((task) => task.numbers.k === 0), given, rng) };
}

/** whether the dividend is another number than that of every part before and of every example a slip put out. `loose`: it may be that of a part that stands */
const apart = (task: Task, given: readonly Task[], avoid: readonly Task[], loose = false): boolean =>
  ![...(loose ? [] : given), ...avoid].some((other) => other.numbers.total === task.numbers.total && other !== task);

/** the dividends the small garden may have in a new house: the big garden leaves one of them free */
const smallTotals = (which: Which): number[] => examplesOf(which, "small").filter((t) => t.numbers.k === 0).map((t) => t.numbers.total);

/** whether a piece fits the pieces before it: a last piece is what is left of its family, a first piece leaves a rest of another dividend, and every dividend is another */
function fitsOf(which: Which, kind: PartKind) {
  return (task: Task, given: readonly Task[], avoid: readonly Task[], loose = false): boolean => {
    if (!apart(task, given, avoid, loose)) return false;
    const family = FAMILY[kind];
    const shared = SHARED[family];
    const first = LAST_PIECE[kind];
    if (shared !== undefined && !first) {
      const rest = shared - task.numbers.whole;
      return loose || (rest !== task.numbers.total && !given.some((other) => other.numbers.total === rest));
    }
    if (first) {
      const before = given.find((t) => t.kind === KIND_IDS[first]);
      return before !== undefined && shared !== undefined && task.numbers.whole === shared - before.numbers.whole;
    }
    // the big garden leaves the small one a dividend of its own
    if (kind === "garden" && !loose) return smallTotals(which).some((total) => total !== task.numbers.total && !given.some((other) => other.numbers.total === total));
    return true;
  };
}

type Params = { [key: string]: Param };
const thing = (word: Word, shown: readonly string[]): Item => {
  const { word: name, ...params } = word;
  return { word: name, params: params as unknown as Params, shown };
};

/** the gardens of a house: the flowers in a row of the big one and of the small one, from its tasks, the default where a task is not in hand */
type Gardens = { garden: number; small: number };
const rowOf = (tasks: readonly Task[], part: "garden" | "small", rows: number): number | undefined => {
  const task = tasks.find((t) => partOfKind(t.kind) === part);
  return task ? task.numbers.whole / rows : undefined;
};
const gardensOf = (tasks: readonly Task[]): Gardens => ({
  garden: rowOf(tasks, "garden", GARDEN_ROWS) ?? DEFAULT_GARDENS.garden,
  small: rowOf(tasks, "small", SMALL_ROWS) ?? DEFAULT_GARDENS.small,
});

/** the blocks before a piece in its family: those of the first piece when this is the last one */
const blocksBefore = (kind: PartKind, before: readonly Task[]): number => {
  const first = LAST_PIECE[kind];
  return first ? (before.find((t) => t.kind === KIND_IDS[first])?.numbers.whole ?? 0) : 0;
};

/** every flower a garden may have, named and not shown, so the camera keeps the same yard whichever gardens the house takes */
const ALL_GARDENS: readonly BuildPart[] = [...gardenRows(Math.max(...GARDEN_SIZES)).flat(), ...smallRows(Math.max(...SMALL_SIZES)).flat()];

/** the chains of a house with its gardens, the house named, and its frame: the same for every step that has these gardens, so made once */
const made = new Map<string, { chains: ReturnType<typeof chainsOf>; named: Word[]; frame: Word }>();
function houseOf(which: Which, gardens: Gardens) {
  const key = `${which}:${gardens.garden}:${gardens.small}`;
  if (!made.has(key)) {
    const style = STYLE[which];
    const chains = chainsOf(style, gardens.garden, gardens.small);
    made.set(key, { chains, named: namedWord([...houseBlocks(style, [chains.walls, chains.front, chains.roof]), ...ALL_GARDENS, ...YARD_REACH], []), frame: frameWord(style) });
  }
  return made.get(key)!;
}

/** the picture of the house before the task of `kind`: the whole house named and not shown, the frame, the parts built standing, and of this piece the blocks the rabbits laid after a slip */
function standing(which: Which, kind: PartKind, task: Task, before: readonly Task[]): { words: Word[]; chain: Chain; from: number } {
  const { chains, named, frame } = houseOf(which, gardensOf([...before, task]));
  const words: Word[] = [...named, frame];
  const done = PART_KINDS.slice(0, PART_KINDS.indexOf(kind));
  const family = FAMILY[kind];
  for (const f of new Set(done.map((k) => FAMILY[k]))) if (f !== family) words.push(standingWord(chains[f]));
  const from = blocksBefore(kind, before);
  if (from > 0) words.push(standingWord(piece(chains[family], 0, from)));
  const laid = task.numbers.k;
  if (laid > 0) words.push({ ...standingWord(piece(chains[family], from, from + laid)), settle: true });
  return { words, chain: chains[family], from: from + laid };
}

const isGarden = (family: Family): boolean => GARDEN_ROWS_OF[family] !== undefined;

const stepOf =
  (which: Which, kind: PartKind): StepBuilder =>
  (task, before = []) => {
    const { k, total, d, q, form, c } = task.numbers;
    const rest = k > 0;
    const name = FORM_NAMES[form];
    const { words, chain, from } = standing(which, kind, task, before);
    const own = piece(chain, from, from + total);
    const growing: BuildWord = { word: "build", parts: own.parts, extras: own.extras, placed: 0, building: own.parts.length, rowSize: c, rowTotals: true };
    const family = FAMILY[kind];
    const given: Numbers = rest ? { k, total, d } : { total, d };
    return {
      asks: "q",
      record: { id: "record", values: { total, d } },
      entry: { left: total, op: ":", right: d, result: "?" },
      condition: { id: `condition.${family}.${name}${rest ? ".rest" : ""}`, values: given },
      question: { id: `question.${isGarden(family) ? "garden." : ""}${name}` },
      hint: { id: `hint.${name}`, values: { total, d } },
      // the part is not in the picture before the answer: nothing there to count
      before: words.map((word) => thing(word, [])),
      hintPicture: null,
      hintDots: [],
      // the part grows group after group; the number stands over the last block of each group and says how many blocks stand by then
      after: [...words.map((word) => thing(word, [])), thing(growing, ["total", "q"])],
      // what the dragon may chip off once the part stands: its blocks, none of a garden
      blocks: blocksGrowing(growing),
      summary: { id: "summary", values: { total, d, q } },
    };
  };

/** after a slip an example with another answer comes before one with the same */
const rank = (from: Task, to: Task): number => (from.numbers.q === to.numbers.q ? 1 : 0);

const kindOf = (which: Which, kind: PartKind): KindSpec => ({
  generator: generatorOf(which, kind),
  steps: { numbers: [stepOf(which, kind)] },
  fits: fitsOf(which, kind),
  spare: (task) => task.numbers.k > 0,
  rank,
});

/** the tasks of a house for a band of classes; only the younger classes have theirs yet, and the others take them until they have their own (src/world/band.ts) */
type TaskSet = { readonly parts: readonly PartKind[] };
export const TASK_SETS: ByBand<TaskSet> = { younger: { parts: PART_KINDS } };

/** the house at the training (a) or the house for home (b) as the engine takes it, for a band: seven parts, the walls first */
export function houseSpecOf(which: Which, band: Band = DEFAULT_BAND): LessonSpec {
  const { parts } = forBand(TASK_SETS, band);
  return {
    id: ID(which),
    form: "house",
    kinds: Object.fromEntries(parts.map((part) => [KIND_IDS[part], kindOf(which, part)])),
    plan: parts.map((part) => ({ kind: KIND_IDS[part], level: "numbers" as const, part: `part.${part}` })),
    frameBlocks: frameChippable(STYLE[which]).length,
  };
}

export const houseA: LessonSpec = houseSpecOf("a");
export const houseB: LessonSpec = houseSpecOf("b");

/** the two houses of the topic, as the registry of topics takes them */
export const divisionHouses = { a: houseA, b: houseB } as const;

// --- what the village and the finale show

/** the picture of the topic in the room: a whole shared out in equal parts */
export const ART = "div.pie";

/** the whole house with gardens of a size: every part standing, the room, the lamps and the fence, and at the end the night and the cat */
export function housePicture(which: Which, gardens: Gardens, finale: boolean): WorldPicture {
  const style = STYLE[which];
  const chains = chainsOf(style, gardens.garden, gardens.small);
  return finishedWords(style, [chains.walls, chains.front, chains.roof, chains.garden, chains.small], [], ART, finale);
}

/** the gardens of the house the record keeps: of its examples when it was made of a list, of the seed when it was not; the default gardens when neither builds a house of now */
function gardensOfLesson(which: Which, seed: number, examples?: Source): Gardens {
  try {
    return gardensOf(buildLesson(houseSpecOf(which), seed, examples).tasks);
  } catch {
    return { ...DEFAULT_GARDENS };
  }
}

/** the whole house as the world's words, for the village: every part standing, the room, the lamps and the fence, no night */
export function houseParts(which: Which, seed: number, examples?: Source): WorldPicture {
  return housePicture(which, gardensOfLesson(which, seed, examples), false);
}

/** the finale: the house, the room and the yard growing in, the cat by the path, and the night */
export function houseFinale(which: Which, seed: number, examples?: Source): WorldPicture {
  return housePicture(which, gardensOfLesson(which, seed, examples), true);
}

const round = (n: number): number => Math.round(n * 1e6) / 1e6;

/** how much ground the house needs with all its yard: across and deep, in whole blocks; with no seed, the most any gardens take */
export function houseSize(which: Which, seed?: number, examples?: Source): Vec2 {
  const gardens = seed === undefined ? { garden: Math.max(...GARDEN_SIZES), small: Math.max(...SMALL_SIZES) } : gardensOfLesson(which, seed, examples);
  const box = extentOf(housePicture(which, gardens, true));
  return box ? [Math.ceil(round(box.x[1] - box.x[0])), Math.ceil(round(box.z[1] - box.z[0]))] : [0, 0];
}
