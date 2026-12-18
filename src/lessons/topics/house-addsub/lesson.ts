import { buildLesson, fromCandidates } from "@/lessons/engine";
import type { Generator, KindSpec, LessonSpec, Numbers, StepBuilder } from "@/lessons/engine";
import type { Picture as WorldPicture, Vec2 } from "@/world/vocabulary";
import { BECAME, FORM_NAMES, MISSING, differencesOf, houseGroup, sumsOf } from "./groups";
import { GARDEN_PART, GARDEN_SIZES, PART_COUNT, finaleWords, houseExtent, houseWords, pictureAfter, pictureBefore, sizesOf } from "./house";
import type { Which } from "./house";

/**
 * the houses of addition and subtraction (docs/story-pack-k1-addendum-1/02-ADDENDUM-1.md, section 6). a house has eight
 * parts; a task for each part asks for an amount of material, and the answer is the number of blocks (flowers) that then
 * stand, one after another, each with its number. the number of blocks of a part N is the sum or the minuend of the
 * task, the blocks that already stand are h, from max(2, N - 9) to min(9, N - 2), so that every task goes through ten.
 * a task is of one of two forms, and the form of each part of a house is fixed below, four of each in a house:
 *   missing  "needed: N. there already: h", asked how many are missing, the answer N - h, written N - h = ?
 *            an example of subtraction across ten: N - h, with N from 11 to 18
 *   became   "there were: h. given: N - h more", asked how many there are now, the answer N, written h + (N - h) = ?
 *            an example of addition across ten: h and N - h, h the larger addend
 * the examples of a part are those of the group (`groups.ts`) with N the size of the part, so the houses count in the
 * account of the device with the lessons, are balanced with them, and are chosen by the same rules: no example twice,
 * no example and its turned round one, no two with the same three numbers, and, as far as the examples allow, no two
 * with the same first or second number.
 *
 * the flexible part is the garden. a part with its own size gives only the examples of that size: the floor (15), the
 * walls (11), the belt (12), the roofs (14) and the ridge (11) are not flexible. the garden has 12 or 13 flowers, the
 * choice being the example's. the numbers have these names in the tasks, the texts and the pictures: n (the whole
 * part), h (those that stand), d (those to add, n - h), form (0 missing, 1 became). the texts are
 * src/explain/addition/house-a.<lang>.json and house-b.<lang>.json.
 */

/**
 * the form of the task of each part, for house a and house b: four of each form in a house of eight. which part is of
 * which form is chosen so that the examples of the houses are met evenly (the engine's check E15: in 30 lessons the most
 * frequent example comes no more than three times as often as the rarest). an example is met as often as the tasks that
 * draw from its pool say, divided by the size of the pool; the pools are the examples of one form with the whole of the
 * part (a sum of 11 has 4, a difference from 11 has 8, ...), and the parts and forms below make those rates differ by
 * less than a factor of three (found by trying the forms and the sizes of the garden against the engine's check). the
 * two houses differ, and together with the sizes of their gardens (13 or 17 flowers in a, 13 or 16 in b) they give 50 of
 * the 56 examples of the two groups; the 6 they never give are among the sums and differences of 16, 17 and 18, which no
 * part of fixed size has and a garden cannot take all of
 */
export const FORMS: Readonly<Record<Which, readonly number[]>> = {
  a: [BECAME, MISSING, BECAME, BECAME, MISSING, BECAME, MISSING, MISSING],
  b: [MISSING, BECAME, MISSING, MISSING, MISSING, BECAME, BECAME, BECAME],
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

/** the generator of the task of part `index`, of form `form`: every example of that form whose whole is a size the part may have (those of `garden` for the garden) */
function generatorOf(which: Which, index: number, form: number, garden: readonly number[]): Generator {
  const sizes = index === GARDEN_PART ? garden : sizesOf(which, index);
  return fromCandidates({
    kind: `part${index + 1}`,
    bounds: [
      { name: "n", min: Math.min(...sizes), max: Math.max(...sizes), reason: `the whole of part ${index + 1} of the house, ${sizes.join(" or ")} blocks, flowers or logs: from 11 to 18 so that every task goes through ten` },
      { name: "h", min: HAVE_LEAST, max: HAVE_MOST, reason: "what already stands: at least 2 so that there is something to add to, at most 9 and at most n - 2 so that something is left to add and the sum goes through ten" },
      { name: "d", min: HAVE_LEAST, max: HAVE_MOST, reason: "what is to be added, n - h: at least 2 and at most 9, by the bounds of h" },
      { name: "form", min: MISSING, max: BECAME, reason: "0 for the form 'needed, there already' (a difference), 1 for the form 'there were, given more' (a sum); the part of the house fixes it" },
    ],
    group: houseGroup(form, sizes.flatMap((n) => (form === MISSING ? differencesOf(n) : sumsOf(n)))),
  });
}

/** the step of a task of part `index` of house `which`; the form of the task decides the texts, the entry and what is asked */
function stepOf(which: Which, index: number): StepBuilder {
  const part = index + 1;
  return (task) => {
    const { n, h, d, form } = task.numbers;
    const name = FORM_NAMES[form];
    const missing = form === MISSING;
    // what the texts show: the numbers given by the task, and never the one asked for
    const given: Numbers = missing ? { n, h } : { h, d };
    return {
      asks: missing ? "d" : "n",
      // the entry is the example whose result the child types: N - h = ? (the mark is the number to add), h + (N - h) = ? (the mark is the whole)
      record: { id: `${name}.record`, values: given },
      entry: missing ? { left: n, op: "−", right: h, result: "?" } : { left: h, op: "+", right: d, result: "?" },
      condition: { id: `part.${part}.${name}.condition`, values: given },
      question: { id: `part.${part}.${name}.question` },
      hint: { id: `${name}.hint`, values: given },
      before: pictureBefore(which, index, n, h),
      hintPicture: null,
      hintDots: [{ rows: DOT_ROWS, cols: DOT_COLS, filled: h }],
      after: pictureAfter(which, index, n, h, d),
      summary: { id: `${name}.summary`, values: missing ? ({ d, n } as Numbers) : ({ h, d, n } as Numbers) },
    };
  };
}

function kindsOf(which: Which, forms: readonly number[], garden: readonly number[], count: number): Readonly<Record<string, KindSpec>> {
  const kinds: Record<string, KindSpec> = {};
  for (let index = 0; index < count; index++) kinds[`part${index + 1}`] = { generator: generatorOf(which, index, forms[index], garden), steps: { visible: [stepOf(which, index)] } };
  return kinds;
}

/**
 * a house of the topic: its forms and the sizes of its garden are those of `FORMS` and `GARDEN_SIZES` unless a test or a
 * variant of the house says otherwise, and it has the first `count` parts of the plan (a house of eight has all of them;
 * nothing in the page or the code of the end depends on the number)
 */
export function houseSpecOf(which: Which, forms: readonly number[] = FORMS[which], garden: readonly number[] = GARDEN_SIZES[which], count = PART_COUNT): LessonSpec {
  return {
    id: `addition/house-${which}`,
    form: "house",
    kinds: kindsOf(which, forms, garden, count),
    plan: Array.from({ length: count }, (_, index) => ({ kind: `part${index + 1}`, level: "visible" as const, part: `part.${index + 1}` })),
  };
}

const houseOfSet = (which: Which): LessonSpec => houseSpecOf(which);

/** the house made at the lesson, and the house set for home */
export const houseALesson: LessonSpec = houseOfSet("a");
export const houseBLesson: LessonSpec = houseOfSet("b");

const SPECS: Readonly<Record<Which, LessonSpec>> = { a: houseALesson, b: houseBLesson };

/**
 * the number of flowers the garden of the lesson of a seed (or of a list of examples) has: the whole of the task of
 * the garden. the default of the garden when the lesson cannot be made (a list that is not the house's)
 */
function gardenSizeOf(which: Which, seed: number, examples?: readonly string[]): number | undefined {
  try {
    return buildLesson(SPECS[which], seed, examples).tasks[GARDEN_PART].numbers.n;
  } catch {
    return undefined;
  }
}

/**
 * the finished house of a lesson by day, for the village: the same eight parts, the door, the porch and the boxes, and the
 * path, lamps and fence. `examples` are the examples the lesson was made of (the names the record keeps), when it was
 * made of a list or weighed by the account of a device; the seed alone then does not say which garden it had
 */
export function houseParts(which: Which, seed = 0, examples?: readonly string[]): WorldPicture {
  return houseWords(which, gardenSizeOf(which, seed, examples));
}

/** the end of a house: the finished house, then night, the cat of the reward and the light in the windows and the lamps */
export function houseFinale(which: Which, seed = 0, examples?: readonly string[]): WorldPicture {
  return finaleWords(which, gardenSizeOf(which, seed, examples));
}

/** the ground the finished house takes with its yard and fence, in blocks: the width and the depth. pure; the same for every seed and both houses */
export function houseSize(which: Which, seed?: number, examples?: readonly string[]): Vec2 {
  // the yard is the same for every seed, every list of examples and both houses: the garden is inside the fence
  void which;
  void seed;
  void examples;
  return houseExtent();
}
