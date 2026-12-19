import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { CASTLE_NAME } from "@/lib/castle";
import { STORE_KEY, emptyStored, useStore } from "@/lib/store";
import { createAppRouter } from "@/router";

// the world is drawn by WebGL, which a test has not got
vi.mock("@/world/World", async () => {
  const { createElement } = await import("react");
  return { World: (props: { label?: string }) => createElement("canvas", { role: "img", "aria-label": props.label }) };
});

async function open(path: string) {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

const panel = () => document.querySelector('[data-slot="castle"]') as HTMLElement;
const press = async (what: string) => {
  await act(async () => {
    fireEvent.click(document.querySelector(`[data-castle="${what}"]`) as HTMLElement);
  });
};
/** whether the child's record of the castle is anywhere: in the store of the app, and in the browser */
const recorded = (): boolean => useStore.getState().progress[CASTLE_NAME] !== undefined || (window.localStorage.getItem(STORE_KEY) ?? "").includes(`"${CASTLE_NAME}"`);

beforeAll(() => {
  vi.stubGlobal("scrollTo", () => {});
});
beforeEach(async () => {
  await act(() => i18n.changeLanguage("ru"));
});
afterEach(async () => {
  cleanup();
  vi.unstubAllEnvs();
  await act(() => i18n.changeLanguage("ru"));
  window.localStorage.clear();
  useStore.setState(emptyStored());
});

describe("The addresses of development on the page of the castle", () => {
  it("that set the state (`at`, `dragon`) open the owner's view with that state and write nothing to the record of the child", async () => {
    for (const path of ["/castle?at=7", "/castle?at=20&dragon=meadow", "/castle?dragon=meadow", "/castle?view=1&at=12&steps=14&night=1"]) {
      await open(path);
      expect(panel().dataset.mode, path).toBe("view");
      expect(recorded(), path).toBe(false);
      cleanup();
    }
    await open("/castle?at=7");
    expect(panel().dataset.step).toBe("7");
    cleanup();
    await open("/castle?at=3&steps=14");
    expect(panel().dataset.step).toBe("3");
    expect(panel().dataset.count).toBe(String(14 + 19));
  });

  it("keep the owner's view out of the record when it is walked, and put it in the child's own page only when the child presses", async () => {
    await open("/castle?view=1&at=2");
    await press("next");
    await press("next");
    expect(panel().dataset.step).toBe("4");
    expect(recorded()).toBe(false);
    cleanup();
    // the child's page is not the view: its own press is its own record
    await open("/castle");
    expect(panel().dataset.mode).toBe("play");
    await press("next");
    expect(panel().dataset.step).toBe("1");
    expect(recorded()).toBe(true);
  });

  it("are not read in a built app: the page is the child's, with the number of steps of the plan", async () => {
    vi.stubEnv("DEV", false);
    await open("/castle?view=1&at=7&steps=12&night=1&dragon=meadow");
    expect(panel().dataset.mode).toBe("play");
    expect(panel().dataset.step).toBe("0");
    expect(panel().dataset.count).toBe(String(20 + 19));
    expect(recorded()).toBe(false);
  });

  it("do not set what a child has kept: the view that `at` opens starts from nothing, and the child's own page keeps its record", async () => {
    await open("/castle");
    await press("next");
    await press("next");
    cleanup();
    await open("/castle?at=5");
    expect(panel().dataset.step).toBe("5");
    cleanup();
    await open("/castle");
    expect(panel().dataset.step).toBe("2");
  });
});

describe("The plan on the page of the castle", () => {
  it("is read without a word to the grown-up when nothing is wrong: no message, no list of what is wrong", async () => {
    await open("/castle?view=1");
    expect(document.querySelector('[data-part="adult-notice"]')).toBeNull();
    expect(document.querySelector('[data-part="details"]')).toBeNull();
  });

  it("has a field of the number of steps from the least to the most the plan can be shown in", async () => {
    await open("/castle?view=1&steps=14");
    const slider = document.querySelector('[role="slider"]') as HTMLElement;
    expect(slider.getAttribute("aria-valuemin")).toBe("10");
    expect(slider.getAttribute("aria-valuemax")).toBe("20");
    expect(slider.getAttribute("aria-valuenow")).toBe("14");
  });
});

describe("The place in the series, kept in the address of the view in development", () => {
  const where = (router: Awaited<ReturnType<typeof open>>) => router.state.location.search as Record<string, unknown>;

  it("is written by each press of next, back and start over, with the number of steps, so that a reload comes to the same item", async () => {
    const router = await open("/castle?view=1&steps=14");
    for (let i = 0; i < 5; i++) await press("next");
    expect(where(router)).toMatchObject({ at: 5, steps: 14, view: 1 });
    await press("back");
    expect(where(router)).toMatchObject({ at: 4, steps: 14 });
    await press("next");
    await press("next");
    expect(panel().dataset.step).toBe("6");
    expect(where(router).at).toBe(6);
    // the address as it stands is opened again: the same item, and nothing in the record of the child
    const address = router.state.location.href;
    cleanup();
    await open(address);
    expect(panel().dataset.step).toBe("6");
    expect(panel().dataset.count).toBe(String(14 + 19));
    expect(recorded()).toBe(false);
    await press("restart");
    expect(where(await open(address))).toMatchObject({ at: 6 });
  });

  it("follows the number of steps: the item stays, the series changes", async () => {
    const router = await open("/castle?view=1&at=4");
    const slider = document.querySelector('[role="slider"]') as HTMLElement;
    slider.focus();
    await act(async () => {
      fireEvent.keyDown(slider, { key: "ArrowLeft" });
    });
    expect(where(router).steps).toBe(19);
    expect(typeof where(router).at).toBe("number");
  });

  it("replaces the entry of the address and does not add one for each press", async () => {
    const router = await open("/castle?view=1");
    const before = router.history.length;
    await press("next");
    await press("next");
    expect(router.history.length).toBe(before);
  });

  it("is not written by the child's own page, nor in a built app", async () => {
    const play = await open("/castle");
    await press("next");
    expect(where(play).at).toBeUndefined();
    cleanup();
    vi.stubEnv("DEV", false);
    const built = await open("/castle?view=1");
    await press("next");
    expect(where(built).at).toBeUndefined();
  });
});

describe("The small map on the page of the castle", () => {
  const picture = () => document.querySelector('[role="img"]')?.getAttribute("aria-label") ?? "";
  const toggle = () => document.querySelector('[data-slot="castle-map"] [data-part="toggle"]') as HTMLElement;
  const room = (id: string) => document.querySelector(`[data-slot="castle-map"] li[data-room="${id}"] button`) as HTMLElement | null;
  // the picture is loaded on demand: it is there when the world's canvas is
  const settle = async () => {
    await vi.waitFor(() => expect(document.querySelector('[role="img"]')).not.toBeNull(), { timeout: 4000 });
  };

  it("takes the camera to a room that is chosen in the fly-round, and a press of next takes it back to the item", async () => {
    await open("/castle?view=1&at=14");
    await settle();
    await act(async () => {
      fireEvent.click(toggle());
    });
    const before = picture();
    expect(room("kitchen")).toBeNull();
    const button = room("throne") as HTMLElement;
    expect(button).not.toBeNull();
    // a button is pressed by Enter in a browser as a click: a key that is not stopped on its way is the whole of what a test can ask
    expect(fireEvent.keyDown(button, { key: "Enter" })).toBe(true);
    await act(async () => {
      fireEvent.click(button);
    });
    // the picture is named for the room, and still says where the series stands
    expect(picture()).not.toBe(before);
    expect(picture()).toContain(before);
    await press("next");
    expect(picture()).toBe((document.querySelector('[data-part="counter"]') as HTMLElement).textContent);
  });

  it("brings the child to the door of a room inside when the room is chosen in the walk", async () => {
    await open("/castle?view=1&at=14");
    await settle();
    await act(async () => {
      fireEvent.click(document.querySelector('[data-castle="walk"]') as HTMLElement);
    });
    await settle();
    await act(async () => {
      fireEvent.click(toggle());
    });
    expect(room("throne")).not.toBeNull();
    expect(room("kitchen")).toBeNull();
    // the choice goes through `onGo` in the walk too: the walk stays and begins again at the room's door (what the walk does with where it begins is the walk's own test)
    await act(async () => {
      fireEvent.click(room("throne") as HTMLElement);
    });
    expect((document.querySelector('[data-castle="walk"]') as HTMLElement).getAttribute("aria-pressed")).toBe("true");
    expect(room("throne")).not.toBeNull();
  });
});
