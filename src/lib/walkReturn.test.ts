import { afterEach, describe, expect, it, vi } from "vitest";
import { emptyProgress } from "@/lessons/engine";
import { ANNEX_IDS } from "@/castle/ids";
import { stateAt } from "@/castle/walk/access";
import { canStand } from "@/castle/walk/grid";
import { worldPlace } from "@/castle/walk/world";
import { gameSaves } from "./castleGame";
import { signNear, signsOf } from "./castleSigns";
import { SANDBOX_SIGN, walkVillage } from "./sandboxYard";
import { arriveBack, backToGame, fromSandbox, leaveGame, takeArriving, takeBack } from "./walkReturn";

/** the sandbox is a place of the world (the owner, 24.12.2026): every way back from its page brings the hero to its sign; a sandbox opened by its address goes to the main menu */
describe("the way back from the page of the sandbox", () => {
  afterEach(() => {
    takeBack();
    takeArriving();
    vi.useRealTimers();
  });

  it("puts the hero at the sign in the save, on ground it can stand on, looking away from the board, with the sign's line", () => {
    gameSaves.save({ ...gameSaves.load(), hero: { place: "library", by: "door", x: 1, z: 2, floor: 0, yaw: 0, pitch: 0 } });
    leaveGame("walk", fromSandbox());
    expect(takeBack()).toBe("walk");
    const hero = gameSaves.load().hero!;
    expect(hero).toEqual(fromSandbox());
    expect(hero.place).toBe("world");
    const progress = emptyProgress();
    const place = worldPlace({ picture: walkVillage(progress, false), state: stateAt(20, ANNEX_IDS, true) });
    expect(canStand(place.cells, hero.x, hero.z, 0)).toBe(true);
    expect(signNear(signsOf(progress), hero.x, hero.z, hero.yaw)?.kind).toBe("sandbox");
    // away from the board: the way to the sign is straight behind
    const far = Math.hypot(SANDBOX_SIGN[0] - hero.x, SANDBOX_SIGN[1] - hero.z);
    expect(((SANDBOX_SIGN[0] - hero.x) * Math.sin(hero.yaw) + (SANDBOX_SIGN[1] - hero.z) * Math.cos(hero.yaw)) / far).toBeCloseTo(-1, 5);
  });

  it("is taken once", () => {
    leaveGame("walk", fromSandbox());
    expect(takeBack()).toBe("walk");
    expect(takeBack()).toBeNull();
  });

  it("leads into the walk after the passage of cubes (no world takes it here, so the page goes on by itself)", () => {
    vi.useFakeTimers();
    leaveGame("walk", fromSandbox());
    const go = vi.fn();
    backToGame(true, go);
    expect(go).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(go).toHaveBeenCalledWith("walk");
    expect(gameSaves.load().hero).toEqual(fromSandbox());
  });

  it("from a sandbox opened by its address leads to the main menu at once, and the save is not touched", () => {
    const before = { place: "world", by: "village", x: 5, z: 6, floor: 0, yaw: 1, pitch: 0 };
    gameSaves.save({ ...gameSaves.load(), hero: before });
    const go = vi.fn();
    backToGame(false, go);
    expect(go).toHaveBeenCalledWith(null);
    expect(gameSaves.load().hero).toEqual(before);
  });

  it("taken by the browser's back is kept for the game's page, once", () => {
    arriveBack("walk");
    expect(takeArriving()).toBe("walk");
    expect(takeArriving()).toBeNull();
  });
});
