import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { STORE_KEY, emptyStored, useStore } from "@/lib/store";
import { createAppRouter } from "@/router";
import { toOverview } from "@/test/castleGame";

// the world is drawn by WebGL, which a test has not got
vi.mock("@/world/World", async () => {
  const { createElement } = await import("react");
  return { World: (props: { label?: string }) => createElement("canvas", { role: "img", "aria-label": props.label }) };
});

// plan.json is no plan: the module is what it is when the file is wrong (the default plan, the problems told, the flag raised)
vi.mock("@/castle/plan/plan", async (original) => {
  const real = await original<typeof import("@/castle/plan/plan")>();
  const loaded = real.loadPlan({ steps: 14 });
  return { ...real, PLAN: loaded.plan, PLAN_PROBLEMS: loaded.problems, PLAN_BROKEN: loaded.broken };
});

async function open(path: string, { above = true } = {}) {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  // the child's page opens on the start screen of the game: the view from above is one press from it (the owner's view, with its panel, opens at once)
  if (above) await toOverview();
  return router;
}

const panel = () => document.querySelector('[data-slot="castle"]') as HTMLElement;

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

describe("A plan.json that cannot be read", () => {
  it("does not stop the page of the castle: it stands with the default plan of twenty steps, and the grown-up is told in the view of a grown-up; the child's view from above says nothing of it", async () => {
    await open("/castle");
    // the child's view from above stands: the bar of the view over the picture, with no panel, so no word about the plan and no list of what is wrong
    expect(document.querySelector('[data-castle="leave"]')).not.toBeNull();
    expect(panel()).toBeNull();
    expect(document.querySelector('[data-part="adult-notice"]')).toBeNull();
    expect(document.querySelector('[data-part="details"]')).toBeNull();
    expect(document.body.textContent).not.toContain("не прочитан");
    cleanup();
    // the panel of the view of a grown-up has the default plan, and tells the grown-up
    await open("/castle?view=1");
    expect(panel().dataset.count).toBe(String(20 + 19));
    const notice = document.querySelector('[data-part="adult-notice"]') as HTMLElement;
    expect(notice.textContent).toContain("файл плана замка не прочитан");
    expect(notice.textContent).toContain("20 шагов");
  });

  it("says in the owner's view what is wrong, and has no field of the number of steps, since the default plan has one number", async () => {
    await open("/castle?view=1");
    const details = document.querySelector('[data-part="details"]') as HTMLElement;
    expect(details.textContent).toContain("Что не так с планом:");
    expect(details.textContent).toContain("the stages of the plan are not the twenty stages in their order");
    expect(document.querySelector('[role="slider"]')).toBeNull();
    expect(panel().dataset.count).toBe(String(20 + 19));
  });

  it("leaves the rest of the app as it is: the front page and the lessons open, and the way through the castle goes to its end", async () => {
    await open("/castle?view=1");
    for (let i = 0; i < 39; i++) {
      await act(async () => {
        (document.querySelector('[data-castle="next"]') as HTMLButtonElement).click();
      });
    }
    expect(panel().dataset.step).toBe("39");
    expect(window.localStorage.getItem(STORE_KEY) ?? "").not.toContain("castle");
    cleanup();
    for (const path of ["/", "/topics/addition", "/topics/addition/lesson"]) {
      // each address as it opens (the front page on its start screen, which has the one heading of the page)
      await open(path, { above: false });
      expect(screen.getAllByRole("heading", { level: 1 }), path).toHaveLength(1);
      expect(document.querySelector('[data-slot="notice"][role="alert"]'), path).toBeNull();
      cleanup();
    }
  });
});
