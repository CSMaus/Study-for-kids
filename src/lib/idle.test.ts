import { afterEach, describe, expect, it, vi } from "vitest";
import { inIdleMoments } from "./idle";

describe("inIdleMoments in a browser with no requestIdleCallback (Safari)", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("ends a work of 300 pieces in a few seconds, not in minutes (the picture behind the start screen was never seen in Safari)", () => {
    vi.stubGlobal("requestIdleCallback", undefined);
    vi.useFakeTimers();
    let left = 300;
    // one piece per moment, the worst case: the moments must follow each other soon
    inIdleMoments(() => --left > 0);
    vi.advanceTimersByTime(6000);
    expect(left).toBe(0);
  });

  it("brisk: begins at once and its moments follow each other closely", () => {
    vi.stubGlobal("requestIdleCallback", undefined);
    vi.useFakeTimers();
    let left = 300;
    let first = -1;
    inIdleMoments(() => {
      if (first < 0) first = Date.now();
      return --left > 0;
    }, true);
    const start = Date.now();
    vi.advanceTimersByTime(1600);
    expect(left).toBe(0);
    expect(first - start).toBeLessThan(50);
  });

  it("watched: a moment that never comes is asked for again, and the work ends; unwatched it stands", () => {
    vi.useFakeTimers();
    // a browser that loses the third moment asked for
    const losing = () => {
      let asked = 0;
      vi.stubGlobal("requestIdleCallback", (run: (d: { timeRemaining(): number }) => void) => {
        asked++;
        if (asked !== 3) setTimeout(() => run({ timeRemaining: () => 0 }), 1);
        return asked;
      });
      vi.stubGlobal("cancelIdleCallback", () => {});
    };
    losing();
    let left = 10;
    inIdleMoments(() => --left > 0, true);
    vi.advanceTimersByTime(10000);
    expect(left).toBe(8);
    losing();
    left = 10;
    let runs = 0;
    inIdleMoments(() => (runs++, --left > 0), true, 2500);
    vi.advanceTimersByTime(10000);
    expect(left).toBe(0);
    // once ended, the watch asks for nothing more
    expect(runs).toBe(10);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a page that is never idle: a moment that comes late is worked in by the clock, and the next is not waited for long", () => {
    vi.useFakeTimers();
    vi.stubGlobal("requestIdleCallback", (run: (d: { timeRemaining(): number; didTimeout: boolean }) => void, asked: { timeout: number }) => setTimeout(() => run({ timeRemaining: () => 0, didTimeout: true }), asked.timeout));
    vi.stubGlobal("cancelIdleCallback", (id: ReturnType<typeof setTimeout>) => clearTimeout(id));
    let left = 60;
    // a piece takes a millisecond of the clock
    const piece = () => (vi.setSystemTime(Date.now() + 1), --left > 0);
    vi.stubGlobal("performance", { now: () => Date.now() });
    inIdleMoments((more) => {
      while (piece()) if (!more()) return true;
      return false;
    });
    vi.advanceTimersByTime(5000);
    expect(left).toBe(0);
  });

  it("stops when called off", () => {
    vi.stubGlobal("requestIdleCallback", undefined);
    vi.useFakeTimers();
    let done = 0;
    const stop = inIdleMoments(() => {
      done++;
      return true;
    });
    vi.advanceTimersByTime(400);
    stop();
    const at = done;
    vi.advanceTimersByTime(2000);
    expect(done).toBe(at);
  });
});
