import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import ru from "@/locales/ru/example.json";
import common from "@/locales/ru/common.json";
import { createAppRouter } from "@/router";

/**
 * the child solves in the sandbox (the owner, 26.12.2026): from the tab "Пример" the button "Реши сам" brings an example of the ranges chosen with the buttons of the answers of a
 * house; a wrong number replaces the example whole, its buttons with it, and a right one is praised and goes on to the next. the world is drawn by WebGL, which a test has not got.
 */

vi.mock("@/world/World", async () => {
  const { createElement } = await import("react");
  return { World: (props: { camera: string }) => createElement("canvas", { "data-camera": props.camera, role: "img" }) };
});

async function open() {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: ["/sandbox"] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

const panel = () => document.querySelector('[data-slot="sandbox-practice"]') as HTMLElement | null;
const question = () => panel()?.querySelector('[data-part="question"]')?.textContent ?? "";
const buttons = () => [...(panel()?.querySelectorAll<HTMLButtonElement>("[data-choice]") ?? [])];
const values = () => buttons().map((b) => Number(b.dataset.choice));
const rightAnswer = () => Number(panel()?.dataset.answer);
const verdict = () => panel()?.querySelector('[data-slot="verdict"], [aria-live="polite"]')?.textContent ?? "";
const click = (el: Element) => act(async () => fireEvent.click(el));

beforeAll(() => {
  vi.stubGlobal("scrollTo", () => {});
});
beforeEach(async () => {
  await act(() => i18n.changeLanguage("ru"));
});
afterEach(() => cleanup());

describe("The child solves examples in the sandbox by the buttons of a house (the owner, 26.12.2026)", () => {
  it("opens from the tab «Пример»: an example with four buttons of answers, the right one among them, and no field to type in", async () => {
    await open();
    expect(panel()).toBeNull();
    await click(screen.getByRole("button", { name: ru.practice.start }));
    expect(panel()).not.toBeNull();
    expect(question()).toMatch(/= \?$/);
    expect(buttons()).toHaveLength(4);
    expect(values()).toContain(rightAnswer());
    expect(panel()!.querySelectorAll("input, textarea, [contenteditable]")).toHaveLength(0);
  });

  it("a wrong answer replaces the example whole, with its buttons, and says «another»; the right answer of the new one is not where the wrong was pressed", async () => {
    await open();
    await click(screen.getByRole("button", { name: ru.practice.start }));
    for (let round = 0; round < 3; round++) {
      const before = question();
      const right = rightAnswer();
      const wrong = buttons().find((b) => Number(b.dataset.choice) !== right)!;
      const at = buttons().indexOf(wrong);
      await click(wrong);
      expect(question()).not.toBe(before);
      expect(buttons()).toHaveLength(4);
      expect(values()).toContain(rightAnswer());
      expect(values().indexOf(rightAnswer())).not.toBe(at);
      expect(document.body.textContent).toContain(common.task.feedback.another);
      expect(buttons().every((b) => !b.disabled)).toBe(true);
    }
  });

  it("a right answer is praised, and «Дальше» brings the next example", async () => {
    await open();
    await click(screen.getByRole("button", { name: ru.practice.start }));
    const before = question();
    await click(buttons().find((b) => Number(b.dataset.choice) === rightAnswer())!);
    expect(document.body.textContent).toContain(common.task.feedback.right);
    expect(buttons().every((b) => b.disabled)).toBe(true);
    await click(panel()!.querySelector('[data-practice="next"]')!);
    expect(question()).not.toBe(before);
    expect(buttons().every((b) => !b.disabled)).toBe(true);
    expect(verdict()).not.toContain(common.task.feedback.right);
  });

  it("the hint opens the showing of this very example over the picture, and «Назад к показу» leaves", async () => {
    await open();
    await click(screen.getByRole("button", { name: ru.practice.start }));
    const asked = question().replace(/ = \?$/, "");
    await click(screen.getByRole("button", { name: common.task.hint }));
    expect(document.body.textContent).toContain(ru.practice.hint);
    expect(document.querySelector('[data-part="example-line"]')?.textContent).toContain(asked);
    await click(screen.getByRole("button", { name: ru.practice.close }));
    expect(panel()).toBeNull();
  });
});
