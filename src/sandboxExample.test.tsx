import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import ru from "@/locales/ru/example.json";
import common from "@/locales/ru/common.json";
import { createAppRouter } from "@/router";

/**
 * the tab "Пример" of the sandbox: an example typed on the keys is shown step by step to its answer, a record that cannot be read has its place lit and is not scolded, the free
 * building is as it was. the world is drawn by WebGL, which a test has not got: its place holds a stand-in that keeps what it was told.
 */

const world = vi.hoisted(() => ({ props: null as null | { picture: unknown; camera: string; guests?: readonly unknown[]; onTap?: (tap: unknown) => void } }));

vi.mock("@/world/World", async () => {
  const { createElement } = await import("react");
  return {
    World: (props: NonNullable<typeof world.props>) => {
      world.props = props;
      return createElement("canvas", { "data-camera": props.camera, role: "img" });
    },
  };
});

async function open() {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: ["/sandbox"] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

const say = () => document.querySelector('[data-part="example-line"]')?.textContent;
const stepLine = () => document.querySelector('[data-part="step-line"]')?.textContent;
const field = () => document.querySelector('[data-slot="example-pad"][data-part="field"]') as HTMLElement;
const typeKeys = async (text: string) => {
  for (const key of text) await act(async () => fireEvent.keyDown(field(), { key }));
};
const press = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
const chooseTab = async () => {
  const tab = screen.getByRole("tab", { name: ru.tabs.example });
  await act(async () => {
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
  });
};

beforeAll(() => {
  vi.stubGlobal("scrollTo", () => {});
});
beforeEach(async () => {
  world.props = null;
  await act(() => i18n.changeLanguage("ru"));
});
afterEach(() => cleanup());

describe("The field of the example never calls up the keyboard of the system (the owner, 23.12.2026)", () => {
  /** whatever the field or the pad holds: no input, no text area, nothing that can be edited, and no role of a text box; the field reads its text aloud as it changes */
  const noSystemKeyboard = () => {
    const panel = document.querySelector('[data-slot="side"]') as HTMLElement;
    expect(panel.querySelectorAll("input, textarea, select, [contenteditable]:not([contenteditable='false'])")).toHaveLength(0);
    expect(panel.querySelectorAll('[role="textbox"], [role="searchbox"], [role="combobox"]')).toHaveLength(0);
    for (const f of panel.querySelectorAll('[data-slot="example-pad"][data-part="field"]')) {
      expect(f.getAttribute("role")).toBe("group");
      expect(f.getAttribute("aria-label")).toBeTruthy();
      expect(f.getAttribute("aria-live")).toBe("polite");
      expect(f.getAttribute("inputmode")).toBeNull();
    }
  };

  it("has no input in the panel, empty, typed, with its pad open, and with the sheet of the random examples open", async () => {
    await open();
    await chooseTab();
    noSystemKeyboard();
    await typeKeys("33-29");
    noSystemKeyboard();
    // the pad opens when the finger is lifted (on the click), so it never rises under the finger and takes the lift as a press of its key
    await act(async () => fireEvent.pointerDown(field(), { pointerType: "touch" }));
    expect(document.querySelector('[data-sheet="pad"]')).toBeNull();
    await act(async () => fireEvent.click(field()));
    expect(document.querySelector('[data-sheet="pad"]')).not.toBeNull();
    noSystemKeyboard();
    await press(ru.close);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: new RegExp(ru.settings) })));
    noSystemKeyboard();
  });

  it("puts the caret where the field is pressed and types there: 33−29 becomes 43+29 by the pad", async () => {
    await open();
    await chooseTab();
    await typeKeys("33-29");
    await act(async () => fireEvent.click(field()));
    const keys = document.querySelector('[data-sheet="pad"]') as HTMLElement;
    // one field, the same with the pad open and shut: the pad stands under it and has none of its own
    expect(keys.querySelector('[data-part="field"]')).toBeNull();
    const padField = field();
    const key = (name: string) => [...keys.querySelectorAll("button")].find((b) => b.textContent === name || b.getAttribute("aria-label") === name) as HTMLElement;
    // the caret before the first 3 (a press on the left half of it), then over it to the right
    const first = padField.querySelector('[data-part="char"][data-i="0"]') as HTMLElement;
    first.getBoundingClientRect = () => ({ left: 10, right: 20, top: 0, bottom: 20, width: 10, height: 20, x: 10, y: 0, toJSON: () => ({}) });
    await act(async () => fireEvent.click(padField, { clientX: 11 }));
    expect([...padField.querySelector('[data-part="text"]')!.children].findIndex((c) => c.getAttribute("data-part") === "caret")).toBe(0);
    await act(async () => fireEvent.click(key(ru.pad.right)));
    await act(async () => fireEvent.click(key(ru.pad.erase)));
    await act(async () => fireEvent.click(key("4")));
    await act(async () => fireEvent.click(key(ru.pad.right)));
    await act(async () => fireEvent.click(key(ru.pad.right)));
    await act(async () => fireEvent.click(key(ru.pad.erase)));
    await act(async () => fireEvent.click(key("+")));
    expect(padField.textContent).toBe("43+29");
    await act(async () => fireEvent.click(key(ru.pad.enter)));
    expect(say()).toBe("43 + 29 = ?");
  });

  it("moves the caret by the arrows of the keyboard and takes away the sign after it by Delete", async () => {
    await open();
    await chooseTab();
    await typeKeys("12+5");
    for (const key of ["ArrowLeft", "ArrowLeft", "Delete", "-"]) await act(async () => fireEvent.keyDown(field(), { key }));
    expect(field().textContent).toBe("12-5");
  });
});

describe("The tab of the example in the sandbox", () => {
  it("opens on the example, the first tab, with the free building beside it as before", async () => {
    await open();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([ru.tabs.example, ru.tabs.build]);
    expect(screen.getByRole("tab", { name: ru.tabs.example }).getAttribute("aria-selected")).toBe("true");
    expect(say()).toBe(ru.start);
    const build = screen.getByRole("tab", { name: ru.tabs.build });
    await act(async () => {
      fireEvent.mouseDown(build);
      fireEvent.click(build);
    });
    expect(screen.getByRole("button", { name: common.sandbox.modes.build })).toBeTruthy();
    expect(world.props?.camera).toBe("sandbox");
    await chooseTab();
    expect(say()).toBe(ru.start);
    expect(world.props?.picture).toEqual([]);
    expect(world.props?.camera).toBe("example");
  });

  it("shows a typed example step by step to its answer, with its line of words at the end", async () => {
    await open();
    await chooseTab();
    await typeKeys("12:3");
    expect(field().textContent).toContain("12:3");
    await act(async () => fireEvent.keyDown(field(), { key: "Enter" }));
    expect(say()).toBe("12 : 3 = ?");
    // both numbers are on the scene from the first step (both.ts)
    expect(stepLine()).toBe("Всего 12, частей 3: делим поровну");
    for (let n = 0; n < 20 && say()?.endsWith("?"); n++) await press(ru.next);
    expect(say()).toBe("12 : 3 = 4");
    // the check names both products (the owner, 23.12.2026)
    expect(stepLine()).toBe("12 : 3 = 4, потому что 3 · 4 = 12 и 4 · 3 = 12");
    // another way of the same example begins again from its first step
    await press(ru.other);
    expect(say()).toBe("12 : 3 = ?");
  });

  it("lights the place where a record goes wrong, and says what is wanted there", async () => {
    await open();
    await chooseTab();
    await typeKeys("7+a");
    await act(async () => fireEvent.keyDown(field(), { key: "Enter" }));
    // a letter is not typed into the field at all, so the record is not finished
    expect(document.querySelector('[data-part="fault"]')?.textContent).toBe(ru.faults.unfinished);
    expect(document.querySelector('[data-part="gap"]')).not.toBeNull();
    await typeKeys("5");
    expect(document.querySelector('[data-part="fault"]')).toBeNull();
  });

  it("draws a random example from the blocks ticked in the sheet, and says in short what they are", async () => {
    await open();
    await chooseTab();
    await press(ru.random);
    expect(say()).toMatch(/^\d+ [+\u2212] \d+ = \?$/);
    const settings = () => screen.getByRole("button", { name: new RegExp(ru.settings) });
    // the short line in a child's words (the owner, 23.12.2026)
    expect(settings().textContent).toContain("+ ответ до 20");
    // the sheet: the tab of multiplication, "all" switched on; addition and subtraction switched off; only multiplication is drawn then
    await act(async () => fireEvent.click(settings()));
    const sheet = () => screen.getByRole("dialog", { name: ru.settings });
    // the tab and its checks are pressed apart (the owner, 23.12.2026): the tab shows its tiles, the check chooses
    const tab = (name: string) => act(async () => fireEvent.click(screen.getByRole("button", { name })));
    const check = (op: "add" | "sub" | "mul" | "div") => screen.getByRole("checkbox", { name: ru.ranges.check.replace("{{op}}", ru.ranges.ops[op]) });
    const all = (key: "addSub" | "mul" | "div") => screen.getByRole("switch", { name: ru.ranges.allOf[key] });
    const checked = () => [...sheet().querySelectorAll('[role="checkbox"][aria-checked="true"]')].length;
    expect(checked()).toBe(2);
    // looking at multiplication chooses nothing
    await tab(ru.ranges.ops.mul);
    expect(checked()).toBe(2);
    expect(sheet().textContent).toContain(ru.ranges.ask.mul);
    // its check, with nothing of it ticked, chooses it whole: what is lit is what is drawn
    await act(async () => fireEvent.click(check("mul")));
    expect(all("mul").getAttribute("aria-checked")).toBe("true");
    expect(sheet().querySelectorAll('[data-kind="tiles"] [aria-pressed="true"]').length).toBeGreaterThan(9);
    // addition and subtraction let go by their checks, from the tab of multiplication
    await act(async () => fireEvent.click(check("add")));
    await act(async () => fireEvent.click(check("sub")));
    expect(checked()).toBe(1);
    expect(sheet().textContent).toContain(ru.ranges.ask.mul);
    await press(ru.done);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(settings().textContent).toContain("\u00b7 на 2-10, большие");
    // the sheet opens again on the tab looked at, its tiles saying only what is chosen, under the question (the owner, 23.12.2026)
    await act(async () => fireEvent.click(settings()));
    expect(sheet().textContent).toContain(ru.ranges.ask.mul);
    expect([...sheet().querySelectorAll('[data-kind="tiles"] [data-part="tile-big"]')].map((e) => e.textContent)).toEqual(["\u00b7 2", "\u00b7 3", "\u00b7 4", "\u00b7 5", "\u00b7 6", "\u00b7 7", "\u00b7 8", "\u00b7 9", "\u00b7 10", ru.ranges.tile.big]);
    await press(ru.done);
    for (let n = 0; n < 5; n++) {
      await press(ru.random);
      expect(say()).toMatch(/^\d+ \u00b7 \d+ = \?$/);
    }
    // "Сбросить выбор": nothing ticked, the random example is of anything
    await act(async () => fireEvent.click(settings()));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: ru.ranges.reset })));
    expect(sheet().querySelectorAll('[role="checkbox"][aria-checked="true"]')).toHaveLength(0);
    await press(ru.done);
    expect(settings().textContent).toContain(ru.summary.any);
  });

  it("keeps the action and the bound chosen: addition to ten gives only addition to ten", async () => {
    await open();
    await chooseTab();
    const settings = () => screen.getByRole("button", { name: new RegExp(ru.settings) });
    await act(async () => fireEvent.click(settings()));
    // addition and subtraction share the first tab; the bound 11 to 20 is taken away for both, and subtraction is let go by its check
    await press(`${ru.ranges.ask.addSub} 11\u201320`);
    await act(async () => fireEvent.click(screen.getByRole("checkbox", { name: ru.ranges.check.replace("{{op}}", ru.ranges.ops.sub) })));
    await press(ru.done);
    // the short line names only the action chosen and its bounds
    expect(settings().textContent).toContain("+ ответ до 10");
    expect(settings().textContent).not.toContain("\u2212");
    for (let n = 0; n < 10; n++) {
      await press(ru.random);
      const m = (say() ?? "").match(/^(\d+) \+ (\d+) = \?$/);
      expect(m, say()).not.toBeNull();
      expect(Number(m?.[1]) + Number(m?.[2])).toBeLessThanOrEqual(10);
    }
  });

  it("shows the ways that fit as cards, the chosen one pressed, and the steps over the picture", async () => {
    await open();
    await chooseTab();
    await typeKeys("9+4");
    await act(async () => fireEvent.keyDown(field(), { key: "Enter" }));
    const cards = Array.from(document.querySelectorAll('[data-part="choice"][data-kind="card"]'));
    expect(cards.length).toBeGreaterThan(1);
    expect(cards.filter((c) => c.getAttribute("aria-pressed") === "true")).toHaveLength(1);
    // each card has its picture
    for (const card of cards) expect(card.querySelector("svg rect"), card.textContent ?? "").not.toBeNull();
    // the steps are over the picture, not in the panel
    const steps = document.querySelector('[data-part="steps"]') as HTMLElement;
    expect(steps.closest('[data-slot="stage-world"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="side"] [data-part="steps"]')).toBeNull();
    expect(steps.dataset.step).toBe("1");
    await press(ru.next);
    expect(steps.dataset.step).toBe("2");
  });
});
