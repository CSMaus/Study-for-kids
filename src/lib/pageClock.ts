import { setPageClock } from "@/castle/kit/clock";
import { setWorkClock } from "@/world/frames";

/**
 * the clock of the page, given to the world and the castle, which read none of their own (their rules: src/world/rules.test.ts, src/castle/rules.test.ts): the world counts with it how long
 * its loop worked in a frame (the meter of frames), the castle how long it worked in a free moment on the rooms made ahead. it is given once, when the app starts (src/boot.tsx)
 */
export function givePageClock(): void {
  const now = (): number => performance.now();
  setWorkClock(now);
  setPageClock({
    now,
    later: (run, ms) => {
      const id = setTimeout(run, ms);
      return () => clearTimeout(id);
    },
  });
}
