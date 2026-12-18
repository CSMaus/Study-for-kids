import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { buildLesson, builtHouses, encodeTasks, entryText, fillEntry, parseProgress } from "@/lessons/engine";
import { HOUSES, houseOf, houseTopicOf } from "@/lessons/topics";
import { houseFinale } from "@/lessons/topics/house-addsub";
import { finishCode } from "@/lib/homework";
import { PROGRESS_NAME } from "@/lib/lessons";
import { worldPicture } from "@/lib/picture";
import { emptyStored, useStore } from "@/lib/store";
import ru from "@/locales/ru/common.json";
import { createAppRouter } from "@/router";
import { describe as sceneOf } from "@/world/vocabulary";
import type { Picture as WorldPicture } from "@/world/vocabulary";
import enA from "@/explain/addition/house-a.en.json";
import frA from "@/explain/addition/house-a.fr.json";
import koA from "@/explain/addition/house-a.ko.json";
import ruA from "@/explain/addition/house-a.ru.json";
import enB from "@/explain/addition/house-b.en.json";
import frB from "@/explain/addition/house-b.fr.json";
import koB from "@/explain/addition/house-b.ko.json";
import ruB from "@/explain/addition/house-b.ru.json";

// the world is drawn by WebGL, which a test has not got: its place holds a stand-in that writes what it was told
vi.mock("@/world/World", async () => {
  const { createElement } = await import("react");
  return {
    World: (props: { picture: unknown; camera: string; reducedMotion: boolean; resetCamera?: number; label?: string }) =>
      createElement("canvas", {
        "data-picture": JSON.stringify(props.picture),
        "data-camera": props.camera,
        "data-reduced": String(props.reducedMotion),
        "data-reset": String(props.resetCamera),
        "aria-label": props.label,
        role: "img",
      }),
  };
});

const lines: Record<"a" | "b", Record<string, Record<string, string>>> = {
  a: { ru: ruA.lines, en: enA.lines, ko: koA.lines, fr: frA.lines },
  b: { ru: ruB.lines, en: enB.lines, ko: koB.lines, fr: frB.lines },
};
const say = (which: "a" | "b", lang: string, id: string, values: Record<string, number> = {}) => lines[which][lang][id].replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(values[name]));

async function open(path: string) {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

beforeAll(() => {
  vi.stubGlobal("scrollTo", () => {});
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

const world = () => document.querySelector('[data-slot="stage-world"] > canvas') as HTMLElement | null;
const shownPicture = () => JSON.parse(world()!.getAttribute("data-picture")!) as WorldPicture;
const panel = () => document.querySelector('[data-slot="task"]') as HTMLElement;
const part = (name: string) => document.querySelector(`[data-part="${name}"]`) as HTMLElement | null;
const field = () => screen.getByRole("textbox", { name: ru.task.answer }) as HTMLInputElement;
const press = (name: string) => screen.getByRole("button", { name });
const answer = (value: number) => {
  fireEvent.change(field(), { target: { value: String(value) } });
  fireEvent.click(press(ru.task.submit));
};
const ready = () => waitFor(() => expect(world()).not.toBeNull());
const numbersOf = (picture: WorldPicture) => sceneOf(picture).items.flatMap((item) => ("num" in item && item.num !== undefined ? [item.num] : [])).sort((x, y) => x - y);

const SEED = 12;
const builtA = buildLesson(HOUSES.addition.a, SEED);
const builtB = buildLesson(HOUSES.addition.b, SEED);
const solveAll = (built: ReturnType<typeof buildLesson>) => {
  for (const step of built.steps) {
    answer(step.answer);
    fireEvent.click(press(ru.task.next));
  }
};

describe("The registry of houses", () => {
  it("has the houses of addition and subtraction, one pair for both, and none for a topic without houses", () => {
    expect(houseOf("addition", "a")).toBe(HOUSES.addition.a);
    expect(houseOf("subtraction", "a")).toBe(houseOf("addition", "a"));
    expect(houseOf("subtraction", "b")).toBe(houseOf("addition", "b"));
    expect(houseOf("addition", "a")).not.toBe(houseOf("addition", "b"));
    expect(houseTopicOf("subtraction")).toBe("addition");
    expect(houseTopicOf("addition")).toBe("addition");
    for (const unknown of ["nowhere", "constructor", "__proto__", "toString"]) {
      expect(houseOf(unknown, "a"), unknown).toBeNull();
      expect(houseTopicOf(unknown), unknown).toBeNull();
    }
    for (const not of ["c", "", "A", "constructor"]) expect(houseOf("addition", not), not).toBeNull();
  });
});

describe("The page of a house of addition and subtraction", () => {
  it("shows the world on the house camera and the panel of the task, with one heading of level one, named for the house it is", async () => {
    for (const which of ["a", "b"] as const) {
      await open(`/topics/addition/house/${which}?seed=${SEED}`);
      await ready();
      expect(screen.getAllByRole("heading", { level: 1 }), which).toHaveLength(1);
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(ru.pages.house[which]);
      expect(document.querySelector('[data-slot="stage"] [data-slot="stage-world"]')).not.toBeNull();
      expect(screen.getByRole("region", { name: ru.task.label })).toBeTruthy();
      expect(world()!.getAttribute("data-camera")).toBe("house");
      expect(panel().getAttribute("data-count")).toBe(String(builtA.steps.length));
      expect(document.querySelector('[data-slot="notice"][role="alert"]')).toBeNull();
      cleanup();
    }
  });

  it("starts from the seed of the address: the same eight tasks, in the same order, on any device", async () => {
    const seen: string[][] = [];
    for (let device = 0; device < 2; device++) {
      window.localStorage.clear();
      useStore.setState(emptyStored());
      await open(`/topics/addition/house/b?seed=${SEED}`);
      await ready();
      const conditions: string[] = [];
      for (const step of builtB.steps) {
        conditions.push(part("condition")!.textContent!);
        expect(part("condition")!.textContent).toBe(say("b", "ru", step.condition.id, step.condition.values));
        expect(shownPicture()).toEqual(worldPicture(step.before));
        answer(step.answer);
        fireEvent.click(press(ru.task.next));
      }
      seen.push(conditions);
      cleanup();
    }
    expect(seen[0]).toEqual(seen[1]);
    expect(seen[0]).toHaveLength(builtB.steps.length);
  });

  it("shows, in the progress line, the task and the part that is being built", async () => {
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    expect(part("progress")!.textContent).toBe(ru.task.progress.house.replace("{{task}}", "1").replace("{{tasks}}", String(builtA.steps.length)).replace("{{part}}", ruA.lines["part.1"]));
  });

  it("keeps the picture while the answer is wrong, and on a right answer stands the blocks h + 1 to N one after another, under the record N - h", async () => {
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    for (const step of builtA.steps) {
      const { n, h } = builtA.tasks[step.taskIndex].numbers;
      expect(numbersOf(shownPicture())).toEqual([]);
      answer(step.answer + 1);
      expect(shownPicture()).toEqual(worldPicture(step.before));
      // an empty or not numeric input is no attempt and changes nothing
      fireEvent.change(field(), { target: { value: "abc" } });
      fireEvent.click(press(ru.task.submit));
      expect(shownPicture()).toEqual(worldPicture(step.before));
      answer(step.answer);
      expect(shownPicture()).toEqual(worldPicture(step.after));
      expect(numbersOf(shownPicture())).toEqual(Array.from({ length: n - h }, (_, i) => h + 1 + i));
      const over = document.querySelector('[data-slot="stage-say"]')!.textContent!;
      // the mark of the entry is replaced by the number: N - h = d, h + d = N
      expect(over).toContain(entryText(fillEntry(step.entry!, step.answer)));
      expect(over).not.toContain("?");
      expect(over).toContain(say("a", "ru", step.summary.id, step.summary.values));
      fireEvent.click(press(ru.task.next));
    }
  });

  it("opens the hint as words and a frame of dots with h dotted, and does not show the answer, after five wrong answers", async () => {
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    for (const step of builtA.steps) {
      const { h } = builtA.tasks[step.taskIndex].numbers;
      for (let i = 0; i < 5; i++) answer(step.answer + 1 + i);
      expect(part("hint")).toBeNull();
      fireEvent.click(press(ru.task.hint));
      const hint = part("hint")!;
      expect(hint.textContent).toContain(say("a", "ru", step.hint.id, step.hint.values));
      expect(hint.querySelector('[data-slot="dots"]')!.textContent!.split("●").length - 1).toBe(h);
      // nothing the child can read says the answer: the numbers there are those the task gives, and ten
      const given = Object.values(step.hint.values ?? {});
      expect(Object.keys(step.hint.values ?? {}), `step ${step.index + 1}`).not.toContain(step.asks);
      const read = [part("condition")!.textContent, part("question")!.textContent, hint.textContent].join(" ");
      for (const found of read.match(/\d+/g)!.map(Number)) expect([10, ...given], `step ${step.index + 1}`).toContain(found);
      answer(step.answer);
      fireEvent.click(press(ru.task.next));
    }
  });

  it("reads every step in the language of the reader, with no missing line, in both houses", async () => {
    for (const which of ["a", "b"] as const) {
      const built = which === "a" ? builtA : builtB;
      for (const lang of ["ru", "en", "ko", "fr"]) {
        cleanup();
        window.localStorage.clear();
        useStore.setState(emptyStored());
        await act(() => i18n.changeLanguage("ru"));
        await open(`/topics/addition/house/${which}?seed=${SEED}`);
        await ready();
        for (const step of built.steps) {
          await act(() => i18n.changeLanguage(lang));
          expect(part("condition")!.textContent, `${which} ${lang} step ${step.index + 1}`).toBe(say(which, lang, step.condition.id, step.condition.values));
          expect(part("question")!.textContent).toBe(say(which, lang, step.question.id));
          expect(part("progress")!.textContent, `${which} ${lang}`).not.toMatch(/\[[\w.]+\]/);
          expect(document.querySelector('[data-slot="stage-say"]')!.textContent).toBe(say(which, lang, step.record.id, step.record.values));
          await act(() => i18n.changeLanguage("ru"));
          answer(step.answer);
          fireEvent.click(press(ru.task.next));
        }
      }
    }
  });

  it("goes on after a reload at the same task with the same picture, and brings the camera home with each new task", async () => {
    await open(`/topics/addition/house/b?seed=${SEED}`);
    await ready();
    const before = world()!.getAttribute("data-reset");
    answer(builtB.steps[0].answer);
    fireEvent.click(press(ru.task.next));
    expect(world()!.getAttribute("data-reset")).not.toBe(before);
    cleanup();
    await open(`/topics/addition/house/b?seed=${SEED}`);
    await ready();
    expect(panel().getAttribute("data-step")).toBe("2");
    expect(shownPicture()).toEqual(worldPicture(builtB.steps[1].before));
  });

  it("holds still for a reader who asked for less motion, and moves for one who did not", async () => {
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    expect(world()!.getAttribute("data-reduced")).toBe("false");
    await act(async () => {
      useStore.getState().setReducedMotion(true);
    });
    expect(world()!.getAttribute("data-reduced")).toBe("true");
  });
});

describe("The end of a house of addition and subtraction", () => {
  it("shows the finished house at night with the cat after the sixth task, and the way to the village and to the topic", async () => {
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    solveAll(builtA);
    expect(panel().querySelector("h2")!.textContent).toBe(ru.task.done.house.title);
    expect(shownPicture()).toEqual(houseFinale("a", SEED));
    const scene = sceneOf(shownPicture());
    expect(scene.night).toBe(true);
    expect(scene.items.filter((item) => item.kind === "reward")).toHaveLength(1);
    expect(scene.items.filter((item) => item.kind === "lamp")).toHaveLength(2);
    expect(screen.getByRole("link", { name: ru.nav.village }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: ru.nav.topic }).getAttribute("href")).toBe("/topics/addition");
    expect(press(ru.task.restart)).toBeTruthy();
    // a house made at the lesson has no code
    expect(part("code")).toBeNull();
  });

  it("shows the code of the house set for home, four signs from the topic, the house and the seed, and the same one after the same seed", async () => {
    await open(`/topics/addition/house/b?seed=${SEED}`);
    await ready();
    solveAll(builtB);
    const code = part("code-value")!.textContent!;
    expect(code).toBe(finishCode("addition", "b", SEED));
    expect(code).toHaveLength(4);
    expect(part("code")!.textContent).toContain(ru.house.codeLabel);
    expect(part("code")!.textContent).toContain(ru.house.codeHint);
    expect(shownPicture()).toEqual(houseFinale("b", SEED));
  });

  it("keeps the house as built, under the topic that owns it, with the seed, so that the village can show it", async () => {
    await open(`/topics/addition/house/b?seed=${SEED}`);
    await ready();
    expect(builtHouses(parseProgress(useStore.getState().progress[PROGRESS_NAME]))).toEqual([]);
    solveAll(builtB);
    const done = parseProgress(useStore.getState().progress[PROGRESS_NAME]);
    expect(builtHouses(done)).toEqual([`addition/house/b?${SEED}`]);
    // the finished house also keeps the day and its examples with the marks of the hint, for the page of the grown-up
    expect(done.done[`addition/house/b?${SEED}`]).toEqual({ form: "house", seed: SEED, day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), examples: builtB.ids.map((key) => ({ key, hinted: false })) });
  });

  it("is the same house under the address of subtraction: the same tasks, and the record kept under addition", async () => {
    await open(`/topics/subtraction/house/a?seed=${SEED}`);
    await ready();
    expect(part("condition")!.textContent).toBe(say("a", "ru", builtA.steps[0].condition.id, builtA.steps[0].condition.values));
    solveAll(builtA);
    expect(builtHouses(parseProgress(useStore.getState().progress[PROGRESS_NAME]))).toEqual([`addition/house/a?${SEED}`]);
    expect(screen.getByRole("link", { name: ru.nav.topic }).getAttribute("href")).toBe("/topics/subtraction");
    expect(shownPicture()).toEqual(houseFinale("a", SEED));
  });

  it("starts the house afresh with a new seed on 'Сначала', and shows the first picture of it", async () => {
    await open(`/topics/addition/house/b?seed=${SEED}`);
    await ready();
    solveAll(builtB);
    fireEvent.click(press(ru.task.restart));
    expect(panel().getAttribute("data-step")).toBe("1");
    expect(shownPicture()).toEqual(worldPicture(builtB.steps[0].before));
  });
});

describe("The way to the house that was built", () => {
  const OTHER = 13;
  const stored = () => JSON.stringify(useStore.getState().progress[PROGRESS_NAME]);
  const skip = () => screen.queryByRole("button", { name: ru.house.built.skip });
  const build = async (which: "a" | "b") => {
    await open(`/topics/addition/house/${which}?seed=${SEED}`);
    await ready();
    solveAll(which === "a" ? builtA : builtB);
    cleanup();
  };

  it("is not there while no house of this letter was built, and not for the other letter", async () => {
    await open(`/topics/addition/house/a?seed=${OTHER}`);
    await ready();
    expect(skip()).toBeNull();
    cleanup();
    await build("a");
    await open(`/topics/addition/house/b?seed=${OTHER}`);
    await ready();
    expect(skip()).toBeNull();
  });

  it("is there on every step beside the way to the topic, reached by the keyboard, and not on the page of the end", async () => {
    await build("a");
    await open(`/topics/addition/house/a?seed=${OTHER}`);
    await ready();
    const other = buildLesson(HOUSES.addition.a, OTHER);
    for (const step of other.steps) {
      const button = skip()!;
      expect(button, `step ${step.index + 1}`).toBeTruthy();
      expect(button.tagName).toBe("BUTTON");
      expect(button.hasAttribute("disabled")).toBe(false);
      expect(button.getAttribute("tabindex")).not.toBe("-1");
      expect(part("bar")!.contains(button)).toBe(true);
      answer(step.answer);
      fireEvent.click(press(ru.task.next));
    }
    expect(skip()).toBeNull();
  });

  it("shows the built house by day with the night on a button, changes nothing in the record, and goes back to the same step", async () => {
    await build("a");
    await open(`/topics/addition/house/a?seed=${OTHER}`);
    await ready();
    const other = buildLesson(HOUSES.addition.a, OTHER);
    answer(other.steps[0].answer);
    fireEvent.click(press(ru.task.next));
    expect(panel().getAttribute("data-step")).toBe("2");
    const before = stored();
    const button = skip()!;
    button.focus();
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(ru.house.built.title);
    expect(screen.getByText(ru.house.built.text)).toBeTruthy();
    expect(shownPicture()).toEqual(houseFinale("a", SEED));
    expect(part("code")).toBeNull();
    expect(screen.getByRole("link", { name: ru.nav.village }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: ru.nav.topic }).getAttribute("href")).toBe("/topics/addition");
    expect(press(ru.house.built.night)).toBeTruthy();
    fireEvent.click(press(ru.house.built.night));
    expect(press(ru.house.built.day)).toBeTruthy();
    // no answer of the tasks is on the page
    expect(document.body.textContent).not.toContain(String(other.steps[1].answer) + " =");
    expect(stored()).toBe(before);
    fireEvent.click(press(ru.house.built.back));
    expect(panel().getAttribute("data-step")).toBe("2");
    expect(shownPicture()).toEqual(worldPicture(other.steps[1].before));
    expect(stored()).toBe(before);
    // a reload goes on from the same step too
    cleanup();
    await open(`/topics/addition/house/a?seed=${OTHER}`);
    await ready();
    expect(panel().getAttribute("data-step")).toBe("2");
  });

  it("shows the code of a house set for home", async () => {
    await build("b");
    await open(`/topics/addition/house/b?seed=${OTHER}`);
    await ready();
    fireEvent.click(skip()!);
    expect(part("code-value")!.textContent).toBe(finishCode("addition", "b", SEED));
    expect(shownPicture()).toEqual(houseFinale("b", SEED, builtB.ids));
  });

  it("is there in the address of the list of examples, and in the address with no seed", async () => {
    await build("b");
    const lesson = buildLesson(HOUSES.addition.b, 0, builtB.ids);
    await open(`/topics/addition/house/b?tasks=${encodeTasks(lesson)}`);
    await ready();
    expect(skip()).toBeTruthy();
    cleanup();
    await build("a");
    await open("/topics/subtraction/house/a");
    await ready();
    expect(skip()).toBeTruthy();
  });

  it("has its words in all four languages, with no key in place of a word", async () => {
    await build("a");
    for (const lang of ["ru", "en", "ko", "fr"]) {
      await act(() => i18n.changeLanguage(lang));
      await open(`/topics/addition/house/a?seed=${OTHER}`);
      await ready();
      const label = i18n.t("house.built.skip");
      expect(label).not.toMatch(/^house\./);
      fireEvent.click(screen.getByRole("button", { name: label }));
      for (const key of ["title", "text", "back", "night"]) expect(i18n.t(`house.built.${key}`), `${lang} ${key}`).not.toMatch(/^house\./);
      expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(i18n.t("house.built.title"));
      cleanup();
    }
  });
});

describe("The page of a house of a topic that has none", () => {
  it("says the house is not here yet, keeps its heading and the way back to the topic", async () => {
    await open("/topics/nowhere/house/a");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(ru.pages.house.a);
    expect(document.querySelector('[data-slot="stage-world"] [data-slot="notice"]')).not.toBeNull();
    expect(screen.getByRole("link", { name: ru.nav.topic }).getAttribute("href")).toBe("/topics/nowhere");
  });
});

describe("The house set for home by a link with a list of examples", () => {
  const lesson = buildLesson(HOUSES.addition.b, 0, builtB.ids);
  const code = encodeTasks(lesson);

  it("builds the house from the list of the address, the same tasks on any device, and shows the code of the end of that list", async () => {
    await open(`/topics/addition/house/b?tasks=${code}`);
    await ready();
    expect(panel().getAttribute("data-count")).toBe(String(lesson.steps.length));
    for (const step of lesson.steps) {
      expect(part("condition")!.textContent).toBe(say("b", "ru", step.condition.id, step.condition.values));
      answer(step.answer);
      fireEvent.click(press(ru.task.next));
    }
    expect(part("code-value")!.textContent).toBe(finishCode("addition", "b", code));
    // the garden of the house is the size of the garden of the list, and not of the seed 0
    expect(shownPicture()).toEqual(houseFinale("b", 0, lesson.ids));
  });

  it("opens the same house for the old address with a seed, and says that a list which is not the house's builds nothing", async () => {
    await open(`/topics/addition/house/b?seed=${SEED}`);
    await ready();
    expect(part("condition")!.textContent).toBe(say("b", "ru", builtB.steps[0].condition.id, builtB.steps[0].condition.values));
    cleanup();
    await open("/topics/addition/house/b?tasks=ZZZZZZZZZZZZZZZZZZ");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(ru.pages.house.b);
    expect(screen.getByText(ru.house.badCode)).toBeTruthy();
    expect(screen.getByRole("link", { name: ru.nav.topic }).getAttribute("href")).toBe("/topics/addition");
  });

  it("has the way back to the topic while the tasks go on, to the topic of the address", async () => {
    for (const topic of ["addition", "subtraction"]) {
      await open(`/topics/${topic}/house/a?seed=${SEED}`);
      await ready();
      expect(screen.getByRole("link", { name: ru.nav.topic }).getAttribute("href")).toBe(`/topics/${topic}`);
      cleanup();
    }
  });
});

describe("A house of a topic with another number of tasks", () => {
  it("goes through six, seven and eight tasks: the count, the end and the code of the end are of the house, and none is fixed", async () => {
    const { houseSpecOf, FORMS, GARDEN_SIZES } = await import("@/lessons/topics/house-addsub");
    const registry = HOUSES as Record<string, { a: unknown; b: unknown }>;
    for (const count of [6, 7, 8]) {
      const spec = houseSpecOf("b", FORMS.b, GARDEN_SIZES.b, count);
      registry[`tasks${count}`] = { a: spec, b: spec };
      try {
        await open(`/topics/tasks${count}/house/b?seed=${SEED}`);
        await ready();
        const built = buildLesson(spec, SEED);
        expect(panel().getAttribute("data-count")).toBe(String(count));
        solveAll(built);
        expect(panel().querySelector("h2")!.textContent).toBe(ru.task.done.house.title);
        expect(part("code-value")!.textContent).toBe(finishCode("tasks" + count, "b", SEED));
        expect(screen.getByRole("link", { name: ru.nav.topic }).getAttribute("href")).toBe(`/topics/tasks${count}`);
      } finally {
        delete registry[`tasks${count}`];
        cleanup();
        window.localStorage.clear();
        useStore.setState(emptyStored());
      }
    }
  });
});
