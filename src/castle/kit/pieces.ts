import { truePage } from "@/look/mode";
import { pageClock } from "./clock";
import { drain, type Steps } from "./reach";

/**
 * a long making (reach.ts, `Steps`: the grid of the world, the dragon of the walk) made a piece at a time, so the picture of the page goes on moving meanwhile. by default in the free
 * moments of the page (`requestIdleCallback`), each worked in until `PIECE_BUDGET` of it is used; when the making is waited for (`Pace.hurry`: the loading screen of the walk) in steps of the
 * page one after another, each of `HURRY_BUDGET`, without waiting for free moments. the time is the free moment's own time left, and a hurried step makes as many pieces as the pace
 * counted in the free moments says fit in it; only a moment that came late is worked in by the clock of the page (kit/clock.ts).
 */

type Idle = { timeRemaining(): number; didTimeout?: boolean };
type AsksIdle = { requestIdleCallback?: (run: (deadline: Idle) => void, o?: { timeout: number }) => number };
/** how long one free moment is worked in at most, in milliseconds (a free moment of the page with no frame waiting is up to 50), and how long a piece waits for a free moment at most */
const PIECE_BUDGET = 12;
const PIECE_WAIT = 100;
/** how long a moment that came late, with no time left in it, is worked in, in milliseconds */
const LATE_BUDGET = 6;
/** how long one step of the page is worked in when the making is hurried, and the least time a free moment is worked in to count the pace from it, in milliseconds */
const HURRY_BUDGET = 30;
const PACE_LEAST = 2;

/** how many pieces the making makes in a millisecond (null until it is counted in a free moment), and whether it is waited for */
export type Pace = { perMs: number | null; hurry: boolean };

/**
 * answers in a step of the page of its own, right after this one: work that follows (the walk made when its pieces are there) is not added to the step that asked (the press of "play").
 * a check answers at once. (Safari tells of no free moments, and was taken for a check: the whole walk was made in the very step of the press, 30.12.2026)
 */
export function nextStep(): Promise<void> {
  const ask = (globalThis as unknown as AsksIdle).requestIdleCallback;
  if ((typeof ask !== "function" && !truePage()) || typeof MessageChannel !== "function") return Promise.resolve();
  return new Promise<void>((done) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      done();
    };
    channel.port2.postMessage(null);
  });
}

/** a free moment for a browser that tells of none (Safari): a later step of the page, as long as a free moment is at most (each is worked in for `PIECE_BUDGET` of it), so the frames and the presses go between the steps */
const OWN_MOMENT = 50;
const ownMoment = (run: (deadline: Idle) => void): void => {
  pageClock().later(() => {
    const began = pageClock().now();
    run({ timeRemaining: () => Math.max(0, OWN_MOMENT - (pageClock().now() - began)) });
  }, 0);
};

/** the making made in pieces; a check (no free moments, and no true page) makes it at once. once `gone` says so it is ended (its `finally` lets go of what it holds) and never answers */
export function inPieces<T>(steps: Steps<T>, gone: () => boolean, pace?: Pace): Promise<T> {
  const told = (globalThis as unknown as AsksIdle).requestIdleCallback;
  const ask: ((run: (deadline: Idle) => void, o: { timeout: number }) => unknown) | null = typeof told === "function" ? told : truePage() ? ownMoment : null;
  if (ask === null) return Promise.resolve().then(() => drain(steps));
  return new Promise<T>((done, fail) => {
    let channel: MessageChannel | null = null;
    /** the next turn: right after this step of the page when hurried and the pace is known, else in the next free moment */
    const next = (): void => {
      if (pace?.hurry && pace.perMs !== null && typeof MessageChannel === "function") {
        if (!channel) {
          channel = new MessageChannel();
          channel.port1.onmessage = () => turn(null);
        }
        channel.port2.postMessage(null);
      } else ask.call(globalThis, turn, { timeout: PIECE_WAIT });
    };
    const finish = (): void => {
      channel?.port1.close();
      channel = null;
    };
    const turn = (deadline: Idle | null): void => {
      try {
        if (gone()) {
          finish();
          steps.return(undefined as T);
          return;
        }
        let step = steps.next();
        let made = 1;
        if (deadline?.didTimeout) {
          // a page that hardly draws its frames in time has no free moments: the late one has no time of its own, and is worked in by the clock (a piece in each took minutes)
          const [began, most] = [pageClock().now(), pace?.hurry ? HURRY_BUDGET : LATE_BUDGET];
          while (!step.done && pageClock().now() - began < most) step = steps.next();
        } else if (deadline) {
          const left = deadline.timeRemaining();
          while (!step.done && left - deadline.timeRemaining() < PIECE_BUDGET && deadline.timeRemaining() > 0) {
            step = steps.next();
            made++;
          }
          // the pace is counted from a moment that was worked in long enough and did not run out
          const used = left - deadline.timeRemaining();
          // (the slowest pace seen: the pieces of a making differ, and a hurried step is to stay within its time)
          if (pace && deadline.timeRemaining() > 0 && used >= PACE_LEAST) pace.perMs = Math.min(pace.perMs ?? Infinity, made / used);
        } else {
          const most = Math.max(1, Math.floor((pace?.perMs ?? 0) * HURRY_BUDGET));
          while (!step.done && made < most) {
            step = steps.next();
            made++;
          }
        }
        if (step.done) {
          finish();
          done(step.value);
        } else next();
      } catch (err) {
        finish();
        fail(err);
      }
    };
    next();
  });
}
