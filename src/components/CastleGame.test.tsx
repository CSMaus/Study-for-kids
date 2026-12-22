import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CastleGameMenus } from "./CastleGame";
import { createGame } from "@/game/game";
import type { GameState } from "@/game/machine";
import { defaultValues, type SettingValues } from "@/game/settings";
import { createWalkPort } from "@/lib/castleGame";
import type { CastleGame } from "@/lib/useCastleGame";

/** the device of a test: a finger or a mouse, the size of the screen, how it is held, and whether the browser can fix the screen sideways */
function device({ coarse, width, height, upright = false, lockable = true }: { coarse: boolean; width: number; height: number; upright?: boolean; lockable?: boolean }) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(pointer: coarse)" ? coarse : query === "(orientation: portrait)" ? upright : false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  Object.defineProperty(window.screen, "width", { configurable: true, value: width });
  Object.defineProperty(window.screen, "height", { configurable: true, value: height });
  const lock = vi.fn(() => Promise.resolve());
  const unlock = vi.fn();
  Object.defineProperty(window.screen, "orientation", { configurable: true, value: lockable ? { lock, unlock } : {} });
  const requestFullscreen = vi.fn(() => Promise.resolve());
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, value: true });
  Object.defineProperty(document, "fullscreenElement", { configurable: true, value: null });
  Object.defineProperty(document.documentElement, "requestFullscreen", { configurable: true, value: requestFullscreen });
  return { lock, unlock, requestFullscreen };
}

const PHONE = { coarse: true, width: 390, height: 844 };
const TABLET = { coarse: true, width: 820, height: 1180 };
const DESKTOP = { coarse: false, width: 1920, height: 1080 };

function show(state: GameState, settings: SettingValues = defaultValues()) {
  const game = createGame({ state, settings });
  const press = vi.fn();
  const castle: CastleGame = { hold: { game, port: createWalkPort(), kept: true }, state, settings, press, hero: () => null, hasSave: false, locked: false, free: false };
  render(<CastleGameMenus castle={castle} owner={false} map={null} world={false} />);
  return { game, press };
}

const play = () => document.querySelector('[data-game="start.play"]') as HTMLButtonElement;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("The game on a phone", () => {
  it("fills the screen and fixes it sideways when Play is pressed on a phone", async () => {
    const d = device(PHONE);
    const { press } = show({ id: "start", page: null });
    fireEvent.click(play());
    expect(d.requestFullscreen).toHaveBeenCalledTimes(1);
    await act(async () => {});
    expect(d.lock).toHaveBeenCalledWith("landscape");
    expect(press).toHaveBeenCalledWith(expect.objectContaining({ type: "play" }));
  });

  it("does not ask for the full screen or a turn on a tablet or a computer, nor on a phone that may be held as the child likes", async () => {
    for (const kind of [TABLET, DESKTOP]) {
      const d = device(kind);
      const { press } = show({ id: "start", page: null });
      fireEvent.click(play());
      await act(async () => {});
      expect(d.requestFullscreen).not.toHaveBeenCalled();
      expect(d.lock).not.toHaveBeenCalled();
      expect(press).toHaveBeenCalledWith(expect.objectContaining({ type: "play" }));
      cleanup();
    }
    const d = device(PHONE);
    show({ id: "start", page: null }, { ...defaultValues(), orientation: "any" });
    fireEvent.click(play());
    await act(async () => {});
    expect(d.requestFullscreen).not.toHaveBeenCalled();
    expect(d.lock).not.toHaveBeenCalled();
  });

  it("says nothing to the child when the browser refuses", async () => {
    const d = device(PHONE);
    d.requestFullscreen.mockImplementation(() => Promise.reject(new Error("no")));
    show({ id: "start", page: null });
    expect(() => fireEvent.click(play())).not.toThrow();
    await act(async () => {});
    expect(d.lock).not.toHaveBeenCalled();
  });

  it("shows the setting of the turning only on a phone, and lets the screen turn when it is set to free turning", () => {
    device(DESKTOP);
    show({ id: "start", page: "settings" });
    expect(document.querySelector('[data-setting="orientation.landscape"]')).toBeNull();
    cleanup();
    device(TABLET);
    show({ id: "start", page: "settings" });
    expect(document.querySelector('[data-setting="orientation.landscape"]')).toBeNull();
    cleanup();
    const d = device(PHONE);
    const { game } = show({ id: "start", page: "settings" });
    expect(document.querySelector('[data-setting="orientation.landscape"]')).not.toBeNull();
    fireEvent.click(document.querySelector('[data-setting="orientation.any"]') as HTMLButtonElement);
    expect(game.get().settings.orientation).toBe("any");
    expect(d.unlock).toHaveBeenCalled();
  });

  it("asks the child to turn a phone held upright over the walk when the screen could not be fixed, and only then", () => {
    device({ ...PHONE, upright: true, lockable: false });
    show({ id: "walk" });
    expect(document.querySelector('[data-game="turn"]')?.textContent).toBe("Turn the phone sideways");
    cleanup();
    // held sideways: no hint
    device({ ...PHONE, upright: false, lockable: false });
    show({ id: "walk" });
    expect(document.querySelector('[data-game="turn"]')).toBeNull();
    cleanup();
    // the child chose to hold it as they like
    device({ ...PHONE, upright: true, lockable: false });
    show({ id: "walk" }, { ...defaultValues(), orientation: "any" });
    expect(document.querySelector('[data-game="turn"]')).toBeNull();
    cleanup();
    // a tablet held upright is never asked
    device({ ...TABLET, upright: true, lockable: false });
    show({ id: "walk" });
    expect(document.querySelector('[data-game="turn"]')).toBeNull();
  });
});
