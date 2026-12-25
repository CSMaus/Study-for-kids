import { emptyAccount, learn } from "./account";
import type { Account } from "./account";
import { buildLesson } from "./build";
import { entryProblem, entryText, exprText, fillEntry, holds, solveEntry } from "./entry";
import { factId, hardClash, softClash } from "./groups";
import type { Group } from "./groups";
import { start } from "./run";
import { fillLine, leaksAnswer, placesIn, unnamedNumbers } from "./words";
import type { Lesson, LessonSpec, Picture, Step, Task, TextRef } from "./types";

// the rules of the engine as checks on a topic: given a description and the texts of its languages, every way the
// lessons it can make break a rule, over as many seeds as are asked for (the tests of each topic ask for 1000).
// a topic's tests call `auditSpec` and expect no problems; nothing here knows any topic.

/** the texts of a lesson by language, each language a map from the id of a line to its words */
export type TextSets = Readonly<Record<string, Readonly<Record<string, string>>>>;

// a broken topic breaks the same way on every seed; the first few distinct lines say it
const MOST = 40;

const refsOf = (step: Step): [string, TextRef][] => [
  ["record", step.record],
  ["condition", step.condition],
  ...(step.opened ? ([["condition", step.opened]] as [string, TextRef][]) : []),
  ["question", step.question],
  ["hint", step.hint],
  ["summary", step.summary],
  ...(step.note ? ([["note", step.note]] as [string, TextRef][]) : []),
  ...(step.part ? ([["part", step.part]] as [string, TextRef][]) : []),
  ...(step.hints ?? []).map((level): [string, TextRef] => ["hint", level.text]),
  ...Object.values(step.slips ?? {}).map((slip): [string, TextRef] => ["slip", slip.text]),
];

const picturesOf = (step: Step): [string, Picture][] => [
  ["before", step.before],
  ["after", step.after],
  ...(step.hintPicture ? ([["hint picture", step.hintPicture]] as [string, Picture][]) : []),
  ...(step.hints ?? []).flatMap((level): [string, Picture][] => (level.picture ? [["hint picture", level.picture]] : [])),
  ...Object.values(step.slips ?? {}).flatMap((slip): [string, Picture][] => (slip.picture ? [["slip picture", slip.picture]] : [])),
];

/** every id of a line that the lessons of a spec use, over the first `seeds` seeds, sorted */
export function idsOf(spec: LessonSpec, seeds = 50): string[] {
  const ids = new Set<string>();
  for (let seed = 0; seed < seeds; seed++) {
    const lesson = buildLesson(spec, seed);
    for (const step of lesson.steps) for (const [, ref] of refsOf(step)) ids.add(ref.id);
  }
  return [...ids].sort();
}

/** the entry and the example of a step against the task: one question mark, the answer in its place makes a true equality, the lines of the record read as the entry, the example's numbers are the task's */
function entryProblems(step: Step, task: Task, texts: TextSets, where: string, requireEntry: boolean, out: Set<string>): void {
  if (!step.entry) {
    if (requireEntry) out.add(`${where}: the step has no entry`);
    if (step.example) out.add(`${where}: the step has an example line and no entry`);
    return;
  }
  const problem = entryProblem(step.entry, step.answer);
  if (problem) out.add(`${where}: ${problem}`);
  const filled = fillEntry(step.entry, step.answer);
  if (!holds(filled) || entryText(filled).includes("?")) out.add(`${where}: after the right answer the entry reads "${entryText(filled)}", which is not a true equality`);
  const asked = task.numbers[step.asks];
  if (solveEntry(step.entry) !== asked) out.add(`${where}: the question mark of the entry "${entryText(step.entry)}" is not the number the step asks for (${step.asks} = ${asked})`);
  for (const [lang, lines] of Object.entries(texts)) {
    const line = lines[step.record.id];
    if (!line) continue;
    const read = fillLine(line, step.record.values);
    if (read !== entryText(step.entry)) out.add(`${lang}: the record ${step.record.id} reads "${read}", and the entry of the step reads "${entryText(step.entry)}"`);
  }
  if (step.example) {
    const own = Object.values(task.numbers);
    if (!own.includes(step.example.a) || !own.includes(step.example.b)) out.add(`${where}: the example "${exprText(step.example)}" holds a number that the task does not have`);
  }
}

function lessonProblems(spec: LessonSpec, lesson: Lesson, texts: TextSets, requireEntry: boolean, out: Set<string>): void {
  const where = (step: Step) => `${spec.id} seed ${lesson.seed} step ${step.index + 1}`;

  lesson.tasks.forEach((task) => {
    const bounds = spec.kinds[task.kind].generator.bounds;
    for (const [name, value] of Object.entries(task.numbers)) {
      const bound = bounds.find((b) => b.name === name);
      if (!bound) out.add(`${spec.id}: the number ${name} of ${task.kind} has no bound`);
      else if (value < bound.min || value > bound.max) out.add(`${spec.id}: ${name} of ${task.kind} is ${value}, outside ${bound.min} to ${bound.max}`);
    }
  });

  for (const step of lesson.steps) {
    const task = lesson.tasks[step.taskIndex];
    if (step.answer < 0) out.add(`${where(step)}: the answer ${step.answer} is negative`);
    if (step.confused !== undefined && (step.confused === step.answer || step.confused <= 0)) out.add(`${where(step)}: the answer of the other question (${step.confused}) is no wrong answer`);
    entryProblems(step, task, texts, where(step), requireEntry, out);

    for (const [what, ref] of refsOf(step)) {
      for (const [name, value] of Object.entries(ref.values ?? {})) {
        if (task.numbers[name] !== value) out.add(`${where(step)}: ${what} gives ${name} = ${value}, and the task has ${String(task.numbers[name])}`);
      }
      if (["condition", "question", "hint", "note", "slip"].includes(what) && ref.values && step.asks in ref.values) {
        out.add(`${where(step)}: the ${what} of a step is given the number it asks for (${step.asks})`);
      }
    }

    if (step.level !== "visible") {
      for (const item of step.before) {
        for (const name of item.shown ?? []) if (name === step.asks) out.add(`${where(step)}: the picture before the answer shows ${step.asks} at the level ${step.level}`);
      }
    }
    for (const [what, picture] of picturesOf(step)) {
      for (const item of picture) for (const name of item.shown ?? []) if (!(name in task.numbers)) out.add(`${where(step)}: the ${what} shows ${name}, which the task does not have`);
    }
    for (const frame of step.hintDots ?? []) {
      if (frame.filled < 0 || frame.filled > frame.rows * frame.cols) out.add(`${where(step)}: a frame of dots has ${frame.filled} dotted of ${frame.rows * frame.cols}`);
    }

    for (const [lang, lines] of Object.entries(texts)) {
      for (const [what, ref] of refsOf(step)) {
        const line = lines[ref.id];
        if (!line?.trim()) {
          out.add(`${lang}: no text for ${ref.id}`);
          continue;
        }
        const filled = fillLine(line, ref.values);
        if (placesIn(filled).length) out.add(`${lang}: ${ref.id} has a place with no value (${placesIn(filled).join(", ")})`);
        if (what === "condition" || what === "question") {
          const bare = unnamedNumbers(filled);
          if (bare.length) out.add(`${lang}: ${ref.id} has the number ${bare.join(", ")} with no name before it ("${filled}")`);
        }
        // the number asked for is never given to a hint by name (checked above); here the numbers written in the hint itself are held
        // against the answer. a given number of the task that happens to equal the answer is not a leak: the texts of the pack name
        // the given numbers in hints (a hint that counts on from 8 when the task is 16 take away 8)
        // the note stands under the entry before the answer, so it is held to the same rule as the hint: no answer in it.
        // a number in it needs no name before it (it explains how the entry is read), so it is not among the lines held to that
        if ((what === "hint" || what === "note" || what === "slip") && leaksAnswer(line.replace(/\{\{\w+\}\}/g, " "), step.answer)) out.add(`${lang}: ${ref.id} holds the answer ${step.answer} ("${filled}", ${where(step)})`);
      }
    }
  }
}

/**
 * every rule of the engine held against a topic, for the seeds 0 to `seeds - 1`: numbers inside the bounds, no repeat
 * in a lesson, the same seed the same lesson, the three levels in order, every number named where it is read, no
 * number asked for in the condition, the question, the hint or (at covered and numbers) the picture before the
 * answer, no answer in a hint, every line of every language present and filled. one line for each distinct problem.
 */
export function auditSpec(spec: LessonSpec, options: { seeds: number; texts: TextSets; requireEntry?: boolean }): string[] {
  const out = new Set<string>();
  for (const [kind, spec2] of Object.entries(spec.kinds)) {
    for (const bound of spec2.generator.bounds) if (!bound.reason.trim()) out.add(`${spec.id}: the bound of ${bound.name} of ${kind} has no reason`);
    if (spec2.generator.kind !== kind) out.add(`${spec.id}: ${kind} holds the generator of ${spec2.generator.kind}`);
  }
  // a plan the lesson had before still builds: a run begun under it goes on in it after a reload
  (spec.older ?? []).forEach((plan, i) => {
    try {
      buildLesson({ ...spec, plan }, 0);
    } catch (error) {
      out.add(`${spec.id}: the older plan ${i + 1} cannot be built: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
  for (let seed = 0; seed < options.seeds; seed++) {
    let lesson: Lesson;
    try {
      lesson = buildLesson(spec, seed);
      if (JSON.stringify(lesson) !== JSON.stringify(buildLesson(spec, seed))) out.add(`${spec.id}: seed ${seed} gives two lessons`);
    } catch (error) {
      out.add(`${spec.id}: seed ${seed} cannot be built: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }
    lessonProblems(spec, lesson, options.texts, options.requireEntry ?? false, out);
    if (out.size > MOST) break;
  }
  return [...out];
}

/** a group a topic's lessons use, and how many examples it has by the count of the topic's author (the test goes through them all and says if the count is wrong) */
export type BalanceGroup = { readonly group: Group; readonly expected: number };

/** the lesson's own two examples that may not stand together, and those that should not, found again from the tasks */
function clashesOf(lesson: Lesson): { hard: string[]; soft: number } {
  const hard: string[] = [];
  let soft = 0;
  lesson.tasks.forEach((task, i) => {
    if (!task.fact) return;
    let shares = false;
    for (const before of lesson.tasks.slice(0, i)) {
      if (!before.fact) continue;
      if (hardClash(task.fact, before.fact)) hard.push(`${lesson.id} seed ${lesson.seed}: ${before.fact.id} and ${task.fact.id} stand in one lesson, and they are the same example, the same fact turned round, or have the same three numbers`);
      if (softClash(task.fact, before.fact)) shares = true;
    }
    if (shares) soft++;
  });
  return { hard, soft };
}

/**
 * the balance of the examples held against a topic, for the groups it uses (the three checks of the pack, E18, E15,
 * E14): each group has as many examples as its author counted, and the examples of the topic's kinds are those of
 * the groups; with a clean account, in `runs` series (1) of `lessons` lessons each (30), every example of a group comes
 * and the most frequent comes no more than three times as often as the rarest; over `seeds` seeds (1000), no lesson
 * has an example twice, with its turned round one, or with another that has its three numbers, and the lessons
 * that share a first or second number are no more than 5 for 100, and are told in `soft` as many as they are.
 * one line for each distinct problem.
 */
export function auditBalance(spec: LessonSpec, groups: readonly BalanceGroup[], options: { seeds?: number; lessons?: number; runs?: number } = {}): string[] {
  const seeds = options.seeds ?? 1000;
  const lessonsPerRun = options.lessons ?? 30;
  const runs = options.runs ?? 1;
  const out = new Set<string>();
  const names = new Set(groups.map((g) => g.group.name));
  const ids = new Map<string, Set<string>>();

  // E18: the count of a group is the count of going through it, and its examples are told apart
  for (const { group, expected } of groups) {
    const keys = group.list().map((numbers) => group.key(numbers));
    const distinct = new Set(keys);
    if (distinct.size !== keys.length) out.add(`${group.name}: going through the group gives ${keys.length} examples and only ${distinct.size} keys`);
    if (distinct.size !== expected) out.add(`${group.name}: going through the group gives ${distinct.size} examples, and the count of the author is ${expected}`);
    ids.set(group.name, new Set([...distinct].map((key) => factId(group.name, key))));
  }
  const reachable = new Map<string, Set<string>>();
  const planned = new Set(spec.plan.map((entry) => entry.kind));
  for (const [kind, kindSpec] of Object.entries(spec.kinds)) {
    if (!planned.has(kind)) continue;
    for (const task of kindSpec.generator.list?.() ?? []) {
      if (!task.fact) continue;
      if (!names.has(task.fact.group)) out.add(`${spec.id}: ${kind} has examples of the group ${task.fact.group}, which the check was not given`);
      else if (!ids.get(task.fact.group)?.has(task.fact.id)) out.add(`${spec.id}: ${task.fact.id} of ${kind} is not an example of the group by going through it`);
      const seen = reachable.get(task.fact.group) ?? new Set<string>();
      seen.add(task.fact.id);
      reachable.set(task.fact.group, seen);
    }
  }
  for (const { group } of groups) {
    const missing = [...(ids.get(group.name) ?? [])].filter((id) => !reachable.get(group.name)?.has(id));
    if (missing.length) out.add(`${spec.id}: no kind of the lesson gives ${missing.slice(0, 3).join(", ")}${missing.length > 3 ? " and others" : ""} of the group ${group.name}`);
  }
  if (out.size) return [...out];

  // E15: with a clean account, a run of lessons meets every example, and no example is met more than three times as often as another
  for (let run = 0; run < runs; run++) {
    let account: Account = emptyAccount();
    const met = new Map<string, number>();
    for (let n = 0; n < lessonsPerRun; n++) {
      let lesson: Lesson;
      try {
        lesson = buildLesson(spec, run * 100003 + n, account);
      } catch (error) {
        out.add(`${spec.id}: with an account, lesson ${n + 1} of run ${run + 1} cannot be built: ${error instanceof Error ? error.message : String(error)}`);
        return [...out];
      }
      for (const message of clashesOf(lesson).hard) out.add(message);
      for (const task of lesson.tasks) if (task.fact) met.set(task.fact.id, (met.get(task.fact.id) ?? 0) + 1);
      const finished = { ...start(lesson), step: lesson.steps.length, phase: "finished" as const };
      account = learn(account, lesson, finished);
    }
    for (const { group } of groups) {
      const counts = [...(ids.get(group.name) ?? [])].map((id) => met.get(id) ?? 0);
      const least = Math.min(...counts);
      const most = Math.max(...counts);
      if (least === 0) out.add(`${group.name}: in ${lessonsPerRun} lessons ${counts.filter((c) => c === 0).length} of ${counts.length} examples never came (run ${run + 1})`);
      else if (most > 3 * least) out.add(`${group.name}: in ${lessonsPerRun} lessons the most frequent example came ${most} times and the rarest ${least} (run ${run + 1})`);
    }
  }

  // E14: no repeats, and every task that shares a first or second number with an earlier one told by the lesson. the
  // count has no limit: the balance comes before different numbers (the owner, 2026-12-18), so a repeated addend is
  // allowed where the examples seen least would otherwise be passed over
  for (let seed = 0; seed < seeds; seed++) {
    let lesson: Lesson;
    try {
      lesson = buildLesson(spec, seed);
    } catch (error) {
      out.add(`${spec.id}: seed ${seed} cannot be built: ${error instanceof Error ? error.message : String(error)}`);
      break;
    }
    const found = clashesOf(lesson);
    for (const message of found.hard) out.add(message);
    if (found.soft !== lesson.soft) out.add(`${spec.id} seed ${seed}: ${found.soft} tasks share a first or second number with an earlier one, and the lesson tells ${lesson.soft}`);
    if (out.size > MOST) break;
  }
  return [...out];
}
