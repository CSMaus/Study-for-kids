import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { buildLesson, entryText } from "@/lessons/engine";
import { TOPICS, topicOf } from "@/lessons/topics";
import { worldPicture } from "@/lib/picture";
import { emptyStored, useStore } from "@/lib/store";
import ru from "@/locales/ru/common.json";
import { createAppRouter } from "@/router";
import en from "@/explain/subtraction/lesson.en.json";
import fr from "@/explain/subtraction/lesson.fr.json";
import ko from "@/explain/subtraction/lesson.ko.json";
import lessonRu from "@/explain/subtraction/lesson.ru.json";

// the world is drawn by WebGL, which a test has not got: its place holds a stand-in that writes what it was told
vi.mock("@/world/World", async () => {
  const { createElement } = await import("react");
  return {
    World: (props: { picture: unknown; camera: string; label?: string }) =>
      createElement("canvas", { "data-picture": JSON.stringify(props.picture), "data-camera": props.camera, "aria-label": props.label, role: "img" }),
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
const press = (name: string) => screen.getByRole("button", { name });
// every answer is chosen from the numbers offered, never typed (the owner, 23.12.2026)
const offered = () => [...document.querySelectorAll<HTMLButtonElement>("[data-choice]")];
const answer = (value: number) => {
  const button = offered().find((b) => b.dataset.choice === String(value));
  if (!button) throw new Error(`${value} is not offered: ${offered().map((b) => b.dataset.choice).join(", ")}`);
  fireEvent.click(button);
};
/** a wrong number of those offered: the first that is not the right one */
const wrong = (right: number) => fireEvent.click(offered().find((b) => b.dataset.choice !== String(right))!);
const ready = () => waitFor(() => expect(world()).not.toBeNull());

const SEED = 12;
const built = buildLesson(TOPICS.subtraction.lesson, SEED);

describe("The page of the lesson of subtraction", () => {
  it("is in the registry and opens on its own address with the world and the panel of the task", async () => {
    expect(topicOf("subtraction")).toBe(TOPICS.subtraction);
    await open(`/topics/subtraction/lesson?seed=${SEED}`);
    await ready();
    expect(panel().getAttribute("data-count")).toBe(String(built.steps.length));
    expect(part("condition").textContent).toBe(say("ru", built.steps[0].condition.id, built.steps[0].condition.values));
    expect(shownPicture()).toEqual(worldPicture(built.steps[0].before));
    // the entry over the picture is the example of the step (what is taken away to leave ten: e + ? = b): one mark, and the larger example small under it
    const { a, b, e } = built.tasks[0].numbers;
    expect(part("entry").textContent).toBe(`${e} + ? = ${b}`);
    expect(part("example").textContent).toBe(ru.task.example.replace("{{example}}", `${a} − ${b}`));
  });

  it("puts the number in the place of the mark after a right answer, and the line of the way instead of the small example", async () => {
    await open(`/topics/subtraction/lesson?seed=${SEED}`);
    await ready();
    for (const step of built.steps) {
      const marked = entryText(step.entry!);
      expect(marked.match(/\?/g), `step ${step.index + 1}`).toHaveLength(1);
      expect(part("entry").textContent, `step ${step.index + 1}`).toBe(marked);
      answer(step.answer);
      expect(part("entry").textContent, `step ${step.index + 1}`).toBe(marked.replace("?", String(step.answer)));
      expect(part("example"), `step ${step.index + 1}`).toBeNull();
      fireEvent.click(press(ru.task.next));
    }
  });

  it("opens the hint at every step and, at covered and numbers, changes the picture", async () => {
    await open(`/topics/subtraction/lesson?seed=${SEED}`);
    await ready();
    for (const step of built.steps) {
      const before = shownPicture();
      expect(part("hint"), `step ${step.index + 1}`).toBeNull();
      fireEvent.click(press(ru.task.hint));
      expect(part("hint").textContent, `step ${step.index + 1}`).toContain(say("ru", step.hint.id, step.hint.values).split("\n")[0].slice(0, 20));
      if (step.hintPicture) {
        expect(shownPicture(), `step ${step.index + 1}`).toEqual(worldPicture(step.hintPicture));
        expect(shownPicture(), `step ${step.index + 1}`).not.toEqual(before);
      }
      answer(step.answer);
      fireEvent.click(press(ru.task.next));
    }
  });

  it("keeps the picture while the answer is wrong, and after the right one to the first step takes the second frame away", async () => {
    await open(`/topics/subtraction/lesson?seed=${SEED}`);
    await ready();
    const step = built.steps[0];
    wrong(step.answer);
    expect(shownPicture()).toEqual(worldPicture(step.before));
    answer(step.answer);
    expect(shownPicture()).toEqual(worldPicture(step.after));
    expect(shownPicture()).not.toEqual(worldPicture(step.before));
    expect(document.querySelector('[data-slot="stage-say"]')!.textContent).toContain(say("ru", step.summary.id, step.summary.values));
  });

  it("shows the earth only after the hint at covered, and never before the answer", async () => {
    await open(`/topics/subtraction/lesson?seed=${SEED}`);
    await ready();
    const covered = built.steps.findIndex((s) => s.level === "covered" && s.asks === "left");
    for (let i = 0; i < covered; i++) {
      answer(built.steps[i].answer);
      fireEvent.click(press(ru.task.next));
    }
    expect(JSON.stringify(shownPicture())).not.toContain('"earth"');
    fireEvent.click(press(ru.task.hint));
    expect(JSON.stringify(shownPicture())).toContain('"earth"');
    expect(shownPicture()).toEqual(worldPicture(built.steps[covered].hintPicture!));
  });

  it("goes through every step, then shows the end of the lesson with the way back to the topic", async () => {
    await open(`/topics/subtraction/lesson?seed=${SEED}`);
    await ready();
    for (const step of built.steps) {
      expect(panel().getAttribute("data-step")).toBe(String(step.index + 1));
      answer(step.answer);
      fireEvent.click(press(ru.task.next));
    }
    expect(panel().querySelector("h2")!.textContent).toBe(ru.task.done.lesson.title);
    expect(screen.getByRole("link", { name: ru.nav.topic }).getAttribute("href")).toBe("/topics/subtraction");
  });

  it("reads every step in every language: no missing line, no number without a name", async () => {
    for (const lang of ["ru", "en", "ko", "fr"]) {
      for (const step of built.steps) {
        cleanup();
        window.localStorage.clear();
        useStore.setState(emptyStored());
        await act(() => i18n.changeLanguage("ru"));
        await open(`/topics/subtraction/lesson?seed=${SEED}`);
        await ready();
        for (let i = 0; i < step.index; i++) {
          answer(built.steps[i].answer);
          fireEvent.click(press(ru.task.next));
        }
        await act(() => i18n.changeLanguage(lang));
        expect(part("condition").textContent, `${lang} step ${step.index + 1}`).toBe(say(lang, step.condition.id, step.condition.values));
        expect(part("question").textContent, `${lang} step ${step.index + 1}`).toBe(say(lang, step.question.id));
        expect(panel().textContent, `${lang} step ${step.index + 1}`).not.toMatch(/\[[\w.]+\]/);
      }
    }
  });
});
