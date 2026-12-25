/**
 * the time of a frame, counted by the game itself (docs/story-pack-k2-cas-fix/03-BASELINE.md, P1): the one frame loop of the world (view.ts) tells the meter each frame how long it was
 * since the frame before and how long the loop itself worked, and the meter keeps the last few seconds of them in a ring. whoever asks is given what the ring holds: how many frames, their
 * mean and their 95th hundredth, how many were longer than two frames of a screen (33 ms) and than three (50 ms), and the longest. a check reads it through the page (`window.__game`), and
 * the rule that offers a lower quality reads the same numbers. nothing here reads the page or three.js; the numbers that set the meter are here, in one place.
 */
export const FRAMES = {
  /** how many frames the ring holds: ten seconds of a screen of sixty frames a second */
  ring: 600,
  /** a frame longer than this is slow, in milliseconds: two frames of a screen were due and one came */
  slow: 33.4,
  /** a frame longer than this is a jerk, in milliseconds */
  jerk: 50,
  /** a gap longer than this is no frame at all (the tab was hidden, the page stood under a menu): it is not counted, in milliseconds */
  gap: 1000,
} as const;

export type FrameStats = {
  /** how many frames are counted, and how long they took together, in milliseconds */
  frames: number;
  span: number;
  /** the mean and the 95th hundredth of the time between two frames, in milliseconds */
  mean: number;
  p95: number;
  worst: number;
  /** how many frames were slow, and how many of those were jerks */
  slow: number;
  jerks: number;
  /** the mean and the longest time the loop itself worked in a frame (what moves, and the drawing), in milliseconds */
  work: number;
  workWorst: number;
  /** what the last drawing asked of the screen: calls and triangles */
  calls: number;
  triangles: number;
};

export type FrameMeter = {
  /** one frame: the time since the frame before and the time the loop worked, in milliseconds */
  add(interval: number, work: number): void;
  /** what the last drawing asked of the screen */
  drawn(calls: number, triangles: number): void;
  /** the frames of the last `seconds` (all the ring holds when left out) */
  stats(seconds?: number): FrameStats;
  /** forgets what was counted: a check begins a measure of its own */
  reset(): void;
};

export function createFrameMeter(size: number = FRAMES.ring): FrameMeter {
  const intervals = new Float32Array(size);
  const works = new Float32Array(size);
  let at = 0;
  let held = 0;
  let calls = 0;
  let triangles = 0;
  return {
    add(interval, work) {
      if (!(interval > 0) || interval > FRAMES.gap) return;
      intervals[at] = interval;
      works[at] = work;
      at = (at + 1) % size;
      held = Math.min(size, held + 1);
    },
    drawn(c, t) {
      calls = c;
      triangles = t;
    },
    stats(seconds) {
      const limit = seconds === undefined ? Infinity : seconds * 1000;
      const taken: number[] = [];
      let span = 0;
      let work = 0;
      let workWorst = 0;
      // from the newest frame back, until the seconds asked for are filled
      for (let n = 1; n <= held && span < limit; n++) {
        const i = (at - n + size) % size;
        taken.push(intervals[i]);
        span += intervals[i];
        work += works[i];
        workWorst = Math.max(workWorst, works[i]);
      }
      const frames = taken.length;
      if (frames === 0) return { frames: 0, span: 0, mean: 0, p95: 0, worst: 0, slow: 0, jerks: 0, work: 0, workWorst: 0, calls, triangles };
      const sorted = [...taken].sort((a, b) => a - b);
      return {
        frames,
        span,
        mean: span / frames,
        p95: sorted[Math.min(frames - 1, Math.floor(frames * 0.95))],
        worst: sorted[frames - 1],
        slow: taken.filter((t) => t > FRAMES.slow).length,
        jerks: taken.filter((t) => t > FRAMES.jerk).length,
        work: work / frames,
        workWorst,
        calls,
        triangles,
      };
    },
    reset() {
      at = 0;
      held = 0;
    },
  };
}

/**
 * the clock the time the loop worked is read on: the world reads no clock of its own, the page gives it (src/lib/pageClock.ts). until it does, and in a check, it stands at nought (the work
 * is counted as none)
 */
const workClock: { now: () => number } = { now: () => 0 };

export function setWorkClock(now: () => number): void {
  workClock.now = now;
}

/** the time on the clock of the page, for the work of a frame, in milliseconds */
export const workNow = (): number => workClock.now();

/** the meter of the picture that is on the page now (the last view of the world that was made), or null: the page and the checks ask it here */
let current: FrameMeter | null = null;

export function setFrameMeter(meter: FrameMeter | null): void {
  current = meter;
}

export function frameMeter(): FrameMeter | null {
  return current;
}
