import { describe, expect, it } from "vitest";
import { placesOf, textsOf } from "@/explain/texts";
import { APPROVED_LANGUAGES, approvedTextProblems, type Approved } from "@/test/approved";
import { CASTLE_TASKS, METHODS, PLACES, TASK_TEXTS, answerTask, expected, hintTask, linesOf, startTask, taskFor, taskProblems, type CastleTask } from ".";

/**
 * the tasks of the castle: each line of tasks.ts is a task that can be shown (a place the castle has, numbers, the answer the numbers give), and each has its words in the four
 * languages. a red line here names the task and says what is wrong with it.
 */

const files = (): Approved => Object.fromEntries(APPROVED_LANGUAGES.map((code) => [code, textsOf(TASK_TEXTS, code) ?? undefined]));
const ru = () => textsOf(TASK_TEXTS, "ru")?.lines ?? {};

/** every line the tasks ask the files of the words for: the story and the question of each task, the hint of each method, and the hint of a task that has its own in Russian */
const ids = (): string[] => [
  ...METHODS.map((method) => `hint.${method}`),
  ...CASTLE_TASKS.flatMap((task) => [`${task.key}.story`, `${task.key}.ask`, ...(ru()[`${task.key}.hint`] ? [`${task.key}.hint`] : [])]),
];

describe("The tasks of the castle", () => {
  it("are each written right: a place of the castle, a method, whole numbers, and the answer the numbers give", () => {
    expect(CASTLE_TASKS.flatMap((task) => taskProblems(task, PLACES))).toEqual([]);
  });

  it("are one to a place", () => {
    const keys = CASTLE_TASKS.map((task) => task.key);
    expect(keys.filter((key, i) => keys.indexOf(key) !== i)).toEqual([]);
  });

  it("have their words in the four languages, with the same places of numbers, and no line that no task uses", () => {
    expect(approvedTextProblems(files(), ids())).toEqual([]);
  });

  it("name in their words only the numbers a task has: a and b", () => {
    for (const code of APPROVED_LANGUAGES) {
      for (const [id, line] of Object.entries(textsOf(TASK_TEXTS, code)?.lines ?? {})) {
        expect(placesOf(line).filter((place) => place !== "a" && place !== "b"), `${code}: ${id}`).toEqual([]);
      }
    }
  });

  it("never show the answer in the story, the question or the hint, unless it is one of the two numbers", () => {
    for (const task of CASTLE_TASKS) {
      if (task.answer === task.numbers.a || task.answer === task.numbers.b) continue;
      const lines = linesOf(task, (id) => Boolean(ru()[id]));
      for (const ref of [lines.story, lines.ask, lines.hint]) {
        const numbers = (ru()[ref.id] ?? "").replace(/\{\{\s*\w+\s*\}\}/g, " ").match(/\d+/g) ?? [];
        expect(numbers.map(Number), `${task.key}: ${ref.id}`).not.toContain(task.answer);
      }
    }
  });
});

describe("The check of a task", () => {
  const task: CastleTask = { key: "moat", method: "add", numbers: { a: 8, b: 7 }, answer: 15 };

  it("holds the answer to the numbers by the method, and lets an answer of the story's own through", () => {
    expect(expected("add", { a: 8, b: 7 })).toBe(15);
    expect(expected("sub", { a: 14, b: 6 })).toBe(8);
    expect(expected("mul", { a: 4, b: 6 })).toBe(24);
    expect(expected("div", { a: 18, b: 3 })).toBe(6);
    expect(expected("div", { a: 18, b: 4 })).toBeNull();
    expect(taskProblems(task, PLACES)).toEqual([]);
    expect(taskProblems({ ...task, answer: 16 }, PLACES)).toHaveLength(1);
    expect(taskProblems({ ...task, answer: 16, own: true }, PLACES)).toEqual([]);
    expect(taskProblems({ ...task, key: "cellar" }, PLACES)).toHaveLength(1);
  });

  it("takes the hint of the task when the file has one, and the hint of the method when it has none", () => {
    expect(linesOf(task).hint.id).toBe("hint.add");
    expect(linesOf(task, (id) => id === "moat.hint").hint.id).toBe("moat.hint");
    expect(linesOf(task).story).toEqual({ id: "moat.story", values: { a: 8, b: 7 } });
  });
});

describe("The course of a task", () => {
  const task: CastleTask = { key: "moat", method: "add", numbers: { a: 8, b: 7 }, answer: 15 };

  it("asks for a number when what is typed is none, and counts it for nothing", () => {
    const run = answerTask(task, startTask(), "many");
    expect(run).toMatchObject({ phase: "asking", wrong: 0, feedback: "number" });
  });

  it("says almost at the first wrong number and points to the hint from the second", () => {
    const first = answerTask(task, startTask(), "14");
    expect(first).toMatchObject({ phase: "asking", wrong: 1, feedback: "almost" });
    expect(answerTask(task, first, "16")).toMatchObject({ phase: "asking", wrong: 2, feedback: "advice" });
  });

  it("is solved by the right number, and then takes no other answer", () => {
    const solved = answerTask(task, hintTask(startTask()), " 15 ");
    expect(solved).toMatchObject({ phase: "solved", feedback: "right", hintShown: false });
    expect(answerTask(task, solved, "1")).toBe(solved);
    expect(hintTask(solved)).toBe(solved);
  });

  it("shows the hint when it is asked for", () => {
    expect(hintTask(startTask()).hintShown).toBe(true);
  });

  it("gives a step the task of the first of its stages that has one, and none when no stage has", () => {
    expect(taskFor(["moat"])?.key).toBe("moat");
    expect(taskFor(["no-such", "walls"])?.key).toBe("walls");
    expect(taskFor(["finds:throne"])).toBeNull();
    expect(taskFor(["moat"], [])).toBeNull();
  });
});
