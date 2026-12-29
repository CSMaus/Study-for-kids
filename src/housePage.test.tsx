import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { answer as engineAnswer, buildLesson, builtHouses, encodeTasks, entryText, fillEntry, parseProgress, resume, viewOf } from "@/lessons/engine";
import { chipQueueOf } from "@/components/houseDragon";
import { HOUSES, houseOf, houseTopicOf } from "@/lessons/topics";
import { houseFinale } from "@/lessons/topics/house-addsub";
import { finishCode } from "@/lib/homework";
import { PROGRESS_NAME } from "@/lib/lessons";
import { builtBlocks, markBlocks, worldPicture } from "@/lib/picture";
import { emptyStored, useStore } from "@/lib/store";
import ru from "@/locales/ru/common.json";
import { createAppRouter } from "@/router";
import { extentOf, describe as sceneOf } from "@/world/vocabulary";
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
    World: (props: {
      picture: unknown;
      camera: string;
      reducedMotion: boolean;
      resetCamera?: number;
      label?: string;
      guests?: readonly { id: string }[];
      touch?: { keys: readonly string[]; loose: string | null; out: unknown; snap?: number } | null;
    }) =>
      createElement("canvas", {
        "data-touch": String(props.touch?.keys.length ?? 0),
        "data-out": JSON.stringify(props.touch?.out ?? null),
        "data-snap": String(props.touch?.snap ?? 0),
        "data-picture": JSON.stringify(props.picture),
        "data-camera": props.camera,
        "data-reduced": String(props.reducedMotion),
        "data-reset": String(props.resetCamera),
        "data-guests": (props.guests ?? []).map((g) => g.id).join(","),
        "aria-label": props.label,
        role: "img",
      }),
  };
});

// the dragon by the field is a stand-in too: the page does not make the model of the dragon at every opening. it writes what the page asked of it; `stand.nudge` has its strong gesture
// draw a block out at once (as the real one does at its touch), `stand.touch` is the call the page gave for the touches
const dragonCalls = vi.hoisted(() => [] as string[]);
const stand = vi.hoisted(() => ({ nudge: false, touch: null as ((t: { kind: string; gesture: string; strength: string }) => void) | null }));
vi.mock("@/castle/dragon/guest", () => ({
  // eslint-disable-next-line require-yield
  warmDragon: function* () {
    return;
  },
  dragonGuest: () => ({
    id: "dragon",
    object: {},
    footprints: [],
    land: () => dragonCalls.push("land"),
    lie: () => dragonCalls.push("lie"),
    watchAt: (at: unknown) => dragonCalls.push(`watch ${JSON.stringify(at)}`),
    puff: () => dragonCalls.push("puff"),
    // the touches of the building (subtasks 2 and 3 of work A): where it is aimed, and an answer that calms a gesture
    aim: (rock: unknown, loose: unknown) => dragonCalls.push(`aim ${JSON.stringify([rock !== null, loose !== null])}`),
    act: () => false,
    react: (strength: string) => {
      dragonCalls.push(`react ${strength}`);
      if (!stand.nudge) return null;
      stand.touch?.({ kind: "out", gesture: "nudge", strength });
      return "nudge";
    },
    calm: () => dragonCalls.push("calm"),
    shiftDone: () => dragonCalls.push("shiftDone"),
    isOut: () => false,
    onTouch: (call: typeof stand.touch) => {
      stand.touch = call;
    },
    // the chips and the mend (subtask 4): the page is told the moments at once, as with less motion
    chip: (how: string, _at: unknown, moment: (m: string) => void) => {
      dragonCalls.push(`chip ${how}`);
      if (how === "fire") moment("breath");
      moment("crumble");
      return true;
    },
    mend: () => dragonCalls.push("mend"),
    // the long think, the look at the panel and a new beginning (subtasks 5 and 6)
    ponder: (example: string | null, paused: boolean) => dragonCalls.push(`ponder ${example} ${paused}`),
    stir: () => dragonCalls.push("stir"),
    glance: () => dragonCalls.push("glance"),
    reset: () => dragonCalls.push("reset"),
    dragon: { state: () => "lie", inspect: () => ({}) },
    // eslint-disable-next-line require-yield
    boundsAhead: function* () {
      return;
    },
    advance: () => false,
    dispose: () => dragonCalls.push("dispose"),
  }),
}));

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
  stand.nudge = false;
  stand.touch = null;
});

const world = () => document.querySelector('[data-slot="stage-world"] > canvas') as HTMLElement | null;
const shownPicture = () => JSON.parse(world()!.getAttribute("data-picture")!) as WorldPicture;
const panel = () => document.querySelector('[data-slot="task"]') as HTMLElement;
const part = (name: string) => document.querySelector(`[data-part="${name}"]`) as HTMLElement | null;
const press = (name: string) => screen.getByRole("button", { name });
// a house is built by choosing one of the numbers under the question (the owner, 23.12.2026), never by typing
const choices = () => Array.from(document.querySelectorAll<HTMLButtonElement>("[data-choice]"));
const answer = (value: number) => {
  const button = choices().find((choice) => choice.getAttribute("data-choice") === String(value));
  expect(button, `the number ${value} among ${choices().map((c) => c.textContent).join(", ")}`).toBeTruthy();
  fireEvent.click(button!);
};
/** a wrong number of those shown */
const miss = (right: number) => {
  const button = choices().find((choice) => choice.getAttribute("data-choice") !== String(right))!;
  fireEvent.click(button);
};
/** the house in hand as the record of the device holds it: after a slip its example was replaced, so the lesson is built from the examples of the run */
const inHand = (spec: Parameters<typeof buildLesson>[0], seed: number, key: string) => {
  // before the first answer nothing is kept yet: the house is the one of its seed, at its first step
  const run = parseProgress(useStore.getState().progress[PROGRESS_NAME]).open[key] as { tasks: readonly string[]; step: number } | undefined;
  const lesson = run ? buildLesson(spec, seed, run.tasks) : buildLesson(spec, seed);
  return { lesson, step: lesson.steps[run?.step ?? 0] };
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

  it("offers four numbers, the right one among them, none twice and none below zero, under the question, and no field to type in", async () => {
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    for (const step of builtA.steps) {
      const shown = choices().map((choice) => Number(choice.getAttribute("data-choice")));
      expect(shown, `step ${step.index + 1}`).toHaveLength(4);
      expect(shown).toContain(step.answer);
      expect(new Set(shown).size).toBe(4);
      for (const value of shown) expect(value).toBeGreaterThanOrEqual(0);
      expect(screen.queryByRole("textbox")).toBeNull();
      expect(screen.getByRole("group", { name: ru.task.answer }).contains(choices()[0])).toBe(true);
      answer(step.answer);
      // once the part stands, no number can be chosen again
      for (const choice of choices()) expect(choice.disabled).toBe(true);
      fireEvent.click(press(ru.task.next));
    }
  });

  it("builds nothing on a wrong number and brings another example for the same part, and on a right answer stands the blocks h + 1 to N one after another, under the record N - h", async () => {
    const key = `addition/house/a?${SEED}`;
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    for (let at = 0; at < builtA.steps.length; at++) {
      const first = inHand(HOUSES.addition.a, SEED, key);
      expect(first.step.index).toBe(at);
      expect(numbersOf(shownPicture())).toEqual([]);
      // a slip: the part is not built, the example of the step is another one, and what stands is what stood
      miss(first.step.answer);
      const { lesson, step } = inHand(HOUSES.addition.a, SEED, key);
      expect(step.index).toBe(at);
      expect(lesson.ids[step.taskIndex], `step ${at + 1}`).not.toBe(first.lesson.ids[first.step.taskIndex]);
      expect(lesson.ids.slice(0, step.taskIndex)).toEqual(first.lesson.ids.slice(0, first.step.taskIndex));
      expect(shownPicture()).toEqual(worldPicture(step.before));
      expect(numbersOf(shownPicture())).toEqual([]);
      expect(part("condition")!.textContent).toBe(say("a", "ru", step.condition.id, step.condition.values));
      expect(panel().textContent).toContain(ru.task.feedback.another);
      const { n, h } = lesson.tasks[step.taskIndex].numbers;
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
    expect(panel().querySelector("h2")!.textContent).toBe(ru.task.done.house.title);
  });

  it("after five wrong answers: the first three cost nothing, the fourth and fifth chip blocks off what stands above the foot, the hint opens as words and a frame of dots with h dotted and does not show the answer, the right answer only mends the house, and the next right answer builds the part", async () => {
    const key = `addition/house/a?${SEED}`;
    // the run the device keeps: the dragon's chips are in it (the house of addition has every example hard: a chip at every slip from the fourth on, 26.12.2026)
    const kept = () => parseProgress(useStore.getState().progress[PROGRESS_NAME]).open[key] as { chipped?: number; feedback: string | null; phase: string; step: number };
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    let mendedAlone = 0;
    for (let at = 0; at < builtA.steps.length; at++) {
      const off: number[] = [];
      for (let i = 0; i < 5; i++) {
        miss(inHand(HOUSES.addition.a, SEED, key).step.answer);
        off.push(kept().chipped ?? 0);
      }
      // (26.12.2026: the frame above its foot may go too, so the first part has chips as well, three blocks of the frame each; before, nothing was chipped there)
      if (at === 0) expect(off, "the frame on the first part").toEqual([0, 0, 0, 3, 6]);
      else {
        expect(off.slice(0, 3), `step ${at + 1}`).toEqual([0, 0, 0]);
        expect(off[3], `step ${at + 1}`).toBeGreaterThan(0);
        expect(off[4], `step ${at + 1}`).toBeGreaterThan(off[3]);
      }
      const { lesson, step } = inHand(HOUSES.addition.a, SEED, key);
      const { h } = lesson.tasks[step.taskIndex].numbers;
      expect(part("hint")).toBeNull();
      fireEvent.click(press(ru.task.hint));
      const hint = part("hint")!;
      expect(hint.textContent).toContain(say("a", "ru", step.hint.id, step.hint.values));
      expect(hint.querySelector('[data-slot="dots"]')!.textContent!.split("●").length - 1).toBe(h);
      // nothing the child can read says the answer, but the numbers to choose from: the numbers of the words are those the task gives, and ten
      const given = Object.values(step.hint.values ?? {});
      expect(Object.keys(step.hint.values ?? {}), `step ${step.index + 1}`).not.toContain(step.asks);
      const read = [part("condition")!.textContent, part("question")!.textContent, hint.textContent].join(" ");
      for (const found of read.match(/\d+/g)!.map(Number)) expect([10, ...given], `step ${step.index + 1}`).toContain(found);
      answer(step.answer);
      if (kept().feedback === "repaired") {
        // mended: the blocks are back, the part is not built, and another example of the same part is asked
        mendedAlone++;
        expect(kept()).toMatchObject({ phase: "asking", step: at });
        expect(kept().chipped ?? 0).toBe(0);
        expect(panel().textContent).toContain(ru.task.feedback.repaired);
        expect(screen.queryByRole("button", { name: ru.task.next })).toBeNull();
        const another = inHand(HOUSES.addition.a, SEED, key);
        expect(another.lesson.ids[at]).not.toBe(lesson.ids[at]);
        answer(another.step.answer);
      } else {
        // only where no other example at all can come does the right answer mend and build at once (an example asked before comes back when no fresh one is left, 26.12.2026)
        expect(kept().feedback, `step ${at + 1}`).toBe("right");
      }
      expect(kept()).toMatchObject({ phase: "solved", step: at });
      expect(kept().chipped ?? 0).toBe(0);
      fireEvent.click(press(ru.task.next));
    }
    expect(mendedAlone).toBeGreaterThanOrEqual(4);
    expect(panel().querySelector("h2")!.textContent).toBe(ru.task.done.house.title);
  });

  it("brings at every slip, the fourth and on too, another example whole: its picture, its words and its numbers to choose from, the right one not on the button just pressed", async () => {
    const key = `addition/house/a?${SEED}`;
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    answer(builtA.steps[0].answer);
    fireEvent.click(press(ru.task.next));
    for (let i = 0; i < 7; i++) {
      const was = inHand(HOUSES.addition.a, SEED, key);
      const buttons = choices();
      const wrongAt = buttons.findIndex((b, n) => b.getAttribute("data-choice") !== String(was.step.answer) && n >= i % 3);
      const at = wrongAt >= 0 ? wrongAt : buttons.findIndex((b) => b.getAttribute("data-choice") !== String(was.step.answer));
      fireEvent.click(buttons[at]);
      const now = inHand(HOUSES.addition.a, SEED, key);
      expect(now.lesson.ids[1], `slip ${i + 1}`).not.toBe(was.lesson.ids[1]);
      // the picture of the new example (from the fourth slip on the dragon's chips are marked in it too: compared without them)
      const unmarked = shownPicture().map((w) => {
        if (w.word !== "build") return w;
        const plain: Record<string, unknown> = { ...w };
        for (const mark of ["chipped", "charred", "mended"]) delete plain[mark];
        return plain;
      });
      expect(unmarked).toEqual(worldPicture(now.step.before));
      expect(part("condition")!.textContent).toBe(say("a", "ru", now.step.condition.id, now.step.condition.values));
      const shown = choices().map((b) => Number(b.getAttribute("data-choice")));
      expect(shown).toContain(now.step.answer);
      expect(shown[at], `slip ${i + 1}`).not.toBe(now.step.answer);
      expect(panel().textContent).toContain(i < 3 ? ru.task.feedback.another : ru.task.feedback.advice);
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

  it("hands the world the red dragon after the page is up: the numbers can be chosen at once, and the dragon flies in, lies down and watches the blocks that grow", async () => {
    dragonCalls.length = 0;
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    // the numbers are there and can be pressed before the dragon has come (its code loads after the page)
    expect(choices().length).toBe(4);
    expect(choices().every((c) => !c.disabled)).toBe(true);
    await waitFor(() => expect(world()!.getAttribute("data-guests")).toBe("dragon"), { timeout: 3000 });
    expect(dragonCalls[0]).toBe("land");
    // (what the page tells the dragon after it is handed to the world comes in the effects that follow: waited for, not looked for in the same moment)
    await waitFor(() => expect(dragonCalls.some((c) => c.startsWith("watch ["))).toBe(true));
    expect(dragonCalls).not.toContain("puff");
    cleanup();
    expect(dragonCalls[dragonCalls.length - 1]).toBe("dispose");
  });

  it("tells the dragon where the building is to be touched, hands the world the building to sway, and calms a gesture at an answer, the numbers always pressable", async () => {
    dragonCalls.length = 0;
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    await waitFor(() => expect(world()!.getAttribute("data-guests")).toBe("dragon"), { timeout: 3000 });
    // the first part: a point to touch, no block to nudge yet (none on the first part); the building's things are handed to the world
    await waitFor(() => expect(dragonCalls).toContain("aim [true,false]"));
    expect(Number(world()!.getAttribute("data-touch"))).toBeGreaterThan(0);
    answer(builtA.steps[0].answer);
    expect(dragonCalls).toContain("calm");
    fireEvent.click(press(ru.task.next));
    // a part was finished: one of its blocks may be nudged now
    await waitFor(() => expect(dragonCalls).toContain("aim [true,true]"));
    expect(choices().every((c) => !c.disabled)).toBe(true);
  });

  it("has the dragon nudge a block out at a slip that costs nothing, and the right answer after it pushes the block back and builds the part", async () => {
    dragonCalls.length = 0;
    stand.nudge = true;
    const key = `addition/house/a?${SEED}`;
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    await waitFor(() => expect(world()!.getAttribute("data-guests")).toBe("dragon"), { timeout: 3000 });
    answer(builtA.steps[0].answer);
    fireEvent.click(press(ru.task.next));
    await waitFor(() => expect(dragonCalls).toContain("aim [true,true]"));
    // the first slip on the second part: a strong gesture of the first step, here a nudge, and the block is out
    miss(inHand(HOUSES.addition.a, SEED, key).step.answer);
    expect(dragonCalls).toContain("react strong");
    await waitFor(() => expect(world()!.getAttribute("data-out")).not.toBe("null"));
    const { step } = inHand(HOUSES.addition.a, SEED, key);
    dragonCalls.length = 0;
    answer(step.answer);
    // the right answer: the block goes back in, the dragon is told it is back, and the part grows
    await waitFor(() => expect(world()!.getAttribute("data-out")).toBe("null"));
    expect(dragonCalls).toContain("shiftDone");
    expect(dragonCalls).not.toContain("mend");
    expect(shownPicture()).toEqual(worldPicture(step.after));
    expect(parseProgress(useStore.getState().progress[PROGRESS_NAME]).open[key]).toMatchObject({ phase: "solved", step: 1 });
  });

  it("tells the dragon every answer: a slip that costs nothing is a strong gesture, a chip by the paw and then by fire, a look at the panel when the example stays, and the mend at the right answer", async () => {
    dragonCalls.length = 0;
    const key = `addition/house/a?${SEED}`;
    const kept = () => parseProgress(useStore.getState().progress[PROGRESS_NAME]).open[key] as { chipped?: number; feedback: string | null };
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    await waitFor(() => expect(world()!.getAttribute("data-guests")).toBe("dragon"), { timeout: 3000 });
    answer(builtA.steps[0].answer);
    fireEvent.click(press(ru.task.next));
    const seen: string[][] = [];
    let stuck = 0;
    for (let i = 0; i < 5; i++) {
      dragonCalls.length = 0;
      miss(inHand(HOUSES.addition.a, SEED, key).step.answer);
      if (["almost", "advice"].includes(kept().feedback ?? "")) stuck++;
      seen.push(dragonCalls.filter((c) => /^(react|chip|glance|mend|calm)/.test(c)));
    }
    // the house of addition has every example hard: three slips that cost nothing, then two chips (by the paw, then by fire); every answer calms what went on first
    for (const calls of seen) expect(calls[0]).toBe("calm");
    expect(seen.slice(0, 3).map((c) => c.filter((x) => x.startsWith("react") || x.startsWith("chip")))).toEqual([["react strong"], ["react strong"], ["react strong"]]);
    expect(seen[3].filter((x) => x.startsWith("react") || x.startsWith("chip"))).toEqual(["chip paw"]);
    expect(seen[4].filter((x) => x.startsWith("react") || x.startsWith("chip"))).toEqual(["chip fire"]);
    // after three slips told "another" the slips are told as in a lesson, the hint pointed to (the example is replaced still, 26.12.2026): the dragon looks at the panel at each then
    expect(stuck).toBeGreaterThan(0);
    expect(seen.flat().filter((c) => c === "glance")).toHaveLength(stuck);
    expect(kept().chipped).toBeGreaterThan(0);
    dragonCalls.length = 0;
    answer(inHand(HOUSES.addition.a, SEED, key).step.answer);
    expect(dragonCalls).toContain("mend");
    expect(dragonCalls.filter((c) => c.startsWith("react") || c.startsWith("chip"))).toEqual([]);
  });

  it("tells the dragon the example in hand for the long think, holds the count while the hint is open, and stirs it at every touch and press of the page", async () => {
    dragonCalls.length = 0;
    const key = `addition/house/a?${SEED}`;
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    await waitFor(() => expect(world()!.getAttribute("data-guests")).toBe("dragon"), { timeout: 3000 });
    const first = `1|${buildLesson(HOUSES.addition.a, SEED).ids[0]}`;
    await waitFor(() => expect(dragonCalls).toContain(`ponder ${first} false`));
    fireEvent.pointerDown(document.body);
    fireEvent.keyDown(document.body, { key: "Tab" });
    expect(dragonCalls.filter((c) => c === "stir")).toHaveLength(2);
    // a slip brings another example: the count begins again for it
    miss(inHand(HOUSES.addition.a, SEED, key).step.answer);
    const other = inHand(HOUSES.addition.a, SEED, key);
    expect(dragonCalls).toContain(`ponder 1|${other.lesson.ids[0]} false`);
    fireEvent.click(press(ru.task.hint));
    expect(dragonCalls.at(-1)).toBe(`ponder 1|${other.lesson.ids[0]} true`);
    // the answer is in: no example is thought over till the next
    answer(other.step.answer);
    expect(dragonCalls.filter((c) => c.startsWith("ponder")).at(-1)).toMatch(/^ponder null /);
  });

  it("resets the dragon on 'Сначала': a block that was out is in its place at once, with no slide, and nothing is chipped", async () => {
    dragonCalls.length = 0;
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    await waitFor(() => expect(world()!.getAttribute("data-guests")).toBe("dragon"), { timeout: 3000 });
    solveAll(builtA);
    const snap = Number(world()!.getAttribute("data-snap"));
    dragonCalls.length = 0;
    fireEvent.click(press(ru.task.restart));
    await waitFor(() => expect(dragonCalls).toContain("reset"));
    expect(Number(world()!.getAttribute("data-snap"))).toBe(snap + 1);
    expect(world()!.getAttribute("data-out")).toBe("null");
    expect(dragonCalls).not.toContain("mend");
    expect(dragonCalls.filter((c) => c.startsWith("chip"))).toEqual([]);
    expect(panel().getAttribute("data-step")).toBe("1");
  });

  it("has the dragon lying there at once for a reader who asked for less motion", async () => {
    dragonCalls.length = 0;
    await act(async () => {
      useStore.getState().setReducedMotion(true);
    });
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    await waitFor(() => expect(world()!.getAttribute("data-guests")).toBe("dragon"), { timeout: 3000 });
    expect(dragonCalls[0]).toBe("lie");
    expect(dragonCalls).not.toContain("land");
  });
});

// 26.12.2026: the dragon was not seen to break anything in a house gone on with from its middle. a house taken up again, from a run kept on this page or
// from one kept before the dragon came (no field of its own in it), chips as a house begun here: the engine counts the blocks off, the world is told them and the dragon chips
describe("A house taken up again in the middle", () => {
  const HOUSE_CASES = [
    ["addition", HOUSES.addition.a],
    ["multiplication", HOUSES.multiplication.a],
  ] as const;
  const keptOf = (key: string) => parseProgress(useStore.getState().progress[PROGRESS_NAME]).open[key] as { chipped?: number; step: number } | undefined;
  /** the blocks the world is told are off: the marks of the dragon in the building words of the picture it draws */
  const shownOff = () => shownPicture().reduce((sum, w) => sum + (w.word === "build" ? (w.chipped?.length ?? 0) : 0), 0);
  /** five slips on the part in hand, with the blocks off after each */
  const fiveSlips = (spec: Parameters<typeof buildLesson>[0], key: string) =>
    Array.from({ length: 5 }, () => {
      miss(inHand(spec, SEED, key).step.answer);
      return keptOf(key)?.chipped ?? 0;
    });
  const dragonIn = () => waitFor(() => expect(world()!.getAttribute("data-guests")).toBe("dragon"), { timeout: 3000 });

  it("chips at every part but the first of both houses, on many seeds, taken up from a run with none of the dragon's fields: the blocks off are named in the picture", () => {
    const failures: string[] = [];
    for (const [topic, spec] of HOUSE_CASES) {
      for (let seed = 1; seed <= 12; seed++) {
        const built = buildLesson(spec, seed);
        for (let at = 1; at < built.steps.length; at++) {
          const key = `${topic}/house/a?${seed}`;
          const old = { seed, step: at, phase: "asking", wrong: 0, hintShown: false, hinted: [], slipped: [], tasks: built.ids, feedback: null };
          let { lesson, run } = resume({ version: 1, open: { [key]: old as never }, done: {} }, key, spec, { seed, freshSeed: 1 });
          for (let i = 0; i < 5; i++) {
            const step = lesson.steps[run.step];
            ({ lesson, run } = engineAnswer(spec, lesson, run, String(step.answer + 1)));
          }
          const view = viewOf(lesson, run);
          if (view.phase === "finished") continue;
          const picture = worldPicture(view.picture);
          const queue = chipQueueOf(picture, builtBlocks(lesson, view.position.task - 1));
          const off = markBlocks(picture, { chipped: queue.slice(0, view.chipped) }).reduce((sum, w) => sum + (w.word === "build" ? (w.chipped?.length ?? 0) : 0), 0);
          if (view.chipped === 0 || off !== view.chipped) failures.push(`${topic} seed ${seed} step ${at + 1}: engine ${view.chipped}, picture ${off}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  for (const [topic, spec] of HOUSE_CASES) {
    it(`chips the house of ${topic} after a reload in the middle as it would have without one`, async () => {
      const key = `${topic}/house/a?${SEED}`;
      const built = buildLesson(spec, SEED);
      await open(`/topics/${topic}/house/a?seed=${SEED}`);
      await ready();
      for (const step of built.steps.slice(0, 3)) {
        answer(step.answer);
        fireEvent.click(press(ru.task.next));
      }
      cleanup();
      dragonCalls.length = 0;
      await open(`/topics/${topic}/house/a?seed=${SEED}`);
      await ready();
      await dragonIn();
      expect(panel().getAttribute("data-step")).toBe("4");
      const off = fiveSlips(spec, key);
      expect(Math.max(...off), `${topic}: ${off.join(", ")}`).toBeGreaterThan(0);
      expect(dragonCalls.filter((c) => c.startsWith("chip")).length).toBeGreaterThan(0);
      await waitFor(() => expect(shownOff()).toBe(keptOf(key)?.chipped ?? 0));
    });

    it(`chips the house of ${topic} taken up from a run kept before the dragon came, with none of its fields, at the address of the topic's page (no seed)`, async () => {
      // the house as the topic's page opens it, with no seed in the address: the run kept under the house alone
      const key = `${topic}/house/a`;
      const built = buildLesson(spec, SEED);
      // a run kept before the dragon came: no chips, no mending, nothing of the dragon
      const old = { seed: SEED, step: 3, phase: "asking", wrong: 0, hintShown: false, hinted: [], slipped: [], tasks: built.ids, feedback: null };
      await act(async () => {
        useStore.getState().setProgress(PROGRESS_NAME, { version: 1, open: { [key]: old }, done: {} });
      });
      dragonCalls.length = 0;
      await open(`/topics/${topic}/house/a`);
      await ready();
      await dragonIn();
      expect(panel().getAttribute("data-step")).toBe("4");
      expect(shownPicture()).toEqual(worldPicture(built.steps[3].before));
      const off = fiveSlips(spec, key);
      expect(Math.max(...off), `${topic}: ${off.join(", ")}`).toBeGreaterThan(0);
      expect(dragonCalls.filter((c) => c.startsWith("chip")).length).toBeGreaterThan(0);
      await waitFor(() => expect(shownOff()).toBe(keptOf(key)?.chipped ?? 0));
    });
  }
});

describe("The end of a house of addition and subtraction", () => {
  it("keeps the dragon lying at the end, watching the whole house, with one breath of smoke", async () => {
    dragonCalls.length = 0;
    await open(`/topics/addition/house/a?seed=${SEED}`);
    await ready();
    await waitFor(() => expect(world()!.getAttribute("data-guests")).toBe("dragon"), { timeout: 3000 });
    solveAll(builtA);
    expect(panel().querySelector("h2")!.textContent).toBe(ru.task.done.house.title);
    expect(world()!.getAttribute("data-guests")).toBe("dragon");
    expect(dragonCalls.filter((c) => c === "puff")).toHaveLength(1);
    // the last point it watches is the middle of the whole house of the finale
    const finale = houseFinale("a", SEED);
    const box = extentOf(finale)!;
    const middle = [(box.x[0] + box.x[1]) / 2, (box.y[0] + box.y[1]) / 2, (box.z[0] + box.z[1]) / 2];
    expect(dragonCalls.filter((c) => c.startsWith("watch ")).at(-1)).toBe(`watch ${JSON.stringify(middle)}`);
    expect(dragonCalls).not.toContain("dispose");
  });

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
  it("goes through seven and eight tasks: the count, the end and the code of the end are of the house, and none is fixed", async () => {
    const addsub = await import("@/lessons/topics/house-addsub");
    const mult = await import("@/lessons/topics/house-mult");
    const registry = HOUSES as Record<string, { a: unknown; b: unknown }>;
    const specs = { 7: mult.houseSpecOf("b"), 8: addsub.houseSpecOf("b") } as const;
    for (const count of [7, 8] as const) {
      const spec = specs[count];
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
