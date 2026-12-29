import { RouterProvider, createMemoryHistory } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { ROOM_IDS } from "@/castle/ids";
import { ROOM_DATA } from "@/castle/rooms/registry";
import { mapOf } from "@/castle/state/map";
import { roomName } from "@/castle/state/notice";
import { PREVIEW_STATES, previewState } from "@/castle/state/preview";
import { findIn, openChest, unsealDoor } from "@/castle/state/rules";
import { emptyCastle } from "@/castle/state/shape";
import { textsOf } from "@/explain/texts";
import { createAppRouter } from "@/router";
import { approvedTextProblems } from "@/test/approved";
import { CastleAtlas } from "@/components/CastleAtlas";

// the look of the game, as a test chooses it (the tests are run in the old one)
const look = vi.hoisted(() => ({ mode: "classic" as "classic" | "new" }));
vi.mock("@/look/mode", async (real) => ({ ...(await real<typeof import("@/look/mode")>()), lookMode: () => look.mode }));

const LANGUAGES =["ru", "en", "ko", "fr"];
const ROOMS = ["nest", "throne", "kitchen", "library", "bedroom", "music", "vestibule", "greenhouse", "tower"] as const;
const PICTURES = ["kitchen-rabbits", "library-books", "greenhouse-dusk", "tower-stars"] as const;
const TOPICS = ["addition", "subtraction", "multiplication", "division"] as const;
// every line of the atlas's own file (src/explain/castle/atlas.*.json)
const IDS = [
  "atlas.title",
  "atlas.castle",
  "atlas.village",
  "atlas.castleAbout",
  "atlas.villageAbout",
  "atlas.castleCount",
  "atlas.seals",
  "atlas.villageCount",
  "atlas.toVillage",
  "atlas.toCastle",
  "atlas.camp",
  "atlas.campShort",
  "atlas.campRow",
  "atlas.square",
  "atlas.constellation",
  "atlas.legend.open",
  "atlas.legend.sealed",
  "atlas.legend.door",
  "atlas.legend.seal",
  "atlas.close",
  "atlas.hint",
  "atlas.go",
  "atlas.sandbox",
  "atlas.world",
  "atlas.worldAbout",
  "atlas.dragons",
  "atlas.mountainTab",
  "atlas.mountain",
  "atlas.dragonGate",
  "atlas.sea",
  "atlas.cave",
  ...ROOMS.map((id) => `short.${id}`),
  ...PICTURES.map((id) => `note.door.${id}`),
  "note.chest",
  "note.finds",
  ...PICTURES.map((id) => `row.door.${id}`),
  "row.chest",
  "row.finds",
  "row.done",
  ...TOPICS.map((id) => `training.${id}`),
  "row.training.done",
  "row.training.wait",
  "note.training",
  "site.a",
  "site.b",
  "note.site",
];

beforeEach(async () => {
  await act(() => i18n.changeLanguage("ru"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const toggle = () => document.querySelector('[data-slot="castle-atlas"] [data-part="toggle"]') as HTMLButtonElement;
const rooms = () => Array.from(document.querySelectorAll<HTMLElement>('[data-slot="castle-atlas"] [data-room]'));
const room = (id: string) => document.querySelector(`[data-slot="castle-atlas"] [data-room="${id}"]`) as HTMLElement;
const atlas = () => document.querySelector('[data-slot="castle-atlas"] [data-part="atlas"]');
const pages = () => [...document.querySelectorAll('[data-part="page"]')].map((p) => p.getAttribute("data-page"));
// the book opens on the page of the place the hero is in, and with no hero on the whole map: the tab of the castle turns the leaf to the village and the castle
const tab = (s: string) => fireEvent.click(document.querySelector(`[data-slot="castle-atlas"] [data-tab="${s}"]`) as Element);
const turn = () => tab("castle");

describe("The atlas", () => {
  it("is shut behind its button in a panel, and opens by a press of it into a book on the whole map, turned by its tabs to the village and the castle", () => {
    render(<CastleAtlas state={previewState("built")} toggle />);
    expect(toggle().textContent).toContain("Карта замка");
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(atlas()).toBeNull();
    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(atlas()?.getAttribute("role")).toBe("dialog");
    expect(pages()).toEqual(["world"]);
    turn();
    expect(pages()).toEqual(["village", "castle"]);
    // the close button shuts it again
    fireEvent.click(document.querySelector('[data-slot="castle-atlas"] [data-part="close"]') as HTMLElement);
    expect(atlas()).toBeNull();
  });

  it("is the parchment by day and the star atlas by night", () => {
    const { rerender } = render(<CastleAtlas state={previewState("built")} open onOpenChange={() => {}} />);
    expect(document.querySelector('[data-slot="castle-atlas"]')?.getAttribute("data-look")).toBe("day");
    rerender(<CastleAtlas state={previewState("built")} night open onOpenChange={() => {}} />);
    expect(document.querySelector('[data-slot="castle-atlas"]')?.getAttribute("data-look")).toBe("night");
  });

  it("shows the three states: nothing built, all built and nothing opened, all opened", () => {
    const seen: Record<string, { shown: number; locked: number; chests: number; finds: number; seals: number }> = {};
    for (const name of PREVIEW_STATES) {
      const { unmount } = render(<CastleAtlas state={previewState(name)} open onOpenChange={() => {}} />);
      turn();
      seen[name] = {
        shown: rooms().length,
        locked: rooms().filter((r) => r.dataset.state === "locked").length,
        chests: document.querySelectorAll('[data-mark="chest"]').length,
        finds: document.querySelectorAll('[data-mark="finds"]').length,
        seals: document.querySelectorAll('[data-mark="chest-open"]').length,
      };
      unmount();
    }
    expect(seen.none).toEqual({ shown: 0, locked: 0, chests: 0, finds: 0, seals: 0 });
    // the four sealed rooms are shut; of the open ones the throne room, the bedroom and the music room have a chest
    expect(seen.built).toEqual({ shown: 9, locked: 4, chests: 3, finds: 0, seals: 0 });
    expect(seen.all).toEqual({ shown: 9, locked: 0, chests: 0, finds: 7, seals: 7 });
  });

  it("says no rooms yet when nothing is built, in the words of the file", () => {
    render(<CastleAtlas state={emptyCastle()} open onOpenChange={() => {}} />);
    turn();
    expect(document.querySelector('[data-slot="castle-atlas"] [data-page="castle"]')?.textContent).toContain("Комнат пока нет");
  });

  it("gives each room its name and its state in words to a reader of the screen, in every language", async () => {
    const state = { ...previewState("built"), chests: ["library" as const], finds: ["bedroom" as const], unsealed: ["niche-east" as const] };
    for (const code of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      const { unmount } = render(<CastleAtlas state={state} here="bedroom" open onOpenChange={() => {}} />);
      turn();
      expect(rooms()).toHaveLength(mapOf(state, "bedroom", () => false).length);
      for (const r of rooms()) {
        const said = r.textContent ?? "";
        expect(said, `${code} ${r.dataset.room}`).toContain(roomName(r.dataset.room as (typeof ROOM_IDS)[number]));
        expect(said, `${code} ${r.dataset.room}`).not.toMatch(/\[[\w.]+\]/);
      }
      // nothing on the pages is a key of a missing line
      expect(atlas()?.textContent ?? "", code).not.toMatch(/\b(?:atlas|short|note|row|training|site)\.[a-z]/);
      unmount();
    }
    await act(() => i18n.changeLanguage("ru"));
    render(<CastleAtlas state={state} here="bedroom" open onOpenChange={() => {}} />);
    turn();
    expect(room("library").textContent).toBe("Библиотека. Открыто. Сундук открыт");
    expect(room("kitchen").textContent).toBe("Кухня. Закрыто");
    expect(room("bedroom").textContent).toBe("Спальня. Ты здесь. Открыто. Сундук не открыт. Находки найдены");
    expect(room("nest").textContent).toBe("Гнездо дракона. Открыто");
  });

  it("marks a hard chest by the data of its room", () => {
    render(<CastleAtlas state={previewState("built")} open onOpenChange={() => {}} />);
    turn();
    const hard = ROOM_IDS.filter((id) => ROOM_DATA[id]?.chests.some((chest) => chest.hard));
    for (const id of hard) {
      const said = room(id).textContent ?? "";
      if (room(id).dataset.state === "open") expect(said).toContain("Трудный сундук не открыт");
      else expect(said).not.toContain("сундук");
    }
  });

  it("can be worked from the keyboard: an open room is a button that goes there by a press, Enter or Space, a shut one is not", () => {
    const go = vi.fn();
    render(<CastleAtlas state={previewState("built")} onGo={go} toggle />);
    fireEvent.click(toggle());
    turn();
    const pressable = rooms().filter((r) => r.getAttribute("role") === "button");
    expect(pressable.map((r) => r.dataset.room).sort()).toEqual(["bedroom", "music", "nest", "throne", "vestibule"]);
    for (const r of pressable) expect(r.tabIndex).toBe(0);
    expect(room("kitchen").getAttribute("role")).toBe("img");
    fireEvent.click(room("throne"));
    expect(go).toHaveBeenLastCalledWith("throne");
    fireEvent.keyDown(room("music"), { key: "Enter" });
    expect(go).toHaveBeenLastCalledWith("music");
    fireEvent.keyDown(room("nest"), { key: " " });
    expect(go).toHaveBeenLastCalledWith("nest");
    fireEvent.click(room("kitchen"));
    fireEvent.keyDown(room("kitchen"), { key: "Enter" });
    expect(go).toHaveBeenCalledTimes(3);
  });

  it("has no room as a button when the page gives no way to go", () => {
    render(<CastleAtlas state={previewState("all")} open onOpenChange={() => {}} />);
    turn();
    expect(rooms().filter((r) => r.getAttribute("role") === "button")).toHaveLength(0);
    expect(rooms()).toHaveLength(9);
  });

  it("marks the room the child is in, once", () => {
    render(<CastleAtlas state={previewState("all")} here="tower" open onOpenChange={() => {}} />);
    turn();
    expect(document.querySelectorAll('[data-slot="castle-atlas"] [data-here="true"]')).toHaveLength(1);
    expect(room("tower").dataset.here).toBe("true");
    expect(document.querySelectorAll('[data-mark="here"]')).toHaveLength(1);
  });

  it("takes the hero to the castle, the village, its square, sandbox and camp, when the page gives a way", () => {
    const place = vi.fn();
    render(<CastleAtlas state={previewState("built")} hero={{ x: 0, z: 0 }} onPlace={place} open onOpenChange={() => {}} />);
    const go = (hot: string, to: string) => {
      fireEvent.click(document.querySelector(`[data-hot="${hot}"]`) as Element);
      expect(place).toHaveBeenLastCalledWith(to);
    };
    // on the whole map, and on the pages of the castle and the village
    tab("world");
    for (const [hot, to] of [
      ["to-castle", "castle"],
      ["to-square", "village"],
      ["to-sandbox", "sandbox"],
      ["to-camp", "camp"],
    ])
      go(hot, to);
    turn();
    for (const [hot, to] of [
      ["to-castle", "castle"],
      ["to-village", "village"],
      ["to-square", "village"],
      ["to-sandbox", "sandbox"],
      ["to-camp", "camp"],
    ])
      go(hot, to);
    cleanup();
    render(<CastleAtlas state={previewState("built")} open onOpenChange={() => {}} />);
    expect(document.querySelector("[data-hot^='to-']")).toBeNull();
  });

  it("opens where the hero is, each time anew: a room on the castle, the village on the village, anywhere else on the whole map", () => {
    const at = (props: Partial<Parameters<typeof CastleAtlas>[0]>, open = true) => <CastleAtlas state={previewState("built")} {...props} open={open} onOpenChange={() => {}} />;
    const { rerender } = render(at({ here: "throne" }));
    expect(pages()).toContain("castle");
    for (const [props, want] of [
      [{ hero: { x: 0, z: 10 } }, "village"],
      [{ hero: { x: 300, z: 300 } }, "world"],
      [{ here: "throne" }, "castle"],
      [{}, "world"],
    ] as const) {
      rerender(at(props, false));
      rerender(at(props));
      expect(pages(), JSON.stringify(props)).toContain(want);
    }
  });

  it("has a whole map, where a press on the map turns nothing; turns by the tabs of its sections, in the order the whole map, the village, the castle, and by the keys", () => {
    render(<CastleAtlas state={previewState("built")} hero={{ x: 0, z: 10 }} open onOpenChange={() => {}} />);
    expect(pages()).toEqual(["village", "castle"]);
    tab("world");
    expect(pages()).toEqual(["world"]);
    expect(document.querySelectorAll('[data-page="world"] [data-mark="here"]')).toHaveLength(1);
    // nothing on the map but the beacons is pressed: no part of it turns to a page
    expect(document.querySelectorAll('[data-page="world"] [data-hot^="page-"], [data-hot="back"], [data-hot="turn"]')).toHaveLength(0);
    fireEvent.click(document.querySelector('[data-page="world"]') as Element);
    expect(pages()).toEqual(["world"]);
    // the tabs: the whole map, the village, the castle, each with its name; the one shown is marked
    const tabs = [...document.querySelectorAll<HTMLElement>("[data-tab]")];
    expect(tabs.map((t) => [t.dataset.tab, t.textContent])).toEqual([
      ["world", "Вся карта"],
      ["village", "Деревня"],
      ["castle", "Замок"],
    ]);
    expect(tabs[0].getAttribute("aria-current")).toBe("page");
    tab("village");
    expect(pages()).toEqual(["village", "castle"]);
    tab("world");
    expect(pages()).toEqual(["world"]);
    tab("castle");
    expect(pages()).toEqual(["village", "castle"]);
    fireEvent.keyDown(atlas() as Element, { key: "ArrowLeft" });
    expect(pages()).toEqual(["world"]);
    fireEvent.keyDown(atlas() as Element, { key: "ArrowRight" });
    expect(pages()).toEqual(["village", "castle"]);
    fireEvent.keyDown(atlas() as Element, { key: "Home" });
    expect(pages()).toEqual(["world"]);
  });

  it("marks each place it can take the hero to by a beacon, and none where it cannot", () => {
    const beacons = () => [...document.querySelectorAll<HTMLElement>("[data-beacon]")].map((b) => b.dataset.beacon).sort();
    render(<CastleAtlas state={previewState("built")} here="throne" onGo={() => {}} onPlace={() => {}} open onOpenChange={() => {}} />);
    // on the whole map: the castle, the square, the sandbox and the camp
    tab("world");
    expect(beacons()).toEqual(["to-camp", "to-castle", "to-sandbox", "to-square"]);
    turn();
    // the open rooms but the one the hero is in, the bridge of the castle, and in the village the road to the castle, the square, the sandbox and the camp; no house
    expect(beacons()).toEqual(["room-bedroom", "room-music", "room-nest", "room-vestibule", "to-camp", "to-castle", "to-sandbox", "to-square", "to-village"]);
    cleanup();
    render(<CastleAtlas state={previewState("built")} open onOpenChange={() => {}} />);
    expect(beacons()).toEqual([]);
  });

  it("shows «Перенестись сюда» at the first touch of a beacon and goes at the second, or at a press of the words", () => {
    const go = vi.fn();
    render(<CastleAtlas state={previewState("built")} onGo={go} open onOpenChange={() => {}} />);
    turn();
    const beacon = () => document.querySelector('[data-beacon="room-music"]') as Element;
    const tip = () => document.querySelector('[data-part="tip"]');
    fireEvent.pointerDown(beacon(), { pointerType: "touch" });
    fireEvent.click(beacon());
    expect(go).not.toHaveBeenCalled();
    expect(beacon().hasAttribute("data-armed")).toBe(true);
    expect(tip()?.textContent).toContain("Перенестись сюда");
    fireEvent.pointerDown(beacon(), { pointerType: "touch" });
    fireEvent.click(beacon());
    expect(go).toHaveBeenLastCalledWith("music");
    // the words are a button too
    fireEvent.pointerDown(document.querySelector('[data-beacon="room-nest"]') as Element, { pointerType: "touch" });
    fireEvent.click(document.querySelector('[data-beacon="room-nest"]') as Element);
    fireEvent.click(tip() as Element);
    expect(go).toHaveBeenLastCalledWith("nest");
    expect(go).toHaveBeenCalledTimes(2);
  });

  it("shows the hero as a bright pin, with no words on the map, on the page it is on", () => {
    render(<CastleAtlas state={previewState("all")} hero={{ x: 0, z: 10 }} open onOpenChange={() => {}} />);
    turn();
    const hero = document.querySelectorAll('[data-page="village"] [data-mark="here"]');
    expect(hero).toHaveLength(1);
    expect(hero[0].textContent).toBe("");
    expect(hero[0].getAttribute("aria-label")).toBe("Ты здесь");
    expect(document.querySelector('[data-page="castle"] [data-mark="here"]')).toBeNull();
  });

  it("writes notes in the margin: which examples open a door, and what still waits", () => {
    render(<CastleAtlas state={openChest(previewState("built"), "throne")} open onOpenChange={() => {}} />);
    turn();
    const notes = [...document.querySelectorAll('[data-page="castle"] [data-k="note"]')].map((n) => n.textContent ?? "");
    expect(notes.some((n) => n.includes("кролик"))).toBe(true);
    expect(notes.some((n) => /ждут|ждёт/.test(n))).toBe(true);
  });

  it("tells what was opened once, in the words of the file, and takes the line away after a while", () => {
    vi.useFakeTimers();
    const view = render(<CastleAtlas state={previewState("built")} open onOpenChange={() => {}} />);
    const status = () => document.querySelector('[data-slot="castle-atlas"] [data-part="notice"]') as HTMLElement;
    expect(status().textContent).toBe("");
    view.rerender(<CastleAtlas state={unsealDoor(previewState("built"), "niche-west")} open onOpenChange={() => {}} />);
    expect(status().textContent).toBe("Дверь открыта");
    expect(status().getAttribute("aria-live")).toBe("polite");
    view.rerender(<CastleAtlas state={openChest(unsealDoor(previewState("built"), "niche-west"), "library")} open onOpenChange={() => {}} />);
    expect(status().textContent).toMatch(/^В комнате новый набор: .+/);
    view.rerender(<CastleAtlas state={findIn(openChest(unsealDoor(previewState("built"), "niche-west"), "library"), "library")} open onOpenChange={() => {}} />);
    expect(status().textContent).toBe("В комнате появились находки");
    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(status().textContent).toBe("");
    view.rerender(<CastleAtlas state={previewState("built")} open onOpenChange={() => {}} />);
    expect(status().textContent).toBe("");
  });
});

describe("The atlas of the new look, with the settlement of the dragons and the sea", () => {
  beforeEach(() => void (look.mode = "new"));
  afterEach(() => void (look.mode = "classic"));
  const beacons = () => [...document.querySelectorAll<HTMLElement>("[data-beacon]")].map((b) => b.dataset.beacon).sort();

  for (const night of [false, true])
    it(`has a spread of its own for the settlement, ${night ? "by night" : "by day"}, and takes the hero to it and to the sea from the whole map`, () => {
      const place = vi.fn();
      render(<CastleAtlas state={previewState("built")} hero={{ x: 0, z: 10 }} night={night} onPlace={place} open onOpenChange={() => {}} />);
      tab("world");
      expect(pages()).toEqual(["world"]);
      expect(beacons()).toEqual(["to-camp", "to-castle", "to-dragons", "to-mine", "to-sandbox", "to-sea", "to-square"]);
      for (const to of ["dragons", "mine", "sea"]) {
        fireEvent.click(document.querySelector(`[data-hot="to-${to}"]`) as Element);
        expect(place).toHaveBeenLastCalledWith(to);
      }
      expect([...document.querySelectorAll<HTMLElement>("[data-tab]")].map((t) => t.textContent)).toEqual(["Вся карта", "Деревня", "Замок", "Драконы"]);
      tab("mountain");
      expect(pages()).toEqual(["mountain"]);
      const page = document.querySelector('[data-page="mountain"]') as Element;
      expect(page.textContent).toContain("Обиталище драконов");
      // three dragons and no more, the gate, the mine and the nests
      expect(page.querySelectorAll('[data-part="dragon"]')).toHaveLength(3);
      expect(page.querySelectorAll('[data-part="dragon-gate"]')).toHaveLength(1);
      expect(page.querySelectorAll('[data-part="nest"]').length).toBeGreaterThan(0);
      expect(page.innerHTML).not.toMatch(/NaN|undefined/);
      expect(beacons()).toEqual(["to-dragons", "to-mine"]);
      fireEvent.click(document.querySelector('[data-hot="to-mine"]') as Element);
      expect(place).toHaveBeenLastCalledWith("mine");
      tab("world");
      expect(pages()).toEqual(["world"]);
    });

  it("opens on the settlement for a hero that stands there or at the mine", () => {
    render(<CastleAtlas state={previewState("built")} hero={{ x: -195, z: -30 }} open onOpenChange={() => {}} />);
    expect(pages()).toEqual(["mountain"]);
    expect(document.querySelectorAll('[data-page="mountain"] [data-mark="here"]')).toHaveLength(1);
  });
});

describe("Every way to a map leads to the one atlas", () => {
  // the source of every file of the app, the tests aside
  const sources = import.meta.glob<string>(["../**/*.{ts,tsx}", "!../**/*.test.{ts,tsx}", "!../routeTree.gen.ts"], { query: "?raw", import: "default", eager: true });

  it("is the only map a page of the app draws: no page uses the old plan of the rooms or the old map of the world", () => {
    const old = /\bCastleMap\b(?!\w)|\bGameWorldMap\b|\bGameCastlePlan\b|@kit\/components\/castle-map\b/;
    const users = Object.entries(sources)
      // the old plan of the rooms itself is kept, unused, until the owner takes it away
      .filter(([path]) => path !== "./CastleMap.tsx")
      .filter(([, text]) => old.test(text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1")))
      .map(([path]) => path);
    expect(users).toEqual([]);
    // the pages that show a map: the game (its pause and the view of a grown-up) and the sheet of the openings
    const atlasUsers = Object.entries(sources)
      .filter(([, text]) => /from "@\/components\/CastleAtlas"/.test(text))
      .map(([path]) => path.replace(/^\.\.\//, ""))
      .sort();
    expect(atlasUsers).toEqual(["routes/castle-unlock.tsx", "routes/castle.tsx"]);
  });

  it("opens the atlas on the sheet of the openings in development", async () => {
    const router = createAppRouter({ history: createMemoryHistory({ initialEntries: ["/castle-unlock?state=built&open=true"] }) });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    await vi.waitFor(() => expect(atlas()).not.toBeNull(), { timeout: 4000 });
    expect(document.querySelectorAll('[data-slot="castle-map"], [data-game="map.world"]')).toHaveLength(0);
    expect(screen.getAllByText("Карта замка").length).toBeGreaterThan(0);
  });
});

describe("The words of the atlas", () => {
  it("are in the four files with the same lines and the same places of values", () => {
    const files = Object.fromEntries(LANGUAGES.map((code) => [code, textsOf("castle/atlas", code) ?? undefined]));
    expect(approvedTextProblems(files, IDS)).toEqual([]);
  });

  it("have no line of the Russian that says «урок»", () => {
    const ru = Object.values(textsOf("castle/atlas", "ru")?.lines ?? {});
    expect(ru.filter((line) => /урок/i.test(line))).toEqual([]);
  });
});
