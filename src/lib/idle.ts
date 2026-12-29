/** the longest a call waits for the page to be idle, in ms; and the wait in a browser that cannot tell when it is idle */
const IDLE_MOST = 2000;
const IDLE_PLAIN = 300;
/** the longest the next moment of a piece-by-piece work is waited for on a page that is never idle, in ms */
const IDLE_NEXT = 200;
/** the ms of an idle moment kept free at its end, so that work done in it does not run over into the next frame */
const IDLE_MARGIN = 2;
/**
 * in a browser that cannot tell when it is idle (Safari has no requestIdleCallback): the ms of work given to one moment, and the ms between the moments of a piece-by-piece work. with one
 * piece per IDLE_PLAIN, as before, the picture behind the start screen, made of hundreds of pieces, took minutes in Safari and was never seen (26.12.2026)
 */
const PLAIN_BUDGET = 8;
const PLAIN_GAP = 16;
/**
 * the same for a work that is to end soon while the page has little else to do (the picture behind the menu, `brisk`): longer moments with shorter gaps, the first at once. each moment
 * stays far under a long task (50 ms), so a press is still taken at once (26.12.2026)
 */
const BRISK_BUDGET = 12;
const BRISK_GAP = 4;
const BRISK_FIRST = 16;

type Deadline = { timeRemaining(): number; didTimeout?: boolean };
type IdleApi = { requestIdleCallback?: (run: (deadline: Deadline) => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };

const now = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** a call after `wait` ms in a browser that cannot tell when it is idle: the call is given a moment of `budget` ms */
function plain(run: (more: () => boolean) => void, wait: number, budget: number = PLAIN_BUDGET): () => void {
  const id = setTimeout(() => {
    const start = now();
    run(() => now() - start < budget);
  }, wait);
  return () => clearTimeout(id);
}

/**
 * a call once the page is idle (work that is not to hold up what is on the screen); the function given back calls it off. the call is given `more`, which tells whether the idle moment
 * has time left; in a browser that cannot tell, the moment is PLAIN_BUDGET ms long (`plainBudget`)
 */
export function whenIdle(run: (more: () => boolean) => void, plainWait: number = IDLE_PLAIN, plainBudget: number = PLAIN_BUDGET, most: number = IDLE_MOST): () => void {
  const idle = globalThis as unknown as IdleApi;
  if (typeof idle.requestIdleCallback === "function") {
    const id = idle.requestIdleCallback(
      (deadline) => {
        // a busy page has no idle moments: the late one has no time of its own, and is worked in by the clock (a piece in every two seconds took minutes)
        const start = now();
        run(deadline.didTimeout ? () => now() - start < plainBudget : () => deadline.timeRemaining() > IDLE_MARGIN);
      },
      { timeout: most },
    );
    return () => idle.cancelIdleCallback?.(id);
  }
  return plain(run, plainWait, plainBudget);
}

/**
 * work done a piece at a time in the idle moments of the page: `run` is called in each until it gives back false. the function given back calls it off. `brisk`: where the browser
 * cannot tell when it is idle, the moments are longer and closer, the first at once (BRISK_*). `watch` (ms, 0 for none; longer than IDLE_MOST, the longest a moment may be waited for):
 * a work that has had no moment for so long is asked for its next moment again, where it stood. the picture behind the menu stood unmade behind its image in a few visits of a hundred, its moments no longer coming (26.12.2026)
 */
export function inIdleMoments(run: (more: () => boolean) => boolean, brisk = false, watch = 0): () => void {
  let stop = () => {};
  let over = false;
  let first = true;
  let moments = 0;
  let guard: ReturnType<typeof setInterval> | null = null;
  const end = () => {
    over = true;
    if (guard !== null) clearInterval(guard);
  };
  const next = () => {
    // the first moment waits as any idle call does; the next ones follow soon, so that a work of many pieces ends in seconds where there is no requestIdleCallback
    stop = whenIdle(
      (more) => {
        moments++;
        if (over) return;
        if (run(more)) next();
        else end();
      },
      brisk ? (first ? BRISK_FIRST : BRISK_GAP) : first ? IDLE_PLAIN : PLAIN_GAP,
      brisk ? BRISK_BUDGET : PLAIN_BUDGET,
      first ? IDLE_MOST : IDLE_NEXT,
    );
    first = false;
  };
  if (watch > 0) {
    let seen = -1;
    guard = setInterval(() => {
      if (over) return;
      if (moments === seen) {
        stop();
        next();
        if (import.meta.env.DEV) console.warn("idle: the moments of a work stood, asked again");
      }
      seen = moments;
    }, watch);
  }
  next();
  return () => {
    end();
    stop();
  };
}
