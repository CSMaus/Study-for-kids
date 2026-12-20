import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { storedCastle } from "@/lib/castle";
import { emptyStored, useStore } from "@/lib/store";
import { createAppRouter } from "@/router";
import { pressCastle, toOverview } from "@/test/castleGame";
import type { WorldProps } from "@/world/World";

// the world is drawn by WebGL, which a test has not got: what the page hands to it is kept, so a test presses the picture where the camera shows the castle
const world = vi.hoisted(() => ({ props: null as WorldProps | null }));
vi.mock("@/world/World", async () => {
  const { createElement } = await import("react");
  return {
    World: (props: WorldProps) => {
      world.props = props;
      return createElement("canvas", { role: "img", "aria-label": props.label });
    },
  };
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
  // the child's page opens on the start screen of the game: the view from above is one press from it (the owner's view, with its panel, opens at once)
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
  world.props = null;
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

  it("shows the child the button and nothing else, when the castle is pressed in the view from above", async () => {
    await open("/castle");
    await vi.waitFor(() => expect(world.props?.driver).toBeTruthy(), { timeout: 8000 });
    await pressCastle(world.props?.driver);
    // the task of the step is the button that builds, with no story to answer and no word about the file
    const dialog = document.querySelector('[data-game="sign.dialog"]') as HTMLElement;
    expect(dialog.querySelector('[data-castle="next"]')).not.toBeNull();
    expect(dialog.querySelector('[data-slot="castle-task"]')).toBeNull();
    expect(document.querySelector('[data-part="details"]')).toBeNull();
    expect(document.querySelector('[data-part="adult-notice"]')).toBeNull();
    expect(document.body.textContent).not.toContain("не прочитан");
    // and the button builds the step
    await act(async () => {
      (dialog.querySelector('[data-castle="next"]') as HTMLButtonElement).click();
    });
    expect(storedCastle().built.length).toBeGreaterThan(0);
    // the dialogue stays with the next step's task, with no "build" before it
    expect(document.querySelector('[data-game="sign.dialog"] [data-castle="aim"]')).toBeNull();
  });
});
