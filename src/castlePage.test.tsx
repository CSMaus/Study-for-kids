import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { ACTIONS } from "@/game/actions";
import { SETTINGS } from "@/game/settings";
import { MENU, PAUSE_MENU, WHEEL_MENU } from "@/game/menu";
import { counterOf } from "@/castle/plan/counter";
import { PLAN } from "@/castle/plan/plan";
import { seriesOf, startOf } from "@/castle/plan/series";
import { doorInto } from "@/castle/state/rules";
import { ROOM_STAGE } from "@/castle/ids";
import { CASTLE_NAME, storeCastle, storedCastle } from "@/lib/castle";
import { GAME_NAME } from "@/lib/castleGame";
import { STORE_KEY, emptyStored, useStore } from "@/lib/store";
import { createAppRouter } from "@/router";
import { buildNext, inState, pressItem, pressKey, startNewGame, toOverview } from "@/test/castleGame";
import type { WorldProps } from "@/world/World";

// the world is drawn by WebGL, which a test has not got: what the page hands to it is kept, so a test presses the picture where the camera shows the castle
const world = vi.hoisted(() => ({ props: null as WorldProps | null }));
vi.mock("@/world/World", async () => {
  const { createElement, useEffect } = await import("react");
  return {
    World: (props: WorldProps) => {
      world.props = props;
      // the world draws a frame with the guests it was given, and tells each of them the frame: the walk that begins outside is ready only then (WalkView, `drawn`)
      const guests = props.guests;
      useEffect(() => {
        for (const g of guests ?? []) g.advance({ time: 0, dt: 0, still: true, night: 0, growing: false });
      }, [guests]);
      return createElement("canvas", { role: "img", "aria-label": props.label });
    },
  };
});

const items = seriesOf(PLAN);

// the child's page opens on the start screen of the game: the view from above is one press from it. it has no panel: the child builds by a press on the castle in the picture. the panel
// with the steps one by one, which most of these tests are about, is the owner's view, and that opens on the fly-round at once
async function open(path: string) {
  const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  await toOverview();
  return router;
}

const panel = () => document.querySelector('[data-slot="castle"]') as HTMLElement;
/** a button of the panel of the owner's view */
const press = async (what: string) => {
  await act(async () => {
    fireEvent.click(document.querySelector(`[data-castle="${what}"]`) as HTMLElement);
  });
};
/** the child builds the next item in its own view from above: the castle is pressed in the picture, the task is answered, "build" is pressed */
const build = async () => {
  await vi.waitFor(() => expect(world.props?.driver).toBeTruthy(), { timeout: 8000 });
  await buildNext(world.props?.driver);
};
/** what the picture of the view is named: the counter of the series, which the child's page has nowhere else */
const pictured = () => document.querySelector('[role="img"]')?.getAttribute("aria-label") ?? "";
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
  world.props = null;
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
    world.props = null;
    // the child's page is not the view: it has no panel, and its own press on the castle is its own record
    await open("/castle");
    expect(panel()).toBeNull();
    await build();
    expect(storedCastle()).toEqual(startOf(items, 1));
    expect(recorded()).toBe(true);
  });

  it("are not read in a built app: the page is the child's, with the number of steps of the plan", async () => {
    vi.stubEnv("DEV", false);
    await open("/castle?view=1&at=7&steps=12&night=1&dragon=meadow");
    // the child's page stands on the start screen and its view from above has no panel and no way out of a view of a grown-up
    expect(panel()).toBeNull();
    expect(document.querySelector('[data-castle="child"]')).toBeNull();
    expect(storedCastle()).toEqual(startOf(items, 0));
    expect(recorded()).toBe(false);
    // the first item the child builds is the first of the plan's own series, counted in the plan's number of steps and not in the address's
    await build();
    expect(storedCastle()).toEqual(startOf(items, 1));
    expect(pictured()).toBe(counterOf(items, startOf(items, 1), PLAN.steps).text);
    expect(pictured()).toContain(String(PLAN.steps));
  });

  it("do not set what a child has kept: the view that `at` opens starts from nothing, and the child's own page keeps its record", async () => {
    await open("/castle");
    await build();
    await build();
    cleanup();
    world.props = null;
    await open("/castle?at=5");
    expect(panel().dataset.step).toBe("5");
    cleanup();
    world.props = null;
    await open("/castle");
    expect(storedCastle()).toEqual(startOf(items, 2));
    await vi.waitFor(() => expect(pictured()).toBe(counterOf(items, startOf(items, 2), PLAN.steps).text), { timeout: 8000 });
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
    await build();
    expect(storedCastle()).toEqual(startOf(items, 1));
    expect(where(play).at).toBeUndefined();
    cleanup();
    world.props = null;
    vi.stubEnv("DEV", false);
    const built = await open("/castle?view=1");
    await build();
    expect(storedCastle()).toEqual(startOf(items, 2));
    expect(where(built).at).toBeUndefined();
  });
});

describe("The atlas on the page of the castle", () => {
  // the picture of the world (a shut room of the atlas is an image too, and is not it)
  const picture = () => document.querySelector('[role="img"]:not([data-room])')?.getAttribute("aria-label") ?? "";
  const toggle = () => document.querySelector('[data-slot="castle-atlas"] [data-part="toggle"]') as HTMLElement;
  const room = (id: string) => document.querySelector(`[data-slot="castle-atlas"] [data-room="${id}"][role="button"]`) as HTMLElement | null;
  const atlas = () => document.querySelector('[data-slot="castle-atlas"] [data-part="atlas"]');
  // the atlas opens on the whole map: a press on the castle turns to its pages
  const toCastle = async () => {
    await act(async () => {
      fireEvent.click(document.querySelector('[data-slot="castle-atlas"] [data-tab="castle"]') as HTMLElement);
    });
  };
  // the picture is loaded on demand: it is there when the world's canvas is
  const settle = async () => {
    await vi.waitFor(() => expect(document.querySelector('[role="img"]:not([data-room])')).not.toBeNull(), { timeout: 4000 });
  };

  it("takes the camera to a room that is chosen in the fly-round, and a press of next takes it back to the item", async () => {
    await open("/castle?view=1&at=14");
    await settle();
    await act(async () => {
      fireEvent.click(toggle());
    });
    await toCastle();
    const before = picture();
    expect(room("kitchen")).toBeNull();
    const button = room("throne") as HTMLElement;
    expect(button).not.toBeNull();
    // a room of the atlas is a drawn shape, not a button of the page: Enter on it is taken by the atlas itself (CastleAtlas.test.tsx)
    await act(async () => {
      fireEvent.keyDown(button, { key: "Enter" });
    });
    // the picture is named for the room, and still says where the series stands
    expect(picture()).not.toBe(before);
    expect(picture()).toContain(before);
    await press("next");
    expect(picture()).toBe((document.querySelector('[data-part="counter"]') as HTMLElement).textContent);
  });

  it("brings the child to the door of a room inside when the room is chosen in the walk, on the atlas of the menu, when the menu is opened in a room of the castle", async () => {
    // the child left the walk in the bedroom of a castle of fourteen steps: the walk is continued there
    storeCastle(startOf(items, 14));
    useStore.getState().setProgress(GAME_NAME, { version: 1, hero: { place: "bedroom", by: doorInto("bedroom"), x: 0, z: 0, floor: 0, yaw: 0, pitch: 0 }, settings: {} });
    const router = createAppRouter({ history: createMemoryHistory({ initialEntries: ["/castle"] }) });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    await pressItem("start.continue");
    // the walk has the whole window: the page has no panel, and the map is a sheet of the menu
    await inState("walk");
    await settle();
    expect(panel()).toBeNull();
    await pressKey("Escape");
    await inState("pause.menu");
    await pressItem("pause.map");
    await inState("pause.map");
    // in the castle the map is the same atlas as outside, over the whole window, open on the whole map; turned to the castle, on both of its pages, the child's room is marked
    expect(atlas()).not.toBeNull();
    expect(document.querySelector('[data-game="pause.page"]')).toBeNull();
    expect(document.querySelectorAll('[data-slot="castle-map"], [data-game="map.world"]')).toHaveLength(0);
    expect([...document.querySelectorAll('[data-slot="castle-atlas"] [data-part="page"]')].map((p) => p.getAttribute("data-page"))).toEqual(["world"]);
    await toCastle();
    expect([...document.querySelectorAll('[data-slot="castle-atlas"] [data-part="page"]')].map((p) => p.getAttribute("data-page"))).toEqual(["village", "castle"]);
    expect(document.querySelector('[data-slot="castle-atlas"] [data-room="bedroom"]')?.getAttribute("data-here")).toBe("true");
    expect(room("throne")).not.toBeNull();
    expect(room("kitchen")).toBeNull();
    // the choice goes through `onGo` in the walk too: the walk stays and begins again at the room's door (what the walk does with where it begins is the walk's own test)
    await act(async () => {
      fireEvent.click(room("throne") as HTMLElement);
    });
    await inState("walk");
    await settle();
    expect(document.querySelector('[data-game="pause"]')).toBeNull();
  });

  it("opens the same atlas outside the castle by every way in, and a press on the castle's bridge or the village's road sets the child down there", async () => {
    const router = createAppRouter({ history: createMemoryHistory({ initialEntries: ["/castle"] }) });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    await startNewGame();
    await inState("walk");
    await settle();
    const hot = (id: string) => document.querySelector(`[data-slot="castle-atlas"] [data-hot="${id}"]`) as HTMLElement | null;
    // by the item of the menu, by the button in the corner, by the key of the map and by a press on the small map alike: every way in opens the one atlas, and no other map
    for (const way of ["menu", "button", "key", "small map"] as const) {
      if (way === "menu") {
        await pressKey("Escape");
        await pressItem("pause.map");
      } else if (way === "button") await pressItem("hud.map");
      else if (way === "key") await pressKey("KeyM");
      else {
        await vi.waitFor(() => expect(document.querySelector('[data-slot="mini-map"][data-part="map"]')).not.toBeNull(), { timeout: 4000 });
        await act(async () => {
          fireEvent.click(document.querySelector('[data-slot="mini-map"][data-part="map"]') as HTMLElement);
        });
      }
      await inState("pause.map");
      expect(document.querySelectorAll('[data-slot="castle-atlas"] [data-part="atlas"]'), way).toHaveLength(1);
      expect(document.querySelectorAll('[data-slot="castle-map"], [data-game="map.world"], [data-game="pause.page"]'), way).toHaveLength(0);
      // the book opens on the whole map; the square and the sandbox are places the hero can be taken to on it
      expect([...document.querySelectorAll('[data-slot="castle-atlas"] [data-part="page"]')].map((p) => p.getAttribute("data-page")), way).toEqual(["world"]);
      expect([hot("to-square"), hot("to-sandbox")].every((el) => el !== null), way).toBe(true);
      // the walk begins in the village: no room of the castle is the child's
      expect(document.querySelector('[data-slot="castle-atlas"] [data-room][data-here="true"]'), way).toBeNull();
      // the way back to the game is on the atlas itself: its cross, the key of the map and Escape shut it straight into the walk, with no menu, whichever way it was opened
      if (way === "menu" || way === "small map") await pressKey("Escape");
      else if (way === "key") await pressKey("KeyM");
      else
        await act(async () => {
          fireEvent.click(document.querySelector('[data-slot="castle-atlas"] [data-part="close"]') as HTMLElement);
        });
      await inState("walk");
      await settle();
      expect(document.querySelector('[data-game="pause"]'), way).toBeNull();
    }
    await pressKey("KeyM");
    await inState("pause.map");
    await act(async () => {
      fireEvent.click(hot("to-square") as HTMLElement);
    });
    // the walk is brought again at the place that was pressed
    await inState("walk");
    await settle();
    expect(atlas()).toBeNull();
  });

  it("shows the castle on the atlas opened outside it: an open room takes the child into it, a built room with a shut door says so and takes no press, a room not built is not drawn", async () => {
    // the whole castle with every seal still on and the tower of music not built: the throne room is open, the kitchen is built but its door is sealed, the music room is not built
    const whole = startOf(items, items.length);
    storeCastle({ ...whole, built: whole.built.filter((stage) => stage !== ROOM_STAGE.music), unsealed: [] });
    useStore.getState().setProgress(GAME_NAME, { version: 1, hero: { place: "world", by: "village", x: 0, z: 0, floor: 0, yaw: 0, pitch: 0 }, settings: {} });
    const router = createAppRouter({ history: createMemoryHistory({ initialEntries: ["/castle"] }) });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    await pressItem("start.continue");
    await inState("walk");
    await settle();
    const roomOf = (id: string) => document.querySelector(`[data-slot="castle-atlas"] [data-room="${id}"]`) as HTMLElement | null;
    await pressKey("KeyM");
    await inState("pause.map");
    await toCastle();
    // the rooms that stand are on the page of the castle; the music room is not built and is not drawn
    expect(roomOf("music")).toBeNull();
    expect([roomOf("throne")?.dataset.state, roomOf("throne")?.getAttribute("role")]).toEqual(["open", "button"]);
    expect([roomOf("kitchen")?.dataset.state, roomOf("kitchen")?.getAttribute("role")]).toEqual(["locked", "img"]);
    expect(roomOf("kitchen")?.textContent).toContain("Закрыто");
    // a press on a shut room does nothing: the atlas stays
    await act(async () => {
      fireEvent.click(roomOf("kitchen") as HTMLElement);
    });
    expect(atlas()).not.toBeNull();
    await act(async () => {
      fireEvent.click(roomOf("throne") as HTMLElement);
    });
    await inState("walk");
    await settle();
    // the child is in the room now: the same atlas, with the throne room as the child's
    await pressKey("KeyM");
    await inState("pause.map");
    await toCastle();
    await vi.waitFor(() => expect(roomOf("throne")?.getAttribute("data-here")).toBe("true"), { timeout: 8000 });
    expect(document.querySelectorAll('[data-slot="castle-map"], [data-game="map.world"]')).toHaveLength(0);
  });
});

describe("The game on the page of the castle", () => {
  const item = (id: string) => document.querySelector(`[data-game="${id}"]`) as HTMLElement | null;
  const openGame = async (path: string) => {
    const router = createAppRouter({ history: createMemoryHistory({ initialEntries: [path] }) });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    return router;
  };

  it("opens the child's page on the start screen, with play, the settings, the view of the castle and the way to the village, and one press of play brings the walk", async () => {
    await openGame("/castle");
    await inState("start");
    expect(item("start.play")?.textContent).toBe("Играть");
    expect(item("start.continue")).toBeNull();
    for (const id of ["start.settings", "start.overview", "start.saves"]) expect(item(id), id).not.toBeNull();
    // no sheet of how the game is played (the owner, 22.12.2026)
    expect(item("start.how")).toBeNull();
    // the game is the whole app: there is no way out of it to a site
    expect(item("start.exit")).toBeNull();
    expect(panel()).toBeNull();
    await startNewGame();
    await inState("walk");
    expect(document.querySelector('[data-game="pause.button"]')).not.toBeNull();
  });

  it("opens the pause by Escape and by its button, shows the items of the list, and comes back to the walk by continue and by Escape, ten times over", async () => {
    await openGame("/castle");
    await startNewGame();
    await inState("walk");
    for (let n = 0; n < 10; n++) {
      if (n % 2) await pressItem("pause.button");
      else await pressKey("Escape");
      await inState("pause.menu");
      if (n === 0) {
        // the menu over the game is the column of the start screen, with no sheet open: the first item goes on with the game, and the rest are the items of the one list
        expect(item("pause")?.getAttribute("data-part")).toBe("main");
        expect(item("pause.page")).toBeNull();
        expect([...(item("pause")?.querySelectorAll("[data-game]") ?? [])].map((el) => el.getAttribute("data-game"))).toEqual(PAUSE_MENU.map((i) => (i.do === "play" ? "start.continue" : i.id)));
        expect(item("start.continue")?.textContent).toBe("Продолжить");
        for (const id of ["start.play", "pause.resume", "pause.settings", "pause.overview", "pause.menu"]) expect(item(id), id).toBeNull();
      }
      if (n % 3) await pressItem("start.continue");
      else await pressKey("Escape");
      await inState("walk");
    }
    // in the walk the corners hold the button of the menu, of the map and of the quick menu
    for (const id of ["pause.button", "hud.map", "hud.wheel"]) expect(item(id), id).not.toBeNull();
    expect(item("hud.settings")).toBeNull();
  });

  it("opens every sheet of the menu beside it, on the start screen and over the game, each with the cross that shuts it in its corner", async () => {
    await openGame("/castle");
    await inState("start");
    for (const where of ["start", "pause"] as const) {
      if (where === "pause") {
        await startNewGame();
        await inState("walk");
        await pressKey("Escape");
        await inState("pause.menu");
      }
      for (const one of MENU.filter((i) => i.do === "page" && i.page !== "map" && i.in !== (where === "start" ? "game" : "start"))) {
        await pressItem(one.id);
        await inState(`${where}.${one.page}`);
        const sheet = item(`${where}.page`);
        expect(sheet?.querySelector(`[data-page="${one.page}"]`), `${where}: ${one.page}`).not.toBeNull();
        // the menu stays beside the sheet, and the sheet has its cross (a button in the corner, no button with words)
        expect(item(where), `${where}: ${one.page}`).not.toBeNull();
        expect(sheet?.querySelector(':scope > [data-game="menu.back"][data-corner]'), `${where}: ${one.page}`).not.toBeNull();
        await pressItem("menu.back");
        await inState(where === "start" ? "start" : "pause.menu");
        expect(item(`${where}.page`)).toBeNull();
      }
    }
  });

  it("opens the quick menu round the hero by its key and by its button in the corner, shuts it by the same key and by Escape, and does what its things say", async () => {
    await openGame("/castle");
    await startNewGame();
    await inState("walk");
    const thing = (id: string) => document.querySelector(`[data-game="wheel"] [data-wheel="${id}"]`) as HTMLElement | null;
    await pressKey("KeyC");
    await inState("pause.wheel");
    // the things of the circle are those of its list of data, in their order, and the menu of the pause is not under it
    expect([...document.querySelectorAll('[data-game="wheel"] [data-wheel]')].map((el) => el.getAttribute("data-wheel"))).toEqual(WHEEL_MENU.map((i) => i.id));
    expect(item("pause")).toBeNull();
    await pressKey("KeyC");
    await inState("walk");
    await pressItem("hud.wheel");
    await inState("pause.wheel");
    await pressKey("Escape");
    await inState("walk");
    // the key means nothing in a menu: it opens the circle over the walk alone
    await pressKey("Escape");
    await inState("pause.menu");
    await pressKey("KeyC");
    await inState("pause.menu");
    await pressKey("Escape");
    await inState("walk");
    // a thing that opens a sheet opens it in the menu over the game, and Escape there comes to the menu
    await pressKey("KeyC");
    await act(async () => {
      fireEvent.click(thing("pause.controls") as HTMLElement);
    });
    await inState("pause.controls");
    expect(item("pause.page")?.querySelector('[data-page="controls"]')).not.toBeNull();
    await pressKey("Escape");
    await inState("pause.menu");
    await pressKey("Escape");
    await inState("walk");
    // "to the main menu" leaves the walk for the start screen, where it is continued from
    await pressKey("KeyC");
    await act(async () => {
      fireEvent.click(thing("pause.menu") as HTMLElement);
    });
    await inState("start");
    expect(item("start.continue")).not.toBeNull();
  });

  it("goes a step back by Escape on every screen: from a sheet of the menu over the game to the menu, from the settings of the start screen to the start screen, from the view from above to the start screen, and stays on the start screen", async () => {
    const router = await openGame("/castle");
    await pressItem("start.settings");
    await inState("start.settings");
    await pressKey("Escape");
    await inState("start");
    await startNewGame();
    await inState("walk");
    await pressKey("Escape");
    await pressItem("pause.controls");
    await inState("pause.controls");
    await pressKey("Escape");
    await inState("pause.menu");
    await pressItem("start.overview");
    // the child's view from above: the bar of the view over the picture, and no panel
    await vi.waitFor(() => expect(document.querySelector('[data-castle="leave"]')).not.toBeNull());
    expect(panel()).toBeNull();
    // the view from above has the start screen behind it, one Escape away, and the walk that was left is continued from there
    await pressKey("Escape");
    await inState("start");
    expect(item("start.continue")).not.toBeNull();
    // Escape on the start screen stays on it: the game has nowhere to leave for
    await pressKey("Escape");
    await inState("start");
    expect(router.state.location.pathname).toBe("/castle");
  });

  it("shows on the screen of the controls the keys of the actions that are in the game, by their Latin letters, and no action that is not in the game yet", async () => {
    await openGame("/castle");
    await startNewGame();
    await inState("walk");
    await pressKey("Escape");
    await pressItem("pause.controls");
    const row = (id: string) => document.querySelector(`[data-game="controls"] [data-action="${id}"]`);
    expect([...(row("move")?.querySelectorAll("kbd") ?? [])].map((k) => k.textContent)).toEqual(["W", "A", "S", "D", "↑", "←", "↓", "→"]);
    expect(row("pause")?.querySelector("kbd")?.textContent).toBe("Esc");
    // the run, the jump, the change of the view and the wheel are in the game since the hero has a body (T2): each is shown with its own key
    expect(row("run")?.querySelector("kbd")?.textContent).toBe("Shift");
    expect(row("jump")?.querySelector("kbd")?.textContent).toBe("Space");
    expect(row("view")?.querySelector("kbd")?.textContent).toBe("V");
    expect(row("zoom")).not.toBeNull();
    // the rows are those of the actions that are in the game, and of no other
    const shown = [...document.querySelectorAll(`[data-game="controls"] [data-action]`)].map((el) => el.getAttribute("data-action"));
    expect(shown).toEqual(ACTIONS.filter((a) => a.enabled && (a.keys.length > 0 || a.pointer !== null)).map((a) => a.id));
  });

  it("shows only the settings that act, keeps a change of one, and has it back when the page is opened again", async () => {
    await openGame("/castle");
    await pressItem("start.settings");
    const slider = () => document.querySelector('[data-setting="sensitivity"]') as HTMLInputElement;
    expect(slider().value).toBe("1");
    // what is shown is what the list of data switches on (a task switches a setting on when it acts), and nothing else: a setting that is off has no control, one that is on has its own
    for (const s of SETTINGS) {
      // a setting for one kind of device (fullscreen, the turning of a phone) is checked where that device is (src/components/CastleGame.test.tsx): the page here is a desktop
      if (s.needs === "fullscreen" || s.devices === "phone") continue;
      for (const id of s.kind === "choice" ? s.options.map((o) => `${s.id}.${o}`) : [s.id]) expect(document.querySelector(`[data-setting="${id}"]`) !== null, id).toBe(s.enabled);
    }
    // the music has its slider since the engine plays music (.local/sound/brief-engine.md)
    expect(document.querySelector('[data-setting="music"]'), "music").not.toBeNull();
    await act(async () => {
      fireEvent.change(slider(), { target: { value: "1.6" } });
    });
    expect(slider().value).toBe("1.6");
    cleanup();
    await openGame("/castle");
    await pressItem("start.settings");
    expect(slider().value).toBe("1.6");
  });

  it("takes the mouse on the press of play, opens the pause when the mouse is let go or the tab is hidden, and does not take the Escape of the same press twice", async () => {
    const lock = (on: boolean) => {
      Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => (on ? document.body : null) });
      document.dispatchEvent(new Event("pointerlockchange"));
    };
    const asked = vi.fn();
    Object.defineProperty(document.body, "requestPointerLock", { configurable: true, value: asked });
    try {
      await openGame("/castle");
      await startNewGame();
      expect(asked).toHaveBeenCalledTimes(1);
      await inState("walk");
      await act(async () => lock(true));
      expect(document.querySelector('[data-slot="game"]')?.hasAttribute("data-locked")).toBe(true);
      await act(async () => lock(false));
      await inState("pause.menu");
      expect(document.querySelector('[data-slot="game"]')?.hasAttribute("data-locked")).toBe(false);
      // a browser may give the page the Escape that let the mouse go as well: it is the same press, and the pause stays
      await pressKey("Escape");
      await inState("pause.menu");
      // "continue" asks for the mouse again
      await pressItem("start.continue");
      await inState("walk");
      expect(asked).toHaveBeenCalledTimes(2);
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      await act(async () => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await inState("pause.menu");
    } finally {
      Reflect.deleteProperty(document, "hidden");
      Reflect.deleteProperty(document, "pointerLockElement");
      Reflect.deleteProperty(document.body, "requestPointerLock");
    }
  });

  it("keeps where the child is and offers to continue from there when the page is opened again; the view of a grown-up keeps nothing", async () => {
    await openGame("/castle");
    await startNewGame();
    await inState("walk");
    await pressKey("Escape");
    await inState("pause.menu");
    const saved =(useStore.getState().progress.game ?? {}) as { version?: number; hero?: { place?: string; by?: string } };
    expect(saved.version).toBe(1);
    expect(saved.hero).toMatchObject({ place: "world", by: "village" });
    // the record of the castle itself is another record, and is as it was
    expect(useStore.getState().progress[CASTLE_NAME]).toBeUndefined();
    cleanup();
    await openGame("/castle");
    await inState("start");
    expect(item("start.continue")?.textContent).toBe("Продолжить");
    expect(item("start.play")).toBeNull();
    cleanup();
    window.localStorage.clear();
    useStore.setState(emptyStored());
    await openGame("/castle?view=1");
    await act(async () => {
      fireEvent.click(document.querySelector('[data-castle="walk"]') as HTMLElement);
    });
    await inState("walk");
    await pressKey("Escape");
    await inState("pause.menu");
    expect(useStore.getState().progress.game).toBeUndefined();
    expect(recorded()).toBe(false);
  });

  it("leaves the view of a grown-up for the menu by Escape, and for the child's own view, which has no panel, by its button", async () => {
    await openGame("/castle?view=1");
    expect(panel().dataset.mode).toBe("view");
    // Escape opens the menu from the view of a grown-up as from the child's, and the view that is come back to from there is the one that was left
    await pressKey("Escape");
    await inState("start");
    expect(panel()).toBeNull();
    await pressItem("start.overview");
    await vi.waitFor(() => expect(panel()?.dataset.mode).toBe("view"));
    await act(async () => {
      fireEvent.click(document.querySelector('[data-castle="child"]') as HTMLElement);
    });
    // the child's own view: the bar of the view stays, and the panel and the way out of the view of a grown-up go
    expect(panel()).toBeNull();
    expect(document.querySelector('[data-castle="child"]')).toBeNull();
    expect(document.querySelector('[data-castle="leave"]')).not.toBeNull();
  });
});
