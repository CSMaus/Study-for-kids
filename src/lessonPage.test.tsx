import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { buildLesson, entryText, exprText, fillEntry, start, viewOf } from "@/lessons/engine";
import { TOPICS, TOPIC_IDS, topicOf } from "@/lessons/topics";
import { pictureOf, worldPicture } from "@/lib/picture";
import { PROGRESS_NAME } from "@/lib/lessons";
import { emptyStored, useStore } from "@/lib/store";
import ru from "@/locales/ru/common.json";
import { createAppRouter } from "@/router";
import en from "@/explain/addition/lesson.en.json";
import fr from "@/explain/addition/lesson.fr.json";
import ko from "@/explain/addition/lesson.ko.json";
import lessonRu from "@/explain/addition/lesson.ru.json";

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

const lines: Record<string, Record<string, string>> = { ru: lessonRu.lines, en: en.lines, ko: ko.lines, fr: fr.lines };
const say = (lang: string, id: string, values: Record<string, number> = {}) => lines[lang][id].replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(values[name]));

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
const shownPicture = () => JSON.parse(world()!.getAttribute("data-picture")!) as unknown;
const panel = () => document.querySelector('[data-slot="task"]') as HTMLElement;
const part = (name: string) => document.querySelector(`[data-part="${name}"]`) as HTMLElement;
const field = () => screen.getByRole("textbox", { name: ru.task.answer }) as HTMLInputElement;
const press = (name: string) => screen.getByRole("button", { name });
const answer = (value: number) => {
  fireEvent.change(field(), { target: { value: String(value) } });
  fireEvent.click(press(ru.task.submit));
};
const ready = () => waitFor(() => expect(world()).not.toBeNull());

const SEED = 12;
const built = buildLesson(TOPICS.addition.lesson, SEED);

describe("The page of a lesson, for every topic of the registry", () => {
  it("has the topic of the task in the registry, and no topic that is not", () => {
    expect(TOPIC_IDS).toContain("addition");
    expect(topicOf("addition")).toBe(TOPICS.addition);
    for (const unknown of ["nowhere", "constructor", "__proto__", "toString"]) expect(topicOf(unknown), unknown).toBeNull();
  });

  it("shows the world in its place and the panel of the task, with one heading of level one, on every topic", async () => {
    for (const topic of TOPIC_IDS) {
      await open(`/topics/${topic}/lesson?seed=${SEED}`);
      await ready();
      expect(screen.getAllByRole("heading", { level: 1 }), topic).toHaveLength(1);
      expect(document.querySelector('[data-slot="stage"] [data-slot="stage-world"]'), topic).not.toBeNull();
      expect(document.querySelector('[data-slot="stage"] [data-slot="task"]'), topic).not.toBeNull();
      expect(screen.getByRole("region", { name: ru.task.label }), topic).toBeTruthy();
      expect(world()!.getAttribute("data-camera"), topic).toBe("lesson");
      expect((shownPicture() as unknown[]).length, topic).toBeGreaterThan(0);
      expect(document.querySelector('[data-slot="notice"][role="alert"]'), topic).toBeNull();
      cleanup();
    }
  });

  it("starts from the seed of the address: the same examples on any device", async () => {
    await open(`/topics/addition/lesson?seed=${SEED}`);
    await ready();
    const first = built.steps[0];
    expect(panel().getAttribute("data-step")).toBe("1");
    expect(panel().getAttribute("data-count")).toBe("11");
    expect(part("condition").textContent).toBe(say("ru", first.condition.id, first.condition.values));
    expect(shownPicture()).toEqual(worldPicture(first.before));
  });

  it("says, for a topic that is not in the registry yet, that the lesson is not here yet, and keeps the way back", async () => {
    await open("/topics/nowhere/lesson");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(ru.pages.lesson.title);
    expect(document.querySelector('[data-slot="stage-world"] [data-slot="notice"]')).not.toBeNull();
    expect(screen.getByRole("link", { name: ru.nav.topic }).getAttribute("href")).toBe("/topics/nowhere");
  });
});

describe("What a child does on the page of a lesson changes the picture of the world", () => {
  it("keeps the picture of the step while the answer is wrong, and shows the check when it is right", async () => {
    await open(`/topics/addition/lesson?seed=${SEED}`);
    await ready();
    const step = built.steps[0];
    answer(step.answer + 1);
    expect(shownPicture()).toEqual(worldPicture(step.before));
    answer(step.answer);
    expect(shownPicture()).toEqual(worldPicture(step.after));
    expect(shownPicture()).not.toEqual(worldPicture(step.before));
    expect(document.querySelector('[data-slot="stage-say"]')!.textContent).toContain(say("ru", step.summary.id, step.summary.values));
  });

  it("takes the lid off in the picture when the hint is asked for at the covered level, and goes back to the lid never", async () => {
    await open(`/topics/addition/lesson?seed=${SEED}`);
    await ready();
    const covered = built.steps.findIndex((s) => s.level === "covered");
    for (let i = 0; i < covered; i++) {
      answer(built.steps[i].answer);
      fireEvent.click(press(ru.task.next));
    }
    const step = built.steps[covered];
    expect(JSON.stringify(shownPicture())).toContain('"word":"lid"');
    fireEvent.click(press(ru.task.hint));
    expect(shownPicture()).toEqual(worldPicture(step.hintPicture!));
    expect(JSON.stringify(shownPicture())).not.toContain('"word":"lid"');
  });

  it("opens the text of the hint on all eleven steps, and changes the picture with it at covered and numbers", async () => {
    await open(`/topics/addition/lesson?seed=${SEED}`);
    await ready();
    expect(built.steps).toHaveLength(11);
    for (const step of built.steps) {
      expect(part("hint"), `step ${step.index + 1}`).toBeNull();
      const before = shownPicture();
      fireEvent.click(press(ru.task.hint));
      expect(part("hint").textContent, `step ${step.index + 1}`).toContain(say("ru", step.hint.id));
      if (step.level === "visible") expect(shownPicture(), `step ${step.index + 1}`).toEqual(before);
      else if (step.hintPicture) {
        expect(shownPicture(), `step ${step.index + 1}`).toEqual(worldPicture(step.hintPicture));
        // a step of covered has a picture of the hint that is not the one before it, and so has every step of numbers
        if (step.level === "numbers" || step.asks !== "sum") expect(shownPicture(), `step ${step.index + 1}`).not.toEqual(before);
      }
      answer(step.answer);
      fireEvent.click(press(ru.task.next));
    }
  });

  it("writes the entry of each step over the picture with its one question mark, the number in its place after the right answer, and the example small under it", async () => {
    await open(`/topics/addition/lesson?seed=${SEED}`);
    await ready();
    const entry = () => document.querySelector('[data-part="entry"]')!.textContent;
    const example = () => document.querySelector('[data-part="example"]');
    for (const step of built.steps) {
      expect(entry(), `step ${step.index + 1}`).toBe(entryText(step.entry!));
      expect(entry()!.split("?").length - 1).toBe(1);
      if (step.example) expect(example()!.textContent, `step ${step.index + 1}`).toBe(`${ru.task.example.replace("{{example}}", exprText(step.example))}`);
      else expect(example()).toBeNull();
      answer(step.answer);
      expect(entry(), `step ${step.index + 1}`).toBe(entryText(fillEntry(step.entry!, step.answer)));
      expect(entry()).not.toContain("?");
      expect(example()).toBeNull();
      fireEvent.click(press(ru.task.next));
    }
  });

  it("shows, at the end of a lesson, the picture of the end that the topic describes, and the last picture of the lesson when it describes none", () => {
    for (const topic of TOPIC_IDS) {
      const { lesson, end } = TOPICS[topic];
      const made = buildLesson(lesson, SEED);
      const over = viewOf(made, { ...start(made), step: made.steps.length, phase: "finished" });
      const shown = pictureOf(over, lesson, end);
      if (end) expect(shown, topic).toEqual(worldPicture(end));
      else expect(shown, topic).toEqual(worldPicture(made.steps[made.steps.length - 1].after));
      expect(shown.length, topic).toBeGreaterThan(0);
      // the end of addition is not shown at the end of another topic (two frames full and flowers: the end of the other lessons is theirs)
      if (topic !== "addition" && !end) expect(shown, topic).not.toEqual(worldPicture(TOPICS.addition.end!));
    }
  });

  it("brings the camera home with each new step, and shows the picture of the next step", async () => {
    await open(`/topics/addition/lesson?seed=${SEED}`);
    await ready();
    const before = world()!.getAttribute("data-reset");
    answer(built.steps[0].answer);
    fireEvent.click(press(ru.task.next));
    expect(world()!.getAttribute("data-reset")).not.toBe(before);
    expect(shownPicture()).toEqual(worldPicture(built.steps[1].before));
  });

  it("goes through all eleven steps, then shows the end of the lesson with the way to the house and back", async () => {
    await open(`/topics/addition/lesson?seed=${SEED}`);
    await ready();
    for (const step of built.steps) {
      expect(panel().getAttribute("data-step")).toBe(String(step.index + 1));
      answer(step.answer);
      fireEvent.click(press(ru.task.next));
    }
    expect(panel().querySelector("h2")!.textContent).toBe(ru.task.done.lesson.title);
    // the end of the lesson of addition is the picture of its own topic
    expect(shownPicture()).toEqual(worldPicture(TOPICS.addition.end!));
    expect(screen.getByRole("link", { name: ru.task.toHouse }).getAttribute("href")).toBe("/topics/addition/house/a");
    expect(screen.getByRole("link", { name: ru.nav.topic }).getAttribute("href")).toBe("/topics/addition");
    expect(press(ru.task.restart)).toBeTruthy();
  });

  it("holds still for a reader who asked for less motion, and moves for one who did not", async () => {
    await open(`/topics/addition/lesson?seed=${SEED}`);
    await ready();
    expect(world()!.getAttribute("data-reduced")).toBe("false");
    await act(async () => {
      useStore.getState().setReducedMotion(true);
    });
    expect(world()!.getAttribute("data-reduced")).toBe("true");
  });

  it("goes on after a reload at the same step with the same picture", async () => {
    await open(`/topics/addition/lesson?seed=${SEED}`);
    await ready();
    answer(built.steps[0].answer);
    fireEvent.click(press(ru.task.next));
    cleanup();
    await open("/topics/addition/lesson");
    await ready();
    expect(panel().getAttribute("data-step")).toBe("2");
    expect(shownPicture()).toEqual(worldPicture(built.steps[1].before));
    expect(Object.keys(useStore.getState().progress[PROGRESS_NAME] as object)).toContain("open");
  });
});

describe("The lesson of addition on the page, in every language", () => {
  it("reads every step in the language of the reader: no missing line, no number without a name", async () => {
    for (const lang of ["ru", "en", "ko", "fr"]) {
      for (const step of built.steps) {
        // each step is read in its own run: the lesson is opened and answered in Russian up to that step, then read in the language
        cleanup();
        window.localStorage.clear();
        useStore.setState(emptyStored());
        await act(() => i18n.changeLanguage("ru"));
        await open(`/topics/addition/lesson?seed=${SEED}`);
        await ready();
        for (let i = 0; i < step.index; i++) {
          answer(built.steps[i].answer);
          fireEvent.click(press(ru.task.next));
        }
        await act(() => i18n.changeLanguage(lang));
        expect(part("condition").textContent, `${lang} step ${step.index + 1}`).toBe(say(lang, step.condition.id, step.condition.values));
        expect(part("question").textContent, `${lang} step ${step.index + 1}`).toBe(say(lang, step.question.id));
        // the record in the language of the reader is the entry of the step, with its one question mark
        expect(document.querySelector('[data-part="entry"]')!.textContent, lang).toBe(say(lang, step.record.id, step.record.values));
        expect(document.querySelector('[data-part="entry"]')!.textContent, lang).toBe(entryText(step.entry!));
        expect(panel().textContent, `${lang} step ${step.index + 1}`).not.toMatch(/\[[\w.]+\]/);
      }
    }
  });
});
