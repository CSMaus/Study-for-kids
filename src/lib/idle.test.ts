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
