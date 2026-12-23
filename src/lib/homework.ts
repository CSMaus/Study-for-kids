import * as registry from "@/lessons/topics";
import { buildLesson, decodeTasks, emptyAccount, encodeTasks, isCodeOf, isSeed, learn, makeRng, mixSeed, parseAccount, parseAnswer, start } from "@/lessons/engine";
import type { Account, Lesson, LessonSpec, TextRef } from "@/lessons/engine";
import { useStore } from "@/lib/store";

/**
 * the homework of the page for grown-ups. the grown-up picks a house of a topic; the page chooses its examples by the
 * account of the assignments it has handed out, so that all cases come in turn, and the address of the house with the
 * list of those examples, as a short code, is the whole of the assignment: the same list gives the same tasks on any
 * device. an address made before the lists, with a seed, still opens, and a house whose generators have no list yet
 * is still handed out by a seed. nothing about a child is in the address, and nothing leaves the browser: the
 * assignments and the account of them are kept in the store of this browser, beside the progress.
 */

// --- the address

/** a house of a topic: a is built in the lesson, b is set for home */
export type Which = "a" | "b";

export const WHICH: readonly Which[] = ["a", "b"];

export const isWhich = (value: unknown): value is Which => value === "a" || value === "b";

/** the name, in the search part of the address of a house, of the code of the list of examples (the page of the house reads it with `decodeTasks`) */
export const TASKS_PARAM = "tasks";

/** the signs of a code of a list: the engine's alphabet, the one that goes into an address as it is */
const LIST_CODE = /^[A-Za-z0-9_-]{4,128}$/;

export const isListCode = (value: unknown): value is string => typeof value === "string" && LIST_CODE.test(value);

/**
 * one assignment: a house of a topic, and what makes its tasks: the code of the list of its examples, or, for an
 * address of the earlier kind and for a house with no list of examples, a seed. one of the two, never both
 */
export type Assignment =
  | { readonly topic: string; readonly which: Which; readonly tasks: string; readonly seed?: undefined }
  | { readonly topic: string; readonly which: Which; readonly seed: number; readonly tasks?: undefined };

/** what makes the tasks of an assignment: the code of its list, or its seed */
export type Source = string | number;

export const sourceOf = (assignment: Assignment): Source => (assignment.tasks !== undefined ? assignment.tasks : assignment.seed);

const TOPIC_NAME = /^[a-z][a-z0-9-]*$/;

/** the address of an assignment, as the router has it: the house of the topic with the code of the list (or the seed) in its search part. nothing else is in it */
export function homeworkLink(topic: string, which: Which, source: Source): string {
  if (!TOPIC_NAME.test(topic)) throw new Error(`${topic} is not the name of a topic`);
  if (!isWhich(which)) throw new Error(`${String(which)} is not a house`);
  if (typeof source === "string") {
    if (!isListCode(source)) throw new Error(`${source} is not the code of a list of examples`);
    return `/topics/${topic}/house/${which}?${TASKS_PARAM}=${source}`;
  }
  if (!isSeed(source)) throw new Error(`${String(source)} is not a seed`);
  return `/topics/${topic}/house/${which}?seed=${source}`;
}

/** the address a grown-up sends: the site's origin and its base path in front of the address of the house */
export function absoluteLink(origin: string, base: string, path: string): string {
  return `${origin}${base.replace(/\/$/, "")}${path}`;
}

// --- the code of the end

// no two signs look alike: none of I, O, Q, S, Z, B, G, 0, 1, 2, 5, 7, 8
const CODE_ALPHABET = "ACDEFHJKLMNPRTUVWXY3469";
export const CODE_LENGTH = 4;
// a constant of the app. the code is a convention and not a lock: whoever reads the code of the app can work it out
const CODE_SECRET = 0x3a7c91d5;
const NAME_START = 0x811c9dc5;
const NAME_PRIME = 0x01000193;

/** one 32-bit number from the name of a house of a topic */
function nameHash(name: string): number {
  let h = NAME_START;
  for (const char of name) {
    h ^= char.codePointAt(0) ?? 0;
    h = Math.imul(h, NAME_PRIME);
  }
  return h >>> 0;
}

/**
 * the code a child is shown at the end of a house: four signs got from the topic, the house and what makes its tasks
 * (the code of the list of examples, or for an address with a seed the seed) by mixing them with a constant of the
 * app. the address holds the list and not the code of the end, so the code is not read off the address
 */
export function finishCode(topic: string, which: Which, source: Source): string {
  homeworkLink(topic, which, source);
  // a seed is mixed as it always was; a list is first made into one number by its code
  const base = typeof source === "string" ? nameHash(`list/${source}`) : source;
  const rng = makeRng(mixSeed(mixSeed(base, CODE_SECRET), nameHash(`${topic}/${which}`)));
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[rng.int(0, CODE_ALPHABET.length - 1)]).join("");
}

// the Cyrillic letters that a Russian keyboard types for the Latin ones that look the same
const LOOKALIKES: Readonly<Record<string, string>> = { А: "A", Е: "E", К: "K", М: "M", Н: "H", Р: "P", С: "C", Т: "T", У: "Y", Х: "X" };

/** what a grown-up typed as a code, brought to the form of a code: capitals, no spaces or dashes, Latin signs for lookalike Cyrillic ones */
export function normalCode(input: string): string {
  return [...input.normalize("NFKC").toUpperCase().replace(/[\s\-.]/g, "")].map((char) => LOOKALIKES[char] ?? char).join("");
}

/** whether a typed code is the code of this assignment */
export function checkCode(topic: string, which: Which, source: Source, code: string): boolean {
  return normalCode(code) === finishCode(topic, which, source);
}

// --- the question at the door

const GATE_MIN = 12;
const GATE_MAX = 19;
const GATE_STREAM = 0x6a09;

export type Gate = { readonly a: number; readonly b: number };

/** the question put to a grown-up before the page: two numbers of two digits to multiply. a barrier against a press by chance, no more */
export function gateQuestion(seed: number): Gate {
  const rng = makeRng(mixSeed(seed, GATE_STREAM));
  return { a: rng.int(GATE_MIN, GATE_MAX), b: rng.int(GATE_MIN, GATE_MAX) };
}

/** whether what was typed is the product; an empty or not numeric input is not */
export function gatePassed(gate: Gate, input: string): boolean {
  return parseAnswer(input) === gate.a * gate.b;
}

// --- the houses of the topics

/** where the houses of the topics come from: the registry's own, as the topics write them; a house a topic has not got yet is null */
export type Houses = {
  /** the topics that have houses to set, by the name in the address */
  readonly topics: () => readonly string[];
  readonly houseOf: (topic: string, which: Which) => LessonSpec | null;
};

/**
 * the houses of the registry. a plot that has one pair of houses for two topics (addition and subtraction) is one
 * choice, named by the topic that owns the houses, so a link always names the topic that owns them
 */
export const registryHouses: Houses = {
  topics: () => Object.keys(registry.HOUSES).filter((topic) => registry.houseTopicOf(topic) === topic),
  houseOf: (topic, which) => registry.houseOf(topic, which),
};

/** one task of an assignment as the page shows it: the example, the part of the house it builds, and the answer of each of its steps */
export type HomeworkTask = { readonly record: TextRef; readonly part: TextRef | null; readonly answers: readonly number[] };

/** the tasks of a built lesson, with their answers */
export function tasksOfLesson(lesson: Lesson): HomeworkTask[] {
  return lesson.tasks.map((_, index) => {
    const own = lesson.steps.filter((step) => step.taskIndex === index);
    return { record: own[0].record, part: own[0].part, answers: own.map((step) => step.answer) };
  });
}

/**
 * the lesson the address of a house builds from what makes its tasks: from a list code the examples of the list, from
 * a seed the seed's own. null when a code is not the code of a list of this house (the page of the house shows the
 * same: nothing is built from a wrong code)
 */
export function lessonOf(spec: LessonSpec, source: Source): Lesson | null {
  try {
    if (typeof source === "string") {
      const names = tasksOfCode(spec, source);
      return names ? buildLesson(spec, 0, names) : null;
    }
    return buildLesson(spec, source);
  } catch {
    return null;
  }
}

/**
 * the examples a list code of a house stands for: those it names, when they make the house; and for a code made for a house of an older plan (its length, signs and check
 * are the house's, and what it names no longer makes it: the houses grew on 23.12.2026) the examples of a seed made of the code itself, the same on every device, so an old
 * link still opens a house and the code of its end stays the code of the link. null when the code is no code of this house
 */
export function tasksOfCode(spec: LessonSpec, code: string): string[] | null {
  const names = decodeTasks(spec, code);
  if (names) {
    try {
      buildLesson(spec, 0, names);
      return names;
    } catch {
      // the names are of the older plan: the house is made from the code below
    }
  }
  if (!isCodeOf(spec, code)) return null;
  try {
    return [...buildLesson(spec, nameHash(`list/${code}`)).ids];
  } catch {
    return null;
  }
}

/** the tasks a house has for a list code or a seed, with their answers: the very lesson the address of the house builds */
export function homeworkTasks(spec: LessonSpec, source: Source): HomeworkTask[] {
  const lesson = lessonOf(spec, source);
  if (!lesson) throw new Error(`${spec.id} has no lesson for ${String(source)}`);
  return tasksOfLesson(lesson);
}

/** whether every generator of the house has a list of its examples, so that a list of them can be the assignment */
export const isListed = (spec: LessonSpec): boolean => spec.plan.every((entry) => spec.kinds[entry.kind]?.generator.list !== undefined);

/**
 * a new assignment of a house: its examples are chosen from the account of the assignments handed out (the ones seen
 * least come first), they are the list the address holds, and the account has them counted in. a house with no list
 * of examples is handed out by the seed, and the account stays as it was
 */
export function makeAssignment(topic: string, which: Which, spec: LessonSpec | null, seed: number, account: Account): { assignment: Assignment; account: Account } {
  if (!spec || !isListed(spec)) return { assignment: { topic, which, seed }, account };
  const lesson = buildLesson(spec, seed, account);
  return { assignment: { topic, which, tasks: encodeTasks(lesson) }, account: learn(account, lesson, start(lesson)) };
}

// --- the record of the assignments

/** the name under which the assignments are kept in the store, beside the engine's own record */
export const HOMEWORK_NAME = "homework";
/** how many handed out assignments are kept: the newest */
export const ISSUED_MAX = 20;

/** the assignment on the page, those handed out, and the account of the examples the assignments have had (the grown-up's own: it is not the child's account) */
export type HomeworkRecord = { readonly current: Assignment | null; readonly issued: readonly Assignment[]; readonly account: Account };

export const emptyHomework = (): HomeworkRecord => ({ current: null, issued: [], account: emptyAccount() });

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function parseAssignment(raw: unknown): Assignment | null {
  if (!isRecord(raw) || typeof raw.topic !== "string" || !TOPIC_NAME.test(raw.topic) || !isWhich(raw.which)) return null;
  if (isListCode(raw.tasks) && raw.seed === undefined) return { topic: raw.topic, which: raw.which, tasks: raw.tasks };
  if (isSeed(raw.seed) && raw.tasks === undefined) return { topic: raw.topic, which: raw.which, seed: raw.seed };
  return null;
}

/** the record a stored value holds; whatever is not as expected is dropped. never throws */
export function parseHomework(raw: unknown): HomeworkRecord {
  if (!isRecord(raw)) return emptyHomework();
  const issued = Array.isArray(raw.issued) ? raw.issued.flatMap((item) => parseAssignment(item) ?? []) : [];
  return { current: parseAssignment(raw.current), issued: issued.slice(0, ISSUED_MAX), account: parseAccount(raw.account) };
}

/** whether two assignments are the same house of the same topic made of the same list, or the same seed */
export const sameAssignment = (x: Assignment | null, y: Assignment | null): boolean =>
  x === null || y === null ? x === y : x.topic === y.topic && x.which === y.which && x.tasks === y.tasks && x.seed === y.seed;

/** the record with an assignment as the current one, and the account as it is after the assignment was made (the account of the record when none is given) */
export function choose(record: HomeworkRecord, assignment: Assignment, account: Account = record.account): HomeworkRecord {
  return { current: assignment, issued: record.issued, account };
}

/** the record with an assignment handed out: it is the current one and the newest of the issued, once */
export function handOut(record: HomeworkRecord, assignment: Assignment): HomeworkRecord {
  return { current: assignment, issued: [assignment, ...record.issued.filter((other) => !sameAssignment(other, assignment))].slice(0, ISSUED_MAX), account: record.account };
}

/** the assignment, of the current one and the handed out ones, whose code this is; null when it is the code of none of them */
export function finished(record: HomeworkRecord, code: string): Assignment | null {
  const all = record.current ? [record.current, ...record.issued] : record.issued;
  return all.find((assignment) => checkCode(assignment.topic, assignment.which, sourceOf(assignment), code)) ?? null;
}

/** the record of assignments as the store holds it now */
export function storedHomework(): HomeworkRecord {
  return parseHomework(useStore.getState().progress[HOMEWORK_NAME]);
}

/** keeps the record of assignments in the store, and so in this browser and nowhere else */
export function storeHomework(record: HomeworkRecord): void {
  useStore.getState().setProgress(HOMEWORK_NAME, record);
}

// --- what is done

/** the lesson or the house an occasion of the engine's progress is: the key is "<topic>/lesson" or "<topic>/house/<a or b>", with "?<seed>" after a house */
export type Occasion = { readonly topic: string; readonly form: "lesson" } | { readonly topic: string; readonly form: "house"; readonly which: Which };

export function occasionOf(key: string): Occasion | null {
  const [path] = key.split("?");
  const parts = path.split("/");
  if (parts.length === 2 && parts[1] === "lesson" && TOPIC_NAME.test(parts[0])) return { topic: parts[0], form: "lesson" };
  if (parts.length === 3 && parts[1] === "house" && TOPIC_NAME.test(parts[0]) && isWhich(parts[2])) return { topic: parts[0], form: "house", which: parts[2] };
  return null;
}

/** the description of the lesson or the house an occasion is, or null when the app has none such */
export function specOfOccasion(occasion: Occasion, houses: Houses): LessonSpec | null {
  return occasion.form === "lesson" ? (registry.topicOf(occasion.topic)?.lesson ?? null) : houses.houseOf(occasion.topic, occasion.which);
}
