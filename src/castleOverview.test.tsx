import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { castleOf } from "@/castle/outer/castle/assemble";
import { focusOf } from "@/castle/outer/castle/focus";
import type { PartId } from "@/castle/outer/castle/data";
import { WORLD_AIM } from "@/castle/plan/chosen";
import { poseOf } from "@/castle/plan/fly-view";
import { cornersOf, framerOf, outOfFrame } from "@/castle/plan/frame";
import { PLAN } from "@/castle/plan/plan";
import { seriesOf, startOf, type Item } from "@/castle/plan/series";
import type { CastleState } from "@/castle/types";
import { lineText } from "@/explain/texts";
import i18n from "@/i18n";
import { storeCastle, storedCastle } from "@/lib/castle";
import { emptyStored, useStore } from "@/lib/store";
import { createAppRouter } from "@/router";
import { buildNext, inState, pressCastle, pressItem, pressKey, toOverview } from "@/test/castleGame";
import type { WorldProps } from "@/world/World";

/**
 * the view of the castle as it is come into: whatever the record of the castle holds, the view opens from outside. the record says what is built; it never says where the camera looks. the
 * child's view from above is the whole world, the village and the castle, with no panel beside it: a press on the castle opens the task of its next step, and Escape and the first button
 * of the bar open the menu. the view of a grown-up (an address of development) opens on the castle whole in the frame and keeps the panel with the steps one by one and the plan of the
 * rooms. the inside of a room is come into by the button, or when the item that is built changes a room.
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
const panel = () => document.querySelector('[data-slot="castle"]');
const dialog = () => document.querySelector('[data-game="sign.dialog"]') as HTMLElement | null;
const click = async (el: Element | null) => {
  expect(el).not.toBeNull();
  await act(async () => {
    fireEvent.click(el as Element);
  });
};
/** a moment in which nothing is pressed: whatever would move the view a moment later has moved it */
const aMoment = async () => {
  await act(async () => {
    await new Promise((done) => setTimeout(done, 150));
  });
};

const ASPECT = 1.6;
const frameNow = () => (world.props as WorldProps).driver?.frame({ time: 0, dt: 0, still: true, night: 0 }, ASPECT);

/** what is wrong with the side of the view as it stands: the button that is pressed and the scene */
function wrongSide(): string[] {
  const wrong: string[] = [];
  if (!pressed("outside") || pressed("inside")) wrong.push("the button of the outside is not the one pressed");
  if (strip()) wrong.push("the strip of the rooms is shown");
  if ((world.props as WorldProps).stage) wrong.push("a room is on the screen");
  return wrong;
}

/** what is wrong with the view of a grown-up as it stands: the side, the scene, and the place of the camera for the parts that stand */
function wrongOutside(state: CastleState): string[] {
  const wrong = wrongSide();
  const parts: PartId[] = [...state.built, ...state.annexes];
  const frame = frameNow();
  if (!frame) return [...wrong, "nobody leads the camera"];
  const keep = framer.keep(parts, parts);
  if (keep.inside(frame.position)) wrong.push("the camera is inside a block");
  if (cornersOf(keep.show).some((corner) => outOfFrame(corner, frame, ASPECT) > 1)) wrong.push("the castle is not whole in the frame");
  return wrong;
}

/** what is wrong with the child's view from above as it stands: the side, the scene, no panel beside it, and the camera over the whole world */
function wrongWorld(): string[] {
  const wrong = wrongSide();
  if (panel()) wrong.push("the panel of the steps is shown");
  const frame = frameNow();
  if (!frame) return [...wrong, "nobody leads the camera"];
  const pose = poseOf(WORLD_AIM, ASPECT);
  const off = Math.hypot(...frame.position.map((v, k) => v - pose.position[k]), ...frame.target.map((v, k) => v - pose.target[k]));
  if (off > 1) wrong.push("the camera is not over the whole world");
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

  it.each(["step", "annex", "door", "chest", "finds"] as const)("is from outside when the last item done is a %s: the whole world from above for the child, the castle whole in the frame for a grown-up", async (kind) => {
    const state = startOf(items, lastOf(kind));
    storeCastle(state);
    await open("/castle");
    await vi.waitFor(() => expect(wrongWorld()).toEqual([]), { timeout: 8000 });
    // and it stays so: nothing takes the camera into a room a moment later
    await aMoment();
    expect(wrongWorld()).toEqual([]);
    cleanup();
    world.props = null;
    // the view of a grown-up with the same items done
    await open(`/castle?view=1&at=${lastOf(kind)}`);
    await vi.waitFor(() => expect(wrongOutside(state)).toEqual([]), { timeout: 8000 });
    await aMoment();
    expect(wrongOutside(state)).toEqual([]);
  });

  it("is from outside again each time it is come into: after the inside, after the start screen, after the view of a grown-up", async () => {
    const state = startOf(items, items.length);
    storeCastle(state);
    await open("/castle");
    await click(button("inside"));
    expect(pressed("inside")).toBe(true);
    // Escape opens the menu at once, from a room as from outside, and the view that is come into again is the outside
    await pressKey("Escape");
    await inState("start");
    await pressItem("start.overview");
    await vi.waitFor(() => expect(button("outside")).not.toBeNull(), { timeout: 8000 });
    await vi.waitFor(() => expect(wrongWorld()).toEqual([]), { timeout: 8000 });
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

describe("The child's view from above", () => {
  it("has no panel beside the picture: no list of steps, no next and back, no plan of the rooms, no way to the view of a grown-up; a line says that a press builds", async () => {
    storeCastle(startOf(items, 14));
    await open("/castle");
    expect(panel()).toBeNull();
    for (const name of ["next", "back", "restart", "child"]) expect(button(name), name).toBeNull();
    expect(document.querySelector('[data-slot="castle-map"], [data-slot="castle-atlas"]')).toBeNull();
    expect(document.querySelector('[data-part="counter"]')).toBeNull();
    expect(document.querySelector('[data-game="overview.hint"]')?.textContent).toBeTruthy();
    // the first button of the bar says "menu" and goes to it
    expect(button("leave")?.getAttribute("aria-label")).toBe(lineText("castle/game", "overview.menu"));
    expect(button("leave")?.querySelector('[data-icon="menu"]')).not.toBeNull();
    await click(button("leave"));
    await inState("start");
  });

  it("is left with the picture alone by the key of the clean picture, and has its buttons back by the same key and whenever it is come into", async () => {
    storeCastle(startOf(items, 14));
    await open("/castle");
    const over = () => document.querySelectorAll('[data-castle], [data-game="overview.hint"], [data-slot="camera-tools"]').length;
    const whole = over();
    expect(whole).toBeGreaterThan(0);
    await pressKey("KeyH");
    expect(over()).toBe(0);
    expect(document.querySelector("canvas")).not.toBeNull();
    await pressKey("KeyH");
    expect(over()).toBe(whole);
    // the menu is opened from the clean picture too, and the view come into again has its buttons
    await pressKey("KeyH");
    await pressKey("Escape");
    await inState("start");
    await pressItem("start.overview");
    await vi.waitFor(() => expect(button("leave")).not.toBeNull(), { timeout: 8000 });
  });

  it("opens the task of the next step of the castle when the castle is pressed in the picture, and builds nothing when the task is shut", async () => {
    const state = startOf(items, 3);
    storeCastle(state);
    await open("/castle");
    expect(dialog()).toBeNull();
    await pressCastle(world.props?.driver);
    expect(dialog()?.dataset.sign).toBe("castle.sign");
    // the line that says a press builds goes while a task is open
    expect(document.querySelector('[data-game="overview.hint"]')).toBeNull();
    await click(document.querySelector('[data-game="sign.dialog"] [data-game="dialog.close"]'));
    expect(dialog()).toBeNull();
    expect(storedCastle()).toEqual(state);
    expect(document.querySelector('[data-game="overview.hint"]')).not.toBeNull();
    // answered and built, the step is in the child's record, and the view stays the child's: no panel comes with it
    await buildNext(world.props?.driver);
    expect(storedCastle()).toEqual(startOf(items, 4));
    expect(panel()).toBeNull();
    expect(pressed("outside")).toBe(true);
  });
});

describe("The two sides of the view of the castle", () => {
  it("has the buttons of the outside and the inside on the picture, the way to the menu, and the way into the game, in every one of its states", async () => {
    storeCastle(startOf(items, 14));
    await open("/castle");
    for (const name of ["leave", "outside", "inside", "walk"]) expect(button(name), name).not.toBeNull();
    await click(button("inside"));
    for (const name of ["leave", "outside", "inside", "walk", "room-prev", "room-next"]) expect(button(name), name).not.toBeNull();
    // the room is left for the outside by the button of the outside
    await click(button("outside"));
    expect(pressed("outside")).toBe(true);
    expect(strip()).toBeNull();
    // the button "menu" goes where Escape goes: to the menu, from a room as from outside
    await click(button("inside"));
    await click(button("leave"));
    await inState("start");
    expect(button("leave")).toBeNull();
  });

  it("cannot go inside while no room is built, and says so by the button that cannot be pressed", async () => {
    storeCastle(startOf(items, 3));
    await open("/castle");
    expect(button("inside")?.disabled).toBe(true);
    expect(pressed("outside")).toBe(true);
  });

  it("goes through the rooms inside by the strip: the rooms are the ones built, a shut one is seen shut and is not pressed", async () => {
    // fourteen steps: the kitchen and the library are built and their doors are still sealed, and the passages to the two annexes stand with no annex behind them
    storeCastle(startOf(items, 14));
    await open("/castle");
    await click(button("inside"));
    const chips = () => [...document.querySelectorAll('[data-slot="castle-view"][data-part="rooms"] li')] as HTMLElement[];
    const current = () => chips().find((li) => li.querySelector('[aria-current="true"]'))?.dataset.room;
    const shut = chips().filter((li) => li.dataset.state === "locked");
    expect(shut.map((li) => li.dataset.room).sort()).toEqual(["greenhouse", "kitchen", "library", "tower"]);
    for (const li of shut) expect((li.querySelector("button") as HTMLButtonElement).disabled).toBe(true);
    const open_ = chips().filter((li) => li.dataset.state === "open").map((li) => li.dataset.room);
    expect(open_.length).toBeGreaterThan(2);
    const first = current();
    expect(open_).toContain(first);
    await click(button("room-next"));
    expect(current()).not.toBe(first);
    expect(open_).toContain(current());
    await click(button("room-prev"));
    expect(current()).toBe(first);
    // the strip stands in the foot of the picture: without the foot it has no place on the screen and the rooms cannot be gone between
    expect(document.querySelector('[data-slot="castle-view"][data-part="foot"] > [data-slot="castle-view"][data-part="rooms"]')).not.toBeNull();
  });

  it("goes through the rooms inside by the strip and by the plan, in the view of a grown-up: the rooms are the ones the plan shows, a shut one is seen shut and is not pressed", async () => {
    // fourteen steps: the kitchen and the library are built and their doors are still sealed, and the passages to the two annexes stand with no annex behind them
    await open("/castle?view=1&at=14");
    await click(button("inside"));
    const chips = () => [...document.querySelectorAll('[data-slot="castle-view"][data-part="rooms"] li')] as HTMLElement[];
    const current = () => chips().find((li) => li.querySelector('[aria-current="true"]'))?.dataset.room;
    // the rooms of the strip are the rooms the atlas draws, open and shut alike (read with the atlas opened, and it is shut again)
    await click(document.querySelector('[data-slot="castle-atlas"] [data-part="toggle"]'));
    // the atlas opens on the whole map: the tab of the castle turns to its pages
    await click(document.querySelector('[data-slot="castle-atlas"] [data-tab="castle"]'));
    const mapRooms =[...document.querySelectorAll('[data-slot="castle-atlas"] [data-room]')] as HTMLElement[];
    expect(chips().map((li) => `${li.dataset.room}:${li.dataset.state}`).sort()).toEqual(mapRooms.map((g) => `${g.dataset.room}:${g.dataset.state}`).sort());
    await click(document.querySelector('[data-slot="castle-atlas"] [data-part="close"]'));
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
    await click(document.querySelector('[data-slot="castle-atlas"] [data-part="toggle"]'));
    await click(document.querySelector('[data-slot="castle-atlas"] [data-tab="castle"]'));
    await click(document.querySelector('[data-slot="castle-atlas"] [data-room="throne"][role="button"]'));
    expect(current()).toBe("throne");
    expect(pressed("inside")).toBe(true);
    // the button "inside" comes back to the room that was left
    await click(button("outside"));
    await click(button("inside"));
    expect(current()).toBe("throne");
  });

  it("stays outside when a room is pressed on the plan from outside, in the view of a grown-up: the room is chosen, and the inside opens on it by the button", async () => {
    await open("/castle?view=1&at=14");
    await click(document.querySelector('[data-slot="castle-atlas"] [data-part="toggle"]'));
    await click(document.querySelector('[data-slot="castle-atlas"] [data-tab="castle"]'));
    await click(document.querySelector('[data-slot="castle-atlas"] [data-room="bedroom"][role="button"]'));
    expect(pressed("outside")).toBe(true);
    expect(strip()).toBeNull();
    expect((world.props as WorldProps).stage ?? null).toBeNull();
    await click(button("inside"));
    expect(document.querySelector('[data-slot="castle-view"][data-part="rooms"] li[data-room="bedroom"] [aria-current="true"]')).not.toBeNull();
    // the strip stands in the foot of the picture: without the foot it has no place on the screen and the rooms cannot be gone between
    expect(document.querySelector('[data-slot="castle-view"][data-part="foot"] > [data-slot="castle-view"][data-part="rooms"]')).not.toBeNull();
  });

  it("shows an item that changes a room in that room when it is built, and a step that builds from outside, wherever the view was", async () => {
    // every step and annex done, and the two doors of the vestibule: the next item is the chest of the throne room
    const at = items.findIndex((item) => item.kind === "chest");
    storeCastle(startOf(items, at));
    await open("/castle");
    expect(pressed("outside")).toBe(true);
    // the child presses the castle, answers the task and builds: the chest is opened in its room, and the view is in that room
    await buildNext(world.props?.driver);
    expect(storedCastle()).toEqual(startOf(items, at + 1));
    expect(pressed("inside")).toBe(true);
    // Escape opens the menu from the room, as from outside
    await pressKey("Escape");
    await inState("start");
    cleanup();
    world.props = null;
    // the same in the view of a grown-up, by "next"
    await open(`/castle?view=1&at=${at}`);
    expect(pressed("outside")).toBe(true);
    await click(button("next"));
    expect(pressed("inside")).toBe(true);
    // a step that builds is shown from outside, wherever the view was
    cleanup();
    world.props = null;
    await open("/castle?view=1&at=12");
    await click(button("inside"));
    await click(button("next"));
    expect(pressed("outside")).toBe(true);
  });
});
