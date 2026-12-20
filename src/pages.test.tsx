import { Outlet, RouterProvider, createMemoryHistory, createRootRoute, createRoute, createRouter } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { ErrorNotice, PendingNotice } from "@/components/Notices";
import { WorldFrame } from "@/components/WorldFrame";
import { LANGUAGES } from "@/lib/site";
import { STORE_KEY, emptyStored, parseStored, useStore } from "@/lib/store";
import catalogue from "@/locales/ru/common.json";
import { createAppRouter } from "@/router";

// the world is drawn by WebGL, which a test has not got: the village and the sandbox now put it in its place, which holds a stand-in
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

/** the ids of the texts of the catalogue a rendered page may show, in every language: each is the text of a key */
const every = (key: string) => LANGUAGES.map(({ code }) => i18n.getFixedT(code)(key));

// jsdom has no scrolling; the router asks for it on every navigation
beforeAll(() => {
  vi.stubGlobal("scrollTo", () => {});
});

// the browser of the tests says English; the pages are read here in Russian, the site's own language
beforeEach(async () => {
  await act(() => i18n.changeLanguage("ru"));
});

afterEach(async () => {
  vi.restoreAllMocks();
  await act(() => i18n.changeLanguage("ru"));
  window.localStorage.clear();
  useStore.setState(emptyStored());
  delete document.documentElement.dataset.motion;
});

describe("The front page", () => {
  it("is the game: it opens on its start screen, with one heading, no bar of a site and no panel at the side", async () => {
    await open("/");
    await vi.waitFor(() => expect((document.querySelector('[data-slot="game"]') as HTMLElement | null)?.dataset.gameState).toBe("start"), { timeout: 20000 });
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(document.querySelector('[data-game="start.play"]')).not.toBeNull();
    expect(document.querySelector('[data-slot="topbar"]')).toBeNull();
    expect(document.querySelector('[data-slot="side"], [data-slot="task"]')).toBeNull();
    // every page wears the look of the game
    expect(document.documentElement.dataset.theme).toBe("game");
  });

  it("has the skip link to the content and the content to skip to", async () => {
    await open("/");
    const link = screen.getByRole("link", { name: catalogue.nav.skip });
    expect(link.getAttribute("href")).toBe("#content");
    expect(document.getElementById("content")).not.toBeNull();
  });

  it("is named in every language, and the skip link follows the language", async () => {
    await open("/");
    for (const { code } of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      expect(screen.getByRole("heading", { level: 1 }).textContent, code).toBe(i18n.t("nav.castle"));
      expect(screen.getByRole("link", { name: i18n.t("nav.skip") }), code).toBeTruthy();
      expect(document.documentElement.lang).toBe(code);
      expect(useStore.getState().settings.lang).toBe(code);
      expect(parseStored(window.localStorage.getItem(STORE_KEY)).settings.lang).toBe(code);
    }
  });

  it("gives the page the name of the site as its title, in the language of the reader", async () => {
    await open("/");
    for (const { code } of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      expect(document.title, code).toBe(i18n.t("site.name"));
    }
  });
});

describe("The game in place of the bar of a site", () => {
  const game = () => document.querySelector('[data-slot="game"]') as HTMLElement | null;
  const pressGame = async (id: string) => {
    await act(async () => void fireEvent.click(document.querySelector(`[data-game="${id}"], [data-setting="${id}"]`) as HTMLElement));
  };

  it("has no bar of a site on any page, and on a page that is not the game's own screen one round button that leads to the main menu", async () => {
    for (const path of ["/", "/grownup", "/save", "/topics/addition", "/sandbox"]) {
      const router = await open(path);
      expect(document.querySelector('[data-slot="topbar"]'), path).toBeNull();
      const home = document.querySelector('[data-game="home"]') as HTMLElement | null;
      expect(Boolean(home), path).toBe(path !== "/");
      if (home) {
        await act(async () => void fireEvent.click(home));
        await vi.waitFor(() => expect(router.state.location.pathname).toBe("/"));
      }
      cleanup();
    }
  });

  it("changes the language of the whole game in its settings, and keeps the choice", async () => {
    await open("/");
    await vi.waitFor(() => expect(game()?.dataset.gameState).toBe("start"), { timeout: 20000 });
    await pressGame("start.settings");
    expect(LANGUAGES.map((l) => Boolean(document.querySelector(`[data-setting="language.${l.code}"]`)))).toEqual(LANGUAGES.map(() => true));
    await pressGame("language.fr");
    expect(i18n.language).toBe("fr");
    expect(document.documentElement.lang).toBe("fr");
    expect(useStore.getState().settings.lang).toBe("fr");
  });

  it("leads from the saves of the main menu to the page of the save and to the page for grown-ups", async () => {
    for (const [id, path] of [["saves.file", "/save"], ["saves.grownup", "/grownup"]]) {
      const router = await open("/");
      await vi.waitFor(() => expect(game()?.dataset.gameState).toBe("start"), { timeout: 20000 });
      await pressGame("start.saves");
      await pressGame(id);
      await vi.waitFor(() => expect(router.state.location.pathname).toBe(path));
      cleanup();
    }
  });
});

describe("The addresses of the app", () => {
  /** each address, with the kind of page it shows: a world with a task, a world with a panel, a page of text, or the game of the castle, which has the whole window and opens on its start screen */
  const pages: [string, string][] = [
    ["/", "game"],
    ["/village", "side"],
    ["/sandbox", "side"],
    ["/castle", "game"],
    ["/topics/addition", "page"],
    ["/topics/multiplication/lesson", "task"],
    ["/topics/addition/lesson?seed=12", "task"],
    ["/topics/addition/house/a", "task"],
    ["/topics/addition/house/b?seed=3", "task"],
    ["/grownup", "page"],
    ["/save", "page"],
  ];

  it("open, each with one heading of level one and the place it is for", async () => {
    for (const [path, slot] of pages) {
      const router = await open(path);
      expect(router.state.location.pathname, path).toBe(path.split("?")[0]);
      expect(screen.getAllByRole("heading", { level: 1 }), path).toHaveLength(1);
      expect(document.querySelector(`[data-slot="${slot}"]`), path).not.toBeNull();
      expect(document.querySelector('[data-slot="notice"][role="alert"]'), path).toBeNull();
      cleanup();
    }
  });

  it("put the world beside a task or a panel on the pages that have one, and not on the pages of text", async () => {
    for (const [path, slot] of pages) {
      await open(path);
      const stage = document.querySelector('[data-slot="stage"]');
      expect(Boolean(stage), path).toBe(slot === "task" || slot === "side");
      if (stage) expect(stage.querySelector('[data-slot="stage-world"]'), path).not.toBeNull();
      cleanup();
    }
  });

  it("name the task panel of a lesson and of a house", async () => {
    await open("/topics/addition/lesson");
    expect(screen.getByRole("region", { name: catalogue.task.label })).toBeTruthy();
  });

  it("give a house the name of the one it is: a is built in the lesson, b is set for home", async () => {
    await open("/topics/addition/house/a");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(catalogue.pages.house.a);
    cleanup();
    await open("/topics/addition/house/b");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(catalogue.pages.house.b);
  });

  it("say that a house which is neither a nor b is not there", async () => {
    await open("/topics/addition/house/c");
    expect(screen.getByRole("heading", { name: catalogue.state.notFound.title })).toBeTruthy();
    expect(screen.getByRole("link", { name: catalogue.nav.village }).getAttribute("href")).toBe("/");
  });

  it("send a lesson back to its topic by the topic's name in the address", async () => {
    await open("/topics/multiplication/lesson");
    expect(screen.getByRole("link", { name: catalogue.nav.topic }).getAttribute("href")).toBe("/topics/multiplication");
  });

  it("keep the seed of the address, a whole number, and drop anything else", async () => {
    const searchOf = (router: Awaited<ReturnType<typeof open>>) => router.state.matches[router.state.matches.length - 1].search as { seed?: number };
    const router = await open("/topics/addition/lesson?seed=12");
    expect(searchOf(router)).toEqual({ seed: 12 });
    cleanup();
    const other = await open("/topics/addition/lesson?seed=abc");
    expect(searchOf(other).seed).toBeUndefined();
  });

  it("show every page in each language with no id of a missing text", async () => {
    for (const [path] of pages) {
      await open(path);
      for (const { code } of LANGUAGES) {
        await act(() => i18n.changeLanguage(code));
        const text = document.body.textContent ?? "";
        expect(text.trim(), `${path} ${code}`).not.toBe("");
        // a text the catalogue lacks shows as its key, which has dots and letters only
        expect(/\b(pages|nav|state|world|settings|task|site)\.[a-z]+/i.test(text), `${path} ${code}`).toBe(false);
      }
      cleanup();
    }
  });
});

describe("The states of a page", () => {
  it("say that a page is loading, in every language", async () => {
    render(<PendingNotice />);
    for (const { code } of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      expect(screen.getByRole("status").textContent, code).toContain(i18n.t("state.loading.title"));
    }
  });

  it("say that an address has no page, with the way back", async () => {
    await open("/nowhere/at/all");
    expect(screen.getByRole("heading", { name: catalogue.state.notFound.title })).toBeTruthy();
    expect(screen.getByRole("link", { name: catalogue.nav.village })).toBeTruthy();
    expect(document.querySelector('[data-game="home"]')).not.toBeNull();
  });

  it("say that a page failed, keep the bar, and offer to try again and to go home", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let broken = true;
    const root = createRootRoute({ component: Outlet });
    const page = createRoute({
      getParentRoute: () => root,
      path: "/",
      component: function Broken() {
        if (broken) throw new Error("the page failed");
        return <p>ready</p>;
      },
    });
    const router = createRouter({ routeTree: root.addChildren([page]), history: createMemoryHistory({ initialEntries: ["/"] }), defaultErrorComponent: ErrorNotice });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    expect(screen.getByRole("alert").textContent).toContain(catalogue.state.error.title);
    expect(screen.getByRole("alert").textContent).toContain(catalogue.state.error.text);
    expect(screen.getByRole("link", { name: catalogue.nav.village })).toBeTruthy();
    broken = false;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: catalogue.state.error.retry }));
    });
    expect(screen.getByText("ready")).toBeTruthy();
  });

  it("say, where the world should be, that the browser cannot draw it", async () => {
    const drawing = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = (() => null) as typeof drawing;
    try {
      await open("/village");
      const world = screen.getByRole("region", { name: catalogue.world.label });
      expect(world.textContent).toContain(catalogue.world.unavailable.title);
      expect(world.textContent).toContain(catalogue.world.unavailable.text);
      // the rest of the page is whole: the bar and the panel with its way on
      expect(screen.getByRole("heading", { level: 1 })).toBeTruthy();
      expect(screen.getByRole("link", { name: catalogue.pages.village.sandbox })).toBeTruthy();
    } finally {
      HTMLCanvasElement.prototype.getContext = drawing;
    }
  });

  it("say, where the world is not yet, that it is being built, and never leave its place empty", async () => {
    // no page has no world now, so the place is shown by itself, as a page whose world is not made yet would show it
    render(<WorldFrame />);
    const world = screen.getByRole("region", { name: catalogue.world.label });
    expect(world.textContent).toContain(catalogue.world.empty.title);
    expect(world.textContent).toContain(catalogue.world.empty.text);
  });
});

describe("The place of the world", () => {
  it("shows the world when a page has one", () => {
    render(<WorldFrame>{<p>the world</p>}</WorldFrame>);
    expect(screen.getByText("the world")).toBeTruthy();
    expect(document.querySelector('[data-slot="notice"]')).toBeNull();
  });

  it("shows a notice while the world loads", () => {
    const never = new Promise<never>(() => {});
    function Slow(): never {
      throw never;
    }
    render(
      <WorldFrame>
        <Slow />
      </WorldFrame>,
    );
    expect(screen.getByRole("status").textContent).toContain(catalogue.world.loading);
  });

  it("shows an error notice when the world breaks, keeps the page, and tries again on a press", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let broken = true;
    function World() {
      if (broken) throw new Error("the world failed");
      return <p>the world</p>;
    }
    render(
      <WorldFrame>
        <World />
      </WorldFrame>,
    );
    expect(screen.getByRole("alert").textContent).toContain(catalogue.state.error.title);
    broken = false;
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: catalogue.state.error.retry }));
    });
    expect(screen.getByText("the world")).toBeTruthy();
  });

  it("says in every language what the notices say", () => {
    for (const key of ["world.unavailable.title", "world.unavailable.text", "world.empty.title", "world.loading", "state.error.retry"]) {
      for (const text of every(key)) expect(text.trim(), key).not.toBe("");
    }
  });
});

describe("The setting for less motion", () => {
  it("is on the page for grown-ups, off to begin with, and follows the system when it has not been touched", async () => {
    await open("/grownup");
    const toggle = screen.getByRole("switch", { name: catalogue.settings.motion });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(document.documentElement.dataset.motion).toBe("full");
    expect(useStore.getState().settings.reducedMotion).toBeNull();
  });

  it("is kept in the store and written onto the page when it is switched on, and off again", async () => {
    await open("/grownup");
    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: catalogue.settings.motion }));
    });
    expect(useStore.getState().settings.reducedMotion).toBe(true);
    expect(document.documentElement.dataset.motion).toBe("reduced");
    expect(parseStored(window.localStorage.getItem(STORE_KEY)).settings.reducedMotion).toBe(true);
    await act(async () => {
      fireEvent.click(screen.getByRole("switch", { name: catalogue.settings.motion }));
    });
    expect(useStore.getState().settings.reducedMotion).toBe(false);
    expect(document.documentElement.dataset.motion).toBe("full");
  });

  it("starts on for a reader whose system asks for less motion, and the reader's own choice wins over it", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: query.includes("reduce"), media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
    await open("/grownup");
    expect(document.documentElement.dataset.motion).toBe("reduced");
    expect(screen.getByRole("switch", { name: catalogue.settings.motion }).getAttribute("aria-checked")).toBe("true");
    await act(async () => {
      useStore.getState().setReducedMotion(false);
    });
    expect(document.documentElement.dataset.motion).toBe("full");
  });
});

describe("The kit page", () => {
  it("opens in development and shows the kit's elements", async () => {
    const router = await open("/kit");
    expect(router.state.location.pathname).toBe("/kit");
    expect(document.querySelector('[data-slot="page"]')).not.toBeNull();
  });
});
