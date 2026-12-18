import { buildLesson, fromCandidates } from "@/lessons/engine";
import type { Bound, Group, Item, KindSpec, LessonSpec, Numbers, Param, Source, StepBuilder } from "@/lessons/engine";
import { extentOf } from "@/world/vocabulary";
import type { Picture as WorldPicture, Vec2, Word } from "@/world/vocabulary";
import { PART_KINDS, PLANS, builtOf, examplesOf, isGarden, kindsBefore, partOf, yardFor } from "./plans";
import type { Example, PartKind, Plan, Which } from "./plans";

/**
 * the houses of multiplication (docs/story-pack-k1/32-house-mult.md and addendum 1): every part of the house is rows of
 * blocks, and the child is told the rows and the blocks in a row and asked how many the part needs. the right answer puts
 * the part up row after row, with a pause between the rows, the blocks numbered from 1 along the rows. two houses, a (at
 * the lesson) and b (for home), each with its own plans and materials (plans.ts). seven tasks, one for each part, one step
 * each; the floor stands from the start.
 *
 * the numbers of a task are its plan (which of the plans of the house), `pair` for a garden (which pair of gardens the
 * plan has), r (rows), c (blocks in a row) and total (r times c, the answer). the texts are in
 * src/explain/multiplication/house-<a or b>.<lang>.json.
 *
 * the examples are in a group of the house (`houseGroup`): one example for each part of each plan. a lesson takes its plan
 * by the first part, and the other parts are then bound to the plan by `mirrors`: an example never stands in one lesson
 * with a part of another plan, nor with a garden of another pair of gardens. the products of the parts of a house are all
 * different (agreement 29), which is the hard rule on `triple`. the rule of different numbers on the factors (`operands`)
 * cannot hold for a house, whose parts share the 2 rows of a wall and the 5 blocks of a roof, so a house is told by its
 * products: its two operands are its product, which no two parts of a house share.
 */

const ID = (which: Which): string => `multiplication/house-${which}`;

/** the name of the group of the examples of a house: the account tells an example by it and by its key */
const NAME: Readonly<Record<Which, string>> = { a: "house-mult-a", b: "house-mult-b" };

/** the numbers of an example, as a task has them */
const numbersOf = (example: Example): Numbers => ({
  plan: example.plan,
  ...(example.pair === undefined ? {} : { pair: example.pair }),
  r: example.r,
  c: example.c,
  total: example.r * example.c,
});

/** what makes an example the same example: its plan, its size, and its pair of gardens when it is a garden */
const keyOf = (numbers: Numbers): string => `p${numbers.plan}:${numbers.r}x${numbers.c}${numbers.pair === undefined ? "" : `:g${numbers.pair}`}`;

/** the group of the examples of the given parts of a house (all the parts when none are named): `list` goes through those only */
function groupOf(which: Which, kinds: readonly PartKind[] = PART_KINDS): Group {
  const all = examplesOf(which);
  const byKey = new Map(all.map((example) => [keyOf(numbersOf(example)), example]));
  return {
    name: NAME[which],
    list: () => all.filter((example) => kinds.includes(example.kind)).map(numbersOf),
    key: keyOf,
    // a part of another plan is not of this house, and a garden of another pair is not of this pair
    mirrors: (numbers) => {
      const me = byKey.get(keyOf(numbers));
      if (!me) return [];
      return all.filter((other) => other.plan !== me.plan || (isGarden(me.kind) && isGarden(other.kind) && other.pair !== me.pair)).map((other) => keyOf(numbersOf(other)));
    },
    triple: (numbers) => String(numbers.total),
    operands: (numbers) => [numbers.total, numbers.total],
  };
}

/** the group of all the examples of a house, which the tests hold the balance of the lessons against */
export const houseGroup = (which: Which): Group => groupOf(which);

const span = (values: readonly number[]): { min: number; max: number } => ({ min: Math.min(...values), max: Math.max(...values) });

const REASONS: Readonly<Record<PartKind, string>> = {
  back: "the back wall and the two side walls: as many rows as the walls have layers, and in a row one block for each cell of the wall round the house except the front",
  front: "the front wall has the layers of the other walls, and in a row the width of the house less the cell of the door",
  roof: "the lower layer of the roof is a block wider and deeper than the house on every side; its rows follow one another across the narrower side of that",
  top: "the upper layer of the roof is as wide and as deep as the house (a block shorter at the ends of a wide house); its rows are as many as the narrower side",
  path: "the path is two rows of the tiles of its plan",
  garden: "the big garden is two rows of flowers, from 6 to 9 in a row by its pair of gardens",
  small: "the small garden is three rows of flowers, 3 or 4 in a row by its pair of gardens",
};

/** the bounds of the numbers of a part over every example of the house, each with its reason */
function boundsOf(which: Which, kind: PartKind): Bound[] {
  const mine = examplesOf(which).filter((example) => example.kind === kind);
  const rows = span(mine.map((e) => e.r));
  const columns = span(mine.map((e) => e.c));
  const total = span(mine.map((e) => e.r * e.c));
  return [
    { name: "plan", min: 0, max: PLANS[which].length - 1, reason: "the number of the plan of the house, from the first to the last of the plans it may take" },
    ...(isGarden(kind) ? [{ name: "pair", min: 0, max: Math.max(...PLANS[which].map((plan) => plan.gardens.length)) - 1, reason: "the number of the pair of gardens of the plan, the big garden and the small one chosen together" }] : []),
    { name: "r", ...rows, reason: `rows: ${REASONS[kind]}; with the other factor it is one of (2, 2 to 9), (3, 2 to 5) or (2 to 9, 5), the pairs of lesson 3` },
    { name: "c", ...columns, reason: `blocks in a row: ${REASONS[kind]}` },
    { name: "total", ...total, reason: "the blocks of the part, r times c" },
  ];
}

type Params = { [key: string]: Param };
const thing = (word: string, params: Params, shown: readonly string[]): Item => ({ word, params, shown });

/**
 * the picture of a house before the part `kind`: the floor and the parts before it stand, nothing of the part is there to
 * count. the first thing is the whole house named and not shown (no block of it grows or stands), so that the world keeps
 * the yard of the whole house, and its camera, the same all through the lesson
 */
function before(which: Which, plan: Plan, kind: PartKind, pair: number): Item[] {
  const built = builtOf(which, plan, kindsBefore(kind), pair);
  return [yardWord(which, plan), thing("build", { parts: built.parts, extras: built.extras, placed: built.parts.length, building: 0 }, [])];
}

/**
 * the whole house of a plan, named and not shown: the parts before the part of a task do not know which pair of gardens
 * the lesson will take, so the gardens of every pair are named, and the yard is the same whichever the lesson takes
 */
function yardWord(which: Which, plan: Plan): Item {
  const whole = builtOf(which, plan, PART_KINDS, 0);
  const gardens = plan.gardens.flatMap((_, pair) => (pair === 0 ? [] : [...partOf(which, plan, "garden", pair).rows.flat(), ...partOf(which, plan, "small", pair).rows.flat()]));
  return thing("build", { parts: [...whole.parts, ...gardens], extras: whole.extras, placed: 0, building: 0 }, []);
}

/** "{r} · {c} reads: {r} rows of {c}", in the form of the word by the number of rows: 2, 3 and 4 rows, and 5 rows and on (the Russian forms) */
const noteFor = (rows: number): string => (rows <= 4 ? "note.few" : "note.many");

const questionOf = (kind: PartKind): string => (kind === "path" ? "question.path" : isGarden(kind) ? "question.garden" : "question");

const stepOf =
  (which: Which, kind: PartKind): StepBuilder =>
  (task) => {
    const { plan: index, r, c, total } = task.numbers;
    const pair = task.numbers.pair ?? 0;
    const plan = PLANS[which][index];
    const standing = before(which, plan, kind, pair);
    const part = partOf(which, plan, kind, pair);
    const parts = part.rows.flat();
    return {
      asks: "total",
      record: { id: "record", values: { r, c } },
      entry: { left: r, op: "·", right: c, result: "?" },
      // how the entry is read, under it on every task: r · c is r rows of c (the form of the word by the number of rows)
      note: { id: noteFor(r), values: { r, c } },
      condition: { id: `condition.${kind}`, values: { r, c } },
      question: { id: questionOf(kind) },
      hint: { id: `hint.${r}`, values: { r, c } },
      // the part is not in the picture before the answer: nothing there to count
      before: standing,
      hintPicture: null,
      hintDots: [{ rows: r, cols: c, filled: total }],
      // the part grows row after row, a row being c blocks; what stands with it grows with its last block
      // a row is c blocks; the number stands over the last block of each row only and says how many blocks stand at the end of that row (c, 2c, 3c, ...), so the rows are read as rows
      after: [...standing, thing("build", { parts, extras: part.extras.map((extra) => ({ along: parts.length - 1, part: extra })), placed: 0, building: parts.length, rowSize: c, rowTotals: true }, ["total"])],
      // the written sum has as many terms as there are rows
      summary: { id: `summary.${r}`, values: { r, c, total } },
    };
  };

const kindOf = (which: Which, kind: PartKind): KindSpec => ({
  generator: fromCandidates({ kind, bounds: boundsOf(which, kind), group: groupOf(which, [kind]) }),
  steps: { numbers: [stepOf(which, kind)] },
});

/** the house at the lesson (a) or the house for home (b) as the engine takes it: seven parts, the back and the sides first */
function houseSpec(which: Which): LessonSpec {
  return {
    id: ID(which),
    form: "house",
    kinds: Object.fromEntries(PART_KINDS.map((kind) => [kind, kindOf(which, kind)])),
    plan: PART_KINDS.map((kind) => ({ kind, level: "numbers", part: `part.${kind}` })),
  };
}

export const houseA: LessonSpec = houseSpec("a");
export const houseB: LessonSpec = houseSpec("b");

/** the two houses of the topic, as the registry of topics takes them */
export const multiplicationHouses = { a: houseA, b: houseB } as const;

export const houseSpecOf = (which: Which): LessonSpec => (which === "a" ? houseA : houseB);

// --- what the village and the finale show

/**
 * the whole house of a plan as the world's words: every part standing with what stands with it, the lamps by the door and
 * the fence with its gate, and no night. `standing` false lets the lamps and the fence grow in, which is how the end of a
 * lesson shows them.
 */
export function housePicture(which: Which, planIndex: number, pair: number, standing: boolean): WorldPicture {
  const plan = PLANS[which][planIndex];
  const { parts, extras } = builtOf(which, plan, PART_KINDS, pair);
  const yard = yardFor(plan);
  const house: Word = { word: "build", parts, extras, placed: parts.length, building: 0 };
  return [house, { word: "decor", lamps: yard.lamps, fence: yard.fence, ...(standing ? { standing: true } : {}) }];
}

/**
 * the whole house of a lesson as the world's words, for the village: every part standing, the lamps and the fence, no night.
 * the plan and the gardens are those of the examples of the lesson: `examples` are their names (`lesson.ids`) when the lesson
 * was made of a list (a link of homework, or the record of a lesson the account of the device weighed); without them the
 * lesson is the one the seed alone gives.
 */
export function houseParts(which: Which, seed: number, examples?: Source): WorldPicture {
  const { tasks } = buildLesson(houseSpecOf(which), seed, examples);
  return housePicture(which, tasks[0].numbers.plan, tasks[tasks.length - 1].numbers.pair, true);
}

/** the finale: the house of the lesson, the lamps and the fence growing in, the cat with its bow on the path, and the night */
export function houseFinale(which: Which, seed: number, examples?: Source): WorldPicture {
  const { tasks } = buildLesson(houseSpecOf(which), seed, examples);
  const plan = tasks[0].numbers.plan;
  return [...housePicture(which, plan, tasks[tasks.length - 1].numbers.pair, false), { word: "finale", cat: yardFor(PLANS[which][plan]).cat }];
}

const round = (n: number): number => Math.round(n * 1e6) / 1e6;

/** the ground a whole house takes with its yard (walls, roof, gardens, path, fence, lamps, the cat), as whole blocks across and deep */
const sizeOfPicture = (picture: WorldPicture): Vec2 => {
  const box = extentOf(picture);
  return box ? [Math.ceil(round(box.x[1] - box.x[0])), Math.ceil(round(box.z[1] - box.z[0]))] : [0, 0];
};

/**
 * how much ground the house of a lesson needs with all its yard: across and deep, in blocks. with no seed, the most any
 * plan of the house takes, which is what a village keeps for it
 */
export function houseSize(which: Which, seed?: number, examples?: Source): Vec2 {
  if (seed !== undefined) return sizeOfPicture(houseFinale(which, seed, examples));
  let wide = 0;
  let deep = 0;
  PLANS[which].forEach((plan, index) => {
    plan.gardens.forEach((_, pair) => {
      const [w, d] = sizeOfPicture([...housePicture(which, index, pair, true), { word: "finale", cat: yardFor(plan).cat }]);
      wide = Math.max(wide, w);
      deep = Math.max(deep, d);
    });
  });
  return [wide, deep];
}
