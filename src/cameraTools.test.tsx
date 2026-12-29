import axe from "axe-core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useContext } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { WorldFrame } from "@/components/WorldFrame";
import i18n from "@/i18n";
import { parseStored } from "@/lib/store";
import en from "@/locales/en/common.json";
import fr from "@/locales/fr/common.json";
import ko from "@/locales/ko/common.json";
import ru from "@/locales/ru/common.json";
import { CameraControlContext } from "@/world/cameraContext";
import { NARROW_PAGE, TOOLS_BAND } from "@/world/cameras";
import { stageCss, TOOLS_ROOM, TOUCH_SIZE } from "../ui-kit/config/pixel_art_cute/stage.ts";

/**
 * the camera's buttons on a screen with a world: "reset view" and the small button of the hint of how the camera is
 * controlled. the camera has gestures and no modes (the left button or one finger turns, the right button or two fingers
 * move, the wheel or a pinch zooms; the gestures themselves are tested in world/cameraMove.test.ts). the world needs WebGL,
 * which a test has not got: a stand-in canvas reads what the page tells the world through the context, as the world does.
 */

const catalogues = { ru, en, fr, ko } as const;

function Probe() {
  const camera = useContext(CameraControlContext);
  return <canvas role="img" aria-label="world" tabIndex={0} data-recall={camera.recall} aria-describedby={camera.describedBy} />;
}

const show = () => render(<WorldFrame><Probe /></WorldFrame>);
const world = () => screen.getByRole("img", { name: "world" });
const button = (name: string) => screen.getByRole("button", { name });
const help = () => button("Как управлять камерой");
const tip = () => document.getElementById(help().getAttribute("aria-controls") as string) as HTMLElement;

beforeEach(async () => {
  await act(() => i18n.changeLanguage("ru"));
});

afterEach(async () => {
  cleanup();
  await act(() => i18n.changeLanguage("ru"));
});

describe("The camera's buttons", () => {
  it("are the button that brings the view back and the small button of the hint, and no button of a mode", () => {
    show();
    expect(screen.getByRole("toolbar", { name: "Камера" })).toBeTruthy();
    const reset = button("Вернуть вид");
    expect(reset.querySelector('[data-part="icon"] svg')).toBeTruthy();
    expect(reset.querySelector('[data-part="caption"]')?.textContent).toBe("Вид");
    expect(help().querySelector('[data-part="icon"] svg')).toBeTruthy();
    expect(screen.getAllByRole("button")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Перемещение" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Вращение" })).toBeNull();
    expect(document.querySelector('[aria-pressed]')).toBeNull();
  });

  it("bring the camera home with `reset view`, through the context", () => {
    show();
    expect(world().getAttribute("data-recall")).toBe("0");
    fireEvent.click(button("Вернуть вид"));
    expect(world().getAttribute("data-recall")).toBe("1");
  });

  it("say `the first view` while the player has moved the camera, in the four languages, and the pages that keep the panel away show it then", async () => {
    for (const [code, catalogue] of Object.entries(catalogues)) {
      await act(() => i18n.changeLanguage(code));
      // a stand-in of the world that says the camera was moved, and that it is home again
      const Mover = () => {
        const { onMoved } = useContext(CameraControlContext);
        return <canvas data-testid="mover" onPointerDown={() => onMoved?.(true)} onPointerUp={() => onMoved?.(false)} />;
      };
      render(<WorldFrame><Mover /></WorldFrame>);
      const bar = screen.getByRole("toolbar");
      const caption = () => button(catalogue.camera.reset.name).querySelector('[data-part="caption"]')?.textContent;
      expect(bar.hasAttribute("data-moved"), code).toBe(false);
      fireEvent.pointerDown(screen.getByTestId("mover"));
      expect(bar.hasAttribute("data-moved"), code).toBe(true);
      expect(caption(), code).toBe(catalogue.camera.reset.moved);
      fireEvent.pointerUp(screen.getByTestId("mover"));
      expect(bar.hasAttribute("data-moved"), code).toBe(false);
      expect(caption(), code).toBe(catalogue.camera.reset.caption);
      cleanup();
    }
  });

  it("give the world the text of the keys, for a reader of the screen", () => {
    show();
    const keys = document.getElementById(world().getAttribute("aria-describedby") as string) as HTMLElement;
    expect(keys.textContent).toBe(ru.camera.keys);
  });

  it("are not there when the browser cannot draw the world, and not there without a world", () => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof original;
    show();
    expect(screen.queryByRole("toolbar")).toBeNull();
    cleanup();
    HTMLCanvasElement.prototype.getContext = original;
    render(<WorldFrame />);
    expect(screen.queryByRole("toolbar")).toBeNull();
  });

  it("leave the old record of a chosen tool readable and unused: the record still holds it, no button of the page uses it", () => {
    const read = parseStored(JSON.stringify({ version: 1, settings: { lang: "en", cameraTool: { build: "pan", lesson: "rotate" } }, progress: {} }));
    expect(read.settings.cameraTool).toEqual({ build: "pan", lesson: "rotate" });
    show();
    expect(document.querySelector("[data-tool]")?.getAttribute("data-tool")).not.toBe("pan");
    expect(screen.queryByRole("button", { pressed: true })).toBeNull();
  });
});

describe("The hint of the camera", () => {
  it("is closed when the screen is entered, and has the new text of the gestures word for word", () => {
    show();
    expect(help().getAttribute("aria-expanded")).toBe("false");
    expect(tip().hidden).toBe(true);
    expect(ru.camera.help.tip.startsWith("Мышь: левая кнопка вращает, правая двигает, колесо приближает. Телефон: один палец вращает, два пальца двигают и приближают.")).toBe(true);
    expect(tip().textContent).toBe(ru.camera.help.tip);
  });

  it("opens by a press on its button, and only so: not by pointing, not by the focus, not when the step changes", () => {
    const view = show();
    fireEvent.mouseEnter(help());
    fireEvent.mouseOver(help());
    fireEvent.pointerEnter(help());
    act(() => help().focus());
    expect(tip().hidden).toBe(true);
    // a step of a lesson changes: the world is given a new number, the overlay a new line
    view.rerender(
      <WorldFrame overlay={<p>step 2</p>}>
        <Probe />
      </WorldFrame>,
    );
    expect(tip().hidden).toBe(true);
    expect(help().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(help());
    expect(tip().hidden).toBe(false);
    expect(help().getAttribute("aria-expanded")).toBe("true");
    expect(help().getAttribute("aria-controls")).toBe(tip().id);
  });

  it("closes by a second press on the button", () => {
    show();
    fireEvent.click(help());
    fireEvent.click(help());
    expect(tip().hidden).toBe(true);
  });

  it("closes by the Escape key", () => {
    show();
    fireEvent.click(help());
    fireEvent.keyDown(document, { key: "Enter" });
    expect(tip().hidden).toBe(false);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(tip().hidden).toBe(true);
  });

  it("closes by a press anywhere else, and stays open for a press on the hint itself", () => {
    show();
    fireEvent.click(help());
    fireEvent.pointerDown(tip());
    expect(tip().hidden).toBe(false);
    fireEvent.pointerDown(world());
    expect(tip().hidden).toBe(true);
    fireEvent.click(help());
    fireEvent.pointerDown(document.body);
    expect(tip().hidden).toBe(true);
  });

  it("stays closed through a change of the language, and is the same text in each of the four", async () => {
    for (const [code, catalogue] of Object.entries(catalogues)) {
      await act(() => i18n.changeLanguage(code));
      show();
      const opener = screen.getByRole("button", { name: catalogue.camera.help.name });
      const note = document.getElementById(opener.getAttribute("aria-controls") as string) as HTMLElement;
      expect(note.hidden, code).toBe(true);
      fireEvent.click(opener);
      expect(note.textContent, code).toBe(catalogue.camera.help.tip);
      expect(screen.getByRole("toolbar", { name: catalogue.camera.tools }), code).toBeTruthy();
      expect(button(catalogue.camera.reset.name).querySelector('[data-part="caption"]')?.textContent, code).toBe(catalogue.camera.reset.caption);
      cleanup();
    }
  });

  it("has no text of the modes left in the four catalogues, and speaks of the right button, two fingers and the keys", () => {
    for (const [code, catalogue] of Object.entries(catalogues)) {
      const camera = catalogue.camera as Record<string, unknown>;
      expect(camera.pan, code).toBeUndefined();
      expect(camera.rotate, code).toBeUndefined();
      expect(catalogue.camera.keys, code).not.toMatch(/\b1\b/);
      // the letters are named by their place on the keyboard: Q and E, and in Russian the letters of the same keys
      expect(catalogue.camera.help.tip, code).toContain(code === "ru" ? "Й и У" : "Q");
      expect(catalogue.camera.help.tip, code).not.toContain("—");
    }
  });
});

describe("The camera's buttons for fingers and readers", () => {
  it("make every button no smaller than 44 by 44 pixels", () => {
    const rule = stageCss.split('[data-slot="tool"] {')[1].split("}")[0];
    expect(Number(/min-width: (\d+)px/.exec(rule)?.[1])).toBeGreaterThanOrEqual(44);
    expect(rule).toContain(`min-height: ${TOUCH_SIZE}px`);
    expect(TOUCH_SIZE).toBeGreaterThanOrEqual(44);
    expect(stageCss).toMatch(/\[data-kind="icon"\] \{ min-width: 44px/);
  });

  it("lie in a row on a wide screen and in a column at the right edge of a narrow one, inside the band the cameras keep clear", () => {
    expect(stageCss).toMatch(/\[data-slot="camera-tools"\] \{[^}]*flex-direction: row/);
    expect(stageCss).toMatch(/@media \(max-width: 899px\) \{[^@]*\[data-slot="camera-tools"\] \{[^}]*right: \d+px; flex-direction: column/);
    expect(TOOLS_BAND).toBeGreaterThanOrEqual(TOOLS_ROOM);
    expect(NARROW_PAGE).toBe(899);
    expect(stageCss).toContain(`@media (max-width: ${NARROW_PAGE}px)`);
  });

  it("keep the open hint inside the world's place at 390: no wider than the place less the column, and aligned to its button", () => {
    // 390 less the room of the column (76) and two gaps (24) is 290, and the hint's own limit is 260
    const narrow = stageCss.split("@media (max-width: 899px) {")[1];
    const rule = narrow.split('[data-slot="tool-tip"] {')[1].split("}")[0];
    expect(rule).toContain(`calc(100vw - ${TOOLS_ROOM + 24}px)`);
    expect(rule).toContain("right: calc(100%");
    expect(rule).toContain("bottom: 0");
    expect(390 - TOOLS_ROOM - 24).toBeGreaterThan(0);
    expect(stageCss).toContain("overflow-wrap: anywhere");
    expect(stageCss).toMatch(/\[data-slot="stage-world"\] \{[^}]*overflow: clip/);
  });

  it("shows the hint only when the page opens it, and by no rule of pointing or focus", () => {
    expect(stageCss).not.toMatch(/tool-item"\]:hover/);
    expect(stageCss).not.toMatch(/:focus-visible\) > \[data-slot="tool-tip"\]/);
    expect(stageCss).not.toContain("visibility: visible");
  });

  it("lets the browser keep the page still while a finger moves the world", () => {
    expect(stageCss).toMatch(/\[data-slot="stage-world"\] > canvas \{[^}]*touch-action: none/);
  });

  it("shows only the number of a plot's label on a narrow screen, and keeps the label off the column of buttons", () => {
    const narrow = stageCss.split("@media (max-width: 899px) {")[1];
    expect(narrow).toMatch(/\[data-slot="stage-label"\] \[data-part="name"\] \{ display: none; \}/);
    expect(narrow).toMatch(/\[data-slot="stage-label"\] \{ left: clamp\(/);
  });

  it("keeps a space between the number and the name in a label, though the label is laid out as flex (the space of the text is dropped there, so the sheet puts a gap)", () => {
    const rule = stageCss.split('[data-slot="stage-label"] {')[1].split("}")[0];
    expect(rule).toContain("display: inline-flex");
    expect(rule).toMatch(/gap: [\d.]+em/);
  });

  it("holds no violation of accessibility, with the hint shut and open", async () => {
    show();
    const check = async () => (await axe.run(document.body, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } })).violations.map((v) => `${v.id} ${v.nodes.map((n) => n.html).join(" ")}`);
    expect(await check()).toEqual([]);
    fireEvent.click(help());
    expect(await check()).toEqual([]);
  });
});
