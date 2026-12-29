import { PLATFORM_HALF, TREE_REACH, type Tree } from "./layout";
import { DAY_STEPS, chooseAction, finish, graphSteps, legAt, route } from "./roam";
import { between, makeRng } from "./rng";
import type { Vec2 } from "./vocabulary";
import { SPEED, type Blocked } from "./wander";

/**
 * what a cat does, as a plain function of the time and the seed: it stands, walks from tree to tree, sleeps by a tree,
 * or jumps up into a tree, sits there a few seconds and jumps down. the plan is made once for a world (the trees, and
 * the ground it may not step on); the pose at a time is read from it, with no state kept between frames. with less
 * motion a cat only stands or lies where its plan begins.
 */

export type CatMode = "walk" | "stand" | "sleep" | "jump" | "sit" | "wash" | "look" | "play";
/** what a cat does at a place: lies down, goes up the tree and sits, stands, washes, looks about, or plays */
export type Activity = "sleep" | "tree" | "stand" | "wash" | "look" | "play";

/** where a cat is, as x and z; how high above the ground it stands; the way it faces; what it does; and how far through its step cycle, in radians */
export type CatPose = { x: number; y: number; z: number; heading: number; mode: CatMode; phase: number };

type Leg = {
  from: Vec2;
  to: Vec2;
  /** the tree the cat stands by at the start of the leg */
  tree: Tree;
  activity: Activity;
  /** the seconds it spends where it stands, then the seconds of the walk to the next place */
  rest: number;
  walk: number;
  /** the seconds spent sitting in the tree, when the activity is the tree */
  sit: number;
  heading: number;
  length: number;
};

export type CatPlan = { legs: Leg[]; /** when each leg begins, counted from the start of the plan */ starts: number[]; total: number; offset: number };

/** how far from a tree's middle a cat stands by it: outside the reach of the leaves and the room the animals keep from a tree */
export const STAND_OFF = TREE_REACH + 1.5;
const ANGLES = 8;
/** what a cat is likely to do at a place; never the same twice running, and never three things round again (roam.ts) */
const WEIGHTS: readonly (readonly [Activity, number])[] = [
  ["stand", 0.12],
  ["sleep", 0.18],
  ["tree", 0.18],
  ["wash", 0.2],
  ["look", 0.17],
  ["play", 0.15],
];
/** the seconds each thing takes, from the least to the most */
const SLEEP_FOR: readonly [number, number] = [8, 20];
const STAND_FOR: readonly [number, number] = [2, 6];
const SIT_FOR: readonly [number, number] = [3, 9];
const WASH_FOR: readonly [number, number] = [3, 8];
const LOOK_FOR: readonly [number, number] = [3, 7];
const PLAY_FOR: readonly [number, number] = [3, 6];
const WASH_RATE = 4;
const LOOK_RATE = 1.2;
const LOOK_SWEEP = 1.3;
const PLAY_RATE = 7;
const PLAY_HOP = 0.09;
const PLAY_TURN = 1.4;
export const JUMP_SECONDS = 0.85;
/** how high the arc of a jump rises above the straight line, and how far over the top of the trunk the cat sits on the crown */
export const JUMP_ARC = 1.6;
export const CROWN_RISE = 3;
const STEP_RATE = 13;
const BOB = 0.03;
const STILL_OFFSET = 0;

const twoPi = Math.PI * 2;

/** the places by the trees where a cat may stand: one for each tree that has free ground at some side of it */
function stations(trees: readonly Tree[], blocked: Blocked, rng: () => number): { at: Vec2; tree: Tree }[] {
  const found: { at: Vec2; tree: Tree }[] = [];
  for (const tree of trees) {
    const first = Math.floor(rng() * ANGLES);
    for (let k = 0; k < ANGLES; k++) {
      const turn = ((first + k) / ANGLES) * twoPi;
      const at: Vec2 = [tree.at[0] + Math.sin(turn) * STAND_OFF, tree.at[1] + Math.cos(turn) * STAND_OFF];
      if (Math.abs(at[0]) < PLATFORM_HALF && Math.abs(at[1]) < PLATFORM_HALF && !blocked(at[0], at[1])) {
        found.push({ at, tree });
        break;
      }
    }
  }
  return found;
}

const distance = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

const stayFor = (activity: Activity, sit: number, rng: () => number): number => {
  const range = activity === "sleep" ? SLEEP_FOR : activity === "stand" ? STAND_FOR : activity === "wash" ? WASH_FOR : activity === "look" ? LOOK_FOR : PLAY_FOR;
  return activity === "tree" ? JUMP_SECONDS * 2 + sit : between(rng, range[0], range[1]);
};

/**
 * the plan of the cat of a number for a seed: a long day over the places by the trees, each place left for one that can be
 * reached over free ground; at each place it does one thing (chosen again each time, never the same twice running and
 * never the last three things over again) and then walks on. the day is minutes long and does not go round in a circle
 */
export function catPlan(seed: number, index: number, trees: readonly Tree[], blocked: Blocked): CatPlan {
  return finish(catPlanSteps(seed, index, trees, blocked));
}

/** the plan of a cat (`catPlan`) made in pieces: it pauses while the ways between its places are looked at (roam.ts `graphSteps`), so a world can make it over several frames */
export function* catPlanSteps(seed: number, index: number, trees: readonly Tree[], blocked: Blocked): Generator<void, CatPlan, void> {
  const rng = makeRng(seed * ANGLES + index + 1);
  const spots = stations(trees, blocked, rng);
  const seq = route(yield* graphSteps(spots, blocked), rng, DAY_STEPS);
  if (seq.length === 0) return { legs: [], starts: [], total: 0, offset: 0 };
  const history: Activity[] = [];
  const legs: Leg[] = [];
  for (let k = 0; k + 1 < seq.length; k++) {
    const a = spots[seq[k]];
    const b = spots[seq[k + 1]];
    const activity = chooseAction(rng, WEIGHTS, history);
    history.push(activity);
    const sit = between(rng, SIT_FOR[0], SIT_FOR[1]);
    const length = distance(a.at, b.at);
    legs.push({ from: a.at, to: b.at, tree: a.tree, activity, rest: stayFor(activity, sit, rng), walk: length / SPEED.cat, sit, heading: Math.atan2(b.at[0] - a.at[0], b.at[1] - a.at[1]), length });
  }
  const starts: number[] = [];
  let total = 0;
  for (const leg of legs) {
    starts.push(total);
    total += leg.rest + leg.walk;
  }
  return { legs, starts, total, offset: rng() * total };
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** where the cat is while it jumps from one place to another: along the line, over an arc */
function jumpPose(from: readonly [number, number, number], to: readonly [number, number, number], k: number, heading: number): CatPose {
  return { x: lerp(from[0], to[0], k), z: lerp(from[2], to[2], k), y: lerp(from[1], to[1], k) + Math.sin(Math.PI * k) * JUMP_ARC, heading, mode: "jump", phase: 0 };
}

/** how high a cat sits on a tree of blocks; the trees of the new look are of another height, and whoever draws them says it (view.ts) */
const blockSeat = (tree: Tree): number => tree.height + CROWN_RISE;

/** what the cat does at a time, which is the same whenever it is asked for the same time; with less motion, it stands or lies where its plan begins */
export function catAt(plan: CatPlan, time: number, still: boolean, seatOf: (tree: Tree) => number = blockSeat): CatPose | null {
  if (plan.legs.length === 0) return null;
  if (still) {
    const first = plan.legs[STILL_OFFSET];
    return { x: first.from[0], y: 0, z: first.from[1], heading: first.heading, mode: first.activity === "sleep" ? "sleep" : "stand", phase: 0 };
  }
  const t = (((time + plan.offset) % plan.total) + plan.total) % plan.total;
  const leg = plan.legs[legAt(plan.starts, t)];
  const u = t - plan.starts[legAt(plan.starts, t)];
  const [x, z] = leg.from;
  if (u >= leg.rest) {
    const s = leg.walk === 0 ? 1 : (u - leg.rest) / leg.walk;
    const phase = (u - leg.rest) * STEP_RATE;
    return { x: lerp(leg.from[0], leg.to[0], s), z: lerp(leg.from[1], leg.to[1], s), y: Math.abs(Math.sin(phase * 2)) * BOB, heading: leg.heading, mode: "walk", phase };
  }
  const here = { x, y: 0, z, heading: leg.heading, phase: 0 };
  if (leg.activity === "sleep") return { ...here, mode: "sleep" };
  if (leg.activity === "stand") return { ...here, mode: "stand" };
  if (leg.activity === "wash") return { ...here, mode: "wash", phase: u * WASH_RATE };
  if (leg.activity === "look") return { ...here, heading: leg.heading + Math.sin(u * LOOK_RATE) * LOOK_SWEEP, mode: "look" };
  if (leg.activity === "play") return { ...here, y: Math.abs(Math.sin(u * PLAY_RATE)) * PLAY_HOP, heading: leg.heading + u * PLAY_TURN, mode: "play", phase: u * PLAY_RATE };
  const crown: [number, number, number] = [leg.tree.at[0], seatOf(leg.tree), leg.tree.at[1]];
  const ground: [number, number, number] = [x, 0, z];
  const toTree = Math.atan2(leg.tree.at[0] - x, leg.tree.at[1] - z);
  if (u < JUMP_SECONDS) return jumpPose(ground, crown, u / JUMP_SECONDS, toTree);
  if (u < JUMP_SECONDS + leg.sit) return { x: crown[0], y: crown[1], z: crown[2], heading: toTree, mode: "sit", phase: 0 };
  return jumpPose(crown, ground, (u - JUMP_SECONDS - leg.sit) / JUMP_SECONDS, toTree + Math.PI);
}

/** the poses a gallery shows side by side, with a tree it builds itself at `PREVIEW_TREE`: one walking, one asleep, one on the crown */
export const PREVIEW_TREE: Vec2 = [4, 2];
export const PREVIEW_TREE_HEIGHT = 3;
const PREVIEW: readonly CatPose[] = [
  { x: -4, y: 0, z: 3, heading: Math.PI / 2, mode: "walk", phase: 1 },
  { x: -1.5, y: 0, z: 3.5, heading: 0, mode: "sleep", phase: 0 },
  { x: PREVIEW_TREE[0], y: PREVIEW_TREE_HEIGHT + CROWN_RISE, z: PREVIEW_TREE[1], heading: Math.PI, mode: "sit", phase: 0 },
];
export const previewCats = (): readonly CatPose[] => PREVIEW;
