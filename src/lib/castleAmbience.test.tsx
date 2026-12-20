import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBus } from "@/game/bus";
import { DAYTIME } from "@/game/daytime";
import { createGame, type Game } from "@/game/game";
import { defaultValues } from "@/game/settings";
import { useCastleAmbience, type AmbienceDebug } from "@/lib/castleAmbience";
import { nightGiven } from "@/world/daylight";

const debug = (): AmbienceDebug => (window as unknown as { __ambience: AmbienceDebug }).__ambience;

describe("The light and the sound of the castle's game", () => {
  let now = 0;
  let game: Game;
  const pass = (seconds: number) => {
    now += seconds * 1000;
  };
  beforeEach(() => {
    now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    game = createGame({ state: { id: "walk" }, settings: defaultValues() }, createBus());
  });
  afterEach(() => vi.restoreAllMocks());

  it("gives the pictures the night as a number, and takes it back when the page goes", () => {
    expect(nightGiven()).toBeNull();
    const page = renderHook(() => useCastleAmbience(game, { night: false }));
    expect(page.result.current.night).toBe(false);
    expect(nightGiven()).toBe(0);
    page.unmount();
    expect(nightGiven()).toBeNull();
  });

  it("goes by itself with the cycle on while the hero is led, stands under a pause, and stands with the cycle off", () => {
    renderHook(() => useCastleAmbience(game, { night: false }));
    const p0 = debug().time().phase;
    pass(60);
    expect(debug().time().phase).toBeCloseTo(p0 + 60 / DAYTIME.cycleSeconds, 6);
    act(() => void game.send({ type: "pause" }));
    const p1 = debug().time().phase;
    pass(600);
    expect(debug().time()).toMatchObject({ phase: p1, running: false });
    act(() => void game.send({ type: "resume" }));
    pass(60);
    expect(debug().time().phase).toBeCloseTo(p1 + 60 / DAYTIME.cycleSeconds, 6);
    act(() => game.set("cycle", false));
    const p2 = debug().time().phase;
    pass(600);
    expect(debug().time()).toMatchObject({ phase: p2, running: false });
  });

  it("comes to the night by the button over a couple of seconds, and the page is told it is night", () => {
    const page = renderHook(() => useCastleAmbience(game, { night: false }));
    act(() => game.set("time", "night"));
    expect(nightGiven()).toBe(0);
    pass(DAYTIME.turnSeconds / 2);
    expect(nightGiven()).toBeGreaterThan(0.2);
    expect(nightGiven()).toBeLessThan(0.8);
    pass(DAYTIME.turnSeconds);
    expect(nightGiven()).toBe(1);
    expect(page.result.current.night).toBe(true);
    expect(debug().time().phase).toBeGreaterThanOrEqual(DAYTIME.points.night);
  });

  it("puts the clock back at the point of the day when the button of the day is pressed in the day", async () => {
    renderHook(() => useCastleAmbience(game, { night: false }));
    pass(0.3 * DAYTIME.cycleSeconds);
    expect(debug().time().phase).toBeCloseTo(DAYTIME.points.day + 0.3, 6);
    expect(debug().time().time).toBe("day");
    await act(async () => {
      game.bus.emit({ type: "menu.press", id: "settings.time" });
      await Promise.resolve();
    });
    expect(debug().time().phase).toBeCloseTo(DAYTIME.points.day, 6);
  });

  it("sets the setting of the time to follow the clock when the day becomes the night, so it is kept with the settings", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const said: unknown[] = [];
    game.bus.on("setting", (e) => said.push([e.id, e.value]));
    renderHook(() => useCastleAmbience(game, { night: false }));
    pass((DAYTIME.dusk[1] - DAYTIME.points.day) * DAYTIME.cycleSeconds + 5);
    act(() => vi.advanceTimersByTime(1100));
    expect(game.get().settings.time).toBe("night");
    expect(said).toEqual([["time", "night"]]);
    // the setting followed the clock: the clock was not put back to the point of the button
    expect(debug().time().phase).toBeGreaterThan(DAYTIME.dusk[1]);
    expect(nightGiven()).toBeCloseTo(1, 2);
    vi.useRealTimers();
  });

  it("holds the night while the owner's switch is on, whatever the clock says", () => {
    const page = renderHook(({ night }) => useCastleAmbience(game, { night }), { initialProps: { night: false } });
    page.rerender({ night: true });
    pass(DAYTIME.turnSeconds + 0.1);
    expect(nightGiven()).toBe(1);
    expect(page.result.current.night).toBe(true);
    page.rerender({ night: false });
    pass(DAYTIME.turnSeconds + 0.1);
    expect(nightGiven()).toBe(0);
  });

  it("asks for the sound an event of the bus names, and counts it", () => {
    renderHook(() => useCastleAmbience(game, { night: false }));
    act(() => {
      game.bus.emit({ type: "menu.press", id: "pause.resume" });
      game.bus.emit({ type: "step", surface: "grass" });
      game.bus.emit({ type: "door", id: "portal", sealed: true });
      game.bus.emit({ type: "state", from: "walk", to: "walk" });
    });
    expect(debug().soundCounts().called).toEqual({ "menu.press": 1, "step.grass": 1, "door.locked": 1 });
    expect(debug().sounds()).toBe(0);
  });
});
