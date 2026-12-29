/// <reference types="node" />
import { readFileSync } from "node:fs";
import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import axe from "axe-core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { emptyProgress } from "@/lessons/engine";
import type { Progress } from "@/lessons/engine";
import { PLOTS, builtOf, layoutOf, siteSizeOf } from "@/lessons/topics/plots";
import { PROGRESS_NAME } from "@/lib/lessons";
import { LANGUAGES } from "@/lib/site";
import { emptyStored, loadStored, useStore } from "@/lib/store";
import ru from "@/locales/ru/common.json";
import { createAppRouter } from "@/router";
import { describe as sceneOf } from "@/world/vocabulary";
import type { Picture, Tap } from "@/world/vocabulary";

/**
 * the village, the page of a theme and the sandbox (41-village.md, section 5). the world is drawn by WebGL, which a test has not
 * got: its place holds a stand-in that keeps what it was told, and the test touches it as a finger would.
 */

const world = vi.hoisted(() => ({
  props: null as null | {
    picture: unknown;
    camera: string;
    night?: boolean;
    label?: string;
    reducedMotion: boolean;
    onTap?: (tap: unknown) => void;
    onHover?: (tap: unknown) => void;
    highlight?: { cell: readonly number[]; tone: string };
    anchors?: { id: string; at: readonly number[] }[];
    onAnchors?: (spots: { id: string; x: number; y: number; visible: boolean }[]) => void;
  },
}));

vi.mock("@/world/World", async () => {
  const { createElement } = await import("react");
  return {
    World: (props: NonNullable<typeof world.props>) => {
      world.props = props;
      return createElement("canvas", { "data-camera": props.camera, role: "img", "aria-label": props.label });
    },
  };
});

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
  world.props = null;
  await act(() => i18n.changeLanguage("ru"));
});

afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await act(() => i18n.changeLanguage("ru"));
  window.localStorage.clear();
  useStore.setState(emptyStored());
});

/** the record in which these were finished, as the pages of the lessons and of the houses keep it */
function finished(...keys: [string, "lesson" | "house", number][]): Progress {
  const done: Record<string, { form: "lesson" | "house"; seed: number }> = {};
  for (const [key, form, seed] of keys) done[key] = { form, seed };
  return { ...emptyProgress(), done };
}
const keepProgress = (progress: Progress) => useStore.getState().setProgress(PROGRESS_NAME, progress);
const shown = () => world.props?.picture as Picture;
const shownScene = () => sceneOf(shown());
const tap = (value: Tap) => act(() => world.props?.onTap?.(value));
const press = (name: string) => act(() => void fireEvent.click(screen.getByRole("button", { name })));

describe("The village", () => {
  it("is the world with the plots of the themes beside a list of the same themes, and a way to the sandbox", async () => {
    await open("/village");
    expect(world.props?.camera).toBe("village");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(ru.site.name);
    const list = screen.getByRole("navigation", { name: ru.village.plots });
    const links = within(list).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual([`1. ${ru.topic.plot.addition}`, `2. ${ru.topic.plot.multiplication}`, `3. ${ru.topic.plot.division}`]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/topics/addition", "/topics/multiplication", "/topics/division"]);
    expect(screen.getByRole("link", { name: ru.pages.village.sandbox }).getAttribute("href")).toBe("/sandbox");
  });

  it("hangs the number and the name of each theme over its plots, where the world says the point lands, and opens the theme on a press, by touch or by keyboard", async () => {
    const router = await open("/village");
    expect(world.props?.anchors?.map((a) => a.id)).toEqual(["addition", "multiplication", "division"]);
    // nothing hangs until the world has said where the points land on the screen
    expect(document.querySelectorAll('[data-slot="stage-label"]')).toHaveLength(0);
    await act(async () =>
      world.props?.onAnchors?.([
        { id: "addition", x: 120.4, y: 80, visible: true },
        { id: "multiplication", x: 300, y: 90, visible: false },
      ]),
    );
    const labels = Array.from(document.querySelectorAll('[data-slot="stage-label"]')) as HTMLElement[];
    // a point behind the camera or out of the picture has no label, and the other keeps its place
    expect(labels.map((l) => l.textContent)).toEqual([`1. ${ru.topic.plot.addition}`]);
    expect(labels[0].tagName).toBe("BUTTON");
    expect(labels[0].style.getPropertyValue("--label-x")).toBe("120px");
    await act(async () => world.props?.onAnchors?.([{ id: "multiplication", x: 40, y: 50, visible: true }]));
    const second = screen.getByRole("button", { name: `2. ${ru.topic.plot.multiplication}` });
    await act(async () => void fireEvent.click(second));
    expect(router.state.location.pathname).toBe("/topics/multiplication");
  });

  it("names the themes over the plots in every language, and every label is a button with a name", async () => {
    await open("/village");
    await act(async () =>
      world.props?.onAnchors?.([
        { id: "addition", x: 10, y: 10, visible: true },
        { id: "multiplication", x: 90, y: 10, visible: true },
      ]),
    );
    for (const { code } of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      const names = Array.from(document.querySelectorAll('[data-slot="stage-label"]')).map((l) => l.textContent);
      expect(names, code).toEqual([`1. ${i18n.t("topic.plot.addition")}`, `2. ${i18n.t("topic.plot.multiplication")}`]);
    }
  });

  it("shows every plot marked and empty, and two lawns for the next themes, before anything is built", async () => {
    await open("/village");
    const plots = (shown() as { word: string; id: string; state: string }[]).filter((w) => w.word === "plot");
    expect(plots.map((p) => `${p.id}:${p.state}`)).toEqual(["addition:empty", "addition:empty", "multiplication:empty", "multiplication:empty", "division:empty", "division:empty", "lawn-3:lawn", "lawn-4:lawn"]);
    expect(shownScene().items.some((i) => i.kind === "block")).toBe(false);
  });

  it("has no night button, no lock, no count of days, no score, while nothing is built", async () => {
    await open("/village");
    expect(screen.queryByRole("button", { name: ru.village.night })).toBeNull();
    expect(document.querySelector('[data-slot="side"]')?.textContent).not.toMatch(/\d+ (дн|очк|балл)/);
    expect(document.querySelectorAll("[disabled], [aria-disabled='true']")).toHaveLength(0);
  });

  it("opens the page of a theme on a touch of its plot, on either of its sites, and nothing on a lawn, the ground or a thing", async () => {
    const router = await open("/village");
    await tap({ kind: "plot", id: "lawn-3" });
    await tap({ kind: "ground", cell: [0, 0] });
    await tap({ kind: "item", key: "block:stone:0,1,0", cell: [0, 0], normal: [0, 1, 0] });
    expect(router.state.location.pathname).toBe("/village");
    await tap({ kind: "plot", id: "multiplication" });
    expect(router.state.location.pathname).toBe("/topics/multiplication");
  });

  it("shows the house of the topic the child built, from the record, on the site of its house, and the other site and the other plot empty", async () => {
    keepProgress(finished(["addition/house/a?5", "house", 5]));
    await open("/village");
    const scene = shownScene();
    const blocks = scene.items.filter((i) => i.kind === "block");
    expect(blocks.length).toBeGreaterThan(0);
    // the house of the plot of addition stands on its first site, the back row, whole: its blocks are inside the site
    const layout = layoutOf(siteSizeOf(finished(["addition/house/a?5", "house", 5])));
    const [x, z] = layout.site(0, "a");
    expect(blocks.every((b) => Math.abs(b.at[0] - x) <= layout.size[0] / 2 && Math.abs(b.at[2] - z) <= layout.size[1] / 2)).toBe(true);
    // every site of every plot keeps its kerbs: two sites to a plot, eight kerbs to a site
    expect(scene.items.filter((i) => i.kind === "kerb").length).toBe(PLOTS.length * 2 * 8);
    expect(scene.night).toBe(false);
  });

  it("shows a house whose record holds the list of examples it was made of, and reads that list with it", async () => {
    keepProgress({ ...emptyProgress(), done: { "addition/house/a?5": { form: "house", seed: 5, examples: [{ key: "x:1", hinted: false }] } } });
    await open("/village");
    expect(builtOf(useStore.getState().progress[PROGRESS_NAME] as Progress, PLOTS[0])).toEqual([{ which: "a", seed: 5, examples: ["x:1"] }]);
    expect(shownScene().items.some((i) => i.kind === "block")).toBe(true);
  });

  it("seats the cats of the reward by the houses built, one to a house, by day and by night", async () => {
    keepProgress(finished(["addition/house/a?5", "house", 5], ["multiplication/house/b?8", "house", 8]));
    await open("/village");
    expect(shownScene().items.filter((i) => i.kind === "reward")).toHaveLength(2);
    expect(shownScene().night).toBe(false);
    await press(ru.village.night);
    expect(shownScene().items.filter((i) => i.kind === "reward")).toHaveLength(2);
    expect(shownScene().night).toBe(true);
    await press(ru.village.day);
    expect(shownScene().items.filter((i) => i.kind === "reward")).toHaveLength(2);
  });

  it("shows the same village the next day: the record is all it is made of", async () => {
    keepProgress(finished(["addition/house/a?5", "house", 5], ["multiplication/house/b?8", "house", 8]));
    await open("/village");
    const today = JSON.stringify(shown());
    cleanup();
    world.props = null;
    // a new visit knows nothing but what the browser's own storage holds, which is where yesterday left it
    useStore.setState(emptyStored());
    expect(useStore.getState().progress).toEqual({});
    useStore.setState(loadStored());
    await open("/village");
    expect(JSON.stringify(shown())).toBe(today);
  });

  it("offers the night once a house is built, shows the village by night on a press and by day on the next, and no night is asked of the world before", async () => {
    await open("/village");
    expect(world.props?.night).toBe(false);
    cleanup();
    keepProgress(finished(["multiplication/house/a?2", "house", 2]));
    await open("/village");
    expect(world.props?.night).toBe(false);
    await press(ru.village.night);
    expect(world.props?.night).toBe(true);
    expect(screen.queryByRole("button", { name: ru.village.night })).toBeNull();
    await press(ru.village.day);
    expect(world.props?.night).toBe(false);
    expect(screen.getByRole("button", { name: ru.village.night })).toBeTruthy();
  });

  it("passes the reader's wish for less motion to the world", async () => {
    await act(async () => useStore.getState().setReducedMotion(true));
    await open("/village");
    expect(world.props?.reducedMotion).toBe(true);
  });

  it("reaches every lesson and every house from the list when the browser cannot draw the world", async () => {
    const drawing = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() => null) as typeof drawing;
    try {
      const router = await open("/village");
      expect(screen.getByRole("region", { name: ru.world.label }).textContent).toContain(ru.world.unavailable.title);
      const hrefs: string[] = [];
      for (const plot of PLOTS) {
        const link = within(screen.getByRole("navigation", { name: ru.village.plots })).getByRole("link", { name: new RegExp(ru.topic.plot[plot.id as "addition"]) });
        await act(async () => void fireEvent.click(link));
        await router.load();
        expect(router.state.location.pathname).toBe(`/topics/${plot.id}`);
        for (const a of document.querySelectorAll('[data-slot="page"] a')) hrefs.push(a.getAttribute("href") as string);
        await act(async () => void (await router.navigate({ to: "/village" })));
      }
      for (const wanted of ["/topics/addition/lesson", "/topics/subtraction/lesson", "/topics/multiplication/lesson", "/topics/addition/house/a", "/topics/addition/house/b", "/topics/multiplication/house/a", "/topics/multiplication/house/b"]) {
        expect(hrefs, wanted).toContain(wanted);
      }
    } finally {
      HTMLCanvasElement.prototype.getContext = drawing;
    }
  });

  it("is named in every language, with no key of the catalogue showing", async () => {
    keepProgress(finished(["addition/house/a?5", "house", 5]));
    await open("/village");
    for (const { code } of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      const text = document.querySelector('[data-slot="side"]')?.textContent ?? "";
      expect(text, code).toContain(i18n.t("topic.plot.addition"));
      expect(text, code).toContain(i18n.t("village.night"));
      expect(/\b(village|topic|sandbox)\.[a-z]+/i.test(text), code).toBe(false);
    }
  });
});

describe("The page of a theme", () => {
  const tiles = () =>
    Array.from(document.querySelectorAll("[data-tile]")).map((t) => ({
      tile: (t as HTMLElement).dataset.tile,
      text: t.querySelector("a")?.textContent,
      href: t.querySelector("a")?.getAttribute("href"),
      done: t.querySelector('[data-slot="tag"]')?.textContent ?? null,
      note: t.querySelector('[data-part="tile-note"]')?.textContent ?? null,
    }));

  it("has the lessons of the plot, then the house of the lesson, then the house for home, and what the theme teaches in one line", async () => {
    await open("/topics/addition");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(ru.topic.plot.addition);
    expect(document.querySelector('[data-slot="lede"]')?.textContent).toBe(ru.topic.about.addition);
    // the tiles are numbered in the order of the work, each with its line that says what it is
    expect(tiles()).toEqual([
      { tile: "lesson", text: `1. Урок: ${ru.topic.lessonName.addition}`, href: "/topics/addition/lesson", done: null, note: "Здесь показано, как считать. Шаг за шагом." },
      { tile: "lesson", text: `2. Урок: ${ru.topic.lessonName.subtraction}`, href: "/topics/subtraction/lesson", done: null, note: "Здесь показано, как считать. Шаг за шагом." },
      { tile: "house-a", text: `3. ${ru.topic.tile.houseA}`, href: "/topics/addition/house/a", done: null, note: "Реши задачи и построй дом вместе со взрослым." },
      { tile: "house-b", text: `4. ${ru.topic.tile.houseB}`, href: "/topics/addition/house/b", done: null, note: "Этот дом ты строишь сам, дома." },
    ]);
  });

  it("numbers the tiles of a plot with one lesson from 1 to 3, and gives every tile a line in every language", async () => {
    await open("/topics/multiplication");
    expect(tiles().map((t) => t.text?.slice(0, 2))).toEqual(["1.", "2.", "3."]);
    for (const { code } of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      expect(tiles().map((t) => t.note), code).toEqual([i18n.t("topic.note.lesson"), i18n.t("topic.note.houseA"), i18n.t("topic.note.houseB")]);
      expect(tiles().every((t) => (t.note ?? "").trim().length > 0 && !/^topic\./.test(t.note ?? "")), code).toBe(true);
    }
  });

  it("is the same page at the address of the other lesson of the plot", async () => {
    await open("/topics/addition");
    const first = JSON.stringify(tiles());
    cleanup();
    const router = await open("/topics/subtraction");
    expect(router.state.location.pathname).toBe("/topics/subtraction");
    expect(JSON.stringify(tiles())).toBe(first);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(ru.topic.plot.addition);
  });

  it("has three tiles for multiplication, whose houses are its own", async () => {
    await open("/topics/multiplication");
    expect(tiles().map((t) => t.href)).toEqual(["/topics/multiplication/lesson", "/topics/multiplication/house/a", "/topics/multiplication/house/b"]);
    expect(document.querySelector('[data-slot="lede"]')?.textContent).toBe(ru.topic.about.multiplication);
  });

  it("marks what was finished, and only that, and shuts no tile", async () => {
    keepProgress(finished(["addition/lesson", "lesson", 1], ["addition/house/b?4", "house", 4]));
    await open("/topics/addition");
    expect(tiles().map((t) => t.done)).toEqual([ru.topic.done, null, null, ru.topic.done]);
    expect(document.querySelectorAll("[disabled], [aria-disabled='true']")).toHaveLength(0);
    expect(tiles().every((t) => t.href)).toBe(true);
  });

  it("says that a name the village has no plot for is not a page, and has the way back", async () => {
    await open("/topics/nowhere");
    expect(screen.getByRole("heading", { name: ru.state.notFound.title })).toBeTruthy();
    expect(screen.getByRole("link", { name: ru.nav.village }).getAttribute("href")).toBe("/");
  });

  it("has the way back to the village", async () => {
    await open("/topics/addition");
    expect(screen.getByRole("link", { name: ru.nav.village }).getAttribute("href")).toBe("/");
  });

  it("is written in every language, with no key of the catalogue showing", async () => {
    await open("/topics/addition");
    for (const { code } of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      expect(screen.getByRole("heading", { level: 1 }).textContent, code).toBe(i18n.t("topic.plot.addition"));
      expect(document.body.textContent, code).toContain(i18n.t("topic.tile.houseB"));
      expect(/\b(topic|village)\.[a-z]+/i.test(document.body.textContent ?? ""), code).toBe(false);
    }
  });
});

/** the sandbox opens on "Пример" (the owner, 23.12.2026); the free building is the tab beside it */
async function openBuild() {
  await open("/sandbox");
  const tab = screen.getByRole("tab", { name: "Строить" });
  await act(async () => {
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
  });
}

describe("The sandbox", () => {
  const wallLine = () => document.querySelector('[data-part="wall-line"]')?.textContent;
  const bedLine = () => document.querySelector('[data-part="bed-line"]')?.textContent;
  const blocks = () => shownScene().items.filter((i) => i.kind === "block");
  const flowers = () => shownScene().items.filter((i) => i.kind === "flower");

  it("opens with 16 blocks, 12 seeds, building, in stone, and the lines over the picture ask for a wall and a bed", async () => {
    await openBuild();
    expect(world.props?.camera).toBe("sandbox");
    expect(wallLine()).toBe("Запас: 16. Построй ровную стенку");
    expect(bedLine()).toBe("Семян 12. Посади ровную грядку");
    // over the picture stands the one short line; the rest is in the panel, so the picture is not covered and no text is said twice
    const over = document.querySelector('[data-slot="stage-say"]') as HTMLElement;
    expect(over.querySelector('[data-part="wall-line"]')).not.toBeNull();
    expect(over.querySelector('[data-part="bed-line"]')).toBeNull();
    expect(over.querySelector('[data-part="wall-hint"]')).toBeNull();
    expect(document.querySelector('[data-slot="side"] [data-part="bed-line"]')).not.toBeNull();
    expect(document.querySelectorAll('[data-part="bed-line"]')).toHaveLength(1);
    expect(document.querySelector('[data-part="left"]')?.textContent).toBe("Осталось: 16");
    expect(document.querySelector('[data-part="seeds"]')?.textContent).toBe("Семян: 12");
    expect(screen.getByRole("button", { name: ru.sandbox.modes.build }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: ru.sandbox.materials.stone }).getAttribute("aria-pressed")).toBe("true");
    expect(blocks()).toHaveLength(0);
  });

  it("frames the place under the mouse by what a press would do: green for a block, pink for a block to break, white for a flower, none where nothing would happen or the mouse has left", async () => {
    await openBuild();
    const hover = (value: Tap | null) => act(async () => world.props?.onHover?.(value));
    await hover({ kind: "ground", cell: [2, 1] });
    expect(world.props?.highlight).toEqual({ cell: [2, 1, 1], tone: "good" });
    await hover({ kind: "ground", cell: [2, 1] });
    await tap({ kind: "ground", cell: [2, 1] });
    expect(blocks()).toHaveLength(1);
    // breaking nothing on the bare ground changes nothing, so nothing is framed; the block is
    await press(ru.sandbox.modes.break);
    await hover({ kind: "ground", cell: [3, 1] });
    expect(world.props?.highlight).toBeUndefined();
    const block = blocks()[0];
    await hover({ kind: "item", key: block.key, cell: [2, 1], normal: [0, 1, 0] });
    expect(world.props?.highlight).toEqual({ cell: [2, 1, 1], tone: "warn" });
    await press(ru.sandbox.modes.plant);
    await hover({ kind: "ground", cell: [5, 3] });
    expect(world.props?.highlight).toEqual({ cell: [5, 3], tone: "soft" });
    await hover(null);
    expect(world.props?.highlight).toBeUndefined();
  });

  it("says in the child's words what the supply and the seeds are, and what a flat wall is until the wall is begun", async () => {
    await openBuild();
    expect(document.querySelector('[data-part="supply-note"]')?.textContent).toBe("Сколько блоков у тебя есть");
    expect(document.querySelector('[data-part="seeds-note"]')?.textContent).toBe("Сколько цветов можно посадить");
    expect(document.querySelector('[data-part="wall-hint"]')?.textContent).toBe("Ровная стенка: в каждом ряду блоков поровну.");
    // the note of the supply stands above the choice of the supply, and the note of the seeds above the count of the seeds
    const before = (first: string, second: string) => Boolean((document.querySelector(first) as Node).compareDocumentPosition(document.querySelector(second) as Node) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before('[data-part="supply-note"]', '[data-part="left"]')).toBe(true);
    expect(before('[data-part="seeds-note"]', '[data-part="seeds"]')).toBe(true);
    await press("2 на 8");
    expect(document.querySelector('[data-part="wall-hint"]')).toBeNull();
    await press(ru.sandbox.clear);
    expect(document.querySelector('[data-part="wall-hint"]')).not.toBeNull();
    for (const { code } of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      for (const part of ["supply-note", "seeds-note", "wall-hint"]) {
        const text = document.querySelector(`[data-part="${part}"]`)?.textContent ?? "";
        expect(text.trim().length, `${code} ${part}`).toBeGreaterThan(0);
        expect(text, `${code} ${part}`).not.toMatch(/^sandbox\./);
      }
    }
  });

  it("writes a thick wall as three numbers multiplied, height, blocks across and blocks deep: 2 · 4 · 2 = 16", async () => {
    await openBuild();
    for (const x of [0, 1, 2, 3]) for (const z of [0, 1]) await tap({ kind: "ground", cell: [x, z] });
    // the second layer is put on the faces of the first layer that look up
    for (const first of blocks()) await tap({ kind: "item", key: first.key, cell: [first.at[0], first.at[2]], normal: [0, 1, 0] });
    expect(blocks()).toHaveLength(16);
    expect(wallLine()).toBe("2 · 4 · 2 = 16");
    // the line is made of places of values and signs, and reads the same in every language
    for (const { code } of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      expect(wallLine(), code).toBe("2 · 4 · 2 = 16");
    }
  });

  it("offers the supplies 7, 12, 16, 18, 20 and 24, and for each the buttons of all the pairs of factors", async () => {
    await openBuild();
    const walls = () => Array.from(document.querySelectorAll('[data-part="walls"] button')).map((b) => b.textContent);
    expect(walls()).toEqual(["1 на 16", "2 на 8", "4 на 4"]);
    const expected: Record<number, string[]> = { 7: ["1 на 7"], 12: ["1 на 12", "2 на 6", "3 на 4"], 18: ["1 на 18", "2 на 9", "3 на 6"], 20: ["1 на 20", "2 на 10", "4 на 5"], 24: ["1 на 24", "2 на 12", "3 на 8", "4 на 6"] };
    for (const [supply, names] of Object.entries(expected)) {
      await press(supply);
      expect(walls(), supply).toEqual(names);
      expect(document.querySelector('[data-part="left"]')?.textContent).toBe(`Осталось: ${supply}`);
    }
  });

  it("builds a ready wall by a press: the picture holds the supply, and the line over it reads 2 ряда по 8 = 16", async () => {
    await openBuild();
    await press("2 на 8");
    expect(blocks()).toHaveLength(16);
    expect(wallLine()).toBe("2 ряда по 8 = 16");
    expect(document.querySelector('[data-part="left"]')?.textContent).toBe("Осталось: 0");
    await press("1 на 16");
    expect(wallLine()).toBe("1 ряд по 16 = 16");
    await press("4 на 4");
    expect(wallLine()).toBe("4 ряда по 4 = 16");
    await press(ru.sandbox.materials.planks);
    await press("1 на 16");
    expect(new Set(blocks().map((b) => (b as { material: string }).material))).toEqual(new Set(["planks"]));
  });

  it("returns a broken block to the supply, and asks whether the wall will be flat when the blocks are gone and it is not", async () => {
    await openBuild();
    await press("2 на 8");
    await press(ru.sandbox.modes.break);
    const top = blocks().find((b) => b.at[1] === 2)!;
    await tap({ kind: "item", key: top.key, cell: [top.at[0], top.at[2]], normal: [0, 1, 0] });
    expect(blocks()).toHaveLength(15);
    expect(document.querySelector('[data-part="left"]')?.textContent).toBe("Осталось: 1");
    expect(wallLine()).toBe("Поставлено 15 из 16");
    await press(ru.sandbox.modes.build);
    // the block goes elsewhere: the supply is used up and the wall is not flat
    await tap({ kind: "ground", cell: [10, 6] });
    expect(blocks()).toHaveLength(16);
    expect(wallLine()).toBe(ru.sandbox.line.question);
    await tap({ kind: "ground", cell: [11, 6] });
    expect(blocks()).toHaveLength(16);
  });

  it("puts a block on a touch of the ground in build mode, in the material chosen, and a block of the choice puts the mode back to building", async () => {
    await openBuild();
    await press(ru.sandbox.modes.plant);
    await press(ru.sandbox.materials.earth);
    expect(screen.getByRole("button", { name: ru.sandbox.modes.build }).getAttribute("aria-pressed")).toBe("true");
    await tap({ kind: "ground", cell: [2, 2] });
    expect(blocks().map((b) => [(b as { material: string }).material, ...b.at])).toEqual([["earth", 2, 1, 2]]);
    expect(wallLine()).toBe("1 ряд по 1 = 1");
  });

  it("plants flowers on a touch in plant mode, writes a flat bed by its rows, and returns a seed when a flower is broken", async () => {
    await openBuild();
    await press(ru.sandbox.modes.plant);
    for (const x of [0, 1, 2]) for (const z of [0, 1]) await tap({ kind: "ground", cell: [x, z] });
    expect(flowers()).toHaveLength(6);
    expect(bedLine()).toBe("Грядка: 2 ряда по 3 = 6");
    expect(document.querySelector('[data-part="seeds"]')?.textContent).toBe("Семян: 6");
    await press(ru.sandbox.modes.break);
    const flower = flowers().find((f) => f.at[0] === 2 && f.at[2] === 1)!;
    await tap({ kind: "item", key: flower.key, cell: [2, 1], normal: [0, 1, 0] });
    expect(bedLine()).toBe("Цветов на грядке: 5");
    expect(document.querySelector('[data-part="seeds"]')?.textContent).toBe("Семян: 7");
  });

  it("starts again with a new supply, and takes everything away on a press, keeping the supply", async () => {
    await openBuild();
    await press("2 на 8");
    await press(ru.sandbox.modes.plant);
    await tap({ kind: "ground", cell: [9, 6] });
    await press("24");
    expect(blocks()).toHaveLength(0);
    expect(flowers()).toHaveLength(0);
    expect(wallLine()).toBe("Запас: 24. Построй ровную стенку");
    await press("4 на 6");
    await press(ru.sandbox.clear);
    expect(blocks()).toHaveLength(0);
    expect(wallLine()).toBe("Запас: 24. Построй ровную стенку");
  });

  it("writes the lines in every language with the word for rows the number asks for", async () => {
    await openBuild();
    await press("2 на 8");
    for (const { code } of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      expect(wallLine(), code).toBe(i18n.t("sandbox.line.wall.few", { rows: 2, perRow: 8, total: 16 }));
      expect(wallLine(), code).toContain("16");
    }
  });

  it("gives the world the touch and leaves the page where it is: the picture never scrolls the page, and the kit's sheet holds the stage still", () => {
    const sheet = readFileSync("ui-kit/config/pixel_art_cute/stage.ts", "utf8");
    expect(sheet).toMatch(/\[data-slot="stage-world"\] > canvas \{[^}]*touch-action: none/);
    expect(sheet).toMatch(/\[data-slot="stage"\] \{[^}]*position: fixed[^}]*overflow: hidden[^}]*overscroll-behavior: none/);
  });

  it("keeps every button of the panel within reach on a phone: the panel scrolls inside itself and leaves the world its part of the screen", () => {
    const sheet = readFileSync("ui-kit/config/pixel_art_cute/stage.ts", "utf8");
    // the panel scrolls by itself, and under the world on a narrow screen it takes no more than 55% of the stage
    // (the sheet is source text, where the quotes of a selector may be written with a backslash)
    const quoted = sheet.replace(/\\"/g, '"');
    expect(quoted).toMatch(/\[data-slot="task"\], \[data-slot="side"\] \{[\s\S]{0,300}?overflow-y: auto/);
    expect(quoted).toMatch(/@media \(max-width: \$\{NARROW\}px\) \{[^@]*\[data-slot="side"\] \{[^}]*max-height: 55%/);
    expect(quoted).toMatch(/\[data-slot="stage-world"\] \{[^}]*flex: 1 1 auto[^}]*min-height: 0/);
  });

  it("has the way back to the village", async () => {
    await openBuild();
    expect(screen.getByRole("link", { name: ru.nav.village }).getAttribute("href")).toBe("/");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });
});

describe("The pages for keyboards and readers", () => {
  const check = async (when: string) => {
    const result = await axe.run(document.body, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
    expect(result.violations.map((v) => `${when}: ${v.id} ${v.nodes.map((n) => n.html).join(" ")}`), when).toEqual([]);
  };

  it("have no violation of accessibility: the village empty and built, a theme with its marks, the sandbox with a wall", async () => {
    await open("/village");
    await check("village");
    cleanup();
    keepProgress(finished(["addition/lesson", "lesson", 1], ["addition/house/a?5", "house", 5]));
    await open("/village");
    await check("village built");
    cleanup();
    await open("/topics/addition");
    await check("topic");
    cleanup();
    await openBuild();
    await press("2 на 8");
    await check("sandbox");
  });

  it("reach every control of the sandbox and the way to every theme with the keyboard: each is a button or a link with a name, none is left out of the tab order", async () => {
    for (const path of ["/village", "/sandbox", "/topics/addition"]) {
      await open(path);
      const controls = document.querySelectorAll('[data-slot="side"] a, [data-slot="side"] button, [data-slot="page"] a, [data-slot="page"] button');
      expect(controls.length, path).toBeGreaterThan(0);
      for (const control of controls) {
        expect(control.getAttribute("tabindex"), `${path} ${control.textContent}`).not.toBe("-1");
        expect((control.textContent ?? "").trim() || control.getAttribute("aria-label"), path).toBeTruthy();
      }
      cleanup();
    }
  });
});

// the keys a page of this file uses exist in every language
describe("The texts of the village, the theme and the sandbox", () => {
  it("are in all four languages, each a text of the language", () => {
    for (const { code } of LANGUAGES) {
      for (const key of ["village.plots", "village.night", "village.day", "topic.done", "topic.tile.houseA", "topic.tile.houseB", "sandbox.supply", "sandbox.clear", "sandbox.line.question"]) {
        expect(i18n.getFixedT(code)(key).trim(), `${code} ${key}`).not.toBe("");
        expect(i18n.getFixedT(code)(key), `${code} ${key}`).not.toBe(key);
      }
    }
  });
});
