import type { PoseName } from "./spine";

/**
 * the states of the dragon: the body pose, how the wings lie [lift, turn, fold of the hand], whether the eyes are shut, and how long it lasts in seconds
 * (the prototype's ST and NEXT). at rest the states change by themselves along `NEXT`; after sleep always comes the stretch.
 */

/**
 * what the dragon that watches by the field of a house does to the building when it is asked (the page asks, never the dragon by itself): a poke of the nose, a nibble at the edge, a
 * puff of smoke at it, a block nudged half out of its place, a poke of its one claw, a push of its paw as if to push the building over. each is done lying and ends lying
 */
export type Gesture = "poke" | "bite" | "smoke" | "nudge" | "claw" | "paw";
export const GESTURES: readonly Gesture[] = ["poke", "bite", "smoke", "nudge", "claw", "paw"];

/**
 * the gestures of the first step (.local/sandbox/spec-table-dragon.md, 2.3): a poke of the claw, a poke of the nose, a nibble at the edge, a push of the paw, a block nudged out. the smoke
 * is no touch and is not among them
 */
export const FIRST_STEP: readonly Gesture[] = ["claw", "poke", "bite", "paw", "nudge"];

/** a gesture of the first step by chance: never the one before (`last`), and a nudge only when a block may be nudged out (none is on the first part, nor while one is out) */
export function chooseGesture(rng: () => number, last: Gesture | null, canNudge: boolean): Gesture {
  const list = FIRST_STEP.filter((g) => g !== last && (canNudge || g !== "nudge"));
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

/**
 * the short fire of the dragon that watches (.local/sandbox/spec-table-dragon.md 2.3, the chip by fire): lying, it breathes in and breathes a short flame at the blocks it chips, which char
 * and then fall. asked by the page only, like the gestures, and in no list of `NEXT`
 */
export const BURN = "burn";
export type StateName = "alert" | "stand" | "look" | "lie" | "sleep" | "stretch" | "fire" | "fire2" | "hop" | "leave" | "gone" | "arrive" | "circle" | Gesture | typeof BURN;

export type Wings = readonly [number, number, number];
export type StateSpec = { pose: PoseName; w: Wings; eye: 0 | 1; dur: readonly [number, number] };

export const STATES: Readonly<Record<StateName, StateSpec>> = {
  alert: { pose: "up", w: [0, 0, 0], eye: 0, dur: [9, 14] },
  stand: { pose: "stand", w: [0.15, 0, 0.5], eye: 0, dur: [8, 12] },
  look: { pose: "up", w: [0.5, -0.35, 1.3], eye: 0, dur: [11, 12] },
  // the wings lie a little less spread down than the prototype's (-0.45), so that their tips do not enter the logs of the rim at the sides of the nest
  lie: { pose: "lie", w: [-0.25, 0, 1.5], eye: 0, dur: [12, 18] },
  // the wings stay as they lie (the prototype let them sink to -0.8 first, which swung the tips out through the logs of the rim)
  sleep: { pose: "curl", w: [-0.25, 0, 1.5], eye: 1, dur: [16, 24] },
  stretch: { pose: "stand", w: [0, 0, 0], eye: 0, dur: [8, 8] },
  fire: { pose: "up", w: [0.2, 0, 0.3], eye: 0, dur: [4.8, 4.8] },
  fire2: { pose: "up", w: [0.2, 0, 0.3], eye: 0, dur: [4.8, 4.8] },
  hop: { pose: "up", w: [0, 0, 0], eye: 0, dur: [999, 999] },
  leave: { pose: "up", w: [0, 0, 0], eye: 0, dur: [30, 30] },
  gone: { pose: "fly", w: [0, 0, 0], eye: 0, dur: [6, 10] },
  arrive: { pose: "fly", w: [0, 0, 0], eye: 0, dur: [30, 30] },
  circle: { pose: "fly", w: [0, 0, 0], eye: 0, dur: [120, 120] },
  // the gestures are done lying, with the wings as they lie; how long each lasts is the gesture's own (dragon.ts, `GESTURE_LASTS`), these are only their ceilings
  poke: { pose: "lie", w: [-0.25, 0, 1.5], eye: 0, dur: [3, 3] },
  bite: { pose: "lie", w: [-0.25, 0, 1.5], eye: 0, dur: [3, 3] },
  smoke: { pose: "lie", w: [-0.25, 0, 1.5], eye: 0, dur: [3, 3] },
  nudge: { pose: "lie", w: [-0.25, 0, 1.5], eye: 0, dur: [3, 3] },
  claw: { pose: "lie", w: [-0.25, 0, 1.5], eye: 0, dur: [3, 3] },
  paw: { pose: "lie", w: [-0.25, 0, 1.5], eye: 0, dur: [3, 3] },
  burn: { pose: "lie", w: [-0.25, 0, 1.5], eye: 0, dur: [3, 3] },
};

/** where each state goes next, by chance; the states a child can ask for have a way back to alert */
export const NEXT: Readonly<Record<StateName, readonly StateName[]>> = {
  hop: ["alert"],
  fire: ["alert"],
  fire2: ["alert", "look"],
  gone: ["arrive"],
  leave: ["gone"],
  arrive: ["alert"],
  circle: ["arrive"],
  alert: ["look", "lie", "stand", "stretch", "leave", "fire", "fire2"],
  stand: ["alert", "look", "leave"],
  look: ["alert", "lie"],
  lie: ["sleep", "alert", "sleep"],
  sleep: ["stretch"],
  stretch: ["alert", "stand"],
  // a gesture is asked by the page only and is in no list above: after it the dragon lies again
  poke: ["lie"],
  bite: ["lie"],
  smoke: ["lie"],
  nudge: ["lie"],
  claw: ["lie"],
  paw: ["lie"],
  burn: ["lie"],
};

/** the states of rest, which change by themselves */
export const REST: readonly StateName[] = ["alert", "stand", "look", "lie", "sleep", "stretch", "fire", "fire2"];

/** how long a state lasts this time, in seconds: a number between the two of its table, from the generator */
export function lastsOf(state: StateName, rng: () => number): number {
  const d = STATES[state].dur;
  return d[0] + rng() * (d[1] - d[0]);
}

/** the state that follows by chance; a dragon that does not leave of itself looks about instead */
export function followsOf(state: StateName, rng: () => number, leaves: boolean): StateName {
  const list = NEXT[state];
  const next = list[Math.floor(rng() * list.length)];
  return !leaves && next === "leave" ? "look" : next;
}
