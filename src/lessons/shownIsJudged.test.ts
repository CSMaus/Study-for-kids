import { describe, expect, it } from "vitest";
import { answer, buildLesson, entryText, fillEntry, holds, next, solveEntry, start, viewOf } from "@/lessons/engine";
import type { Entry, Lesson, LessonSpec, Run, StepView } from "@/lessons/engine";
import { HOUSES, TOPICS } from "@/lessons/topics";

/**
 * what is shown is what is judged (28.12.2026: 30 seemed to be taken for 5 · 7, so all the exercises are checked). at every step of every training and every house the example the child
 * reads (the entry of the view) and the number the engine takes as right (`step.answer`) are the same example: the entry is a true equality with that number in its mark and with no
 * other; the right number stands among the buttons once; no other button is taken as right.
 *
 * and the cause of "5 · 7 took 30", fixed here as it is: in a house the engine changes the example IN THE SAME CALL that judges the answer, after a slip (`another`) and after the
 * right answer that mends a chipped house (`repaired`), so the run that comes back carries the words about the answer together with ANOTHER example. the engine is right to do so
 * (the run is one state); the page must not show that state at the press. it holds the answer for a beat by the example it was given to (src/lib/answerBeat.ts), which
 * src/lib/useLessonRunner.test.tsx checks
 */

const SEEDS = 20;
const SPECS: [string, LessonSpec][] = [
  ...Object.entries(TOPICS).map(([id, topic]) => [`${id}/lesson`, topic.lesson] as [string, LessonSpec]),
  ...Object.entries(HOUSES).flatMap(([id, house]) => [[`${id}/house/a`, house.a] as [string, LessonSpec], [`${id}/house/b`, house.b] as [string, LessonSpec]]),
];

const CALC: Readonly<Record<string, (a: number, b: number) => number>> = { "+": (a, b) => a + b, "−": (a, b) => a - b, "·": (a, b) => a * b, ":": (a, b) => a / b };

const stepView = (lesson: Lesson, run: Run): StepView => {
  const view = viewOf(lesson, run);
  if (view.phase === "finished") throw new Error("finished");
  return view;
};
const keyOf = (lesson: Lesson, run: Run): string => lesson.ids[lesson.steps[run.step].taskIndex];
/** every whole number that makes the entry a true equality when put in its mark, among 0..200 */
const fitting = (entry: Entry): number[] => Array.from({ length: 201 }, (_, n) => n).filter((n) => holds(fillEntry(entry, n)));

/** the steps of a lesson walked by right answers: what is wrong at any of them, and how many steps and buttons were looked at */
function walk(name: string, spec: LessonSpec, seed: number): { problems: string[]; steps: number; buttons: number; entries: number } {
  const problems: string[] = [];
  let buttons = 0;
  let entries = 0;
  const lesson = buildLesson(spec, seed);
  let run = start(lesson);
  for (let at = 0; at < lesson.steps.length; at++) {
    const step = lesson.steps[run.step];
    const view = stepView(lesson, run);
    const where = `${name} seed ${seed} step ${at + 1}`;
    if (view.entry) {
      entries++;
      const text = entryText(view.entry);
      // the mark of the entry takes the number judged, and no other number makes the entry true
      if (solveEntry(view.entry) !== step.answer) problems.push(`${where}: shown "${text}", its mark takes ${solveEntry(view.entry)}, judged ${step.answer}`);
      const fits = fitting(view.entry);
      if (fits.length !== 1 || fits[0] !== step.answer) problems.push(`${where}: shown "${text}" is true with ${fits.join(", ")}, judged ${step.answer}`);
      const { left, right, result, op } = view.entry;
      // `a op b = ?`: the plain sum, difference, product or quotient of the two numbers written
      if (result === "?" && typeof left === "number" && typeof right === "number" && CALC[op](left, right) !== step.answer) problems.push(`${where}: shown "${text}", ${left} ${op} ${right} is ${CALC[op](left, right)}, judged ${step.answer}`);
    }
    // the right number once among the buttons; it alone is taken as right
    if (view.choices.filter((choice) => choice === step.answer).length !== 1) problems.push(`${where}: the buttons ${view.choices.join(", ")} do not hold ${step.answer} exactly once`);
    for (const choice of view.choices) {
      buttons++;
      const after = answer(spec, lesson, run, String(choice));
      const taken = after.run.phase === "solved" || after.run.feedback === "right" || after.run.feedback === "repaired";
      if (taken !== (choice === step.answer)) problems.push(`${where}: the button ${choice} is ${taken ? "" : "not "}taken as right, the answer is ${step.answer}`);
      // what is told of a right answer with nothing chipped is told of this very example: it stays, solved, its entry written out true
      if (choice === step.answer) {
        const solved = stepView(after.lesson, after.run);
        if (keyOf(after.lesson, after.run) !== keyOf(lesson, run)) problems.push(`${where}: a right answer changed the example`);
        if (solved.entry && !holds(solved.entry)) problems.push(`${where}: after the right answer the entry reads "${entryText(solved.entry)}"`);
      }
    }
    const done = answer(spec, lesson, run, String(step.answer));
    run = next(done.lesson, done.run);
  }
  return { problems, steps: lesson.steps.length, buttons, entries };
}

describe("What is shown is what is judged", () => {
  for (const [name, spec] of SPECS) {
    it(`${name}: at every step on ${SEEDS} seeds the entry shown is true with the number judged and with no other, and that number alone is taken among the buttons`, () => {
      const problems: string[] = [];
      let steps = 0;
      let buttons = 0;
      let entries = 0;
      for (let seed = 0; seed < SEEDS; seed++) {
        const got = walk(name, spec, seed);
        problems.push(...got.problems);
        steps += got.steps;
        buttons += got.buttons;
        entries += got.entries;
      }
      console.log(`shownIsJudged ${name}: ${steps} steps (${entries} with an entry), ${buttons} buttons, ${problems.length} problems`);
      expect(problems).toEqual([]);
      expect(steps).toBeGreaterThan(0);
    });
  }
});

describe("The words about an answer come from the engine together with the change of the example (why the page holds the answer for a beat)", () => {
  for (const [name, spec] of SPECS.filter(([, s]) => buildLesson(s, 0).form === "house")) {
    it(`${name}: after a slip, and after the right answer that mends, the run names the answer given and carries another example, on ${SEEDS} seeds`, () => {
      let slips = 0;
      let mends = 0;
      const problems: string[] = [];
      for (let seed = 0; seed < SEEDS; seed++) {
        let lesson = buildLesson(spec, seed);
        // the first part is built, so the dragon has blocks to chip
        const first = answer(spec, lesson, start(lesson), String(lesson.steps[0].answer));
        let run = next(first.lesson, first.run);
        lesson = first.lesson;
        if (run.phase !== "asking") continue;
        for (let n = 0; n < 12 && (run.chipped ?? 0) === 0; n++) {
          const view = stepView(lesson, run);
          const shown = keyOf(lesson, run);
          const right = lesson.steps[run.step].answer;
          const after = answer(spec, lesson, run, String(view.choices.find((choice) => choice !== right)));
          // the slip was made on `shown`; the run that tells of it ("another") already asks another example
          if (after.run.feedback === "another" && keyOf(after.lesson, after.run) !== shown) slips++;
          if (after.run.phase !== "asking") problems.push(`${name} seed ${seed}: a wrong number solved the step`);
          lesson = after.lesson;
          run = after.run;
        }
        if ((run.chipped ?? 0) === 0) continue;
        const shown = keyOf(lesson, run);
        const entry = stepView(lesson, run).entry;
        const right = lesson.steps[run.step].answer;
        const after = answer(spec, lesson, run, String(right));
        if (after.run.feedback === "repaired") {
          mends++;
          // "repaired" was earned on `shown` with `right`; the run that says it asks another example of the same part, whose answer may be another number
          if (keyOf(after.lesson, after.run) === shown) problems.push(`${name} seed ${seed}: "repaired" came with no other example`);
          if (after.run.phase !== "asking") problems.push(`${name} seed ${seed}: "repaired" solved the step`);
          if (entry && !holds(fillEntry(entry, right))) problems.push(`${name} seed ${seed}: the mending answer ${right} does not fit "${entryText(entry)}"`);
        }
      }
      console.log(`shownIsJudged ${name}: the example changed in the same call as the words on ${slips} slips and ${mends} mendings; ${problems.length} problems`);
      expect(problems).toEqual([]);
      expect(slips + mends).toBeGreaterThan(0);
    });
  }
});
