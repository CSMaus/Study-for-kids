import { PLATFORM_HALF } from "./layout";
import { between, makeRng } from "./rng";
import type { Vec2 } from "./vocabulary";
import { SPEED, clear, type Blocked } from "./wander";

/**
 * the days of the animals as plain functions of the time and the seed. an animal has places it may stand (by trees for a
 * cat, on the open lawn for a rabbit), and a day is a long walk over them: at each place it does one thing for a while
 * and then goes to another place it can reach over free ground. what it does is chosen anew each time from the seed, and
 * never the same thing twice running, and never the same three things over again, so a day does not go round in a circle.
 * a rabbit's day is here; the cat's, which has trees to sit in, is in cat.ts and uses the same pieces.
 */

/** a place an animal may stand, and a tree beside it when there is one */
export type Spot<T = undefined> = { at: Vec2; tree: T };

/** how many places a rabbit has to go to, how far apart the places of a day are at the least, and how the way between two is looked at */
const BUNNY_SPOTS = 14;
const BUNNY_REACH_PAD = 3;
const LEG_LEAST = 3;
/** a way is looked at every twentieth of a block: the places a day goes between are many, and none of the ways may graze a tree */
const WALK_PROBE = 0.05;
const TRIES = 60;
/** how many places a day goes through before it comes round to where it began: a day of some minutes, never a circle of a few */
export const DAY_STEPS = 70;
const REPEAT_BACK = 5;
const REPEAT_TRIPLE = 3;

/**
 * how many points of the ground are looked at between two pauses of a plan made over several frames (`graphSteps`): the ways of all the animals of a world are some 30 to 40 thousand
 * points, a frame of 60 to 75 ms with the processor slowed 4 times when made at once (26.12.2026); a pause after this many keeps each frame's share to a few ms
 */
export const POINTS_PER_PAUSE = 2500;

/**
 * which of the places can be walked between in a straight line over free ground, made in pieces: it pauses (yields) after some `POINTS_PER_PAUSE` points of the ground looked at, so a
 * world can make it over several frames. the same answer as `graphOf`, in the same order
 */
export function* graphSteps<T>(spots: readonly Spot<T>[], blocked: Blocked): Generator<void, number[][], void> {
  const adj: number[][] = spots.map(() => []);
  let looked = 0;
  const counted: Blocked = (x, z) => {
    looked++;
    return blocked(x, z);
  };
  // a way is the same both ways, so each pair is looked at once
  for (let i = 0; i < spots.length; i++) {
    const a = spots[i];
    for (let j = i + 1; j < spots.length; j++) {
      const b = spots[j];
      if (Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) >= LEG_LEAST && clear(a.at, b.at, counted, WALK_PROBE)) {
        adj[i].push(j);
        adj[j].push(i);
      }
      if (looked >= POINTS_PER_PAUSE) {
        looked = 0;
        yield;
      }
    }
  }
  return adj.map((list) => list.sort((p, q) => p - q));
}

/** what a thing made in pieces (a generator that pauses) comes to, made all at once */
export function finish<R>(steps: Generator<void, R, void>): R {
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}

/** which of the places can be walked between in a straight line over free ground */
export function graphOf<T>(spots: readonly Spot<T>[], blocked: Blocked): number[][] {
  return finish(graphSteps(spots, blocked));
}

/** the shortest way from one place to another over the graph, without the place it starts at; empty when there is none or it is the same place */
function shortest(adj: readonly (readonly number[])[], from: number, to: number): number[] {
  const came = new Map<number, number>([[from, from]]);
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    if (here === to) break;
    for (const next of adj[here]) {
      if (!came.has(next)) {
        came.set(next, here);
        queue.push(next);
      }
    }
  }
  if (!came.has(to) || from === to) return [];
  const way: number[] = [];
  for (let at = to; at !== from; at = came.get(at) ?? from) way.push(at);
  return way.reverse();
}

/** a random walk over the places, never straight back where it came from when there is another way, and home again at the end */
export function route(adj: readonly (readonly number[])[], rng: () => number, count: number): number[] {
  if (adj.length === 0) return [];
  const start = Math.floor(rng() * adj.length);
  const seq = [start];
  let behind = -1;
  for (let k = 0; k < count; k++) {
    const here = seq[seq.length - 1];
    const other = adj[here].filter((n) => n !== behind);
    const pool = other.length > 0 ? other : adj[here];
    behind = here;
    seq.push(pool.length > 0 ? pool[Math.floor(rng() * pool.length)] : here);
  }
  return [...seq, ...shortest(adj, seq[seq.length - 1], start)];
}

/**
 * the next thing an animal does, by weight, never the same as the one before it, and never the one that would make the
 * last three things come again in the same order (so a day is not three things said over and over)
 */
export function chooseAction<A extends string>(rng: () => number, weights: readonly (readonly [A, number])[], history: readonly A[]): A {
  const n = history.length;
  const banned = (a: A): boolean =>
    (n > 0 && a === history[n - 1]) || (n >= REPEAT_BACK && history[n - REPEAT_TRIPLE + 1] === history[n - REPEAT_BACK] && history[n - 1] === history[n - REPEAT_BACK + 1] && a === history[n - REPEAT_TRIPLE]);
  const allowed = weights.filter(([a]) => !banned(a));
  const pool = allowed.length > 0 ? allowed : weights;
  let roll = rng() * pool.reduce((sum, [, w]) => sum + w, 0);
  for (const [a, w] of pool) {
    roll -= w;
    if (roll < 0) return a;
  }
  return pool[pool.length - 1][0];
}

/* ---------- the rabbit's day ---------- */

export type BunnyAction = "rest" | "graze" | "upright" | "look" | "dash";
export type BunnyMode = "hop" | BunnyAction;
const BUNNY_WEIGHTS: readonly (readonly [BunnyAction, number])[] = [
  ["rest", 0.2],
  ["graze", 0.3],
  ["upright", 0.15],
  ["look", 0.15],
  ["dash", 0.2],
];
/** how long each thing takes, in seconds, from the least to the most */
const BUNNY_FOR: Record<BunnyAction, readonly [number, number]> = { rest: [2, 6], graze: [4, 11], upright: [2, 5], look: [2, 5], dash: [0.5, 1.2] };
/** a dash is this many times as fast as a hop, and a rabbit hops this many times in a second */
const DASH_FASTER = 2.6;
const HOP_RATE = 9;
const HOP_HEIGHT = 0.35;
const GRAZE_PITCH = 0.75;
const UPRIGHT_PITCH = -0.6;
const NOD_RATE = 5;
const NOD = 0.12;
const LOOK_RATE = 1.4;
const LOOK_SWEEP = 1.1;
const SETTLE = 0.35;

export type BunnyLeg = { from: Vec2; to: Vec2; action: BunnyAction; rest: number; walk: number; heading: number };
export type BunnyPlan = { legs: BunnyLeg[]; starts: number[]; total: number; offset: number };
export type BunnyPose = { x: number; y: number; z: number; heading: number; pitch: number; mode: BunnyMode; phase: number };

/** the places a rabbit goes to: free ground over the lawn, as many as it finds */
function bunnySpots(rng: () => number, blocked: Blocked): Spot[] {
  const reach = PLATFORM_HALF - BUNNY_REACH_PAD;
  const found: Spot[] = [];
  for (let n = 0; n < TRIES * BUNNY_SPOTS && found.length < BUNNY_SPOTS; n++) {
    const at: Vec2 = [between(rng, -reach, reach), between(rng, -reach, reach)];
    if (!blocked(at[0], at[1])) found.push({ at, tree: undefined });
  }
  return found;
}

const cumulative = (legs: readonly { rest: number; walk: number }[]): { starts: number[]; total: number } => {
  const starts: number[] = [];
  let total = 0;
  for (const leg of legs) {
    starts.push(total);
    total += leg.rest + leg.walk;
  }
  return { starts, total };
};

/** the day of the rabbit of a number for a seed, over ground that is free */
export function bunnyPlan(seed: number, index: number, blocked: Blocked): BunnyPlan {
  return finish(bunnyPlanSteps(seed, index, blocked));
}

/** the day of a rabbit (`bunnyPlan`) made in pieces: it pauses while the ways between its places are looked at (`graphSteps`), so a world can make it over several frames */
export function* bunnyPlanSteps(seed: number, index: number, blocked: Blocked): Generator<void, BunnyPlan, void> {
  const rng = makeRng(seed * REPEAT_BACK + index * REPEAT_TRIPLE + LEG_LEAST);
  const spots = bunnySpots(rng, blocked);
  const seq = route(yield* graphSteps(spots, blocked), rng, DAY_STEPS);
  if (seq.length === 0) return { legs: [], starts: [], total: 0, offset: 0 };
  const history: BunnyAction[] = [];
  const legs: BunnyLeg[] = [];
  for (let k = 0; k + 1 < seq.length || (k === 0 && seq.length === 1); k++) {
    const a = spots[seq[k]];
    const b = spots[seq[Math.min(k + 1, seq.length - 1)]];
    const action = chooseAction(rng, BUNNY_WEIGHTS, history);
    history.push(action);
    const length = Math.hypot(b.at[0] - a.at[0], b.at[1] - a.at[1]);
    const pace = SPEED.bunny * (action === "dash" ? DASH_FASTER : 1);
    legs.push({ from: a.at, to: b.at, action, rest: between(rng, BUNNY_FOR[action][0], BUNNY_FOR[action][1]), walk: length / pace, heading: Math.atan2(b.at[0] - a.at[0], b.at[1] - a.at[1]) });
  }
  const { starts, total } = cumulative(legs);
  return { legs, starts, total, offset: rng() * total };
}

/** the index of the leg of a plan that a time falls in, by halving */
export function legAt(starts: readonly number[], t: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (starts[mid] <= t) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** what a rabbit does at a time: the same whenever it is asked; with less motion it sits where its day begins */
export function bunnyAt(plan: BunnyPlan, time: number, still: boolean): BunnyPose | null {
  if (plan.legs.length === 0) return null;
  const first = plan.legs[0];
  if (still) return { x: first.from[0], y: 0, z: first.from[1], heading: first.heading, pitch: 0, mode: "rest", phase: 0 };
  const t = (((time + plan.offset) % plan.total) + plan.total) % plan.total;
  const k = legAt(plan.starts, t);
  const leg = plan.legs[k];
  const u = t - plan.starts[k];
  const [x, z] = leg.from;
  if (u >= leg.rest) {
    const s = leg.walk === 0 ? 1 : (u - leg.rest) / leg.walk;
    const phase = (u - leg.rest) * HOP_RATE * (leg.action === "dash" ? DASH_FASTER : 1);
    return { x: x + (leg.to[0] - x) * s, y: Math.abs(Math.sin(phase)) * HOP_HEIGHT, z: z + (leg.to[1] - z) * s, heading: leg.heading, pitch: 0, mode: leg.action === "dash" ? "dash" : "hop", phase };
  }
  // the pitch comes in and goes out over a moment, so the rabbit settles into a thing and does not snap to it
  const ease = Math.min(1, u / SETTLE, (leg.rest - u) / SETTLE);
  const base = { x, y: 0, z, heading: leg.heading, phase: u };
  if (leg.action === "graze") return { ...base, pitch: (GRAZE_PITCH + Math.sin(u * NOD_RATE) * NOD) * ease, mode: "graze" };
  if (leg.action === "upright") return { ...base, pitch: UPRIGHT_PITCH * ease, mode: "upright" };
  if (leg.action === "look") return { ...base, heading: leg.heading + Math.sin(u * LOOK_RATE) * LOOK_SWEEP, pitch: 0, mode: "look" };
  return { ...base, pitch: 0, mode: leg.action === "dash" ? "rest" : leg.action };
}
