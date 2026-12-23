/** the longest a call waits for the page to be idle, in ms; and the wait in a browser that cannot tell when it is idle */
const IDLE_MOST = 2000;
const IDLE_PLAIN = 300;
/** the ms of an idle moment kept free at its end, so that work done in it does not run over into the next frame */
const IDLE_MARGIN = 2;

/**
 * a call once the page is idle (work that is not to hold up what is on the screen); the function given back calls it off. the call is given `more`, which tells whether the idle moment
 * has time left; in a browser that cannot tell, the moment has room for one piece of work only
 */
export function whenIdle(run: (more: () => boolean) => void): () => void {
  type Deadline = { timeRemaining(): number };
  const idle = globalThis as unknown as { requestIdleCallback?: (run: (deadline: Deadline) => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
  if (typeof idle.requestIdleCallback === "function") {
    const id = idle.requestIdleCallback((deadline) => run(() => deadline.timeRemaining() > IDLE_MARGIN), { timeout: IDLE_MOST });
    return () => idle.cancelIdleCallback?.(id);
  }
  const id = setTimeout(() => run(() => false), IDLE_PLAIN);
  return () => clearTimeout(id);
}

/** work done a piece at a time in the idle moments of the page: `run` is called in each until it gives back false. the function given back calls it off */
export function inIdleMoments(run: (more: () => boolean) => boolean): () => void {
  let stop = () => {};
  let over = false;
  const next = () => {
    stop = whenIdle((more) => {
      if (!over && run(more)) next();
    });
  };
  next();
  return () => {
    over = true;
    stop();
  };
}
