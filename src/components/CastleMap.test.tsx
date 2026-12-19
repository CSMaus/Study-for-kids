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
import { approvedTextProblems } from "@/test/approved";
import { CastleMap } from "@/components/CastleMap";

const LANGUAGES = ["ru", "en", "ko", "fr"];
const IDS = ["map.title", "map.locked", "map.open", "map.chest", "map.chestHard", "map.chestOpen", "map.finds", "map.here", "map.empty", "unlock.door", "unlock.chest", "unlock.finds"];

beforeEach(async () => {
  await act(() => i18n.changeLanguage("ru"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const toggle = () => document.querySelector('[data-part="toggle"]') as HTMLButtonElement;
const rooms = () => Array.from(document.querySelectorAll<HTMLElement>("[data-room]"));
const room = (id: string) => document.querySelector(`[data-room="${id}"]`) as HTMLElement;

describe("The small map", () => {
  it("is a small panel with a title and no names that opens into a larger one by a press of its button", () => {
    render(<CastleMap state={previewState("built")} />);
    expect(toggle().textContent).toContain("Карта замка");
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(document.querySelector('[data-slot="castle-map"]')?.getAttribute("data-open")).toBe("false");
    // no name is on show while it is small, though a reader of the screen has each room
    expect(document.querySelector('[data-part="plan"]')?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByText("Библиотека", { selector: "span:not(.sr-only)" })).toBeNull();
    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(document.querySelector('[data-part="plan"]')?.getAttribute("aria-hidden")).toBeNull();
    expect(screen.getByText("Библиотека", { selector: "span:not(.sr-only)" })).toBeTruthy();
  });

  it("shows the three states: nothing built, all built and nothing opened, all opened", () => {
    const seen: Record<string, { shown: number; locked: number; diamonds: number; stars: number; rings: number }> = {};
    for (const name of PREVIEW_STATES) {
      const { unmount } = render(<CastleMap state={previewState(name)} open onOpenChange={() => {}} />);
      seen[name] = {
        shown: rooms().length,
        locked: rooms().filter((r) => r.dataset.state === "locked").length,
        diamonds: document.querySelectorAll('[data-mark="chest"]').length,
        stars: document.querySelectorAll('[data-mark="finds"]').length,
        rings: document.querySelectorAll('[data-mark="chest-open"]').length,
      };
      unmount();
    }
    expect(seen.none).toEqual({ shown: 0, locked: 0, diamonds: 0, stars: 0, rings: 0 });
    // the four sealed rooms are shut; of the open ones the throne room, the bedroom and the music room have a chest
    expect(seen.built).toEqual({ shown: 9, locked: 4, diamonds: 3, stars: 0, rings: 0 });
    expect(seen.all).toEqual({ shown: 9, locked: 0, diamonds: 0, stars: 7, rings: 7 });
  });

  it("says no rooms yet when nothing is built, in the words of the file", () => {
    render(<CastleMap state={emptyCastle()} open onOpenChange={() => {}} />);
    expect(screen.getByText("Комнат пока нет")).toBeTruthy();
  });

  it("gives each room its name and its state in words to a reader of the screen, in every language", async () => {
    for (const code of LANGUAGES) {
      await act(() => i18n.changeLanguage(code));
      const state = { ...previewState("built"), chests: ["library" as const], finds: ["bedroom" as const], unsealed: ["niche-east" as const] };
      const { unmount } = render(<CastleMap state={state} here="bedroom" />);
      const map = mapOf(state, "bedroom", () => false);
      expect(rooms()).toHaveLength(map.length);
      for (const r of rooms()) {
        const said = r.textContent ?? "";
        expect(said, `${code} ${r.dataset.room}`).toContain(roomName(r.dataset.room as (typeof ROOM_IDS)[number]));
        expect(said, `${code} ${r.dataset.room}`).not.toMatch(/\[[\w.]+\]/);
      }
      unmount();
    }
    await act(() => i18n.changeLanguage("ru"));
    const state = { ...previewState("built"), chests: ["library" as const], finds: ["bedroom" as const], unsealed: ["niche-east" as const] };
    render(<CastleMap state={state} here="bedroom" />);
    expect(room("library").textContent).toBe("Библиотека. Открыто. Сундук открыт");
    expect(room("kitchen").textContent).toBe("Кухня. Закрыто");
    expect(room("bedroom").textContent).toBe("Спальня. Ты здесь. Открыто. Сундук не открыт. Находки найдены");
    expect(room("throne").textContent).toBe("Тронный зал. Открыто. Сундук не открыт");
    expect(room("nest").textContent).toBe("Гнездо дракона. Открыто");
  });

  it("marks a hard chest by the data of its room, as hard", () => {
    render(<CastleMap state={previewState("built")} />);
    const hard = ROOM_IDS.filter((id) => ROOM_DATA[id]?.chests.some((chest) => chest.hard));
    for (const id of hard) {
      const said = room(id).textContent ?? "";
      // a hard chest in a room that is open is said as a hard one; in a shut room it is not said at all
      if (room(id).dataset.state === "open") expect(said).toContain("Трудный сундук не открыт");
      else expect(said).not.toContain("сундук");
    }
  });

  it("can be worked from the keyboard: the title opens it, and in the fly-round an open room is a button that goes there, a shut one is not", () => {
    const go = vi.fn();
    render(<CastleMap state={previewState("built")} onGo={go} />);
    const button = toggle();
    button.focus();
    expect(document.activeElement).toBe(button);
    // a button is pressed by Enter and by Space in a browser, as a click
    fireEvent.click(button);
    const pressable = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-room] button"));
    expect(pressable.map((b) => b.closest("li")?.dataset.room).sort()).toEqual(["bedroom", "music", "nest", "throne", "vestibule"]);
    for (const b of pressable) expect(b.tabIndex).toBe(0);
    expect(room("kitchen").querySelector("button")).toBeNull();
    fireEvent.click(pressable.find((b) => b.closest("li")?.dataset.room === "throne") as HTMLButtonElement);
    expect(go).toHaveBeenCalledWith("throne");
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("only shows in the walk: no room is a button when the page gives no way to go", () => {
    render(<CastleMap state={previewState("all")} open onOpenChange={() => {}} />);
    expect(document.querySelectorAll("[data-room] button")).toHaveLength(0);
    expect(rooms()).toHaveLength(9);
  });

  it("marks the room the child is in, once", () => {
    render(<CastleMap state={previewState("all")} here="tower" open onOpenChange={() => {}} />);
    expect(document.querySelectorAll('[data-here="true"]')).toHaveLength(1);
    expect(room("tower").dataset.here).toBe("true");
    expect(document.querySelectorAll('[data-mark="here"]')).toHaveLength(1);
  });

  it("tells what was opened once, in the words of the file, and takes the line away after a while", () => {
    vi.useFakeTimers();
    const view = render(<CastleMap state={previewState("built")} open onOpenChange={() => {}} />);
    const status = () => document.querySelector('[data-part="notice"]') as HTMLElement;
    expect(status().textContent).toBe("");
    view.rerender(<CastleMap state={unsealDoor(previewState("built"), "niche-west")} open onOpenChange={() => {}} />);
    expect(status().textContent).toBe("Дверь открыта");
    expect(status().getAttribute("aria-live")).toBe("polite");
    view.rerender(<CastleMap state={openChest(unsealDoor(previewState("built"), "niche-west"), "library")} open onOpenChange={() => {}} />);
    expect(status().textContent).toMatch(/^В комнате новый набор: .+/);
    expect(status().textContent).not.toMatch(/\[/);
    view.rerender(<CastleMap state={findIn(openChest(unsealDoor(previewState("built"), "niche-west"), "library"), "library")} open onOpenChange={() => {}} />);
    expect(status().textContent).toBe("В комнате появились находки");
    act(() => {
      vi.advanceTimersByTime(7000);
    });
    expect(status().textContent).toBe("");
    // taking a thing back says nothing
    view.rerender(<CastleMap state={previewState("built")} open onOpenChange={() => {}} />);
    expect(status().textContent).toBe("");
  });
});

describe("The words of the map", () => {
  it("are in the four files with the same lines and the same places of values, and every room has its name in all four", () => {
    const files = Object.fromEntries(LANGUAGES.map((code) => [code, textsOf("castle/map", code) ?? undefined]));
    expect(approvedTextProblems(files, IDS)).toEqual([]);
    for (const code of LANGUAGES) for (const room of ROOM_IDS) expect(textsOf(`castle/${room}`, code)?.lines[`room.${room}`], `${code} ${room}`).toBeTruthy();
  });

  it("have the Russian of the task as it was given", () => {
    const ru = textsOf("castle/map", "ru")?.lines ?? {};
    expect(ru).toMatchObject({
      "map.title": "Карта замка",
      "map.locked": "Закрыто",
      "map.chest": "Сундук не открыт",
      "map.finds": "Находки найдены",
      "map.here": "Ты здесь",
      "unlock.door": "Дверь открыта",
      "unlock.chest": "В комнате новый набор: {{name}}",
      "unlock.finds": "В комнате появились находки",
    });
  });

  it("have a name for every set that a chest gives, so that the line of the new set is never a missing one", () => {
    for (const code of LANGUAGES) for (const id of ROOM_IDS) {
      const set = ROOM_DATA[id]?.set;
      if (set) expect(textsOf(`castle/${id}`, code)?.lines[set], `${code} ${id} ${set}`).toBeTruthy();
    }
  });
});
