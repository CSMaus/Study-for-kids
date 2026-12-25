import { fromCandidates } from "@/lessons/engine";
import type { Generator, KindSpec, LessonSpec, Numbers, StepBuilder, Task } from "@/lessons/engine";
import { DEFAULT_BAND, forBand, type Band, type ByBand } from "@/world/band";
import type { Picture as WorldPicture, Vec2 } from "@/world/vocabulary";
import { BECAME, FORM_NAMES, MISSING, differencesOf, houseGroup, sumsOf } from "./groups";
import { LAID, PART_COUNT, PIECES, TASK_BLOCKS, blocksAfter, finaleWords, houseExtent, houseWords, pictureAfter, pictureBefore } from "./house";
import type { Which } from "./house";
import { frameChippable } from "../big-house/plan";

/**
 * the houses of addition and subtraction (.local/lesson-houses.md, section 2.1). a house has eight tasks: four pieces of the walls and four of the roof (house.ts). a task asks
 * for an amount of blocks, and the answer is the number of blocks that then grow in, one after another, each with its number. the number of blocks of a piece N is the sum or
 * the minuend of its example, the blocks that already stand are h, from max(2, N - 9) to min(9, N - 2), so that every task goes through ten. a task is of one of two forms:
 *   missing  "needed: N. there already: h", asked how many are missing, the answer N - h, written N - h = ?
 *   became   "there were: h. given: N - h more", asked how many there are now, the answer N, written h + (N - h) = ?
 * the examples are those of the groups of the lessons (`groups.ts`), so the houses count in the account of the device with the lessons and are chosen by the same rules.
 *
 * where a piece ends is the example's choice: a piece has 11 to 18 blocks, and is chosen so that the pieces after it can still close the chain (`fits`), the last piece of a
 * chain being what is left of it, from 11 to 16. the last piece is always of the form missing: after a slip its example is replaced by one with the same whole and other blocks
 * already there, so the answer is another. a slip on any piece replaces its example (the engine's `swapExample`): the blocks of the piece that stand may then be more or fewer,
 * and the pieces after it are chosen again where they no longer close the chain. the numbers have these names in the tasks, the texts and the pictures: n (the whole piece),
 * h (those that stand), d (those to add, n - h), form (0 missing, 1 became). the texts are src/explain/addition/house-a.<lang>.json and house-b.<lang>.json.
 */

/** the least and the most blocks of a piece, and of the last piece of a chain, which a slip must leave room in for another example of the same whole */
export const PIECE_LEAST = 11;
export const PIECE_MOST = 18;
export const LAST_MOST = 14;
/** the mean of the pieces left of a chain while two or more are left: the wholes of 11 to 14 have the most examples (src/lessons/topics/house-addsub/groups.ts) */
export const MEAN_LEAST = 11;
export const MEAN_MOST = 15.5;

/**
 * the forms of the tasks of each house: three became and five missing, near the share of the groups (20 sums, 36 differences), the last piece of each chain missing (see the
 * head of this file); found to keep the balance of the examples by the engine's check E15 in the tests
 */
export const FORMS: Readonly<Record<Which, readonly number[]>> = {
  a: [BECAME, MISSING, BECAME, MISSING, MISSING, BECAME, MISSING, MISSING],
  b: [MISSING, BECAME, MISSING, MISSING, BECAME, MISSING, BECAME, MISSING],
};

/** a frame of dots in a hint is the frame of ten of the lessons: two rows of five */
const DOT_ROWS = 2;
const DOT_COLS = 5;
/** the least that is already there, and the most: with two there is something to add to, with nine there is room for a ten to be filled */
const HAVE_LEAST = 2;
const HAVE_MOST = 9;

/** the number of h that a part of n blocks may have, from the task: h from max(2, n - 9) to min(9, n - 2) */
export function haveRange(n: number): { min: number; max: number } {
  return { min: Math.max(HAVE_LEAST, n - HAVE_MOST), max: Math.min(HAVE_MOST, n - HAVE_LEAST) };
}

/** the tasks of the same chain before a task of index `index`, and where the piece of the task starts in its chain */
const chainBefore = (index: number, before: readonly Task[]): Task[] => before.filter((_, i) => i < index && i >= (index < PIECES ? 0 : PIECES));
const startOf = (index: number, before: readonly Task[]): number => chainBefore(index, before).reduce((sum, task) => sum + task.numbers.n, 0);

/**
 * whether a piece of `n` blocks may be the task `index`, after the tasks before it: the pieces left after it can still close the chain, each from 11 to 18 and the last to 16,
 * and the last piece is exactly what is left. one line of sums, no search: what is left after it must lie from 11 for each piece left to 18 for each and 16 for the last
 */
export function closes(index: number, n: number, before: readonly Task[]): boolean {
  const left = TASK_BLOCKS[index < PIECES ? 0 : 1] - startOf(index, before) - n;
  const after = PIECES - 1 - (index % PIECES);
  if (after === 0) return left === 0 && n <= LAST_MOST;
  if (left < PIECE_LEAST * after || left > PIECE_MOST * (after - 1) + LAST_MOST) return false;
  // two pieces and more left: their mean stays in the middle, so that no piece after is forced to the biggest wholes, which have the fewest examples
  return after === 1 || (left >= MEAN_LEAST * after && left <= MEAN_MOST * after);
}

/** the generator of the task of piece `index`, of form `form`: every example of that form whose whole is from 11 to 18 */
function generatorOf(index: number, form: number): Generator {
  const sizes = Array.from({ length: PIECE_MOST - PIECE_LEAST + 1 }, (_, n) => PIECE_LEAST + n);
  return fromCandidates({
    kind: `part${index + 1}`,
    bounds: [
      { name: "n", min: PIECE_LEAST, max: PIECE_MOST, reason: `the whole of piece ${index + 1} of the house: from 11 to 18 blocks so that every task goes through ten, the pieces of a chain closing it` },
      { name: "h", min: HAVE_LEAST, max: HAVE_MOST, reason: "what already stands: at least 2 so that there is something to add to, at most 9 and at most n - 2 so that something is left to add and the sum goes through ten" },
      { name: "d", min: HAVE_LEAST, max: HAVE_MOST, reason: "what is to be added, n - h: at least 2 and at most 9, by the bounds of h" },
      { name: "form", min: MISSING, max: BECAME, reason: "0 for the form 'needed, there already' (a difference), 1 for the form 'there were, given more' (a sum); the piece of the house fixes it" },
    ],
    group: houseGroup(form, sizes.flatMap((n) => (form === MISSING ? differencesOf(n) : sumsOf(n)))),
  });
}

/** the chain of a task in the ids of its texts */
const chainName = (index: number): string => (index < PIECES ? "walls" : "roof");

/** the step of a task of piece `index` of house `which`; the form of the task decides the texts, the entry and what is asked */
function stepOf(which: Which, index: number): StepBuilder {
  return (task, before = []) => {
    const { n, h, d, form } = task.numbers;
    const name = FORM_NAMES[form];
    const missing = form === MISSING;
    const start = LAID[index < PIECES ? 0 : 1] + startOf(index, before);
    // what the texts show: the numbers given by the task, and never the one asked for
    const given: Numbers = missing ? { n, h } : { h, d };
    return {
      asks: missing ? "d" : "n",
      // the entry is the example whose result the child chooses: N - h = ? (the mark is the number to add), h + (N - h) = ? (the mark is the whole)
      record: { id: `${name}.record`, values: given },
      entry: missing ? { left: n, op: "−", right: h, result: "?" } : { left: h, op: "+", right: d, result: "?" },
      condition: { id: `${chainName(index)}.${name}.condition`, values: given },
      question: { id: `${chainName(index)}.${name}.question` },
      hint: { id: `${name}.hint`, values: given },
      before: pictureBefore(which, index, start, n, h),
      hintPicture: null,
      hintDots: [{ rows: DOT_ROWS, cols: DOT_COLS, filled: h }],
      after: pictureAfter(which, index, start, n, h, d),
      blocks: blocksAfter(which, index, start, n, h, d),
      summary: { id: `${name}.summary`, values: missing ? ({ d, n } as Numbers) : ({ h, d, n } as Numbers) },
    };
  };
}

/** how near an example stands to one it replaces after a slip: more blocks already there before fewer (the rabbits bring more), another answer before the same */
const SAME_ANSWER = 2;
const FEWER_THERE = 1;
function rank(from: Task, to: Task): number {
  const answerOf = (task: Task): number => (task.numbers.form === MISSING ? task.numbers.d : task.numbers.n);
  return (answerOf(from) === answerOf(to) ? SAME_ANSWER : 0) + (to.numbers.h < from.numbers.h ? FEWER_THERE : 0);
}

function kindsOf(which: Which, forms: readonly number[], count: number): Readonly<Record<string, KindSpec>> {
  const kinds: Record<string, KindSpec> = {};
  for (let index = 0; index < count; index++) {
    kinds[`part${index + 1}`] = {
      generator: generatorOf(index, forms[index]),
      steps: { visible: [stepOf(which, index)] },
      fits: (task, before) => closes(index, task.numbers.n, before),
      rank,
    };
  }
  return kinds;
}

/** the tasks of a house for a band of classes: the forms of its tasks. the plan of the house is the same for every band */
type TaskSet = { readonly forms: Readonly<Record<Which, readonly number[]>> };

/** the tasks of each band; only the younger classes have theirs yet, and the others take them until they have their own (src/world/band.ts) */
export const TASK_SETS: ByBand<TaskSet> = { younger: { forms: FORMS } };

/** a house of the topic for a band, with the forms of the band unless a test says otherwise */
export function houseSpecOf(which: Which, band: Band = DEFAULT_BAND, forms: readonly number[] = forBand(TASK_SETS, band).forms[which]): LessonSpec {
  return {
    id: `addition/house-${which}`,
    form: "house",
    kinds: kindsOf(which, forms, PART_COUNT),
    plan: Array.from({ length: PART_COUNT }, (_, index) => ({ kind: `part${index + 1}`, level: "visible" as const, part: `part.${index + 1}` })),
    frameBlocks: frameChippable(which).length,
  };
}

/** the house made at the training, and the house set for home, for the younger classes */
export const houseALesson: LessonSpec = houseSpecOf("a");
export const houseBLesson: LessonSpec = houseSpecOf("b");

/** the finished house by day, for the village: the same for every lesson, so a house finished before the houses grew shows the big house */
export function houseParts(which: Which, seed?: number, examples?: readonly string[]): WorldPicture {
  void seed;
  void examples;
  return houseWords(which);
}

/** the end of a house: the finished house, then night, the cat of the reward and the light in the windows and the lamps */
export function houseFinale(which: Which, seed?: number, examples?: readonly string[]): WorldPicture {
  void seed;
  void examples;
  return finaleWords(which);
}

/** the ground the finished house takes with its yard and fence, in blocks: the width and the depth. pure; the same for every seed and both houses */
export function houseSize(which: Which, seed?: number, examples?: readonly string[]): Vec2 {
  void which;
  void seed;
  void examples;
  return houseExtent();
}
