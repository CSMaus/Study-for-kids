import data from "./daytime.json";

/**
 * the time of day of the game (docs/story-pack-k2-cas-fix/23-WORLD-SOUND.md) as rules: where on the round of the day the game is, and how deep the night is there, a number from 0 by day to 1
 * by night. the round is a number from 0 to 1 that goes by itself while the clock runs; the buttons "day" and "night" put it at a point of the round, and what is shown comes to the new
 * time over a couple of seconds. nothing here keeps time or reads the page: every function is given the moment, in seconds, by whoever asks, so a pause is a clock that does not run and
 * another engine reads the same numbers (daytime.json).
 */

export type TimeOfDay = "day" | "night";

export const DAYTIME = {
  /** the seconds of the game a whole round of day and night takes */
  cycleSeconds: data.cycleSeconds,
  /** the seconds a change by a button takes */
  turnSeconds: data.turnSeconds,
  dusk: data.dusk as [number, number],
  dawn: data.dawn as [number, number],
  points: data.points as Record<TimeOfDay, number>,
} as const;

const wrap = (phase: number): number => ((phase % 1) + 1) % 1;
const smooth = (k: number): number => k * k * (3 - 2 * k);
const share = (from: number, to: number, at: number): number => Math.max(0, Math.min(1, (at - from) / (to - from)));

/** how deep the night is at a point of the round: 0 through the day, rising through the dusk, 1 through the night, falling through the dawn */
export function nightOf(phase: number): number {
  const p = wrap(phase);
  const [duskFrom, duskTo] = DAYTIME.dusk;
  const [dawnFrom, dawnTo] = DAYTIME.dawn;
  if (p < duskFrom) return 0;
  if (p < duskTo) return smooth(share(duskFrom, duskTo, p));
  if (p < dawnFrom) return 1;
  return 1 - smooth(share(dawnFrom, dawnTo, p));
}

/** which of the two the time is called at a point of the round: the night when it is more night than day */
export const timeOf = (phase: number): TimeOfDay => (nightOf(phase) >= 0.5 ? "night" : "day");

/**
 * the clock: the point of the round it was at a moment, whether it runs, and the change a button began (the night that was shown when it was pressed, and the moment), until that change
 * is over. a clock is a value: each change gives a new one.
 */
export type Clock = { readonly phase: number; readonly at: number; readonly running: boolean; readonly turn: { readonly from: number; readonly at: number } | null };

/** a clock that stands at the point of a time of day */
export function clockAt(time: TimeOfDay, now: number): Clock {
  return { phase: DAYTIME.points[time], at: now, running: false, turn: null };
}

/** the point of the round at a moment */
export function phaseAt(clock: Clock, now: number): number {
  return clock.running ? wrap(clock.phase + Math.max(0, now - clock.at) / DAYTIME.cycleSeconds) : clock.phase;
}

/** the night that is shown at a moment: the night of the round, come to smoothly from what was shown when a button was pressed. `turnSeconds` of 0 is a change at once (less motion) */
export function shownNight(clock: Clock, now: number, turnSeconds: number = DAYTIME.turnSeconds): number {
  const goal = nightOf(phaseAt(clock, now));
  if (!clock.turn || turnSeconds <= 0) return goal;
  const k = (now - clock.turn.at) / turnSeconds;
  if (k >= 1) return goal;
  return clock.turn.from + (goal - clock.turn.from) * smooth(Math.max(0, k));
}

/** the clock set to run or to stand from this moment; the point of the round it has come to is kept */
export function withRunning(clock: Clock, running: boolean, now: number): Clock {
  if (clock.running === running) return clock;
  return { ...clock, phase: phaseAt(clock, now), at: now, running };
}

/** the clock put at the point of a time of day by a button: what is shown goes there from what is shown now, and the clock runs on from the point if it ran */
export function turnedTo(clock: Clock, time: TimeOfDay, now: number, turnSeconds: number = DAYTIME.turnSeconds): Clock {
  return { phase: DAYTIME.points[time], at: now, running: clock.running, turn: { from: shownNight(clock, now, turnSeconds), at: now } };
}
