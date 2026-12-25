import { buildLesson, choose, factOf } from "@/lessons/engine";
import type { Bound, Generator, Group, Item, KindSpec, LessonSpec, Numbers, Param, Source, StepBuilder, Task } from "@/lessons/engine";
import { DEFAULT_BAND, forBand, type Band, type ByBand } from "@/world/band";
import { extentOf } from "@/world/vocabulary";
import type { BuildPart, BuildWord, Picture as WorldPicture, Vec2, Word } from "@/world/vocabulary";
import { YARD_REACH, blocksGrowing, finishedWords, frameChippable, frameWord, houseBlocks, namedWord, piece, standingWord } from "../big-house/plan";
import type { Chain } from "../big-house/plan";
import { DEFAULT_GARDENS, FAMILY, FRONT_ROW, FRONT_ROWS, GARDEN_ROWS, GARDEN_SIZES, KIND_IDS, LAST_PIECE, PART_KINDS, ROOF_ROWS, ROW, SMALL_ROWS, SMALL_SIZES, WALL_ROWS, chainsOf, gardenRows, partOfKind, smallRows } from "./plans";
import type { Family, PartKind, Which } from "./plans";

/**
 * the houses of multiplication (.local/lesson-houses.md, section 2.2): every part of the house is rows of blocks, and the child is told the rows and the blocks in a row and
 * asked how many the part needs. the right answer puts the part up row after row, with a pause between the rows, the number over the last block of each row saying how many
 * stand by then. seven tasks: the walls in two pieces (a rows of 5, then 9 - a), the front (3 rows of 4), the roof in two pieces (b rows of 5, then 11 - b), the big garden
 * (2 rows of c, c 3, 4 or 7) and the small one (3 rows of c, c 2 or 3). every product of a house is another (agreement 29). the frame stands from the start.
 *
 * the numbers of a task: all (the rows of the piece), k (the rows the rabbits have laid already), r (the rows left to lay, all - k), c (blocks in a row) and total (r times c,
 * the answer). a piece is chosen with k = 0. after a slip the example is replaced (the engine's `swapExample`): another piece of the walls or the roof, another garden; and
 * the last piece of the walls or the roof, whose rows are what is left, keeps its rows and has some of them laid by the rabbits, so the child counts the rows left.
 *
 * the examples are in a group of the house: a piece of the walls of r rows, of the roof, a big garden, a small one. the front, the same in every house, is no example of the
 * group: it is outside the balance of the examples, as is a piece with rows laid already.
 */

const ID = (which: Which): string => `multiplication/house-${which}`;

/** the name of the group of the examples of a house: the account tells an example by it and by its key */
const NAME: Readonly<Record<Which, string>> = { a: "house-mult-a", b: "house-mult-b" };

/** the rows a family has in all, the blocks of its rows, and the rows a piece of it may have */
const ROWS_OF: Readonly<Partial<Record<Family, number>>> = { walls: WALL_ROWS, roof: ROOF_ROWS };
const LEAST_ROWS = 2;
const PIECE_ROWS: Readonly<Record<Family, readonly number[]>> = {
  walls: range(LEAST_ROWS, WALL_ROWS - LEAST_ROWS),
  roof: range(LEAST_ROWS, ROOF_ROWS - LEAST_ROWS),
  front: [FRONT_ROWS],
  garden: [GARDEN_ROWS],
  small: [SMALL_ROWS],
};
const ROW_OF: Readonly<Record<Family, readonly number[]>> = { walls: [ROW], roof: [ROW], front: [FRONT_ROW], garden: GARDEN_SIZES, small: SMALL_SIZES };

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, n) => from + n);
}

const numbers = (all: number, k: number, c: number): Numbers => ({ all, k, r: all - k, c, total: (all - k) * c });

/** what makes an example of the group the same example: its family, its rows and the blocks of a row */
const keyOf = (family: Family) => (n: Numbers) => `${family}:${n.all}x${n.c}`;

/** the examples of the group of a house: the pieces of the walls and of the roof, and the gardens */
const GROUP_FAMILIES: readonly Family[] = ["walls", "roof", "garden", "small"];
function groupOf(which: Which): Group {
  const familyOf = (n: Numbers): Family => GROUP_FAMILIES.find((f) => PIECE_ROWS[f].includes(n.all) && ROW_OF[f].includes(n.c) && (n.family === undefined || GROUP_FAMILIES[n.family] === f)) ?? "walls";
  return {
    name: NAME[which],
    list: () => GROUP_FAMILIES.flatMap((family, f) => PIECE_ROWS[family].flatMap((all) => ROW_OF[family].map((c) => ({ ...numbers(all, 0, c), family: f })))),
    key: (n) => keyOf(familyOf(n))(n),
    triple: (n) => String(n.total),
    operands: (n) => [n.total, n.total],
  };
}

/** the group of all the examples of a house, which the tests hold the balance of the lessons against */
export const houseGroup = (which: Which): Group => groupOf(which);

const REASONS: Readonly<Record<Family, string>> = {
  walls: "the walls between the logs are nine rows of five; a piece of them from 2 to 7 rows, the other piece the rest",
  front: "the front is three rows of four, two blocks each side of the door",
  roof: "the front slope of the roof is eleven columns of five; a piece of them from 2 to 9 rows, the other piece the rest",
  garden: "the big garden is two rows along the right wall, of 3, 4 or 7 flowers, so that no product is that of another part",
  small: "the small garden is three rows in front of the house, of 2 or 3 flowers",
};

/** the examples of a part: those of the group of its family, with the family's number in them; a last piece also has its pieces with rows laid already (`spare`) */
function examplesOf(which: Which, part: PartKind): Task[] {
  const family = FAMILY[part];
  const kind = KIND_IDS[part];
  const f = GROUP_FAMILIES.indexOf(family);
  const group = groupOf(which);
  const own: Task[] = PIECE_ROWS[family].flatMap((all) =>
    ROW_OF[family].map((c): Task => {
      const n = numbers(all, 0, c);
      const withFamily = { ...n, family: f };
      return f < 0 ? { kind, numbers: { ...n, family: -1 }, key: `${kind}:${all}x${c}` } : { kind, numbers: withFamily, key: `${kind}:${keyOf(family)(n)}`, fact: factOf(group, withFamily) };
    }),
  );
  // the front is one example in every house: after a slip the rabbits lay its first row, and the child counts the two rows left
  if (family === "front") return [...own, { kind, numbers: { ...numbers(FRONT_ROWS, FRONT_ROWS - LEAST_ROWS, FRONT_ROW), family: -1 }, key: `${kind}:${FRONT_ROWS}x${FRONT_ROW}-${FRONT_ROWS - LEAST_ROWS}` }];
  if (!LAST_PIECE[part]) return own;
  const spares = PIECE_ROWS[family].flatMap((all) => range(1, all - LEAST_ROWS).map((k): Task => ({ kind, numbers: { ...numbers(all, k, ROW), family: f }, key: `${kind}:${all}x${ROW}-${k}` })));
  return [...own, ...spares];
}

function generatorOf(which: Which, part: PartKind): Generator {
  let all: readonly Task[] | null = null;
  const list = (): readonly Task[] => (all ??= examplesOf(which, part));
  const family = FAMILY[part];
  const kind = KIND_IDS[part];
  const span = (values: readonly number[]) => ({ min: Math.min(...values), max: Math.max(...values) });
  const totals = list().map((t) => t.numbers.total);
  const bounds: Bound[] = [
    { name: "all", ...span(PIECE_ROWS[family]), reason: `the rows of the piece: ${REASONS[family]}` },
    { name: "k", min: 0, max: Math.max(...PIECE_ROWS[family]) - LEAST_ROWS, reason: "the rows the rabbits have laid already: none in a new lesson, some of a last piece after a slip, at least two rows left" },
    { name: "r", ...span(PIECE_ROWS[family].concat([LEAST_ROWS])), reason: "the rows left to lay, all - k: with the other factor one of the pairs of the lessons of multiplication" },
    { name: "c", ...span(ROW_OF[family]), reason: `blocks in a row: ${REASONS[family]}` },
    { name: "total", ...span(totals), reason: "the blocks to lay, r times c" },
    { name: "family", min: -1, max: GROUP_FAMILIES.length - 1, reason: "the family of the part in the group of the house (the walls, the roof, the big and the small garden), -1 for the front, which is in no group" },
  ];
  // an example asked for outright is never one with rows laid already: those only stand in after a slip
  return { kind, bounds, list, make: (rng, given) => choose(kind, list().filter((task) => task.numbers.k === 0), given, rng) };
}

/**
 * whether the blocks to lay are another number than every part before and every example a slip put out (agreement 29: every product of a house is another). `loose`, asked
 * only when a slip finds no other example under the agreement: the product may be that of a part that stands, never that of an example a slip put out
 */
const apart = (task: Task, given: readonly Task[], avoid: readonly Task[], loose = false): boolean =>
  ![...(loose ? [] : given), ...avoid].some((other) => other.numbers.total === task.numbers.total && other !== task);

/** the fewest rows of a last piece: after a slip on it the rabbits lay a row, and two are left to count */
const LAST_LEAST = LEAST_ROWS + 1;

/** whether a piece fits the pieces before it: a first piece leaves the rest from 3 rows up, a last piece is what is left; every product another */
function fitsOf(kind: PartKind) {
  return (task: Task, given: readonly Task[], avoid: readonly Task[], loose = false): boolean => {
    if (!apart(task, given, avoid, loose)) return false;
    const first = LAST_PIECE[kind];
    const rows = ROWS_OF[FAMILY[kind]];
    if (!first) return rows === undefined || rows - task.numbers.all >= LAST_LEAST;
    const before = given.find((t) => t.kind === KIND_IDS[first]);
    return before !== undefined && rows !== undefined && task.numbers.all === rows - before.numbers.all;
  };
}

type Params = { [key: string]: Param };
const thing = (word: Word, shown: readonly string[]): Item => {
  const { word: name, ...params } = word;
  return { word: name, params: params as unknown as Params, shown };
};

/** the gardens of a lesson: the flowers in a row of the big one and of the small one, from its tasks, the default where a task is not in hand */
type Gardens = { garden: number; small: number };
const gardensOf = (tasks: readonly Task[]): Gardens => ({
  garden: tasks.find((t) => partOfKind(t.kind) === "garden")?.numbers.c ?? DEFAULT_GARDENS.garden,
  small: tasks.find((t) => partOfKind(t.kind) === "small")?.numbers.c ?? DEFAULT_GARDENS.small,
});

/** the rows before a piece in its family: the rows of the first piece when this is the last one */
const rowsBefore = (kind: PartKind, before: readonly Task[]): number => {
  const first = LAST_PIECE[kind];
  return first ? (before.find((t) => t.kind === KIND_IDS[first])?.numbers.all ?? 0) : 0;
};

/** every flower a garden may have, named and not shown, so the camera keeps the same yard whichever gardens the lesson takes */
const ALL_GARDENS: readonly BuildPart[] = [...gardenRows(Math.max(...GARDEN_SIZES)).flat(), ...smallRows(Math.max(...SMALL_SIZES)).flat()];

/**
 * the picture of the house before the task of `kind`: the whole house named and not shown, the frame, the parts built standing, and, of a last piece whose rows were laid
 * by the rabbits after a slip, those rows (new to the picture, they grow in with no number)
 */
/** the chains of a house with its gardens, the house named, and its frame: the same for every step that has these gardens, so made once */
const made = new Map<string, { chains: ReturnType<typeof chainsOf>; named: Word[]; frame: Word }>();
function houseOf(which: Which, gardens: Gardens) {
  const key = `${which}:${gardens.garden}:${gardens.small}`;
  if (!made.has(key)) {
    const chains = chainsOf(which, gardens.garden, gardens.small);
    made.set(key, { chains, named: namedWord([...houseBlocks(which, [chains.walls, chains.front, chains.roof]), ...ALL_GARDENS, ...YARD_REACH], []), frame: frameWord(which) });
  }
  return made.get(key)!;
}

function standing(which: Which, kind: PartKind, task: Task, before: readonly Task[]): { words: Word[]; chain: Chain; from: number } {
  const { chains, named, frame } = houseOf(which, gardensOf([...before, task]));
  const words: Word[] = [...named, frame];
  const done = PART_KINDS.slice(0, PART_KINDS.indexOf(kind));
  const family = FAMILY[kind];
  // the families built whole before this part, and of its own family the rows of the piece before it
  for (const f of new Set(done.map((k) => FAMILY[k]))) if (f !== family) words.push(standingWord(chains[f]));
  const c = task.numbers.c;
  const from = rowsBefore(kind, before) * c;
  if (from > 0) words.push(standingWord(piece(chains[family], 0, from)));
  const laid = task.numbers.k * c;
  if (laid > 0) words.push({ ...standingWord(piece(chains[family], from, from + laid)), settle: true });
  return { words, chain: chains[family], from: from + laid };
}

/** "{r} · {c} reads: {r} rows of {c}", in the form of the word by the number of rows: 2, 3 and 4 rows, and 5 rows and on (the Russian forms) */
const noteFor = (rows: number): string => (rows <= 4 ? "note.few" : "note.many");

const questionOf = (kind: PartKind, rest: boolean): string => (rest ? "question.rest" : FAMILY[kind] === "garden" || FAMILY[kind] === "small" ? "question.garden" : "question");

const stepOf =
  (which: Which, kind: PartKind): StepBuilder =>
  (task, before = []) => {
    const { k, r, c, total } = task.numbers;
    const rest = k > 0;
    const { words, chain, from } = standing(which, kind, task, before);
    const own = piece(chain, from, from + r * c);
    const growing: BuildWord = { word: "build", parts: own.parts, extras: own.extras, placed: 0, building: own.parts.length, rowSize: c, rowTotals: true };
    const family = FAMILY[kind];
    return {
      asks: "total",
      record: { id: "record", values: { r, c } },
      // the number that repeats (the blocks of a row, as the picture lays them) is written first, and the note under the entry says plainly how many rows of it: c · r
      entry: { left: c, op: "·", right: r, result: "?" },
      // how the entry is read, under it on every task: c · r is r rows of c (the form of the word by the number of rows)
      note: { id: noteFor(r), values: { r, c } },
      condition: rest ? { id: `condition.${family}.rest`, values: { k, r, c } as Numbers } : { id: `condition.${family}`, values: { r, c } as Numbers },
      question: { id: questionOf(kind, rest) },
      hint: { id: `hint.${r}`, values: { r, c } },
      // the part is not in the picture before the answer: nothing there to count
      before: words.map((word) => thing(word, [])),
      hintPicture: null,
      hintDots: [{ rows: r, cols: c, filled: total }],
      // the part grows row after row; the number stands over the last block of each row and says how many blocks stand by then (c, 2c, 3c, ...)
      after: [...words.map((word) => thing(word, [])), thing(growing, ["total"])],
      // what the dragon may chip off once the part stands: its blocks, none of a garden
      blocks: blocksGrowing(growing),
      // the written sum has as many terms as there are rows
      summary: { id: `summary.${r}`, values: { r, c, total } },
    };
  };

const kindOf = (which: Which, kind: PartKind): KindSpec => ({
  generator: generatorOf(which, kind),
  steps: { numbers: [stepOf(which, kind)] },
  fits: fitsOf(kind),
  spare: (task) => task.numbers.k > 0,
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
    frameBlocks: frameChippable(which).length,
  };
}

export const houseA: LessonSpec = houseSpecOf("a");
export const houseB: LessonSpec = houseSpecOf("b");

/** the two houses of the topic, as the registry of topics takes them */
export const multiplicationHouses = { a: houseA, b: houseB } as const;

// --- what the village and the finale show

/** the picture of the topic in the room: the product as the area of a rectangle */
export const ART = "mul.area";

/** the whole house with gardens of a size: every part standing, the room, the lamps and the fence, and at the end the night and the cat */
export function housePicture(which: Which, gardens: Gardens, finale: boolean): WorldPicture {
  const chains = chainsOf(which, gardens.garden, gardens.small);
  return finishedWords(which, [chains.walls, chains.front, chains.roof, chains.garden, chains.small], [], ART, finale);
}

/**
 * the gardens of the lesson the record keeps: of its examples when it was made of a list (a link of homework, or a lesson the account weighed), of the seed when it was not;
 * the default gardens when neither builds a house of now (a house finished before the houses grew)
 */
function gardensOfLesson(which: Which, seed: number, examples?: Source): Gardens {
  try {
    return gardensOf(buildLesson(houseSpecOf(which), seed, examples).tasks);
  } catch {
    return { ...DEFAULT_GARDENS };
  }
}

/** the whole house of a lesson as the world's words, for the village: every part standing, the room, the lamps and the fence, no night */
export function houseParts(which: Which, seed: number, examples?: Source): WorldPicture {
  return housePicture(which, gardensOfLesson(which, seed, examples), false);
}

/** the finale: the house of the lesson, the room and the yard growing in, the cat on the path, and the night */
export function houseFinale(which: Which, seed: number, examples?: Source): WorldPicture {
  return housePicture(which, gardensOfLesson(which, seed, examples), true);
}

const round = (n: number): number => Math.round(n * 1e6) / 1e6;

/** how much ground the house of a lesson needs with all its yard: across and deep, in whole blocks; with no seed, the most any gardens take */
export function houseSize(which: Which, seed?: number, examples?: Source): Vec2 {
  const gardens = seed === undefined ? { garden: Math.max(...GARDEN_SIZES), small: Math.max(...SMALL_SIZES) } : gardensOfLesson(which, seed, examples);
  const box = extentOf(housePicture(which, gardens, true));
  return box ? [Math.ceil(round(box.x[1] - box.x[0])), Math.ceil(round(box.z[1] - box.z[0]))] : [0, 0];
}
