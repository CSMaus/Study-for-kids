import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { buildLesson, entryText, exprText, fillEntry, start, viewOf } from "@/lessons/engine";
import type { Picture } from "@/lessons/engine";
import { TOPICS, TOPIC_IDS, topicOf } from "@/lessons/topics";
import { additionEnd } from "@/lessons/topics/addition/pictures";
import { FRAME_LINES, frameAnchors, pictureOf, worldPicture } from "@/lib/picture";
import { PROGRESS_NAME } from "@/lib/lessons";
import { emptyStored, useStore } from "@/lib/store";
import enCommon from "@/locales/en/common.json";
import frCommon from "@/locales/fr/common.json";
import koCommon from "@/locales/ko/common.json";
import ru from "@/locales/ru/common.json";
import { createAppRouter } from "@/router";
import subEn from "@/explain/subtraction/lesson.en.json";
import subFr from "@/explain/subtraction/lesson.fr.json";
import subKo from "@/explain/subtraction/lesson.ko.json";
import subRu from "@/explain/subtraction/lesson.ru.json";
import en from "@/explain/addition/lesson.en.json";
import fr from "@/explain/addition/lesson.fr.json";
import ko from "@/explain/addition/lesson.ko.json";
import lessonRu from "@/explain/addition/lesson.ru.json";

// the world is drawn by WebGL, which a test has not got: its place holds a stand-in that writes what it was told
vi.mock("@/world/World", async () => {
  const { createElement, useEffect } = await import("react");
  type Spot = { id: string; x: number; y: number; visible: boolean };
  return {
    World: (props: {
      picture: unknown;
      camera: string;
      reducedMotion: boolean;
      resetCamera?: number;
      label?: string;
      anchors?: readonly { id: string }[];
      onAnchors?: (spots: Spot[]) => void;
    }) => {
      // the stand-in says where the points asked for land, as the world does: each one in view, a little apart
      const asked = JSON.stringify(props.anchors ?? []);
      const { onAnchors } = props;
      useEffect(() => {
        const list = JSON.parse(asked) as { id: string }[];
        onAnchors?.(list.map((anchor, i) => ({ id: anchor.id, x: 100 + 200 * i, y: 60, visible: true })));
      }, [asked, onAnchors]);
      return createElement("canvas", {
        "data-picture": JSON.stringify(props.picture),
        "data-anchors": asked,
        "data-camera": props.camera,
        "data-reduced": String(props.reducedMotion),
        "data-reset": String(props.resetCamera),
        "aria-label": props.label,
        role: "img",
      });
    },
  };
});

const lines: Record<string, Record<string, string>> = { ru: lessonRu.lines, en: en.lines, ko: ko.lines, fr: fr.lines };
const subtractionLines: Record<string, Record<string, string>> = { ru: subRu.lines, en: subEn.lines, ko: subKo.lines, fr: subFr.lines };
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
/** a wrong number of those offered: the n-th that is not the right one */
const wrong = (right: number, n = 0) => {
  const others = offered().filter((b) => b.dataset.choice !== String(right));
  fireEvent.click(others[n % others.length]);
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
    expect(panel().getAttribute("data-count")).toBe(String(built.steps.length));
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
    wrong(step.answer);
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

  it("opens the text of the hint on every step (22 since the examples within 100), and changes the picture with it at covered and numbers", async () => {
    await open(`/topics/addition/lesson?seed=${SEED}`);
    await ready();
    expect(built.steps).toHaveLength(22);
    for (const step of built.steps) {
      expect(part("hint"), `step ${step.index + 1}`).toBeNull();
      const before = shownPicture();
      fireEvent.click(press(ru.task.hint));
      expect(part("hint").textContent, `step ${step.index + 1}`).toContain(say("ru", step.hint.id, step.hint.values as Record<string, number>));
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
      // an end may be a ready picture or a function of the lesson that was played
      if (end) expect(shown, topic).toEqual(worldPicture(typeof end === "function" ? end(made) : end));
      else expect(shown, topic).toEqual(worldPicture(made.steps[made.steps.length - 1].after));
      expect(shown.length, topic).toBeGreaterThan(0);
      // the end of addition is not shown at the end of another topic (two frames full and flowers: the end of the other lessons is theirs)
      if (topic !== "addition" && !end) expect(shown, topic).not.toEqual(worldPicture(additionEnd));
    }
  });

  it("gives the end of subtraction and of multiplication from the last example of the lesson that was played, on 100 seeds", () => {
    for (const topic of ["subtraction", "multiplication"]) {
      const { lesson, end } = TOPICS[topic];
      expect(typeof end, topic).toBe("function");
      for (let seed = 0; seed < 100; seed++) {
        const made = buildLesson(lesson, seed);
        const over = viewOf(made, { ...start(made), step: made.steps.length, phase: "finished" });
        const last = made.tasks[made.tasks.length - 1].numbers;
        const shown = pictureOf(over, lesson, end);
        // the blocks drawn are those of the answer of the last example: the blocks built and those in frames
        const params = JSON.stringify(shown);
        const blocks = (params.match(/"kind":"block"/g) ?? []).length + [...params.matchAll(/"filled":(\d+)/g)].reduce((sum, m) => sum + Number(m[1]), 0);
        expect(blocks, `${topic} seed ${seed}`).toBe(topic === "subtraction" ? last.diff : last.r * last.c);
        expect(shown, `${topic} seed ${seed}`).toEqual(worldPicture(typeof end === "function" ? end(made) : end!));
      }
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
    expect(shownPicture()).toEqual(worldPicture(additionEnd));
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

/** the frames a picture of a lesson names, as the numbers of the frames without repeats: what a child counts as "frames" on the screen */
const framesNamed = (picture: Picture) => new Set(picture.filter((item) => item.word === "frame10").map((item) => item.params?.frame));

describe("The names of the frames over the picture of a lesson (F4-TEXTS.md, item 2)", () => {
  it("are there exactly when a picture has two frames, in the order first and second, in every step of every lesson, on 1000 seeds", () => {
    for (const topic of TOPIC_IDS) {
      const { lesson } = TOPICS[topic];
      for (let seed = 0; seed < 1000; seed++) {
        const made = buildLesson(lesson, seed);
        for (const step of made.steps) {
          for (const picture of [step.before, step.after, ...(step.hintPicture ? [step.hintPicture] : [])]) {
            const anchors = frameAnchors(worldPicture(picture));
            expect(anchors.map((anchor) => anchor.id), `${topic} seed ${seed} step ${step.index + 1}`).toEqual(framesNamed(picture).size === 2 ? [...FRAME_LINES] : []);
          }
        }
      }
    }
  });

  it("have a line in the four languages in every lesson that draws two frames, and the first and second frame are named as the conditions name them", () => {
    for (const [topic, texts] of Object.entries({ addition: lines, subtraction: subtractionLines })) {
      for (const lang of ["ru", "en", "ko", "fr"]) for (const id of FRAME_LINES) expect(texts[lang][id]?.trim(), `${topic} ${lang} ${id}`).toBeTruthy();
    }
    expect(lines.ru["frame.first"]).toBe("Первая рамка");
    expect(lines.ru["frame.second"]).toBe("Вторая рамка");
    expect(subtractionLines.ru["frame.first"]).toBe("Первая рамка");
    expect(subtractionLines.ru["frame.second"]).toBe("Вторая рамка");
    // a lesson whose pictures never have two frames needs none
    for (const topic of TOPIC_IDS) {
      const { lesson } = TOPICS[topic];
      let two = false;
      for (let seed = 0; seed < 50; seed++) for (const step of buildLesson(lesson, seed).steps) for (const picture of [step.before, step.after, ...(step.hintPicture ? [step.hintPicture] : [])]) if (framesNamed(picture).size === 2) two = true;
      if (two) expect(["addition", "subtraction"], topic).toContain(topic);
    }
  });

  it("stand over the frames on the page at every step of the lesson of addition: two labels when the picture has two frames, none when it has one, and the end has two", async () => {
    await open(`/topics/addition/lesson?seed=${SEED}`);
    await ready();
    const labels = () => [...document.querySelectorAll('[data-slot="stage-label"]')].map((el) => el.textContent);
    const named = [say("ru", "frame.first"), say("ru", "frame.second")];
    for (const step of built.steps) {
      expect(labels(), `step ${step.index + 1} before`).toEqual(framesNamed(step.before).size === 2 ? named : []);
      answer(step.answer);
      expect(labels(), `step ${step.index + 1} after`).toEqual(framesNamed(step.after).size === 2 ? named : []);
      fireEvent.click(press(ru.task.next));
    }
    expect(labels()).toEqual(named);
  });

  it("are not drawn by the page for a hint picture with one frame: the lid is off at covered, and the frame stands alone and unnamed", async () => {
    await open(`/topics/addition/lesson?seed=${SEED}`);
    await ready();
    const covered = built.steps.findIndex((s) => s.level === "covered");
    for (let i = 0; i < covered; i++) {
      answer(built.steps[i].answer);
      fireEvent.click(press(ru.task.next));
    }
    fireEvent.click(press(ru.task.hint));
    expect(document.querySelectorAll('[data-slot="stage-label"]')).toHaveLength(0);
  });

  it("write the line under the entry as 'Решаем пример: …' in Russian, and say 'we solve this example' in the three other languages", () => {
    expect(ru.task.example).toBe("Решаем пример: {{example}}");
    for (const common of [enCommon, frCommon, koCommon]) {
      expect(common.task.example).toContain("{{example}}");
      expect(common.task.example.replace("{{example}}", "").trim().length).toBeGreaterThan(8);
    }
    expect(enCommon.task.example).toBe("We are solving the example: {{example}}");
    expect(frCommon.task.example).toBe("On résout l'exemple : {{example}}");
    expect(koCommon.task.example).toBe("이 문제를 풀어요: {{example}}");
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
