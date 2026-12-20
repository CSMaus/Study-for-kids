import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { emptyStored, useStore } from "@/lib/store";
import { createAppRouter } from "@/router";
import { toOverview } from "@/test/castleGame";

// the world is drawn by WebGL, which a test has not got
vi.mock("@/world/World", async () => {
  const { createElement } = await import("react");
  return { World: (props: { label?: string }) => createElement("canvas", { role: "img", "aria-label": props.label }) };
});

// the plan puts a task to the moat, whose file is not there
vi.mock("@/castle/plan/plan", async (original) => {
  const real = await original<typeof import("@/castle/plan/plan")>();
  return { ...real, PLAN: { ...real.PLAN, tasks: { moat: "castle/none.json" } } };
});

async function open(path: string) {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  // the child's page opens on the start screen of the game: the panel is one press from it
  await toOverview();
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

describe("A step whose file of the task is not read", () => {
  it("shows the owner's view that the file is not read, and what is wrong with it, at the step that has the task", async () => {
    await open("/castle?view=1");
    const details = document.querySelector('[data-part="details"]') as HTMLElement;
    expect(details.textContent).toContain("Файл задачи этого шага не прочитан");
    expect(details.textContent).toContain("castle/none.json: there is no such file of tasks");
    // the button is there all the same
    expect(document.querySelector('[data-castle="next"]')).not.toBeNull();
    // and at the next step, which has no task, it says nothing
    await act(async () => {
      (document.querySelector('[data-castle="next"]') as HTMLButtonElement).click();
    });
    expect(document.querySelector('[data-part="details"]')).toBeNull();
  });

  it("shows the child the button and nothing else", async () => {
    await open("/castle");
    expect(document.querySelector('[data-castle="next"]')).not.toBeNull();
    expect(document.querySelector('[data-part="details"]')).toBeNull();
    expect(document.querySelector('[data-part="adult-notice"]')).toBeNull();
    expect(document.querySelector('[data-slot="castle"]')?.textContent).not.toContain("не прочитан");
  });
});
