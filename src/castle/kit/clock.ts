/**
 * the clock of the page and its later call, for the one piece of the castle that measures its own work (the rooms made ahead, kit/prepare.ts: how long a free moment was worked in).
 * the castle reads no clock and sets no timer of its own: the page gives them here (src/lib/pageClock.ts). until it does, and in a check, the clock stands at nought (a free moment is
 * worked in until its own end) and a later call comes right after this step's work
 */
export type PageClock = {
  /** the time on the page's clock, in milliseconds */
  now(): number;
  /** `run` after `ms` milliseconds; the function given back calls it off */
  later(run: () => void, ms: number): () => void;
};

const STANDING: PageClock = {
  now: () => 0,
  later: (run) => {
    const call = { off: false };
    queueMicrotask(() => {
      if (!call.off) run();
    });
    return () => {
      call.off = true;
    };
  },
};

/** the clock given (an object kept, so that the file keeps no variable of its own) */
const held: { clock: PageClock } = { clock: STANDING };

export const pageClock = (): PageClock => held.clock;

/** the page gives its clock */
export function setPageClock(clock: PageClock): void {
  held.clock = clock;
}
