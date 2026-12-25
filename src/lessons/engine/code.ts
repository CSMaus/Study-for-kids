import { listId } from "./groups";
import { mixSeed } from "./rng";
import type { Lesson, LessonSpec } from "./types";

// the code of a list of examples: a short text for an address, that stands for the examples of a lesson in the
// order of its tasks, and no answer in it. two signs for each task (its place in the list of its generator), then
// two signs of check over the name of the lesson and the places. a code that does not fit the lesson it is read
// for, or was changed, is refused, and never read as another lesson.

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const BASE = ALPHABET.length;
/** the most examples one generator may have, for two signs to name a place */
const PLACES = BASE * BASE;

const sign = (n: number): string => ALPHABET[n % BASE];

/**
 * the two signs of check, a sum of the signs and a sum of those sums (Fletcher's), each from a start that the name of
 * the lesson sets: a changed sign, or two next signs changed places, always fail it, and a code of another lesson fails it but for one in 4096
 */
const check = (id: string, places: readonly number[]): string => {
  let start = 0;
  for (const c of id) start = mixSeed(start, c.charCodeAt(0));
  let s1 = start % BASE;
  let s2 = Math.floor(start / BASE) % BASE;
  for (const place of places) {
    for (const v of [Math.floor(place / BASE), place % BASE]) {
      s1 = (s1 + v) % BASE;
      s2 = (s2 + s1) % BASE;
    }
  }
  return sign(s1) + sign(s2);
};

/** the code of the examples of a lesson, or an error when a task came from a generator without a list */
export function encodeTasks(lesson: Lesson): string {
  if (lesson.picks.some((place) => place < 0 || place >= PLACES)) throw new Error(`${lesson.id}: the examples of this lesson cannot be written as a code`);
  return lesson.picks.map((place) => sign(Math.floor(place / BASE)) + sign(place)).join("") + check(lesson.id, lesson.picks);
}

/** the most tasks a code of an older plan may have had */
const OLD_MOST = 12;

/**
 * whether a code was made for this lesson: its signs and its check are the lesson's, whatever examples its places now name, and whatever number of tasks the lesson had
 * then. a code made for a house of an older plan (of six tasks, before the houses grew on 23.12.2026) passes this and may name no examples of the house of now
 * (`decodeTasks` is null): the page then builds the house from the code alone, the same on every device
 */
export function isCodeOf(spec: LessonSpec, code: string): boolean {
  if (typeof code !== "string" || code.length % 2 !== 0 || code.length < 4 || code.length > OLD_MOST * 2 + 2) return false;
  const values = [...code].map((c) => ALPHABET.indexOf(c));
  if (values.some((v) => v < 0)) return false;
  const places = Array.from({ length: code.length / 2 - 1 }, (_, i) => values[2 * i] * BASE + values[2 * i + 1]);
  return code.slice(-2) === check(spec.id, places);
}

/**
 * the keys of the examples a code stands for, in the order of the tasks of the lesson, or null when the code is
 * not one of this lesson: wrong length, a sign that is not of the alphabet, a check that fails, a place no example
 * has, or an example twice. the keys go to `buildLesson` as the list of examples
 */
export function decodeTasks(spec: LessonSpec, code: string): string[] | null {
  if (typeof code !== "string" || code.length !== spec.plan.length * 2 + 2) return null;
  const values = [...code].map((c) => ALPHABET.indexOf(c));
  if (values.some((v) => v < 0)) return null;
  const places = spec.plan.map((_, i) => values[2 * i] * BASE + values[2 * i + 1]);
  if (code.slice(-2) !== check(spec.id, places)) return null;
  const names: string[] = [];
  const used = new Set<string>();
  for (const [i, entry] of spec.plan.entries()) {
    const pool = spec.kinds[entry.kind]?.generator.list?.();
    const task = pool?.[places[i]];
    if (!pool || !task || used.has(task.key)) return null;
    used.add(task.key);
    names.push(listId(pool, places[i]));
  }
  return names;
}
