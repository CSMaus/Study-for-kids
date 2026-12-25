import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { LessonRun, type LessonRunProps } from "@/components/LessonRun";
import { buildLesson, occasionKey, parseProgress } from "@/lessons/engine";
import type { LessonSpec } from "@/lessons/engine";
import { trialHouse, trialLesson } from "@/lessons/topics/trial/lesson";
import { trialLessonTexts } from "@/lessons/topics/trial/texts";
import { STORE_KEY, emptyStored, parseStored, useStore } from "@/lib/store";
import { ACCOUNT_NAME, PROGRESS_NAME, storedAccount } from "@/lib/lessons";
import ru from "@/locales/ru/common.json";

// the texts of the trial topic stand in for the approved files, which a real topic has
vi.mock("@/explain/texts", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/explain/texts")>();
  const { trialHouseTexts, trialLessonTexts } = await import("@/lessons/topics/trial/texts");
  const { default: language } = await import("@/i18n");
  return {
    ...original,
    lineText: (_lesson: string, id: string, values = {}) => {
      const code = language.language === "en" ? "en" : "ru";
      const line = { ...trialLessonTexts[code], ...trialHouseTexts[code] }[id];
      return line ? original.fill(line, values) : `[${id}]`;
    },
  };
});

beforeEach(async () => {
  await act(() => i18n.changeLanguage("ru"));
});

afterEach(async () => {
  cleanup();
  await act(() => i18n.changeLanguage("ru"));
  window.localStorage.clear();
  useStore.setState(emptyStored());
});

const SEED = 9;
const say = (id: string, values: Record<string, number> = {}, lines: Record<string, string> = trialLessonTexts.ru) => lines[id].replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(values[name]));

function show(props: Partial<LessonRunProps> = {}) {
  const spec = props.spec ?? trialLesson;
  const seed = props.seed ?? SEED;
  const occasion = props.occasion ?? occasionKey(spec.id);
  return render(<LessonRun spec={spec} occasion={occasion} seed={seed} freshSeed={() => 12345} {...props} />);
}

const press = (name: string) => screen.getByRole("button", { name });
// every answer is chosen from the numbers offered, never typed (the owner, 23.12.2026: the keyboard of a phone breaks the page)
const offered = () => [...document.querySelectorAll<HTMLButtonElement>("[data-choice]")];
const answer = (value: string) => {
  const choice = offered().find((b) => b.dataset.choice === value);
  if (!choice) throw new Error(`${value} is not offered: ${offered().map((b) => b.dataset.choice).join(", ")}`);
  fireEvent.click(choice);
};
/** a wrong number of those offered: the n-th that is not the right one */
const wrong = (right: number, n = 0) => {
  const others = offered().filter((b) => b.dataset.choice !== String(right));
  fireEvent.click(others[n % others.length]);
};
const part = (name: string) => document.querySelector(`[data-part="${name}"]`) as HTMLElement;
const verdict = () => (document.querySelector('[data-slot="verdict"]') as HTMLElement).textContent;
const panel = () => document.querySelector('[data-slot="task"]') as HTMLElement;
const lesson = (spec: LessonSpec = trialLesson, seed = SEED) => buildLesson(spec, seed);

/** solves the steps from `from` up to, not including, `to`, by clicking */
function solve(spec: LessonSpec, seed: number, from: number, to: number) {
  const steps = lesson(spec, seed).steps;
  for (let i = from; i < to; i++) {
    answer(String(steps[i].answer));
    fireEvent.click(press(ru.task.next));
  }
}

describe("The panel of a task", () => {
  it("shows where the child is, the condition and the question in elements of their own, four numbers to choose and the hint", () => {
    show();
    const first = lesson().steps[0];
    expect(panel().getAttribute("data-step")).toBe("1");
    expect(panel().getAttribute("data-count")).toBe("7");
    expect(panel().getAttribute("aria-label")).toBe(ru.task.label);
    expect(panel().querySelector("[data-part='progress']")?.textContent).toBe("Шаг 1 из 7");
    expect(part("condition").textContent).toBe(say(first.condition.id, first.condition.values));
    expect(part("question").textContent).toBe(say(first.question.id));
    expect(part("condition")).not.toBe(part("question"));
    expect(part("condition").contains(part("question"))).toBe(false);
    expect(part("question").tagName).toBe("H2");
    // no field to type in and no button to send: the answer is one of four numbers, the right one among them
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: ru.task.submit })).toBeNull();
    expect(offered().map((b) => Number(b.dataset.choice))).toContain(first.answer);
    expect(offered()).toHaveLength(4);
    expect(offered().every((b) => !b.disabled)).toBe(true);
    expect(press(ru.task.hint)).toBeTruthy();
    expect(screen.queryByRole("button", { name: ru.task.next })).toBeNull();
  });

  it("writes the example in a large line over the picture, in a place that the world's place holds", () => {
    show();
    const first = lesson().steps[0];
    const line = document.querySelector('[data-slot="stage-world"] [data-slot="stage-say"]') as HTMLElement;
    expect(line.textContent).toBe(say(first.record.id, first.record.values));
    expect(line.getAttribute("aria-live")).toBe("polite");
  });

  it("names a house's task by its part: 'Задача 1 из 3 · строим: пол'", () => {
    show({ spec: trialHouse, occasion: occasionKey(trialHouse.id) });
    expect(panel().querySelector("[data-part='progress']")?.textContent).toBe("Задача 1 из 3 · строим: пол");
  });

  it("says 'almost' to the first wrong answer and to press the hint from the second, and keeps no count on the screen", () => {
    show();
    const right = lesson().steps[0].answer;
    const before = panel().textContent!.replace(verdict()!, "");
    wrong(right, 0);
    expect(verdict()).toBe(ru.task.feedback.almost);
    wrong(right, 1);
    expect(verdict()).toBe(ru.task.feedback.advice);
    wrong(right, 2);
    wrong(right, 0);
    expect(verdict()).toBe(ru.task.feedback.advice);
    expect(panel().textContent!.replace(verdict()!, "")).toBe(before);
    expect(panel().textContent).not.toMatch(/ошиб|счёт|балл|время|секунд/i);
    expect(offered().every((b) => !b.disabled)).toBe(true);
  });

  it("opens the hint without closing the numbers to choose, with the words of the hint and the frame of dots", () => {
    show();
    expect(part("hint")).toBeNull();
    fireEvent.click(press(ru.task.hint));
    const first = lesson().steps[0];
    expect(part("hint").textContent).toContain(say(first.hint.id));
    const dots = part("hint").querySelector('[data-slot="dots"]') as HTMLElement;
    expect(dots.textContent).toBe(`${"●".repeat(Math.min(first.hintDots![0].filled, 5))}${"○".repeat(5 - Math.min(first.hintDots![0].filled, 5))}\n${"●".repeat(Math.max(first.hintDots![0].filled - 5, 0))}${"○".repeat(5 - Math.max(first.hintDots![0].filled - 5, 0))}`);
    expect(dots.getAttribute("aria-hidden")).toBe("true");
    expect(offered()).toHaveLength(4);
    expect(offered().every((b) => !b.disabled)).toBe(true);
  });

  it("shows no right answer in what is said to the child after five wrong answers and the hint, on 100 seeds", () => {
    for (let seed = 0; seed < 100; seed++) {
      cleanup();
      window.localStorage.clear();
      useStore.setState(emptyStored());
      show({ seed, occasion: occasionKey(trialLesson.id, seed) });
      const right = lesson(trialLesson, seed).steps[0].answer;
      // the right number is among the buttons (that is the choosing); it is never in the words, the hint or the line over the picture
      for (let i = 0; i < 5; i++) wrong(right, i);
      fireEvent.click(press(ru.task.hint));
      for (const name of ["hint"]) expect(part(name).textContent!.match(/\d+/g)?.map(Number) ?? [], `seed ${seed}`).not.toContain(right);
      expect(verdict()!.match(/\d+/g) ?? []).toEqual([]);
      const line = document.querySelector('[data-slot="stage-say"]') as HTMLElement;
      expect(line.textContent!.match(/\d+/g)?.map(Number), `seed ${seed}`).not.toContain(right);
      expect(line.querySelectorAll("p")).toHaveLength(1);
    }
  });

  it("closes the numbers on a right answer, marks the one chosen, shows the check line, and offers only 'next'", () => {
    show();
    const first = lesson().steps[0];
    answer(String(first.answer));
    expect(verdict()).toBe(ru.task.feedback.right);
    expect(offered().every((b) => b.disabled)).toBe(true);
    expect(offered().find((b) => b.dataset.choice === String(first.answer))!.getAttribute("data-state")).toBe("right");
    expect(screen.queryByRole("button", { name: ru.task.submit })).toBeNull();
    expect(screen.queryByRole("button", { name: ru.task.hint })).toBeNull();
    expect(part("hint")).toBeNull();
    const line = document.querySelector('[data-slot="stage-say"]') as HTMLElement;
    expect(line.textContent).toContain(say(first.summary.id, first.summary.values));
    expect(press(ru.task.next).getAttribute("data-task")).toBe("next");
    expect(panel().getAttribute("data-step")).toBe("1");
  });

  it("goes on to the next step with its own numbers, the first of which takes the focus", () => {
    show();
    answer(String(lesson().steps[0].answer));
    fireEvent.click(press(ru.task.next));
    expect(panel().getAttribute("data-step")).toBe("2");
    expect(offered().map((b) => Number(b.dataset.choice))).toContain(lesson().steps[1].answer);
    expect(offered().every((b) => !b.disabled)).toBe(true);
    expect(document.activeElement).toBe(offered()[0]);
    expect(verdict()).toBe("");
  });

  it("follows the language of the reader, in the panel and in the lines of the lesson", async () => {
    show();
    await act(() => i18n.changeLanguage("en"));
    const first = lesson().steps[0];
    expect(part("condition").textContent).toBe(say(first.condition.id, first.condition.values, trialLessonTexts.en));
    expect(panel().querySelector("[data-part='progress']")?.textContent).toBe("Step 1 of 7");
    expect(screen.getByRole("button", { name: "Hint" })).toBeTruthy();
  });
});

describe("The key of entering", () => {
  it("chooses once, and neither holding it nor repeating it skips the next step", () => {
    show();
    const first = lesson().steps[0];
    // Enter on a button of a number: the key goes down, the button is pressed by it
    fireEvent.keyDown(document.body, { key: "Enter" });
    answer(String(first.answer));
    expect(verdict()).toBe(ru.task.feedback.right);
    // the key is still down: its repeats land on the page, and "next" has not taken the focus
    expect(document.activeElement).not.toBe(press(ru.task.next));
    fireEvent.keyDown(document.body, { key: "Enter", repeat: true });
    fireEvent.keyDown(document.body, { key: "Enter", repeat: true });
    expect(panel().getAttribute("data-step")).toBe("1");
    // let go of it: now "next" has the focus, and its own repeats do nothing
    fireEvent.keyUp(document.body, { key: "Enter" });
    expect(document.activeElement).toBe(press(ru.task.next));
    expect(fireEvent.keyDown(press(ru.task.next), { key: "Enter", repeat: true })).toBe(false);
    expect(panel().getAttribute("data-step")).toBe("1");
    // one press on "next" is one step
    fireEvent.click(press(ru.task.next));
    expect(panel().getAttribute("data-step")).toBe("2");
    expect(verdict()).toBe("");
  });

  it("takes the focus to 'next' at once when the number was pressed with the mouse", () => {
    show();
    answer(String(lesson().steps[0].answer));
    expect(document.activeElement).toBe(press(ru.task.next));
  });
});

describe("The end of a lesson and of a house", () => {
  it("shows the page of the end of a lesson: what was done, the examples, the hint's mark, and the two ways on", () => {
    show({ finish: <button type="button">{ru.task.toHouse}</button> });
    const built = lesson();
    solve(trialLesson, SEED, 0, 3);
    fireEvent.click(press(ru.task.hint));
    solve(trialLesson, SEED, 3, 7);
    expect(panel().querySelector("h2")?.textContent).toBe(ru.task.done.lesson.title);
    expect(panel().textContent).toContain(ru.task.done.lesson.text);
    // the count of tasks stands only at the end of a house: after "step 11 of 11" a lesson's "7 tasks" confused the readers
    expect(panel().textContent).not.toContain("Пройдено задач");
    const items = [...panel().querySelectorAll("[data-part='examples'] li")].map((li) => li.textContent);
    expect(items).toHaveLength(5);
    // the hint is no penalty: the child's page does not mark the example where it was asked for
    items.forEach((text, i) => {
      const last = built.steps.filter((s) => s.taskIndex === i).at(-1)!;
      expect(text).toBe(say(last.summary.id, last.summary.values));
    });
    expect(panel().textContent).not.toContain("с подсказкой");
    // the record for the page of the grown-up does hold the mark
    const kept = parseProgress(useStore.getState().progress[PROGRESS_NAME]).done[trialLesson.id];
    expect(kept.examples?.map((e) => e.hinted)).toEqual(built.tasks.map((_, i) => i === built.steps[3].taskIndex));
    expect(press(ru.task.restart)).toBeTruthy();
    expect(press(ru.task.toHouse)).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("starts the lesson over with new examples from a new seed, and forgets the place that was kept", () => {
    show({ seed: undefined, occasion: occasionKey(trialLesson.id) });
    const old = lesson(trialLesson, 12345);
    solve(trialLesson, 12345, 0, 7);
    expect(parseProgress(useStore.getState().progress[PROGRESS_NAME]).done[trialLesson.id]).toMatchObject({ form: "lesson", seed: 12345 });
    cleanup();
    let fresh = 500;
    render(<LessonRun spec={trialLesson} occasion={occasionKey(trialLesson.id)} freshSeed={() => fresh++} />);
    // a finished lesson is not taken up: a new lesson begins, from the fresh seed, its examples weighed by what the device has seen
    expect(panel().getAttribute("data-step")).toBe("1");
    const weighed = (seed: number) => buildLesson(trialLesson, seed, storedAccount());
    expect(part("condition").textContent).toBe(say(weighed(500).steps[0].condition.id, weighed(500).steps[0].condition.values));
    const ids = weighed(500).steps.map((step) => step.answer);
    for (const answerOf of ids) {
      answer(String(answerOf));
      fireEvent.click(press(ru.task.next));
    }
    fireEvent.click(press(ru.task.restart));
    expect(panel().getAttribute("data-step")).toBe("1");
    const next = weighed(501);
    expect(part("condition").textContent).toBe(say(next.steps[0].condition.id, next.steps[0].condition.values));
    expect(old.seed).toBe(12345);
    const open = parseProgress(useStore.getState().progress[PROGRESS_NAME]).open[trialLesson.id];
    expect(open.seed).toBe(501);
  });

  it("starts over with the same examples when the address has the seed, which is the point of a link", () => {
    show({ seed: 33, occasion: occasionKey(trialHouse.id, 33), spec: trialHouse });
    const first = lesson(trialHouse, 33).steps[0];
    solve(trialHouse, 33, 0, 4);
    fireEvent.click(press(ru.task.restart));
    expect(part("condition").textContent).toBe(say(first.condition.id, first.condition.values));
  });

  it("ends a house with its own page: the house is ready, with no list of examples, and what the page puts beside 'start over'", () => {
    show({ spec: trialHouse, occasion: occasionKey(trialHouse.id, 4), seed: 4, finish: <a href="/">{ru.nav.village}</a> });
    solve(trialHouse, 4, 0, 4);
    expect(panel().querySelector("h2")?.textContent).toBe(ru.task.done.house.title);
    expect(panel().textContent).toContain(ru.task.done.house.text);
    expect(panel().querySelector("[data-part='examples']")).toBeNull();
    expect(screen.getByRole("link", { name: ru.nav.village })).toBeTruthy();
    expect(parseProgress(useStore.getState().progress[PROGRESS_NAME]).done[occasionKey(trialHouse.id, 4)]).toMatchObject({ form: "house", seed: 4 });
  });
});

describe("What a page puts in the top line of the panel", () => {
  it("stands in the bar on every step, can be pressed, and is not on the page of the end", () => {
    const onPress = vi.fn();
    show({ spec: trialHouse, occasion: occasionKey(trialHouse.id, 4), seed: 4, aside: <button onClick={onPress}>{ru.nav.topic}</button> });
    const built = lesson(trialHouse, 4);
    for (const step of built.steps) {
      expect(part("bar").contains(screen.getByRole("button", { name: ru.nav.topic }))).toBe(true);
      answer(String(step.answer));
      fireEvent.click(press(ru.task.next));
    }
    expect(screen.queryByRole("button", { name: ru.nav.topic })).toBeNull();
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe("The place of the child after a reload", () => {
  /** the page opened again: the store reads the browser's record anew, as a new page does */
  const reload = () => {
    cleanup();
    useStore.setState(parseStored(window.localStorage.getItem(STORE_KEY)));
  };

  it("is kept in the browser after every action, under the one key with a version", () => {
    show();
    wrong(lesson().steps[0].answer);
    const stored = JSON.parse(window.localStorage.getItem(STORE_KEY)!);
    expect(stored.version).toBe(1);
    expect(stored.progress[PROGRESS_NAME].version).toBe(1);
    expect(Object.keys(stored.progress[PROGRESS_NAME].open)).toEqual([trialLesson.id]);
  });

  it("goes on at the same step, with the same examples, whatever fresh seed the new page is offered", () => {
    show({ seed: undefined, occasion: occasionKey(trialLesson.id) });
    const kept = lesson(trialLesson, 12345);
    solve(trialLesson, 12345, 0, 3);
    reload();
    render(<LessonRun spec={trialLesson} occasion={occasionKey(trialLesson.id)} freshSeed={() => 777} />);
    expect(panel().getAttribute("data-step")).toBe("4");
    expect(part("condition").textContent).toBe(say(kept.steps[3].condition.id, kept.steps[3].condition.values));
    expect(panel().querySelector("[data-part='progress']")?.textContent).toBe("Шаг 4 из 7");
  });

  it("goes on at a step that was answered and not left: closed, with 'next' waiting", () => {
    show();
    answer(String(lesson().steps[0].answer));
    reload();
    show();
    expect(panel().getAttribute("data-step")).toBe("1");
    expect(offered().every((b) => b.disabled)).toBe(true);
    fireEvent.click(press(ru.task.next));
    expect(panel().getAttribute("data-step")).toBe("2");
  });

  it("goes on with the hint still up on a step where it was asked for", () => {
    show();
    fireEvent.click(press(ru.task.hint));
    reload();
    show();
    expect(part("hint")).not.toBeNull();
  });

  it("goes on from every step of the lesson, the first to the last", () => {
    for (let stop = 0; stop < 7; stop++) {
      cleanup();
      window.localStorage.clear();
      useStore.setState(emptyStored());
      show();
      solve(trialLesson, SEED, 0, stop);
      reload();
      show();
      expect(panel().getAttribute("data-step"), `stop ${stop}`).toBe(String(stop + 1));
    }
  });

  it("goes on at the end page of a finished lesson as a new lesson, not as a dead end", () => {
    show();
    solve(trialLesson, SEED, 0, 7);
    reload();
    show();
    expect(panel().getAttribute("data-step")).toBe("1");
  });

  it("opens a lesson at once, and is not stopped, when the browser keeps nothing", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    useStore.setState(emptyStored());
    show();
    answer(String(lesson().steps[0].answer));
    fireEvent.click(press(ru.task.next));
    expect(panel().getAttribute("data-step")).toBe("2");
    vi.restoreAllMocks();
  });
});

describe("The panel for keyboards and readers", () => {
  it("has no violation of accessibility on a step, with a hint, solved, and at the end", async () => {
    const check = async (when: string) => {
      const result = await axe.run(document.body, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
      expect(result.violations.map((v) => `${when}: ${v.id} ${v.nodes.map((n) => n.html).join(" ")}`), when).toEqual([]);
    };
    show();
    await check("step");
    fireEvent.click(press(ru.task.hint));
    await check("hint");
    answer(String(lesson().steps[0].answer));
    await check("solved");
    fireEvent.click(press(ru.task.next));
    solve(trialLesson, SEED, 1, 7);
    await check("end");
  });

  it("gives the group of numbers and the buttons names, and speaks what the child is told as it changes", () => {
    show();
    expect(screen.getByRole("group", { name: ru.task.answer })).toBeTruthy();
    expect((document.querySelector('[data-slot="verdict"]') as HTMLElement).getAttribute("aria-live")).toBe("polite");
    for (const button of screen.getAllByRole("button")) expect(button.textContent?.trim()).not.toBe("");
  });
});

describe("The entry over the picture (E13)", () => {
  const entry = () => (document.querySelector('[data-part="entry"]') as HTMLElement).textContent;
  const example = () => document.querySelector('[data-part="example"]') as HTMLElement | null;
  /** the lesson of seed 9 at its first step with an example line: the first step of the join, the second step of the lesson */
  const toJoin = () => {
    show();
    solve(trialLesson, SEED, 0, 1);
  };

  it("writes the example with the mark of the number asked for, and puts the number in the mark after the right answer", () => {
    show();
    const step = lesson().steps[0];
    const { n } = lesson().tasks[0].numbers;
    expect(entry()).toBe(`${n} + 1 = ?`);
    answer(String(step.answer));
    expect(entry()).toBe(`${n} + 1 = ${step.answer}`);
    expect(document.querySelector('[data-slot="stage-say"]')!.textContent).toContain(say(step.summary.id, step.summary.values));
  });

  it("writes the larger example small under the entry before the answer, in every language, and takes it away after the answer", async () => {
    toJoin();
    const step = lesson().steps[1];
    const { a, b } = lesson().tasks[1].numbers;
    expect(entry()).toBe(`${a} + ${b} = ?`);
    expect(example()?.textContent).toBe(`Решаем пример: ${a} + ${b}`);
    for (const code of ["en", "fr", "ko"] as const) {
      await act(() => i18n.changeLanguage(code));
      expect(example()?.textContent, code).toBe(i18n.getFixedT(code)("task.example", { example: `${a} + ${b}` }));
      expect(example()?.textContent, code).toContain(`${a} + ${b}`);
    }
    await act(() => i18n.changeLanguage("ru"));
    answer(String(step.answer));
    expect(example()).toBeNull();
    expect(entry()).toBe(`${a} + ${b} = ${step.answer}`);
  });

  it("has no example line on a step that is not a part of a larger example", () => {
    show();
    expect(example()).toBeNull();
  });
});

describe("The title, the end and the examples of a lesson", () => {
  it("gives the page its one heading of the first level, for a reader of the screen, when the page asks for it", () => {
    show({ title: ru.pages.lesson.title });
    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0].textContent).toBe(ru.pages.lesson.title);
    expect(headings[0].getAttribute("data-slot")).toBe("stage-title");
  });

  it("gives no heading of the first level when the page has its own", () => {
    show();
    expect(screen.queryAllByRole("heading", { level: 1 })).toHaveLength(0);
  });

  it("gives the page, at the end, the seed and the examples, each with its part and the mark of the hint", () => {
    const seen: unknown[] = [];
    show({ finish: (finished) => (seen.push(finished), <span data-part="finish">{finished.summary.passed}</span>) });
    expect(seen).toHaveLength(0);
    const built = lesson();
    fireEvent.click(press(ru.task.hint));
    solve(trialLesson, SEED, 0, 7);
    const last = seen[seen.length - 1] as { seed: number; summary: { examples: { key: string; hinted: boolean }[] } };
    expect(last.seed).toBe(SEED);
    expect(last.summary.examples.map((e) => e.key)).toEqual(built.ids);
    expect(last.summary.examples.map((e) => e.hinted)).toEqual(built.tasks.map((_, i) => i === 0));
    expect((document.querySelector('[data-part="finish"]') as HTMLElement).textContent).toBe("5");
  });

  it("makes the lesson of the examples of the address, and not of a seed, and goes on with it after a reload", () => {
    const ids = lesson(trialLesson, 31).ids;
    show({ seed: undefined, tasks: ids, occasion: occasionKey(trialLesson.id, "code") });
    const first = lesson(trialLesson, 31).steps[0];
    expect(part("condition").textContent).toBe(say(first.condition.id, first.condition.values));
    solve(trialLesson, 31, 0, 2);
    cleanup();
    show({ seed: undefined, tasks: ids, occasion: occasionKey(trialLesson.id, "code") });
    expect(panel().getAttribute("data-step")).toBe("3");
    // the same examples again at 'start over'
    solve(trialLesson, 31, 2, 7);
    fireEvent.click(press(ru.task.restart));
    expect(panel().getAttribute("data-step")).toBe("1");
    expect(part("condition").textContent).toBe(say(first.condition.id, first.condition.values));
  });
});

describe("The account of examples", () => {
  const account = () => storedAccount();

  it("is empty before a lesson ends, and takes in the lesson once when it ends, with the hint noted", () => {
    show({ seed: undefined, occasion: occasionKey(trialLesson.id) });
    expect(account().lessons).toBe(0);
    const built = lesson(trialLesson, 12345);
    solve(trialLesson, 12345, 0, 6);
    expect(account().lessons).toBe(0);
    solve(trialLesson, 12345, 6, 7);
    expect(account().lessons).toBe(1);
    expect(Object.keys(account().facts).sort()).toEqual(built.tasks.map((t) => t.fact!.id).sort());
    // a click that changes nothing at the end does not count the lesson again
    expect(JSON.parse(window.localStorage.getItem(STORE_KEY)!).progress[ACCOUNT_NAME].lessons).toBe(1);
    cleanup();
    render(<LessonRun spec={trialLesson} occasion={occasionKey(trialLesson.id)} freshSeed={() => 700} />);
    expect(account().lessons).toBe(1);
  });

  it("leaves a lesson that is begun as it is, when the account changes before the page is opened again", () => {
    show({ seed: undefined, occasion: occasionKey(trialLesson.id) });
    const began = lesson(trialLesson, 12345);
    answer(String(began.steps[0].answer));
    fireEvent.click(press(ru.task.next));
    const heavy = { ...account(), facts: Object.fromEntries(began.tasks.map((t) => [t.fact!.id, { seen: 60, helped: 0, last: 1, recent: [] }])) };
    useStore.getState().setProgress(ACCOUNT_NAME, heavy);
    cleanup();
    render(<LessonRun spec={trialLesson} occasion={occasionKey(trialLesson.id)} freshSeed={() => 999} />);
    expect(panel().getAttribute("data-step")).toBe("2");
    const second = began.steps[1];
    expect(part("condition").textContent).toBe(say(second.condition.id, second.condition.values));
  });

  it("is not used for a lesson with a seed in its address, which gives the same examples on every device", () => {
    useStore.getState().setProgress(ACCOUNT_NAME, { ...account(), facts: Object.fromEntries(lesson().tasks.map((t) => [t.fact!.id, { seen: 60, helped: 0, last: 1, recent: [] }])) });
    show();
    const first = lesson().steps[0];
    expect(part("condition").textContent).toBe(say(first.condition.id, first.condition.values));
  });

  it("is read as empty when what the store holds under its name is not an account", () => {
    useStore.getState().setProgress(ACCOUNT_NAME, "nonsense");
    expect(account().lessons).toBe(0);
    show({ seed: undefined, occasion: occasionKey(trialLesson.id) });
    expect(panel().getAttribute("data-step")).toBe("1");
  });
});

describe("The order of the panel on a narrow screen (T1, T2)", () => {
  it("puts the question, the numbers and the buttons before the hint, and the hint last, with the frame of dots inside it", () => {
    show();
    fireEvent.click(press(ru.task.hint));
    const order = [part("progress"), part("condition"), part("question"), offered()[0], offered()[3], document.querySelector('[data-task="hint"]') as HTMLElement, part("hint")];
    for (let i = 0; i + 1 < order.length; i++) expect(order[i].compareDocumentPosition(order[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING, `element ${i}`).toBeTruthy();
    expect(part("hint").querySelector('[data-slot="dots"]')).not.toBeNull();
    const after = (el: Element) => [...panel().querySelectorAll("*")].filter((other) => el.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING && !el.contains(other));
    expect(after(part("hint")).filter((other) => other.matches("input, button, h2"))).toEqual([]);
  });

  it("keeps the numbers, the question and the hint's button on the panel when the hint is open", () => {
    show();
    fireEvent.click(press(ru.task.hint));
    expect(offered().every((b) => panel().contains(b) && !b.disabled)).toBe(true);
    expect(panel().contains(part("question"))).toBe(true);
    expect(panel().contains(screen.getAllByRole("button").find((b) => b.getAttribute("data-task") === "hint")!)).toBe(true);
  });
});

describe("The note under the entry, the summary that repeats the entry, and a condition of several lines", () => {
  const note = () => document.querySelector('[data-part="note"]') as HTMLElement | null;
  const summary = () => document.querySelector('[data-part="summary"]') as HTMLElement | null;
  const toJoin = () => {
    show();
    solve(trialLesson, SEED, 0, 1);
  };

  /** the trial with a summary of its own words at the first step and a condition of three lines */
  const worded: LessonSpec = {
    ...trialLesson,
    kinds: {
      ...trialLesson.kinds,
      plusone: {
        ...trialLesson.kinds.plusone,
        steps: {
          ...trialLesson.kinds.plusone.steps,
          visible: [(task) => ({ ...trialLesson.kinds.plusone.steps.visible![0](task), summary: { id: "own.summary" }, condition: { id: "own.condition" } })],
        },
      },
    },
  };
  const wordedTexts = { "own.summary": "Один и ещё один блок", "own.condition": "Строим дом.\nКаменных блоков: 3.\n\nДеревянных блоков: 4." };

  it("stands under the entry, small, before the answer and after it, and is not there on a step with no note", () => {
    show();
    expect(note()).toBeNull();
    answer(String(lesson().steps[0].answer));
    expect(note()).toBeNull();
    fireEvent.click(press(ru.task.next));
    const step = lesson().steps[1];
    expect(note()!.textContent).toBe(say(step.note!.id, step.note!.values));
    expect(document.querySelector('[data-slot="stage-say"]')!.contains(note())).toBe(true);
    // after the entry, before the larger example
    const entry = document.querySelector('[data-part="entry"]') as HTMLElement;
    expect(entry.compareDocumentPosition(note()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note()!.compareDocumentPosition(document.querySelector('[data-part="example"]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    answer(String(step.answer));
    expect(note()!.textContent).toBe(say(step.note!.id, step.note!.values));
    // it does not name the answer
    expect(note()!.textContent).not.toContain(`= ${step.answer}`);
  });

  it("is told in the language of the reader", async () => {
    toJoin();
    const { a, b } = lesson().tasks[1].numbers;
    await act(() => i18n.changeLanguage("en"));
    expect(note()!.textContent).toBe(`${a} + ${b} reads: ${a} and ${b} more`);
  });

  it("does not say the summary a second time when it is the entry with the number in the mark, on 100 seeds", () => {
    for (let seed = 0; seed < 100; seed++) {
      cleanup();
      window.localStorage.clear();
      useStore.setState(emptyStored());
      show({ seed, occasion: occasionKey(trialLesson.id, seed) });
      const first = lesson(trialLesson, seed).steps[0];
      answer(String(first.answer));
      const text = document.querySelector('[data-slot="stage-say"]')!.textContent;
      // the entry says it once, and no second line carries it
      expect(summary(), `seed ${seed}`).toBeNull();
      expect(text!.split(say(first.summary.id, first.summary.values)).length - 1, `seed ${seed}`).toBe(1);
    }
  });

  it("says the summary under the entry when it says more than the entry does", () => {
    const original = trialLessonTexts.ru as Record<string, string>;
    Object.assign(original, wordedTexts);
    try {
      show({ spec: worded, occasion: occasionKey(worded.id) });
      expect(summary()).toBeNull();
      const first = buildLesson(worded, SEED).steps[0];
      answer(String(first.answer));
      expect(summary()!.textContent).toBe(wordedTexts["own.summary"]);
    } finally {
      for (const id of Object.keys(wordedTexts)) delete original[id];
    }
  });

  it("sets a condition of several lines as paragraphs, one to a line, with none empty", () => {
    const original = trialLessonTexts.ru as Record<string, string>;
    Object.assign(original, wordedTexts);
    try {
      show({ spec: worded, occasion: occasionKey(worded.id) });
      const lines = [...part("condition").querySelectorAll("p")].map((p) => p.textContent);
      expect(lines).toEqual(["Строим дом.", "Каменных блоков: 3.", "Деревянных блоков: 4."]);
      expect(part("condition").tagName).toBe("DIV");
      expect(part("condition").querySelectorAll("p")).toHaveLength(3);
    } finally {
      for (const id of Object.keys(wordedTexts)) delete original[id];
    }
  });

  it("sets a condition of one line as one paragraph", () => {
    show();
    const first = lesson().steps[0];
    expect([...part("condition").querySelectorAll("p")].map((p) => p.textContent)).toEqual([say(first.condition.id, first.condition.values)]);
  });
});
