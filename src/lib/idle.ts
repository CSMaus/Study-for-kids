/** the longest a call waits for the page to be idle, in ms; and the wait in a browser that cannot tell when it is idle */
const IDLE_MOST = 2000;
const IDLE_PLAIN = 300;
/** the ms of an idle moment kept free at its end, so that work done in it does not run over into the next frame */
const IDLE_MARGIN = 2;
/**
 * in a browser that cannot tell when it is idle (Safari has no requestIdleCallback): the ms of work given to one moment, and the ms between the moments of a piece-by-piece work. with one
 * piece per IDLE_PLAIN, as before, the picture behind the start screen, made of hundreds of pieces, took minutes in Safari and was never seen (26.12.2026)
 */
const PLAIN_BUDGET = 8;
const PLAIN_GAP = 16;

type Deadline = { timeRemaining(): number };
type IdleApi = { requestIdleCallback?: (run: (deadline: Deadline) => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };

const now = (): number => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** a call after `wait` ms in a browser that cannot tell when it is idle: the call is given a moment of PLAIN_BUDGET ms */
function plain(run: (more: () => boolean) => void, wait: number): () => void {
  const id = setTimeout(() => {
    const start = now();
    run(() => now() - start < PLAIN_BUDGET);
  }, wait);
  return () => clearTimeout(id);
}

/**
 * a call once the page is idle (work that is not to hold up what is on the screen); the function given back calls it off. the call is given `more`, which tells whether the idle moment
 * has time left; in a browser that cannot tell, the moment is PLAIN_BUDGET ms long
 */
export function whenIdle(run: (more: () => boolean) => void, plainWait: number = IDLE_PLAIN): () => void {
  const idle = globalThis as unknown as IdleApi;
  if (typeof idle.requestIdleCallback === "function") {
    const id = idle.requestIdleCallback((deadline) => run(() => deadline.timeRemaining() > IDLE_MARGIN), { timeout: IDLE_MOST });
    return () => idle.cancelIdleCallback?.(id);
  }
  return plain(run, plainWait);
}

/** work done a piece at a time in the idle moments of the page: `run` is called in each until it gives back false. the function given back calls it off */
export function inIdleMoments(run: (more: () => boolean) => boolean): () => void {
  let stop = () => {};
  let over = false;
  let first = true;
  const next = () => {
    // the first moment waits as any idle call does; the next ones follow soon, so that a work of many pieces ends in seconds where there is no requestIdleCallback
    stop = whenIdle(
      (more) => {
        if (!over && run(more)) next();
      },
      first ? IDLE_PLAIN : PLAIN_GAP,
    );
    first = false;
  };
  next();
  return () => {
    over = true;
    stop();
  };
}
