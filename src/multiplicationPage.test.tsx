import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { buildLesson } from "@/lessons/engine";
import { TOPICS } from "@/lessons/topics";
import { worldPicture } from "@/lib/picture";
import { PROGRESS_NAME } from "@/lib/lessons";
import { emptyStored, useStore } from "@/lib/store";
import ru from "@/locales/ru/common.json";
import { createAppRouter } from "@/router";
import en from "@/explain/multiplication/lesson.en.json";
import fr from "@/explain/multiplication/lesson.fr.json";
import ko from "@/explain/multiplication/lesson.ko.json";
import lessonRu from "@/explain/multiplication/lesson.ru.json";

/**
 * the lesson of multiplication on the page of a lesson: what a child does changes what the world is told to show
 * (docs/story-pack-k1/23-multiplication.md, section 5). the world is drawn by WebGL, which a test has not got: its place
 * holds a stand-in that writes what it was told.
 */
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
const say$ = () => document.querySelector('[data-slot="stage-say"]') as HTMLElement;
const field = () => screen.getByRole("textbox", { name: ru.task.answer }) as HTMLInputElement;
const press = (name: string) => screen.getByRole("button", { name });
const answer = (value: number) => {
  fireEvent.change(field(), { target: { value: String(value) } });
  fireEvent.click(press(ru.task.submit));
};
const ready = () => waitFor(() => expect(world()).not.toBeNull());
const words = (picture: unknown) => (picture as { word: string }[]).map((w) => w.word);

const SEED = 12;
const built = buildLesson(TOPICS.multiplication.lesson, SEED);
const firstOf = (level: string) => built.steps.findIndex((s) => s.level === level);

// here
/** open the lesson and answer every step before `index` rightly */
async function goTo(index: number, seed = SEED) {
  await open(`/topics/multiplication/lesson?seed=${seed}`);
  await ready();
  const lesson = buildLesson(TOPICS.multiplication.lesson, seed);
  for (let i = 0; i < index; i++) {
    answer(lesson.steps[i].answer);
    fireEvent.click(press(ru.task.next));
  }
  return lesson;
}

describe("The lesson of multiplication on the page of a lesson", () => {
  it("is in the registry and opens on its own address, at the first step, in the camera of the lesson", async () => {
    await open(`/topics/multiplication/lesson?seed=${SEED}`);
    await ready();
    const first = built.steps[0];
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(panel().getAttribute("data-step")).toBe("1");
    expect(panel().getAttribute("data-count")).toBe("9");
    expect(world()!.getAttribute("data-camera")).toBe("lesson");
    expect(part("condition").textContent).toBe(say("ru", first.condition.id, first.condition.values));
    expect(part("question").textContent).toBe(say("ru", first.question.id));
    // under the entry, at visible, the line that reads it: "r · c читается так: r ряда по c"
    expect(part("note").textContent).toBe(say("ru", first.note!.id, first.note!.values));
    expect(say$().textContent).toBe(say("ru", first.record.id, first.record.values) + say("ru", first.note!.id, first.note!.values));
    expect(shownPicture()).toEqual(worldPicture(first.before));
    expect(words(shownPicture())).toEqual(["rows"]);
    expect(document.querySelector('[data-slot="notice"][role="alert"]')).toBeNull();
  });

  it("keeps the picture and the question mark of the entry while the answer is wrong, and puts the product in its place and writes the sum of the rows when it is right", async () => {
    await open(`/topics/multiplication/lesson?seed=${SEED}`);
    await ready();
    const step = built.steps[0];
    const { r, c } = built.tasks[step.taskIndex].numbers;
    answer(step.answer + 1);
    expect(shownPicture()).toEqual(worldPicture(step.before));
    expect(part("entry").textContent).toBe(`${r} · ${c} = ?`);
    expect(say$().textContent).not.toContain("+");
    answer(step.answer);
    expect(part("entry").textContent).toBe(`${r} · ${c} = ${step.answer}`);
    expect(say$().textContent).toContain(say("ru", step.summary.id, step.summary.values));
    expect(say$().textContent).toContain(`= ${step.answer}`);
  });

  it("says one number in the centre, the question and the field at every step: r · c = ?, the blocks in all the rows together, the product", async () => {
    await open(`/topics/multiplication/lesson?seed=${SEED}`);
    await ready();
    for (const step of built.steps) {
      const { r, c } = built.tasks[step.taskIndex].numbers;
      expect(part("entry").textContent, `step ${step.index + 1}`).toBe(`${r} · ${c} = ?`);
      expect(part("question").textContent, `step ${step.index + 1}`).toBe("Сколько блоков во всех рядах вместе?");
      answer(step.answer);
      expect(part("entry").textContent, `step ${step.index + 1}`).toBe(`${r} · ${c} = ${r * c}`);
      fireEvent.click(press(ru.task.next));
    }
  });

  it("shows, at covered, one open row under a solid lid, and nothing else", async () => {
    const lesson = await goTo(firstOf("covered"));
    const step = lesson.steps[firstOf("covered")];
    expect(panel().getAttribute("data-step")).toBe(String(step.index + 1));
    expect(shownPicture()).toEqual(worldPicture(step.before));
    expect(words(shownPicture()).sort()).toEqual(["lid", "rows"]);
    expect(part("condition").textContent).toBe(say("ru", step.condition.id, step.condition.values));
    expect(part("condition").textContent).toContain("Виден один ряд, остальные ряды накрыты крышкой.");
  });

  it("takes the lid off in the picture when the hint is asked for at covered, and puts every row down after a right answer", async () => {
    const lesson = await goTo(firstOf("covered"));
    const step = lesson.steps[firstOf("covered")];
    fireEvent.click(press(ru.task.hint));
    expect(shownPicture()).toEqual(worldPicture(step.hintPicture!));
    expect(words(shownPicture())).toEqual(["rows"]);
    expect(part("hint").textContent).toBe(say("ru", step.hint.id, step.hint.values));
    answer(step.answer);
    expect(shownPicture()).toEqual(worldPicture(step.after));
    expect(shownPicture()).not.toEqual(worldPicture(step.before));
    expect(JSON.stringify(shownPicture())).toContain('"grow":0');
  });

  it("shows, at numbers, a chest and no block, and the rows laid out for the hint", async () => {
    const lesson = await goTo(firstOf("numbers"));
    const step = lesson.steps[firstOf("numbers")];
    expect(words(shownPicture())).toEqual(["chest"]);
    expect(part("condition").textContent).toContain("Все блоки лежат в сундуке, их не видно.");
    // the line that reads the entry stands on all nine steps, at numbers too (F4-TEXTS.md, item 9)
    expect(part("note").textContent).toBe(say("ru", step.note!.id, step.note!.values));
    fireEvent.click(press(ru.task.hint));
    expect(shownPicture()).toEqual(worldPicture(step.hintPicture!));
    expect(words(shownPicture())).toEqual(["rows"]);
    answer(step.answer);
    expect(shownPicture()).toEqual(worldPicture(step.after));
  });

  it("never shows the product on the page after five wrong answers and the hint, at every level, on 30 seeds", async () => {
    for (let seed = 0; seed < 30; seed++) {
      const lesson = buildLesson(TOPICS.multiplication.lesson, seed);
      for (const level of ["visible", "covered", "numbers"]) {
        cleanup();
        window.localStorage.clear();
        useStore.setState(emptyStored());
        const at = lesson.steps.findIndex((s) => s.level === level);
        await goTo(at, seed);
        const step = lesson.steps[at];
        for (let wrong = 1; wrong <= 5; wrong++) answer(step.answer + wrong);
        fireEvent.click(press(ru.task.hint));
        const text = [part("condition"), part("question"), part("hint"), say$(), world()!].map((e) => (e.textContent ?? "") + (e.getAttribute("aria-label") ?? "")).join(" ");
        expect(text.match(/\d+/g) ?? [], `seed ${seed} ${level}`).not.toContain(String(step.answer));
      }
    }
  });

  it("goes through all nine steps and ends the lesson with the way to the house of its own topic and back", async () => {
    await open(`/topics/multiplication/lesson?seed=${SEED}`);
    await ready();
    for (const step of built.steps) {
      expect(panel().getAttribute("data-step")).toBe(String(step.index + 1));
      answer(step.answer);
      fireEvent.click(press(ru.task.next));
    }
    expect(panel().querySelector("h2")!.textContent).toBe(ru.task.done.lesson.title);
    expect(screen.getByRole("link", { name: ru.task.toHouse }).getAttribute("href")).toBe("/topics/multiplication/house/a");
    expect(screen.getByRole("link", { name: ru.nav.topic }).getAttribute("href")).toBe("/topics/multiplication");
    expect(press(ru.task.restart)).toBeTruthy();
  });

  it("goes on after a reload at the same step with the same picture", async () => {
    const lesson = await goTo(firstOf("covered") + 1);
    cleanup();
    await open("/topics/multiplication/lesson");
    await ready();
    expect(panel().getAttribute("data-step")).toBe(String(firstOf("covered") + 2));
    expect(shownPicture()).toEqual(worldPicture(lesson.steps[firstOf("covered") + 1].before));
    expect(Object.keys(useStore.getState().progress[PROGRESS_NAME] as object)).toContain("open");
  });

  it("reads every step in the language of the reader: no missing line, no number without a name", async () => {
    for (const lang of ["ru", "en", "ko", "fr"]) {
      for (const step of built.steps) {
        cleanup();
        window.localStorage.clear();
        useStore.setState(emptyStored());
        await act(() => i18n.changeLanguage("ru"));
        await goTo(step.index);
        await act(() => i18n.changeLanguage(lang));
        expect(part("condition").textContent, `${lang} step ${step.index + 1}`).toBe(say(lang, step.condition.id, step.condition.values));
        expect(part("question").textContent, `${lang} step ${step.index + 1}`).toBe(say(lang, step.question.id));
        expect(say$().textContent, lang).toBe(say(lang, step.record.id, step.record.values) + (step.note ? say(lang, step.note.id, step.note.values) : ""));
        expect(panel().textContent, `${lang} step ${step.index + 1}`).not.toMatch(/\[[\w.]+\]/);
      }
    }
  });
});
