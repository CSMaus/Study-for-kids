import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { castleOf } from "@/castle/outer/castle/assemble";
import { focusOf } from "@/castle/outer/castle/focus";
import type { PartId } from "@/castle/outer/castle/data";
import { cornersOf, framerOf, outOfFrame } from "@/castle/plan/frame";
import { PLAN } from "@/castle/plan/plan";
import { seriesOf, startOf, type Item } from "@/castle/plan/series";
import type { CastleState } from "@/castle/types";
import i18n from "@/i18n";
import { storeCastle } from "@/lib/castle";
import { emptyStored, useStore } from "@/lib/store";
import { createAppRouter } from "@/router";
import { pressItem, pressKey, toOverview } from "@/test/castleGame";
import type { WorldProps } from "@/world/World";

/**
 * the view of the castle as the child comes into it: whatever the record of the castle holds, the view opens on the castle from outside, all of it in the frame. the record says what is
 * built; it never says where the camera looks. the inside of a room is come into by the button, or by "next" when the item changes a room, and left by the button and by Escape.
 */

// the world is drawn by WebGL, which a test has not got: what the page hands to it is kept, so the test reads the camera and the scene the page asked for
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

const items = seriesOf(PLAN);
const plan = castleOf().plan;
const foci = focusOf(plan);
const framer = framerOf(plan, foci);

async function open(path: string) {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  await toOverview();
  await vi.waitFor(() => expect(world.props?.driver).toBeTruthy(), { timeout: 8000 });
  return router;
}

const button = (name: string) => document.querySelector(`[data-castle="${name}"]`) as HTMLButtonElement | null;
const pressed = (name: string) => button(name)?.getAttribute("aria-pressed") === "true";
const strip = () => document.querySelector('[data-slot="castle-view"][data-part="rooms"]');
const click = async (el: Element | null) => {
  expect(el).not.toBeNull();
  await act(async () => {
    fireEvent.click(el as Element);
  });
};

/** what is wrong with the view as it stands: the side, the scene, and the place of the camera for the parts that stand */
function wrongOutside(state: CastleState): string[] {
  const wrong: string[] = [];
  if (!pressed("outside") || pressed("inside")) wrong.push("the button of the outside is not the one pressed");
  if (strip()) wrong.push("the strip of the rooms is shown");
  const props = world.props as WorldProps;
  if (props.stage) wrong.push("a room is on the screen");
  const parts: PartId[] = [...state.built, ...state.annexes];
  const frame = props.driver?.frame({ time: 0, dt: 0, still: true, night: 0 }, 1.6);
  if (!frame) return [...wrong, "nobody leads the camera"];
  const keep = framer.keep(parts, parts);
  if (keep.inside(frame.position)) wrong.push("the camera is inside a block");
  if (cornersOf(keep.show).some((corner) => outOfFrame(corner, frame, 1.6) > 1)) wrong.push("the castle is not whole in the frame");
  return wrong;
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

describe("The view of the castle as it opens", () => {
  // the record of a castle whose last item is of each kind: a step, an annex, a door, a chest (the last is the chest of the star tower), finds
  const lastOf = (kind: Item["kind"]): number => items.map((item) => item.kind).lastIndexOf(kind) + 1;

  it.each(["step", "annex", "door", "chest", "finds"] as const)("is the castle from outside, whole in the frame, when the last item done is a %s", async (kind) => {
    const state = startOf(items, lastOf(kind));
    storeCastle(state);
    await open("/castle");
    await vi.waitFor(() => expect(wrongOutside(state)).toEqual([]), { timeout: 8000 });
    // and it stays so: nothing takes the camera into a room a moment later
    await act(async () => {
      await new Promise((done) => setTimeout(done, 150));
    });
    expect(wrongOutside(state)).toEqual([]);
  });

  it("is the castle from outside again each time it is come into: after the inside, after the start screen, after the view of a grown-up", async () => {
    const state = startOf(items, items.length);
    storeCastle(state);
    await open("/castle");
    await click(button("inside"));
    expect(pressed("inside")).toBe(true);
    // Escape leaves the room for the outside, and again leaves the view for the start screen
    await pressKey("Escape");
    expect(pressed("outside")).toBe(true);
    await pressKey("Escape");
    await pressItem("start.overview");
    await vi.waitFor(() => expect(button("outside")).not.toBeNull(), { timeout: 8000 });
    await vi.waitFor(() => expect(wrongOutside(state)).toEqual([]), { timeout: 8000 });
    cleanup();
    world.props = null;
    // the view of a grown-up with every item done, the last of them finds in a room, and the child's own view after it
    await open(`/castle?view=1&at=${items.length}`);
    const all = startOf(items, items.length);
    await vi.waitFor(() => expect(wrongOutside(all)).toEqual([]), { timeout: 8000 });
    await click(button("inside"));
    await click(button("child"));
    expect(pressed("outside")).toBe(true);
    expect(strip()).toBeNull();
  });
});

describe("The two sides of the view of the castle", () => {
  it("has the buttons of the outside and the inside on the picture, a way back, and the way into the game, in every one of its states", async () => {
    storeCastle(startOf(items, 14));
    await open("/castle");
    for (const name of ["leave", "outside", "inside", "walk"]) expect(button(name), name).not.toBeNull();
    await click(button("inside"));
    for (const name of ["leave", "outside", "inside", "walk", "room-prev", "room-next"]) expect(button(name), name).not.toBeNull();
    // the button "back" goes where Escape goes: out of the room, to the outside
    await click(button("leave"));
    expect(pressed("outside")).toBe(true);
    expect(strip()).toBeNull();
  });

  it("cannot go inside while no room is built, and says so by the button that cannot be pressed", async () => {
    storeCastle(startOf(items, 3));
    await open("/castle");
    expect(button("inside")?.disabled).toBe(true);
    expect(pressed("outside")).toBe(true);
  });

  it("goes through the rooms inside by the strip and by the plan: the rooms are the ones the plan shows, a shut one is seen shut and is not pressed", async () => {
    // fourteen steps: the kitchen and the library are built and their doors are still sealed, and the passages to the two annexes stand with no annex behind them
    storeCastle(startOf(items, 14));
    await open("/castle");
    await click(button("inside"));
    const chips = () => [...document.querySelectorAll('[data-slot="castle-view"][data-part="rooms"] li')] as HTMLElement[];
    const current = () => chips().find((li) => li.querySelector('[aria-current="true"]'))?.dataset.room;
    const mapRooms = [...document.querySelectorAll('[data-slot="castle-map"] li[data-room]')] as HTMLElement[];
    expect(chips().map((li) => `${li.dataset.room}:${li.dataset.state}`).sort()).toEqual(mapRooms.map((li) => `${li.dataset.room}:${li.dataset.state}`).sort());
    const shut = chips().filter((li) => li.dataset.state === "locked");
    // the two annexes are not built yet either: their rooms are on the plan, shut
    expect(shut.map((li) => li.dataset.room).sort()).toEqual(["greenhouse", "kitchen", "library", "tower"]);
    for (const li of shut) expect((li.querySelector("button") as HTMLButtonElement).disabled).toBe(true);
    const open_ = chips().filter((li) => li.dataset.state === "open").map((li) => li.dataset.room);
    expect(open_.length).toBeGreaterThan(2);
    // "next" goes round every open room and comes back to the first; "the one before" goes the other way
    const first = current();
    expect(open_).toContain(first);
    const visited = [first];
    for (let n = 1; n < open_.length; n++) {
      await click(button("room-next"));
      visited.push(current());
    }
    expect([...visited].sort()).toEqual([...open_].sort());
    await click(button("room-next"));
    expect(current()).toBe(first);
    await click(button("room-prev"));
    expect(current()).toBe(visited[visited.length - 1]);
    // a room pressed on the plan, inside, is the room gone to
    await click(document.querySelector('[data-slot="castle-map"] [data-part="toggle"]'));
    await click(document.querySelector('[data-slot="castle-map"] li[data-room="throne"] button'));
    expect(current()).toBe("throne");
    expect(pressed("inside")).toBe(true);
    // the button "inside" comes back to the room that was left
    await click(button("outside"));
    await click(button("inside"));
    expect(current()).toBe("throne");
  });

  it("stays outside when a room is pressed on the plan from outside: the room is chosen, and the inside opens on it by the button", async () => {
    storeCastle(startOf(items, 14));
    await open("/castle");
    await click(document.querySelector('[data-slot="castle-map"] [data-part="toggle"]'));
    await click(document.querySelector('[data-slot="castle-map"] li[data-room="bedroom"] button'));
    expect(pressed("outside")).toBe(true);
    expect(strip()).toBeNull();
    expect((world.props as WorldProps).stage ?? null).toBeNull();
    await click(button("inside"));
    expect(document.querySelector('[data-slot="castle-view"][data-part="rooms"] li[data-room="bedroom"] [aria-current="true"]')).not.toBeNull();
  });

  it("shows an item that changes a room in that room when next is pressed, and leaves it by Escape for the outside", async () => {
    // every step and annex done, and the two doors of the vestibule: the next item is the chest of the throne room
    const at = items.findIndex((item) => item.kind === "chest");
    storeCastle(startOf(items, at));
    await open("/castle");
    expect(pressed("outside")).toBe(true);
    await click(button("next"));
    expect(pressed("inside")).toBe(true);
    await pressKey("Escape");
    expect(pressed("outside")).toBe(true);
    // a step that builds is shown from outside, wherever the view was
    cleanup();
    world.props = null;
    window.localStorage.clear();
    useStore.setState(emptyStored());
    storeCastle(startOf(items, 12));
    await open("/castle");
    await click(button("inside"));
    await click(button("next"));
    expect(pressed("outside")).toBe(true);
  });
});
