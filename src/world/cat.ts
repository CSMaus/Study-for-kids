import { PLATFORM_HALF, TREE_REACH, type Tree } from "./layout";
import { between, makeRng } from "./rng";
import type { Vec2 } from "./vocabulary";
import { SPEED, clear, type Blocked } from "./wander";

/**
 * what a cat does, as a plain function of the time and the seed: it stands, walks from tree to tree, sleeps by a tree,
 * or jumps up into a tree, sits there a few seconds and jumps down. the plan is made once for a world (the trees, and
 * the ground it may not step on); the pose at a time is read from it, with no state kept between frames. with less
 * motion a cat only stands or lies where its plan begins.
 */

export type CatMode = "walk" | "stand" | "sleep" | "jump" | "sit";
export type Activity = "sleep" | "tree" | "stand";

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

export type CatPlan = { legs: Leg[]; total: number; offset: number };

/** how far from a tree's middle a cat stands by it: outside the reach of the leaves and the room the animals keep from a tree */
export const STAND_OFF = TREE_REACH + 1.5;
const ANGLES = 8;
const CHAIN = 5;
const LEG_LEAST = 3;
/** a cat's way is looked at every fifth of a block, so no small thing is stepped over between two looks */
const CAT_PROBE = 0.2;
const SLEEP_SHARE = 0.3;
const TREE_SHARE = 0.4;
const SLEEP_FOR: readonly [number, number] = [8, 14];
const STAND_FOR: readonly [number, number] = [2, 5];
const SIT_FOR: readonly [number, number] = [3, 6];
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

function activityOf(rng: () => number): Activity {
  const roll = rng();
  return roll < SLEEP_SHARE ? "sleep" : roll < SLEEP_SHARE + TREE_SHARE ? "tree" : "stand";
}

/** the plan of the cat of a number for a seed: a chain of places by trees, every step between neighbours over free ground, walked there and back */
export function catPlan(seed: number, index: number, trees: readonly Tree[], blocked: Blocked): CatPlan {
  const rng = makeRng(seed * ANGLES + index + 1);
  const spots = stations(trees, blocked, rng);
  if (spots.length === 0) return { legs: [], total: 0, offset: 0 };
  const chain = [spots[Math.floor(rng() * spots.length)]];
  while (chain.length < CHAIN) {
    const end = chain[chain.length - 1];
    const next = spots.filter((s) => !chain.includes(s) && distance(s.at, end.at) >= LEG_LEAST && clear(end.at, s.at, blocked, CAT_PROBE));
    if (next.length === 0) break;
    chain.push(next[Math.floor(rng() * next.length)]);
  }
  // there and back, so every leg is one of the steps already known to be free
  const order = chain.length === 1 ? [0, 0] : [...chain.keys(), ...[...chain.keys()].slice(1, -1).reverse()];
  const legs: Leg[] = order.map((from, k) => {
    const a = chain[from];
    const b = chain[order[(k + 1) % order.length]];
    const activity = activityOf(rng);
    const sit = between(rng, SIT_FOR[0], SIT_FOR[1]);
    const rest = activity === "sleep" ? between(rng, SLEEP_FOR[0], SLEEP_FOR[1]) : activity === "tree" ? JUMP_SECONDS * 2 + sit : between(rng, STAND_FOR[0], STAND_FOR[1]);
    const length = distance(a.at, b.at);
    return { from: a.at, to: b.at, tree: a.tree, activity, rest, walk: length / SPEED.cat, sit, heading: Math.atan2(b.at[0] - a.at[0], b.at[1] - a.at[1]), length };
  });
  const total = legs.reduce((sum, leg) => sum + leg.rest + leg.walk, 0);
  return { legs, total, offset: rng() * total };
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** where the cat is while it jumps from one place to another: along the line, over an arc */
function jumpPose(from: readonly [number, number, number], to: readonly [number, number, number], k: number, heading: number): CatPose {
  return { x: lerp(from[0], to[0], k), z: lerp(from[2], to[2], k), y: lerp(from[1], to[1], k) + Math.sin(Math.PI * k) * JUMP_ARC, heading, mode: "jump", phase: 0 };
}

/** what the cat does at a time, which is the same whenever it is asked for the same time; with less motion, it stands or lies where its plan begins */
export function catAt(plan: CatPlan, time: number, still: boolean): CatPose | null {
  if (plan.legs.length === 0) return null;
  if (still) {
    const first = plan.legs[STILL_OFFSET];
    return { x: first.from[0], y: 0, z: first.from[1], heading: first.heading, mode: first.activity === "sleep" ? "sleep" : "stand", phase: 0 };
  }
  const t = (((time + plan.offset) % plan.total) + plan.total) % plan.total;
  let start = 0;
  for (const leg of plan.legs) {
    const u = t - start;
    start += leg.rest + leg.walk;
    if (u >= leg.rest + leg.walk) continue;
    const [x, z] = leg.from;
    if (u >= leg.rest) {
      const s = leg.walk === 0 ? 1 : (u - leg.rest) / leg.walk;
      const phase = (u - leg.rest) * STEP_RATE;
      return { x: lerp(leg.from[0], leg.to[0], s), z: lerp(leg.from[1], leg.to[1], s), y: Math.abs(Math.sin(phase * 2)) * BOB, heading: leg.heading, mode: "walk", phase };
    }
    if (leg.activity === "sleep") return { x, y: 0, z, heading: leg.heading, mode: "sleep", phase: 0 };
    if (leg.activity === "stand") return { x, y: 0, z, heading: leg.heading, mode: "stand", phase: 0 };
    const crown: [number, number, number] = [leg.tree.at[0], leg.tree.height + CROWN_RISE, leg.tree.at[1]];
    const ground: [number, number, number] = [x, 0, z];
    const toTree = Math.atan2(leg.tree.at[0] - x, leg.tree.at[1] - z);
    if (u < JUMP_SECONDS) return jumpPose(ground, crown, u / JUMP_SECONDS, toTree);
    if (u < JUMP_SECONDS + leg.sit) return { x: crown[0], y: crown[1], z: crown[2], heading: toTree, mode: "sit", phase: 0 };
    return jumpPose(crown, ground, (u - JUMP_SECONDS - leg.sit) / JUMP_SECONDS, toTree + Math.PI);
  }
  return null;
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
