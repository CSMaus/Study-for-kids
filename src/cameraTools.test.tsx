import axe from "axe-core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useContext } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorldFrame } from "@/components/WorldFrame";
import { LONG_PRESS_MS, TIP_SHOWN_MS } from "@/components/CameraTools";
import i18n from "@/i18n";
import { STORE_KEY, loadStored, parseStored, useStore } from "@/lib/store";
import en from "@/locales/en/common.json";
import fr from "@/locales/fr/common.json";
import ko from "@/locales/ko/common.json";
import ru from "@/locales/ru/common.json";
import { CameraControlContext } from "@/world/cameraContext";
import { NARROW_PAGE, TOOLS_BAND } from "@/world/cameras";
import { stageCss, TOOLS_ROOM, TOUCH_SIZE } from "../ui-kit/config/pixel_art_cute/stage.ts";

/**
 * the panel of the camera's tools on a screen with a world (43-camera.md): its two tools and the button that brings the
 * camera home, their names and their state "chosen", the tip tied to each, the tool kept in the settings, and the time of
 * the tip on a screen that cannot point. the world itself needs WebGL, which a test has not got: a stand-in canvas reads
 * what the page tells the world through the context, as the world does.
 */

const catalogues = { ru, en, fr, ko } as const;

function Probe() {
  const camera = useContext(CameraControlContext);
  return <canvas role="img" aria-label="world" tabIndex={0} data-tool={camera.tool} data-recall={camera.recall} aria-describedby={camera.describedBy} />;
}

const show = (screenName: "build" | "lesson" = "lesson") => render(<WorldFrame screen={screenName}><Probe /></WorldFrame>);
const world = () => screen.getByRole("img", { name: "world" });
const button = (name: string) => screen.getByRole("button", { name });
const itemOf = (name: string) => button(name).closest('[data-slot="tool-item"]') as HTMLElement;

const pointing = (can: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: can && query === "(hover: hover)", media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }));

beforeEach(async () => {
  window.localStorage.clear();
  useStore.setState({ settings: { lang: null, reducedMotion: null } });
  pointing(true);
  await act(() => i18n.changeLanguage("ru"));
});

afterEach(async () => {
  cleanup();
  vi.useRealTimers();
  await act(() => i18n.changeLanguage("ru"));
});

describe("The panel of the camera's tools", () => {
  it("has the two tools and the button that brings the view back, each with its name and a caption under its picture", () => {
    show();
    expect(screen.getByRole("toolbar", { name: "Камера" })).toBeTruthy();
    for (const [name, caption] of [["Перемещение", "Двигать"], ["Вращение", "Вращать"], ["Вернуть вид", "Вид"]]) {
      const b = button(name);
      expect(b.querySelector('[data-part="icon"] svg'), name).toBeTruthy();
      expect(b.querySelector('[data-part="caption"]')?.textContent, name).toBe(caption);
    }
  });

  it("holds the tip of each button word for word, tied to its button", () => {
    show();
    const tips: Record<string, string> = {
      Перемещение: "Двигай мир: веди пальцем или мышью, и земля поедет следом",
      Вращение: "Поворачивай мир: веди пальцем или мышью, и камера обойдёт вокруг",
      "Вернуть вид": "Поставить камеру как в начале",
    };
    for (const [name, text] of Object.entries(tips)) {
      const id = button(name).getAttribute("aria-describedby") as string;
      const tip = document.getElementById(id) as HTMLElement;
      expect(tip.getAttribute("role"), name).toBe("tooltip");
      expect(tip.textContent, name).toBe(text);
    }
  });

  it("has exactly one tool chosen at a time, told by the state `pressed` and not by colour alone, and none for the button that only does something", () => {
    show();
    expect(button("Вращение").getAttribute("aria-pressed")).toBe("true");
    expect(button("Перемещение").getAttribute("aria-pressed")).toBe("false");
    expect(button("Вернуть вид").hasAttribute("aria-pressed")).toBe(false);
    fireEvent.click(button("Перемещение"));
    expect(button("Перемещение").getAttribute("aria-pressed")).toBe("true");
    expect(button("Вращение").getAttribute("aria-pressed")).toBe("false");
    expect(screen.getAllByRole("button").filter((b) => b.getAttribute("aria-pressed") === "true")).toHaveLength(1);
    // the sheet sinks and underlines the chosen one
    const rule = stageCss.split('[data-slot="tool"][aria-pressed="true"] {')[1].split("}")[0];
    expect(rule).toContain("transform: translate");
    expect(stageCss).toMatch(/\[aria-pressed="true"\] \[data-part="caption"\] \{ text-decoration: underline/);
  });

  it("gives the world the tool, and the text of its keys, through the context", () => {
    show();
    expect(world().getAttribute("data-tool")).toBe("rotate");
    fireEvent.click(button("Перемещение"));
    expect(world().getAttribute("data-tool")).toBe("pan");
    const keys = document.getElementById(world().getAttribute("aria-describedby") as string) as HTMLElement;
    expect(keys.textContent).toBe(ru.camera.keys);
  });

  it("brings the camera home with `reset view`, and leaves the chosen tool as it is", () => {
    show();
    fireEvent.click(button("Перемещение"));
    expect(world().getAttribute("data-recall")).toBe("0");
    fireEvent.click(button("Вернуть вид"));
    expect(world().getAttribute("data-recall")).toBe("1");
    expect(world().getAttribute("data-tool")).toBe("pan");
    expect(button("Перемещение").getAttribute("aria-pressed")).toBe("true");
  });

  it("is not there when the browser cannot draw the world, and not there without a world", () => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof original;
    show();
    expect(screen.queryByRole("toolbar")).toBeNull();
    cleanup();
    HTMLCanvasElement.prototype.getContext = original;
    render(<WorldFrame />);
    expect(screen.queryByRole("toolbar")).toBeNull();
  });
});

describe("The chosen tool", () => {
  it("is Moving in the sandbox and the village and Turning in the lesson and the house until the child chooses", () => {
    show("build");
    expect(world().getAttribute("data-tool")).toBe("pan");
    cleanup();
    show("lesson");
    expect(world().getAttribute("data-tool")).toBe("rotate");
  });

  it("is kept in the settings for the two kinds of screen apart, and found again by a new visit", () => {
    show("build");
    fireEvent.click(button("Вращение"));
    cleanup();
    show("lesson");
    // the lesson has not been chosen on: it still turns
    expect(world().getAttribute("data-tool")).toBe("rotate");
    fireEvent.click(button("Перемещение"));
    cleanup();
    expect(loadStored().settings.cameraTool).toEqual({ build: "rotate", lesson: "pan" });
    // the browser's record read again, as at a new visit, gives the same
    useStore.setState({ settings: parseStored(window.localStorage.getItem(STORE_KEY)).settings });
    show("build");
    expect(world().getAttribute("data-tool")).toBe("rotate");
    cleanup();
    show("lesson");
    expect(world().getAttribute("data-tool")).toBe("pan");
  });

  it("reads a record that holds nothing known, or a tool that is none, as not chosen", () => {
    const read = parseStored(JSON.stringify({ version: 1, settings: { lang: "en", cameraTool: { build: "fly", lesson: 3 } }, progress: {} }));
    expect(read.settings.cameraTool).toBeUndefined();
    expect(parseStored(JSON.stringify({ version: 1, settings: { cameraTool: { build: "pan" } }, progress: {} })).settings.cameraTool).toEqual({ build: "pan" });
  });
});

describe("The tip on a screen that cannot point", () => {
  it("shows by itself for a few seconds when a tool is chosen, and goes", () => {
    pointing(false);
    vi.useFakeTimers();
    show();
    expect(itemOf("Перемещение").getAttribute("data-open")).toBeNull();
    fireEvent.click(button("Перемещение"));
    expect(itemOf("Перемещение").getAttribute("data-open")).toBe("true");
    expect(itemOf("Вращение").getAttribute("data-open")).toBeNull();
    act(() => {
      vi.advanceTimersByTime(TIP_SHOWN_MS - 1);
    });
    expect(itemOf("Перемещение").getAttribute("data-open")).toBe("true");
    act(() => {
      vi.advanceTimersByTime(2);
    });
    expect(itemOf("Перемещение").getAttribute("data-open")).toBeNull();
    expect(TIP_SHOWN_MS).toBeGreaterThanOrEqual(3000);
    expect(TIP_SHOWN_MS).toBeLessThanOrEqual(5000);
  });

  it("shows again for a long press, without choosing what was pressed", () => {
    pointing(false);
    vi.useFakeTimers();
    show();
    fireEvent.pointerDown(button("Перемещение"));
    act(() => {
      vi.advanceTimersByTime(LONG_PRESS_MS + 1);
    });
    expect(itemOf("Перемещение").getAttribute("data-open")).toBe("true");
    fireEvent.pointerUp(button("Перемещение"));
    fireEvent.click(button("Перемещение"));
    expect(world().getAttribute("data-tool")).toBe("rotate");
    // a short press that follows chooses as it always does
    fireEvent.pointerDown(button("Перемещение"));
    fireEvent.pointerUp(button("Перемещение"));
    fireEvent.click(button("Перемещение"));
    expect(world().getAttribute("data-tool")).toBe("pan");
  });

  it("does not show by itself where the pointer can rest on a button, for there the pointer or the keyboard's focus shows it", () => {
    pointing(true);
    vi.useFakeTimers();
    show();
    fireEvent.click(button("Перемещение"));
    expect(itemOf("Перемещение").getAttribute("data-open")).toBeNull();
    const sheet = stageCss;
    expect(sheet).toContain('@media (hover: hover) {\n  [data-slot="tool-item"]:hover > [data-slot="tool-tip"] { visibility: visible; }');
    expect(sheet).toContain('[data-slot="tool-item"]:has(:focus-visible) > [data-slot="tool-tip"]');
  });
});

describe("The panel in the four languages", () => {
  it("has a name, a caption and a tip for each button, the same in the panel as in the catalogue", async () => {
    for (const [code, catalogue] of Object.entries(catalogues)) {
      await act(() => i18n.changeLanguage(code));
      show();
      for (const id of ["pan", "rotate", "reset"] as const) {
        const own = catalogue.camera[id];
        const b = button(own.name);
        expect(b.querySelector('[data-part="caption"]')?.textContent, `${code} ${id}`).toBe(own.caption);
        expect(document.getElementById(b.getAttribute("aria-describedby") as string)?.textContent, `${code} ${id}`).toBe(own.tip);
      }
      expect(screen.getByRole("toolbar", { name: catalogue.camera.tools })).toBeTruthy();
      cleanup();
    }
  });

  it("carries the tips of the task word for word in Russian", () => {
    expect(ru.camera.pan.tip).toBe("Двигай мир: веди пальцем или мышью, и земля поедет следом");
    expect(ru.camera.rotate.tip).toBe("Поворачивай мир: веди пальцем или мышью, и камера обойдёт вокруг");
    expect(ru.camera.reset.tip).toBe("Поставить камеру как в начале");
    expect([ru.camera.pan.caption, ru.camera.rotate.caption, ru.camera.reset.caption]).toEqual(["Двигать", "Вращать", "Вид"]);
    expect([ru.camera.pan.name, ru.camera.rotate.name, ru.camera.reset.name]).toEqual(["Перемещение", "Вращение", "Вернуть вид"]);
  });

  it("keeps a tip to a few lines in the narrowest room it has: the longest of the four, in a column of the sheet's width", () => {
    const longest = Math.max(...Object.values(catalogues).flatMap((c) => [c.camera.pan.tip.length, c.camera.rotate.tip.length, c.camera.reset.tip.length]));
    // a tip wraps (it is not cut) and is no wider than its sheet allows; at 16px a line of 260px holds about 28 signs, so even the longest is under five lines
    expect(stageCss).toContain("overflow-wrap: anywhere");
    expect(stageCss).toMatch(/\[data-slot="tool-tip"\] \{[^}]*width: max-content/);
    expect(longest).toBeLessThan(28 * 5);
  });
});

describe("The panel for fingers and readers", () => {
  it("makes every button no smaller than 44 by 44 pixels, in a row on a wide screen and in a column at the edge on a narrow one", () => {
    const rule = stageCss.split('[data-slot="tool"] {')[1].split("}")[0];
    expect(Number(/min-width: (\d+)px/.exec(rule)?.[1])).toBeGreaterThanOrEqual(44);
    expect(rule).toContain(`min-height: ${TOUCH_SIZE}px`);
    expect(TOUCH_SIZE).toBeGreaterThanOrEqual(44);
    expect(stageCss).toMatch(/\[data-slot="camera-tools"\] \{[^}]*flex-direction: row/);
    expect(stageCss).toMatch(/@media \(max-width: 899px\) \{[^@]*\[data-slot="camera-tools"\] \{[^}]*right: \d+px; flex-direction: column/);
  });

  it("fits in the band that the cameras of the lesson and the house keep clear, and the narrow page of the sheet is the world's", () => {
    expect(TOOLS_BAND).toBeGreaterThanOrEqual(TOOLS_ROOM);
    expect(NARROW_PAGE).toBe(899);
    expect(stageCss).toContain(`@media (max-width: ${NARROW_PAGE}px)`);
  });

  it("lets the browser keep the page still while a finger moves the world", () => {
    expect(stageCss).toMatch(/\[data-slot="stage-world"\] > canvas \{[^}]*touch-action: none/);
  });

  it("holds no violation of accessibility", async () => {
    show();
    const result = await axe.run(document.body, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
    expect(result.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.html).join(" ")}`)).toEqual([]);
  });
});
