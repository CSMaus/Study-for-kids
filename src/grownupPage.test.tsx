import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { lineText } from "@/explain/texts";
import { GrownupExamples } from "@/components/GrownupExamples";
import { buildLesson, builtHouses, emptyAccount, parseProgress, start } from "@/lessons/engine";
import { HOUSES, houseOf } from "@/lessons/topics";
import { additionLesson } from "@/lessons/topics/addition/lesson";
import { trialLesson } from "@/lessons/topics/trial/lesson";
import { exampleTable, registryTable } from "@/lib/examples";
import { HOMEWORK_NAME, TASKS_PARAM, finishCode, homeworkTasks, isListed, lessonOf, parseHomework, tasksOfLesson } from "@/lib/homework";
import type { Source } from "@/lib/homework";
import { ACCOUNT_NAME, PROGRESS_NAME } from "@/lib/lessons";
import { seedSearch } from "@/lib/search";
import { LANGUAGES } from "@/lib/site";
import { emptyStored, useStore } from "@/lib/store";
import ru from "@/locales/ru/common.json";
import { createAppRouter } from "@/router";

const text = ru.grownup;

async function open(path = "/grownup") {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

/** the seeds the browser gives, one after the other, so that a test knows what the page was given */
let given = 0;
function stubBrowserSeeds(first: number) {
  given = first;
  vi.spyOn(window.crypto, "getRandomValues").mockImplementation(((array: Uint32Array) => {
    array[0] = given++;
    return array;
  }) as typeof window.crypto.getRandomValues);
}

beforeAll(() => {
  vi.stubGlobal("scrollTo", () => {});
});

beforeEach(async () => {
  await act(() => i18n.changeLanguage("ru"));
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await act(() => i18n.changeLanguage("ru"));
  window.localStorage.clear();
  useStore.setState(emptyStored());
});

const field = (name: string) => screen.getByRole("textbox", { name }) as HTMLInputElement;
const press = (name: string) => screen.getByRole("button", { name });
const progressOf = () => parseProgress(useStore.getState().progress[PROGRESS_NAME]);

/** the product the question at the door asks for, read from the page as a child of the grown-up could read it */
function answerOfGate() {
  const [, a, b] = /(\d+) × (\d+)/.exec(document.querySelector('[data-part="gate-question"]')!.textContent!)!;
  return String(Number(a) * Number(b));
}

async function unlock() {
  fireEvent.change(field(text.gate.answer), { target: { value: answerOfGate() } });
  await act(async () => {
    fireEvent.click(press(text.gate.open));
  });
}

/**
 * the assignment on the page, read from its link as the device of a child reads it: the code of the list of examples
 * when the house has lists, the seed of an address of the earlier kind when it has none
 */
function assignmentShown() {
  const url = new URL(field(text.homework.link).value);
  const named = /^\/topics\/([^/]+)\/house\/([ab])$/.exec(url.pathname)!;
  const code = url.searchParams.get(TASKS_PARAM);
  const source: Source = code ?? seedSearch(Object.fromEntries(url.searchParams)).seed!;
  return { topic: named[1], which: named[2] as "a" | "b", source, url };
}

describe("The question at the door of the page for grown-ups", () => {
  it("is on the page before anything else, says that it is not protection, and keeps the homework shut until it is answered", async () => {
    stubBrowserSeeds(40);
    await open();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByText(text.gate.text)).toBeTruthy();
    expect(document.querySelector('[data-part="gate-question"]')).not.toBeNull();
    for (const part of ["homework", "code", "done", "guide"]) expect(document.querySelector(`[data-part="${part}"]`), part).toBeNull();
  });

  it("says before the question what is behind it, in three lines above it, and no longer says it once the page is open", async () => {
    stubBrowserSeeds(40);
    await open();
    const lines = [text.about.homework, text.about.done, text.about.guide];
    expect(lines).toEqual(["Здесь выдаётся задание на дом ссылкой.", "Здесь видно, какие занятия пройдены и какие примеры уже встречались.", "Здесь лежит памятка, как вести урок."]);
    const gate = document.querySelector('[data-part="gate-question"]')!;
    for (const line of lines) {
      const shown = screen.getByText(line);
      expect(shown.compareDocumentPosition(gate) & Node.DOCUMENT_POSITION_FOLLOWING, line).toBeTruthy();
    }
    await unlock();
    for (const line of lines) expect(screen.queryByText(line), line).toBeNull();
  });

  it("does not open for a wrong, an empty or a not numeric answer, says so, and opens for the right one with the keyboard's Enter as well", async () => {
    stubBrowserSeeds(40);
    await open();
    const right = answerOfGate();
    for (const wrong of ["", "abc", String(Number(right) + 1)]) {
      fireEvent.change(field(text.gate.answer), { target: { value: wrong } });
      await act(async () => {
        fireEvent.click(press(text.gate.open));
      });
      expect(screen.getByText(text.gate.wrong), wrong).toBeTruthy();
      expect(document.querySelector('[data-part="homework"]'), wrong).toBeNull();
    }
    fireEvent.change(field(text.gate.answer), { target: { value: right } });
    await act(async () => {
      fireEvent.submit(field(text.gate.answer).closest("form")!);
    });
    expect(document.querySelector('[data-part="homework"]')).not.toBeNull();
    expect(document.querySelector('[data-part="gate-question"]')).toBeNull();
  });

  it("leaves the language and the less-motion switch open, and the reset of the progress behind it", async () => {
    stubBrowserSeeds(40);
    await open();
    expect(screen.getByRole("combobox", { name: text.settings.language })).toBeTruthy();
    expect(screen.getByRole("switch", { name: ru.settings.motion })).toBeTruthy();
    expect(screen.queryByRole("button", { name: text.reset.button })).toBeNull();
    await unlock();
    expect(screen.getByRole("button", { name: text.reset.button })).toBeTruthy();
  });
});

describe("The homework", () => {
  it("leads by four numbered steps: the choice, the tasks, the link, and the code that the child says", async () => {
    stubBrowserSeeds(40);
    await open();
    await unlock();
    expect(text.homework.step1).toBe("1. Выберите тему и домик");
    expect(text.homework.step2).toBe("2. Посмотрите задачи");
    expect(text.homework.step3).toBe("3. Скопируйте ссылку и отправьте её");
    expect(text.code.step4).toBe("4. После занятия впишите код, который назовёт ребёнок");
    const homework = document.querySelector('[data-part="homework"]') as HTMLElement;
    const headings = within(homework).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(headings).toEqual([text.homework.step1, text.homework.step2, text.homework.step3]);
    const code = document.querySelector('[data-part="code"]') as HTMLElement;
    expect(within(code).getByRole("heading", { level: 3 }).textContent).toBe(text.code.step4);
    // the steps stand in the order of the page
    const all = [...document.querySelectorAll("h3")].map((h) => h.textContent);
    expect(all.slice(0, 4)).toEqual([text.homework.step1, text.homework.step2, text.homework.step3, text.code.step4]);
  });

  it("shows the link as text in a field of several lines that is selected whole when it is pressed, so that a long link is not cut on a narrow screen", async () => {
    stubBrowserSeeds(40);
    await open();
    await unlock();
    const input = field(text.homework.link);
    expect(input.tagName).toBe("TEXTAREA");
    expect(input.readOnly).toBe(true);
    expect(Number(input.getAttribute("rows"))).toBeGreaterThanOrEqual(3);
    fireEvent.focus(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length]);
  });

  it("shows the six tasks of the house with their answers, which are the tasks that the link's own list makes", async () => {
    stubBrowserSeeds(40);
    await open();
    await unlock();
    const shown = assignmentShown();
    expect(shown.which).toBe("b");
    expect(Object.keys(HOUSES)).toContain(shown.topic);
    const lesson = lessonOf(houseOf(shown.topic, shown.which)!, shown.source)!;
    const list = document.querySelector('[data-part="tasks"]') as HTMLElement;
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(lesson.tasks.length);
    items.forEach((item, index) => {
      const own = lesson.steps.filter((step) => step.taskIndex === index);
      expect(item.textContent, `task ${index + 1}`).toContain(own.map((step) => step.answer).join(", "));
      expect(item.textContent).toContain(lineText(lesson.id, own[0].record.id, own[0].record.values));
    });
  });

  it("makes new tasks on the button, counts them into the account of what was handed out, and the link follows the choice of topic and house", async () => {
    stubBrowserSeeds(40);
    await open();
    await unlock();
    const before = assignmentShown();
    const tasksBefore = document.querySelector('[data-part="tasks"]')!.textContent;
    const recordOf = () => parseHomework(useStore.getState().progress[HOMEWORK_NAME]);
    const listed = isListed(houseOf(before.topic, before.which)!);
    const lessonsBefore = recordOf().account.lessons;
    await act(async () => {
      fireEvent.click(press(text.homework.new));
    });
    const after = assignmentShown();
    expect([after.topic, after.which]).toEqual([before.topic, before.which]);
    expect(after.source).not.toBe(before.source);
    expect(document.querySelector('[data-part="tasks"]')!.textContent).not.toBe(tasksBefore);
    // the account grows by one at every new assignment of a house that has lists
    expect(recordOf().account.lessons).toBe(lessonsBefore + (listed ? 1 : 0));
    expect(typeof after.source).toBe(listed ? "string" : "number");
    await act(async () => {
      fireEvent.click(press(ru.pages.house.a));
    });
    expect(assignmentShown()).toMatchObject({ which: "a", topic: after.topic });
    const other = Object.keys(HOUSES).find((topic) => topic !== after.topic && ru.grownup.homework.topics[topic as "addition"] !== undefined)!;
    await act(async () => {
      fireEvent.click(press(text.homework.topics[other as "addition"]));
    });
    expect(assignmentShown().topic).toBe(other);
  });

  it("offers one choice for the plot of addition and subtraction, which have one pair of houses", async () => {
    stubBrowserSeeds(40);
    await open();
    await unlock();
    expect(screen.getByRole("button", { name: text.homework.topics.addition })).toBeTruthy();
    expect(screen.getByRole("button", { name: text.homework.topics.multiplication })).toBeTruthy();
    // in the choice of the homework: the rows of the table of examples have such words too
    expect(within(document.querySelector('[data-part="homework"]') as HTMLElement).getAllByRole("button", { name: /сложение|вычитание/i })).toHaveLength(1);
  });

  it("writes the link out in a field that can be selected, with no answer, no code and nothing of a child in it", async () => {
    stubBrowserSeeds(40);
    await open();
    await unlock();
    const input = field(text.homework.link);
    expect(input.readOnly).toBe(true);
    const { url, topic, which, source } = assignmentShown();
    expect([...url.searchParams.keys()]).toEqual([typeof source === "string" ? TASKS_PARAM : "seed"]);
    expect(url.pathname).toBe(`/topics/${topic}/house/${which}`);
    expect(input.value.toUpperCase()).not.toContain(finishCode(topic, which, source));
    expect(screen.getByText(text.homework.privacy)).toBeTruthy();
  });

  it("copies the link on the button and says so; says that it did not, and leaves the link to select, when the clipboard refuses", async () => {
    stubBrowserSeeds(40);
    await open();
    await unlock();
    const link = field(text.homework.link).value;
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: write }, configurable: true });
    await act(async () => {
      fireEvent.click(press(text.homework.copy));
    });
    expect(write).toHaveBeenCalledWith(link);
    expect(screen.getByText(text.homework.copied)).toBeTruthy();
    write.mockRejectedValue(new Error("no"));
    await act(async () => {
      fireEvent.click(press(text.homework.copy));
    });
    expect(screen.getByText(text.homework.copyFailed)).toBeTruthy();
    expect(field(text.homework.link).value).toBe(link);
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    await act(async () => {
      fireEvent.click(press(text.homework.copy));
    });
    expect(screen.getByText(text.homework.copyFailed)).toBeTruthy();
  });

  it("keeps the assignment in the browser, so that a reload shows the same tasks, and sends nothing anywhere", async () => {
    stubBrowserSeeds(40);
    const net = vi.spyOn(globalThis, "fetch");
    await open();
    await unlock();
    const first = assignmentShown();
    cleanup();
    await open();
    await unlock();
    const again = assignmentShown();
    expect({ topic: again.topic, which: again.which, source: again.source }).toEqual({ topic: first.topic, which: first.which, source: first.source });
    expect(net).not.toHaveBeenCalled();
    expect(Object.keys(JSON.parse(window.localStorage.getItem("kids_state")!))).toEqual(["version", "settings", "progress"]);
  });
});

describe("The code of the end", () => {
  it("tells which assignment a code finishes, the one on the page and one handed out earlier, and that no assignment has a code that is not one", async () => {
    stubBrowserSeeds(40);
    await open();
    await unlock();
    const earlier = assignmentShown();
    await act(async () => {
      fireEvent.click(press(text.homework.copy));
    });
    await act(async () => {
      fireEvent.click(press(text.homework.new));
    });
    const current = assignmentShown();
    expect(current.source).not.toBe(earlier.source);
    for (const shown of [current, earlier]) {
      fireEvent.change(field(text.code.label), { target: { value: finishCode(shown.topic, shown.which, shown.source).toLowerCase() } });
      await act(async () => {
        fireEvent.click(press(text.code.check));
      });
      const records = homeworkTasks(houseOf(shown.topic, shown.which)!, shown.source).map((task) => lineText(houseOf(shown.topic, shown.which)!.id, task.record.id, task.record.values));
      const verdict = document.querySelector('[data-part="code"] [data-slot="verdict"]')!.textContent!;
      expect(verdict).toContain(ru.pages.house[shown.which]);
      expect(verdict).toContain(text.homework.topics[shown.topic as "addition"]);
      expect(verdict).toContain(records.join("; "));
    }
    fireEvent.change(field(text.code.label), { target: { value: "AAAA" } });
    await act(async () => {
      fireEvent.click(press(text.code.check));
    });
    expect(screen.getByText(text.code.wrong)).toBeTruthy();
  });

  it("says in the text for the grown-up that the code is a convention and not a lock", async () => {
    stubBrowserSeeds(40);
    await open();
    await unlock();
    expect(screen.getByText(text.code.note)).toBeTruthy();
  });
});

describe("What is done", () => {
  it("says that the information is only on this device, and that nothing is done yet, when that is so", async () => {
    stubBrowserSeeds(40);
    await open();
    await unlock();
    const done = document.querySelector('[data-part="done"]') as HTMLElement;
    expect(within(done).getByText(text.done.local)).toBeTruthy();
    expect(within(done).getByText(text.done.empty)).toBeTruthy();
  });

  it("lists the lessons and the houses that are finished with their examples, and those begun with the steps where the hint was asked for", async () => {
    stubBrowserSeeds(40);
    // a house begun at its own seed: the run holds the examples of that house
    const run = { ...start(buildLesson(houseOf("addition", "b")!, 12)), step: 2, hinted: [1] };
    await act(async () => {
      useStore.getState().setProgress(PROGRESS_NAME, { version: 1, open: { "addition/house/b?5": run }, done: { "addition/lesson": { form: "lesson", seed: 12 }, "addition/house/b?5": { form: "house", seed: 5 } } });
    });
    await open();
    await unlock();
    const done = document.querySelector('[data-part="done"]') as HTMLElement;
    const examples = homeworkTasks(additionLesson, 12).map((task) => lineText(additionLesson.id, task.record.id, task.record.values));
    expect(done.textContent).toContain(text.done.lesson.replace("{{topic}}", text.done.names.addition));
    expect(done.textContent).toContain(text.done.examples.replace("{{examples}}", examples.join("; ")));
    expect(done.textContent).toContain(text.done.houseB.replace("{{topic}}", text.done.names.addition));
    expect(done.textContent).toContain(
      text.done.openHint
        .replace("{{name}}", text.done.houseB.replace("{{topic}}", text.done.names.addition))
        .replace("{{step}}", "3")
        .replace("{{steps}}", String(buildLesson(houseOf("addition", "b")!, 12).steps.length))
        .replace("{{hinted}}", "2"),
    );
    // no count of mistakes is shown anywhere
    expect(done.textContent).not.toMatch(/ошиб/i);
  });

  it("shows the day, the examples the finished lesson was made of (not those of its seed), and a mark on the ones the hint was asked for, with no count of mistakes", async () => {
    stubBrowserSeeds(40);
    const made = buildLesson(additionLesson, 5);
    const bySeed = homeworkTasks(additionLesson, 12).map((task) => lineText(additionLesson.id, task.record.id, task.record.values));
    const records = tasksOfLesson(made).map((task) => lineText(additionLesson.id, task.record.id, task.record.values));
    expect(records).not.toEqual(bySeed);
    const hintedAt = 1;
    await act(async () => {
      useStore.getState().setProgress(PROGRESS_NAME, {
        version: 1,
        open: {},
        done: { "addition/lesson": { form: "lesson", seed: 12, day: "2026-12-17", examples: made.ids.map((key, index) => ({ key, hinted: index === hintedAt })) } },
      });
    });
    await open();
    await unlock();
    const done = document.querySelector('[data-part="done"]') as HTMLElement;
    const day = new Date(2026, 11, 17).toLocaleDateString("ru", { year: "numeric", month: "long", day: "numeric" });
    expect(within(done).getByText(text.done.day.replace("{{day}}", day))).toBeTruthy();
    const shown = records.map((record, index) => (index === hintedAt ? ru.task.done.withHint.replace("{{record}}", record) : record));
    expect(done.textContent).toContain(text.done.examples.replace("{{examples}}", shown.join("; ")));
    expect(done.textContent).not.toMatch(/ошиб/i);
    // a record with no day shows no day
    await act(async () => {
      useStore.getState().setProgress(PROGRESS_NAME, { version: 1, open: {}, done: { "addition/lesson": { form: "lesson", seed: 12 } } });
    });
    expect(document.querySelector('[data-part="day"]')).toBeNull();
  });

  it("goes on showing a house begun from a list of examples at the step it stopped at", async () => {
    stubBrowserSeeds(40);
    const house = houseOf("addition", "b")!;
    if (!isListed(house)) return;
    const lesson = buildLesson(house, 0, buildLesson(house, 31).ids);
    const run = { ...start(lesson), step: 1, hinted: [0] };
    await act(async () => {
      useStore.getState().setProgress(PROGRESS_NAME, { version: 1, open: { "addition/house/b?code": run }, done: {} });
    });
    await open();
    await unlock();
    const done = document.querySelector('[data-part="done"]') as HTMLElement;
    expect(done.textContent).toContain(text.done.openHint.replace("{{name}}", text.done.houseB.replace("{{topic}}", text.done.names.addition)).replace("{{step}}", "2").replace("{{steps}}", String(lesson.steps.length)).replace("{{hinted}}", "1"));
  });

  it("ignores a record it cannot read, and a lesson the app does not have", async () => {
    stubBrowserSeeds(40);
    await act(async () => {
      useStore.getState().setProgress(PROGRESS_NAME, { version: 1, open: { "nowhere/lesson": { seed: 1, step: 0, phase: "asking" } }, done: { "garbage": { form: "lesson", seed: 1 }, "nowhere/lesson": { form: "lesson", seed: 1 } } });
    });
    await open();
    await unlock();
    const done = document.querySelector('[data-part="done"]') as HTMLElement;
    expect(done.textContent).toContain(text.done.lesson.replace("{{topic}}", "nowhere"));
  });
});

describe("The table of examples by group", () => {
  const tally = (seen: number) => ({ seen, helped: 0, last: 1, recent: [false] });
  const rowOf = (name: string) => document.querySelector(`[data-part="examples-group"][data-group="${name}"]`) as HTMLElement;

  /** the groups of the trial lesson stand in for the groups of the topics, which the page reads in the same way */
  async function table(facts: Record<string, ReturnType<typeof tally>>, splits: Record<string, ReturnType<typeof tally>> = {}) {
    await act(async () => {
      useStore.getState().setProgress(ACCOUNT_NAME, { ...emptyAccount(), lessons: 2, facts, splits });
    });
    await act(async () => {
      render(<GrownupExamples specs={[trialLesson]} />);
    });
  }

  it("lists each group closed, with how many of its examples have come, and opens one on a press with the examples met and the times, and those not met", async () => {
    const built = exampleTable([trialLesson]);
    expect(built.groups.map((group) => [group.name, group.examples.length])).toEqual([
      ["trial-more", 6],
      ["trial-join", 9],
    ]);
    await table({ "trial-more:3": tally(2), "trial-more:5": tally(1) });
    const row = rowOf("trial-more");
    const button = within(row).getByRole("button");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.textContent).toBe(text.examples.row.replace("{{title}}", "trial-more").replace("{{seen}}", "2").replace("{{total}}", "6"));
    expect(row.querySelector('[data-part="met"]')).toBeNull();
    await act(async () => {
      fireEvent.click(button);
    });
    expect(button.getAttribute("aria-expanded")).toBe("true");
    const met = [...row.querySelectorAll('[data-part="met"] [role="listitem"]')].map((item) => item.textContent);
    const never = [...row.querySelectorAll('[data-part="never"] [role="listitem"]')].map((item) => item.textContent);
    expect(met).toEqual([text.examples.times.replace("{{label}}", "3 + 1").replace("{{n}}", "2"), text.examples.times.replace("{{label}}", "5 + 1").replace("{{n}}", "1")]);
    expect(never).toEqual(["4 + 1", "6 + 1", "7 + 1", "8 + 1"]);
    // the examples stand in the kit's cells that are only read, close together, each a cell of its own
    expect(row.querySelector('[data-part="never"]')?.getAttribute("data-slot")).toBe("cells");
    expect(row.querySelector('[data-part="met"]')?.getAttribute("data-slot")).toBe("cells");
    // one group open at a time, and a second press shuts it
    await act(async () => {
      fireEvent.click(within(rowOf("trial-join")).getByRole("button"));
    });
    expect(rowOf("trial-more").querySelector('[data-part="met"]')).toBeNull();
    expect(rowOf("trial-join").querySelector('[data-part="never"]')).not.toBeNull();
    await act(async () => {
      fireEvent.click(within(rowOf("trial-join")).getByRole("button"));
    });
    expect(rowOf("trial-join").querySelector('[data-part="never"]')).toBeNull();
  });

  it("says that none has come, and that none is left, and shows the splits apart, with no mark and no percent", async () => {
    const built = exampleTable([trialLesson]);
    const allMore = Object.fromEntries(built.groups[0].examples.map((example) => [example.id, tally(1)]));
    const split = built.splits[0];
    await table(allMore, { [split.id]: tally(3) });
    await act(async () => {
      fireEvent.click(within(rowOf("trial-more")).getByRole("button"));
    });
    expect(within(rowOf("trial-more")).getByText(text.examples.allMet)).toBeTruthy();
    await act(async () => {
      fireEvent.click(within(rowOf("trial-join")).getByRole("button"));
    });
    expect(within(rowOf("trial-join")).getByText(text.examples.noneMet)).toBeTruthy();
    const splits = rowOf("splits");
    expect(within(splits).getByRole("button").textContent).toBe(text.examples.row.replace("{{title}}", text.examples.splits).replace("{{seen}}", "1").replace("{{total}}", String(built.splits.length)));
    await act(async () => {
      fireEvent.click(within(splits).getByRole("button"));
    });
    expect(splits.querySelector('[data-part="met"]')!.textContent).toBe(text.examples.times.replace("{{label}}", split.label).replace("{{n}}", "3"));
    expect(document.body.textContent).not.toMatch(/%|оценк|ошиб/i);
  });

  it("is a list of splits that each number has once: the whole, and its two parts, the smaller first", () => {
    const { splits } = exampleTable([trialLesson]);
    expect(splits.length).toBeGreaterThan(0);
    expect(new Set(splits.map((split) => split.id)).size).toBe(splits.length);
    for (const split of splits) {
      const [, whole, a, b] = /^(\d+) = (\d+) \+ (\d+)$/.exec(split.label)!;
      expect(Number(a) + Number(b)).toBe(Number(whole));
      expect(Number(a)).toBeLessThanOrEqual(Number(b));
      expect(split.id).toBe(`${whole}=${a}+${b}`);
    }
  });

  it("is in the part 'what is done' of the page, for the groups the lessons of the topics have, with the numbers of the agreement", async () => {
    stubBrowserSeeds(40);
    await open();
    await unlock();
    const done = document.querySelector('[data-part="done"]') as HTMLElement;
    const panel = done.querySelector('[data-part="examples"]') as HTMLElement;
    expect(panel).not.toBeNull();
    expect(within(panel).getByText(text.examples.title)).toBeTruthy();
    const { groups } = registryTable();
    // the examples of each group of the agreement: 9 pairs to ten, 20 sums across ten, 36 differences across ten, 17 products; and 24 quotients of the camp's division;
    // and the groups within 100 of the trainings of addition and subtraction, and the whole table of multiplication and division (23.12.2026): the products and the quotients of
    // before and of now in one group each (the 15 products of now are all among the 17 of before; the 24 quotients of before and the 28 of now are 32 together), 11 products of
    // 3 and 4 rows, 10 hard ones, 28 quotients by 6 to 9, 23 divisions with a remainder, 20 comparisons
    const expected = {
      pairs: 9,
      add: 20,
      sub: 36,
      mult: 17,
      div: 32,
      addRound: 20,
      addTens: 20,
      addOne: 36,
      addCarry: 20,
      subRound: 20,
      subTens: 20,
      subOne: 36,
      subBorrow: 36,
      multMid: 11,
      multHard: 10,
      divHard: 28,
      divRest: 23,
      compare: 20,
    };
    for (const group of groups) {
      if (group.kind) expect(group.examples.length, group.name).toBe(expected[group.kind]);
    }
    if (!groups.length) expect(within(panel).getByText(text.examples.none)).toBeTruthy();
    else expect(panel.querySelectorAll('[data-part="examples-group"]').length).toBeGreaterThanOrEqual(groups.length);
  });
});

describe("The words of the page to the grown-up (F3, item 8)", () => {
  const SECOND_PERSON = /(?:^|[^а-яё])(?:ты|тебе|тебя|твой|твоя|твоё|твои|вы|вам|вас|ваш|мы|нам|нас|наш)(?:[^а-яё]|$)/i;
  // the imperative of "ты", as whole words: the polite form ("выберите") is another word
  const YOU_FORMS = /(?:^|[^а-яё])(?:выбери|посмотри|скопируй|отправь|впиши|реши|нажми|открой|введи|напиши)(?:[^а-яё]|$)|нужно решить/i;

  /** every line of the section `grownup`, with the path of its key */
  const lines = (node: unknown, path = "grownup"): [string, string][] =>
    typeof node === "string" ? [[path, node]] : Object.entries(node as Record<string, unknown>).flatMap(([key, value]) => lines(value, `${path}.${key}`));

  it("speak to the grown-up with the polite imperative and no 'you': no line of the section has a child's 'ты' form, a word 'вы' or 'мы', or the word for the lesson where the house is meant", () => {
    const all = lines(ru.grownup);
    expect(all.length).toBeGreaterThan(40);
    for (const [path, line] of all) {
      expect(SECOND_PERSON.test(line), `${path}: ${line}`).toBe(false);
      expect(YOU_FORMS.test(line), `${path}: ${line}`).toBe(false);
    }
    expect(text.homework.house).toBe("Домик");
    expect(text.gate.text).toContain("решите пример");
  });

  it("name in the text of the reset everything it erases: the finished lessons and houses, the record of the examples and the homework handed out", () => {
    expect(text.reset.text).toBe("Сброс сотрёт пройденные уроки и домики, учёт примеров и выданные задания. Деревня опустеет. Настройки останутся.");
  });

});

describe("The reset of the progress", () => {
  const finishLesson = async () => {
    await act(async () => {
      useStore.getState().setProgress(PROGRESS_NAME, { version: 1, open: {}, done: { "addition/house/b?5": { form: "house", seed: 5 }, "addition/lesson": { form: "lesson", seed: 12 } } });
    });
  };

  it("asks whether it is meant and does nothing before it is, and nothing when it is called off", async () => {
    stubBrowserSeeds(40);
    await finishLesson();
    await open();
    await unlock();
    expect(builtHouses(progressOf())).toEqual(["addition/house/b?5"]);
    await act(async () => {
      fireEvent.click(press(text.reset.button));
    });
    expect(screen.getByText(text.reset.confirm)).toBeTruthy();
    expect(builtHouses(progressOf())).toEqual(["addition/house/b?5"]);
    await act(async () => {
      fireEvent.click(press(text.reset.cancel));
    });
    expect(screen.queryByText(text.reset.confirm)).toBeNull();
    expect(builtHouses(progressOf())).toEqual(["addition/house/b?5"]);
  });

  it("empties the village once it is confirmed, keeps the settings, and the page says that nothing is done", async () => {
    stubBrowserSeeds(40);
    await finishLesson();
    useStore.getState().setReducedMotion(true);
    await open();
    await unlock();
    await act(async () => {
      fireEvent.click(press(text.reset.button));
    });
    await act(async () => {
      fireEvent.click(press(text.reset.yes));
    });
    expect(builtHouses(progressOf())).toEqual([]);
    expect(Object.keys(progressOf().done)).toEqual([]);
    expect(useStore.getState().settings.reducedMotion).toBe(true);
    expect(JSON.parse(window.localStorage.getItem("kids_state")!).progress.lessons).toBeUndefined();
    expect(screen.getByText(text.reset.done)).toBeTruthy();
    expect(within(document.querySelector('[data-part="done"]') as HTMLElement).getByText(text.done.empty)).toBeTruthy();
  });
});

describe("The page in every language", () => {
  it("shows no key of a missing text, closed and open, with the form and the buttons named", async () => {
    stubBrowserSeeds(40);
    await open();
    for (const { code } of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      const shut = document.body.textContent ?? "";
      expect(/\bgrownup\.[a-z]+/i.test(shut), `${code} closed`).toBe(false);
      expect(screen.getByRole("textbox", { name: i18n.t("grownup.gate.answer") }), code).toBeTruthy();
      expect(screen.getByRole("button", { name: i18n.t("grownup.gate.open") }), code).toBeTruthy();
    }
    await act(() => i18n.changeLanguage("ru"));
    await unlock();
    for (const { code } of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      const shown = document.body.textContent ?? "";
      expect(/\b(grownup|pages)\.[a-z]+/i.test(shown), `${code} open`).toBe(false);
      // no id of a line of a lesson that has no text
      expect(/\[[a-z0-9.]+\]/i.test(shown), `${code} open: ${shown.match(/\[[a-z0-9.]+\]/i)?.[0]}`).toBe(false);
      expect(screen.getByRole("textbox", { name: i18n.t("grownup.homework.link") }), code).toBeTruthy();
      expect(screen.getByRole("textbox", { name: i18n.t("grownup.code.label") }), code).toBeTruthy();
      expect(screen.getByRole("button", { name: i18n.t("grownup.homework.copy") }), code).toBeTruthy();
      expect(screen.getByRole("button", { name: i18n.t("grownup.reset.button") }), code).toBeTruthy();
    }
  });

  it("leads back to the village at the start of the page, before the title, and at its end, closed and open", async () => {
    stubBrowserSeeds(40);
    await open();
    for (const state of ["closed", "open"]) {
      const start = document.querySelector('[data-part="back-start"]') as HTMLAnchorElement;
      const end = document.querySelector('[data-part="back-end"]') as HTMLAnchorElement;
      for (const link of [start, end]) {
        expect(link.textContent, state).toBe(ru.nav.village);
        expect(link.getAttribute("href"), state).toBe("/");
      }
      const title = screen.getByRole("heading", { level: 1 });
      expect(start.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING, state).toBeTruthy();
      expect(end.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_PRECEDING, state).toBeTruthy();
      if (state === "closed") await unlock();
    }
  });

  it("has the note on leading a lesson", async () => {
    stubBrowserSeeds(40);
    await open();
    await unlock();
    const guide = document.querySelector('[data-part="guide"]') as HTMLElement;
    for (const line of [text.guide.order, text.guide.time, text.guide.pace, text.guide.hint]) expect(within(guide).getByText(line)).toBeTruthy();
  });
});
