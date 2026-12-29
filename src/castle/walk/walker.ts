import { CELL, STEP_MOST } from "../kit/reach";
import type { Seat, Vec3 } from "../types";
import { cellOf, floorAtPoint, nearestFree, slide, surfaces, type Stand } from "./grid";
import type { Place, PlaceId, Spawn } from "./place";
import { CARRY_DOWN, CARRY_JUMP_SPEED, CARRY_SPEED, STOP_HEIGHT, STEP_MOST_LENGTH, EYE, EYE_FOLLOW, EYE_SNAP, FACE_RATE, GRAVITY, JUMP_SPEED, LOOK_KEY_RATE, LOOK_PER_PIXEL, PITCH_MOST, RUN_FACTOR, SEATED_EYE, SEAT_FOLLOW, SPEED, STAIR_SPEED, STRIDE_RUN, STRIDE_WALK, SWIM_FACTOR, SWIM_SINK, TOUCH, WADE_FACTOR, WATER_JUMP_SPEED } from "./tuning";

/**
 * the child on foot (40-WALK.md, sections 2 and 4): where it stands, which way it looks, whether it sits, and the one function that moves it. it moves on the grid of a place and nowhere
 * else, so what it is stopped by is what the checks tested. it has no body that draws and no clock: the time is told it. it walks, runs while it is asked to, and jumps up on the spot it
 * stands on (a jump climbs nothing: the grid is the same for one who jumps); the body that is drawn (heroBody.ts) reads how it goes from here.
 */

export type Sitting = { seat: Seat; /** where one stood when one sat: one stands up there */ from: Stand; /** how far one has sat, 0 to 1 */ t: number };

export type Gait = "stand" | "walk" | "run";

export type Walker = Stand & {
  yaw: number;
  pitch: number;
  /** the height of the eye above the world's zero, which follows the floor and the seat (a jump is not in it: `lift` is added where the eye is asked for) */
  eye: number;
  sitting: Sitting | null;
  /** how high the feet are above the floor in a jump, and how fast they rise */
  lift: number;
  rise: number;
  /** it stands on the top of a thing it jumped on, which is no floor of the grid */
  perched: boolean;
  /** the way the body faces: it turns to the way it goes */
  facing: number;
  /** how it goes in this frame */
  gait: Gait;
  /** the blocks walked since the last step that was said */
  stride: number;
  /** the length in cells of the board it carries on the shoulder (the hall of the burrow, walk/planks.ts); none when it carries nothing */
  carry?: number;
};

/** what the one who walks asks for in a frame: each from -1 to 1, and the look moved by the finger or the mouse in pixels */
export type Intent = {
  forward: number;
  right: number;
  /** the arrow keys turn: -1 to 1 */
  turn: number;
  /** pixels the look was dragged since the last frame */
  lookX: number;
  lookY: number;
  /** the child asks to stand up */
  stand: boolean;
  /** the child runs while it is asked to */
  run?: boolean;
  /** the child asks to jump */
  jump?: boolean;
};

export const NO_INTENT: Intent = { forward: 0, right: 0, turn: 0, lookX: 0, lookY: 0, stand: false };

/** what the walker did in a frame that others hear (the sound): a step on the ground, a jump, a landing; with the place and the point */
export type WalkEvent = { type: "step"; place: PlaceId; x: number; z: number; floor: number; run: boolean; surface?: "water" } | { type: "jump" | "land"; place: PlaceId; x: number; z: number; floor: number; surface?: "water" };

/**
 * what the walk says besides the walker's own steps, for the sound (WalkView.tsx): where the hero is and which way it faces (a few times a second while that changes, with the dragon's
 * middle when one is near), a door of a house of the village opened or shut by the key, a door found sealed
 */
export type WalkHeard = { type: "ear"; place: PlaceId; x: number; z: number; yaw: number; dragon?: { x: number; z: number } } | { type: "door"; id: string; closed?: true; sealed?: true } | { type: "stump"; what: string; n?: number; near?: number } | { type: "plank"; what: string; n?: number } | { type: "pet"; what: "cat" | "bunny" | "heart" | "crunch" | "sniff" | "take" | "purr" | "roast" | "gulp" };

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
/** a seat is reached from a floor no more than this above or below its cushion (a throne on its dais is reached from the dais) */
const SEAT_HIGH = 2.5;
const SMOOTH = 3;
const ease = (a: number): number => a * a * (SMOOTH - 2 * a);
const TURN = Math.PI * 2;
/** the height one is carried to by a seat: the eye is this much above its surface */
const seatEye = (s: Seat): number => s.at[1] + s.height + SEATED_EYE;

/** a walker put at a place where one comes in */
export function walkerAt(spawn: Spawn): Walker {
  return { x: spawn.x, z: spawn.z, floor: spawn.floor, yaw: spawn.yaw, pitch: spawn.pitch ?? 0, eye: spawn.floor + EYE, sitting: null, lift: 0, rise: 0, perched: false, facing: spawn.yaw, gait: "stand", stride: 0 };
}

/** the walker put at a new place, as it comes through a door: standing, looking where the place says */
export function putAt(w: Walker, spawn: Spawn): void {
  w.x = spawn.x;
  w.z = spawn.z;
  w.floor = spawn.floor;
  w.yaw = spawn.yaw;
  w.pitch = spawn.pitch ?? 0;
  w.eye = spawn.floor + EYE;
  w.sitting = null;
  w.lift = 0;
  w.rise = 0;
  w.perched = false;
  w.facing = spawn.yaw;
  w.gait = "stand";
  w.stride = 0;
}

/** the unit vector of the way the walker faces on the ground, and the one to its right */
export const aheadOf = (yaw: number): readonly [number, number] => [Math.sin(yaw), Math.cos(yaw)];
export const rightOf = (yaw: number): readonly [number, number] => [-Math.cos(yaw), Math.sin(yaw)];

/** how far a seat is from a walker on the ground, and whether it is within the child's touch */
export const seatNear = (w: Stand, s: Seat): boolean => Math.hypot(s.at[0] - w.x, s.at[2] - w.z) <= TOUCH && Math.abs(s.at[1] + s.height - w.floor) <= SEAT_HIGH;

/** the walker sits on a seat: it is carried there and turned to look where the seat looks; false when the seat is too far */
export function sit(w: Walker, s: Seat): boolean {
  if (w.sitting || !seatNear(w, s)) return false;
  w.sitting = { seat: s, from: { x: w.x, z: w.z, floor: w.floor }, t: 0 };
  w.yaw = Math.atan2(s.look[0] - s.at[0], s.look[2] - s.at[2]);
  w.pitch = clamp(Math.atan2(s.look[1] - seatEye(s), Math.hypot(s.look[0] - s.at[0], s.look[2] - s.at[2])), -PITCH_MOST, PITCH_MOST);
  w.facing = w.yaw;
  w.lift = 0;
  w.rise = 0;
  w.gait = "stand";
  return true;
}

/** the walker stands up where it stood before it sat; the eye comes down on its own */
export function standUp(w: Walker): void {
  if (!w.sitting) return;
  w.x = w.sitting.from.x;
  w.z = w.sitting.from.z;
  w.floor = w.sitting.from.floor;
  w.sitting = null;
}

/** the speed on a stair: the floor ahead is not the floor here */
function speedAt(place: Place, w: Walker): number {
  const [ax, az] = aheadOf(w.yaw);
  const probe = floorAtPoint(place.cells, w.x + ax * place.radius, w.z + az * place.radius, w.floor);
  const most = w.carry ? (CARRY_SPEED[w.carry - 1] ?? SPEED) : SPEED;
  return Math.abs(probe - w.floor) > 0 ? Math.min(STAIR_SPEED, most) : most;
}

const NEAR_ENOUGH = 1e-4;

/** what a step, a jump or a landing in the water says it was on (the sound splashes) */
const WET = { surface: "water" } as const;

/** whether a cell is of the water one goes into (the river, the moat) */
const wetAt = (place: Place, n: number): boolean => n >= 0 && place.water?.cells[n] === 1;

/** whether the hero is in the water: on the floor of a cell of it, not in the air over it */
/** (one who stands on a floor laid over the water, the wood of a bridge, is over it and dry) */
export const inWater = (place: Place, w: Stand & { lift?: number; perched?: boolean }): boolean =>
  (w.lift ?? 0) === 0 && w.perched !== true && wetAt(place, cellOf(place.cells, w.x, w.z)) && w.floor < (place.water?.top ?? Infinity);

/** whether the hero swims where it is: in water deeper than it wades in (its feet are `SWIM_SINK` under the top) */
export const swims = (place: Place, w: Stand & { lift?: number; perched?: boolean }): boolean => inWater(place, w) && (place.water?.top ?? 0) - w.floor >= SWIM_SINK - NEAR_ENOUGH;

/** how much slower the hero goes where it is: in the water it wades or swims */
const waterPace = (place: Place, w: Walker): number => (!inWater(place, w) ? 1 : swims(place, w) ? SWIM_FACTOR : WADE_FACTOR);

/** whether the hero stands on something where it is: a free surface of its cell within a step of its floor, or the top of the thing it jumped on */
export function standsOn(place: Place, w: Stand & { perched?: boolean }): boolean {
  const n = cellOf(place.cells, w.x, w.z);
  if (n < 0) return false;
  if (surfaces(place.cells, n).some((s) => Math.abs(s - w.floor) <= STEP_MOST + NEAR_ENOUGH)) return true;
  return w.perched === true && Math.abs((place.heights?.perch[n] ?? 0) - w.floor) <= NEAR_ENOUGH;
}

/**
 * what a hero whose feet are at a height comes to rest on in a cell: the highest of its free surfaces and of the top of a low thing there that the feet are above (within a step), with
 * room for the hero under what is over the cell; null when there is none. a fall of more than a step is taken only by a hero that stands on the top of a thing: the edge of a floor, of a
 * gallery and of the terrace stays a wall for one who jumps as for one who walks.
 */
function restIn(place: Place, n: number, feet: number, from: number, mayFall: boolean): { at: number; perch: boolean } | null {
  const c = place.cells;
  let best: number | null = null;
  let perch = false;
  for (const s of surfaces(c, n)) if (s <= feet + STEP_MOST + NEAR_ENOUGH && (best === null || s > best)) best = s;
  const top = place.heights?.perch[n] ?? 0;
  if (top > 0 && top <= feet + STEP_MOST + NEAR_ENOUGH && (best === null || top > best)) {
    best = top;
    perch = true;
  }
  if (best === null || (!mayFall && best < from - STEP_MOST - NEAR_ENOUGH)) return null;
  // (a roof is over the one who stands under it: the one who comes to rest on a floor laid over it, a deck, is over the roof and is not stopped by it)
  const roof = place.heights?.roof[n] ?? Infinity;
  if (best < roof && Math.max(best, feet) + STOP_HEIGHT > roof) return null;
  return { at: best, perch };
}

/**
 * whether a hero that carries a thing on the shoulder is held back from a rest in a cell (tuning.ts, `CARRY_DOWN`): the rest is lower than a step under where it stands, and is not wood
 * laid over the water within a block under it. one that stands on the top of a thing comes down from it onto dry floor all the same, so no top holds it for good
 */
function heldBack(place: Place, w: Walker, there: number, rest: { at: number }): boolean {
  if (!w.carry || rest.at >= w.floor - STEP_MOST - NEAR_ENOUGH) return false;
  const c = place.cells;
  if (c.deck[there] > 0 && Math.abs(c.deck[there] - rest.at) <= NEAR_ENOUGH && w.floor - rest.at <= CARRY_DOWN + NEAR_ENOUGH) return false;
  return !w.perched || wetAt(place, there);
}

/** one short step of a hero in the air or on the top of a thing; the answer is whether it went */
function flyTo(place: Place, w: Walker, x: number, z: number): boolean {
  const here = cellOf(place.cells, w.x, w.z);
  const there = cellOf(place.cells, x, z);
  if (there < 0) return false;
  if (there !== here) {
    const feet = w.floor + w.lift;
    // a hero in the air comes down into the water from any height (it jumped off the bank)
    const rest = restIn(place, there, feet, w.floor, w.perched || wetAt(place, there) || place.drop !== false);
    if (!rest || heldBack(place, w, there, rest)) return false;
    // the eye keeps its height through the change of the floor under it: the lift takes the difference
    w.eye += rest.at - w.floor;
    w.lift = Math.max(0, feet - rest.at);
    w.floor = rest.at;
    w.perched = rest.perch;
  }
  w.x = x;
  w.z = z;
  return true;
}

/** a move of a hero in the air or on the top of a thing, cut in short steps and slid along what stops it, as `slide` does on the ground; the answer is how far it went */
function fly(place: Place, w: Walker, dx: number, dz: number): number {
  const length = Math.hypot(dx, dz);
  if (length === 0) return 0;
  const parts = Math.ceil(length / STEP_MOST_LENGTH);
  const ax = dx / parts;
  const az = dz / parts;
  let gone = 0;
  for (let k = 0; k < parts; k++) {
    const x0 = w.x;
    const z0 = w.z;
    if (!flyTo(place, w, x0 + ax, z0 + az) && !flyTo(place, w, x0 + ax, z0) && !flyTo(place, w, x0, z0 + az) && !stepOver(place, w, ax / STEP_MOST_LENGTH, az / STEP_MOST_LENGTH)) continue;
    gone += Math.hypot(w.x - x0, w.z - z0);
  }
  return gone;
}

/** how far ahead a hero that is held on a top looks for a place to come to rest (blocks, in steps of a cell), and how near a thing may be to its way and not be in it */
const OVER_REACH = [0.25, 0.375, 0.5, 0.625, 0.75] as const;
const OVER_CLEAR = 0.12;
const OVER_FEET = 0.05;

/** whether nothing that is drawn stands in the body of a hero whose feet are at a height at a point: no solid from just over its feet to its head within a hair of the point */
function openAt(place: Place, x: number, z: number, feet: number): boolean {
  return !place.solids.some(({ body: b }) => {
    const [lo, hi] = b.shape === "box" ? [b.min[1], b.max[1]] : [b.at[1], b.at[1] + b.height];
    if (hi <= feet + OVER_FEET || lo >= feet + STOP_HEIGHT) return false;
    const gap = b.shape === "box" ? Math.hypot(Math.max(b.min[0] - x, 0, x - b.max[0]), Math.max(b.min[2] - z, 0, z - b.max[2])) : Math.hypot(x - b.at[0], z - b.at[2]) - b.radius;
    return gap < OVER_CLEAR;
  });
}

/**
 * a hero on the top of a thing (or in the air over it) that no step takes on: round a thing lies a ring of cells that are neither its top nor free floor (the grid keeps a walker's
 * width clear of every body), and beyond the ring the floor is free. the hero goes over the ring to the nearest place ahead it can rest in, when nothing that is drawn stands in its
 * way at the height of its body: so the rim of a fountain, a bench or a low wall is always stepped and jumped off (the owner's rule of 28.12.2026: nothing unseen holds the hero)
 */
function stepOver(place: Place, w: Walker, ux: number, uz: number): boolean {
  const feet = w.floor + w.lift;
  for (const far of OVER_REACH) {
    const [x, z] = [w.x + ux * far, w.z + uz * far];
    if (!openAt(place, x, z, feet)) return false;
    const there = cellOf(place.cells, x, z);
    if (there < 0) return false;
    const rest = restIn(place, there, feet, w.floor, true);
    if (!rest || heldBack(place, w, there, rest)) continue;
    w.eye += rest.at - w.floor;
    w.lift = Math.max(0, feet - rest.at);
    w.floor = rest.at;
    w.perched = rest.perch;
    w.x = x;
    w.z = z;
    return true;
  }
  return false;
}

/**
 * a hero on the bank that walks on toward the water steps off into it (the grid's walk takes no fall): it is put over the first cell of the water, as high as it stood, and falls in. the
 * answer is how far it went, 0 when the way ahead is no water lower than a step
 */
function stepInto(place: Place, w: Walker, dx: number, dz: number): number {
  const length = Math.hypot(dx, dz);
  if ((!place.water && place.drop === false) || length === 0) return 0;
  const step = Math.min(length, STEP_MOST_LENGTH);
  const x = w.x + (dx / length) * step;
  const z = w.z + (dz / length) * step;
  const there = cellOf(place.cells, x, z);
  // (in a place whose edges are no walls, `Place.drop`, the hero steps off any edge the same way: off a stair onto the floor under it)
  // (the owner's rule of 27.12.2026, for every place of the game: no edge of a floor is an unseen wall. the hero steps and jumps off the rim of a fountain, a porch, a gallery, a
  // terrace, and falls to the floor under it unharmed; only a place that says `drop: false` holds it at its edges)
  if (there === cellOf(place.cells, w.x, w.z) || (!wetAt(place, there) && place.drop === false)) return 0;
  const rest = restIn(place, there, w.floor, w.floor, true);
  if (!rest || rest.at >= w.floor - STEP_MOST || heldBack(place, w, there, rest)) return 0;
  w.eye += rest.at - w.floor;
  w.lift = w.floor - rest.at;
  w.floor = rest.at;
  w.perched = false;
  w.x = x;
  w.z = z;
  return step;
}

/** how many edges the body is moved off in one frame (a corner has two), and the part of a stride under which a hero pressed to an edge stands still */
const OFF_EDGES = 3;
const HELD_STILL = 0.05;

/**
 * the body kept off the side of every floor that is higher than a step over its feet: the bank and the terrace over the water, the platform one fell from. the grid asks only what is under the
 * middle of the hero, so without this half of it went into the stone. it is moved away by what it is too near; a hero that jumps is let over as soon as its feet are high enough. the
 * answer is whether it was moved
 */
function keepOff(place: Place, w: Walker): boolean {
  if (w.perched && w.lift === 0) return false;
  const c = place.cells;
  let moved = false;
  for (let k = 0; k < OFF_EDGES; k++) {
    const feet = w.floor + w.lift;
    let near = place.radius - NEAR_ENOUGH;
    let ux = 0;
    let uz = 0;
    const i1 = Math.min(c.w - 1, Math.floor((w.x + place.radius - c.x0) / CELL));
    const j1 = Math.min(c.h - 1, Math.floor((w.z + place.radius - c.z0) / CELL));
    for (let j = Math.max(0, Math.floor((w.z - place.radius - c.z0) / CELL)); j <= j1; j++) {
      for (let i = Math.max(0, Math.floor((w.x - place.radius - c.x0) / CELL)); i <= i1; i++) {
        // (under the lowest floor of a cell nothing is walked, so it is stone however high it goes; a gallery with free floor under it is the deck of its cell, and no side)
        if (c.floor[j * c.w + i] <= feet + STEP_MOST + NEAR_ENOUGH) continue;
        const dx = w.x - clamp(w.x, c.x0 + i * CELL, c.x0 + (i + 1) * CELL);
        const dz = w.z - clamp(w.z, c.z0 + j * CELL, c.z0 + (j + 1) * CELL);
        const gap = Math.hypot(dx, dz);
        if (gap === 0 || gap >= near) continue;
        near = gap;
        ux = dx / gap;
        uz = dz / gap;
      }
    }
    if (ux === 0 && uz === 0) break;
    const [x, z] = [ux * (place.radius - near), uz * (place.radius - near)];
    if ((w.lift > 0 ? fly(place, w, x, z) : slide(c, w, x, z)) === 0) break;
    moved = true;
  }
  return moved;
}

/** an angle brought toward another by the short way round, no more than `most` */
function turnTo(from: number, to: number, most: number): number {
  let gap = (to - from) % TURN;
  if (gap > Math.PI) gap -= TURN;
  if (gap < -Math.PI) gap += TURN;
  return Math.abs(gap) <= most ? to : from + Math.sign(gap) * most;
}

/**
 * one frame of the walker: the look is turned, the walker is moved by the intent along the grid (a step is cut so no wall is jumped, and a wall is slid along), a walker that is sitting
 * turns round and stands up when it is asked to or when it moves, and the eye follows the floor. it runs while it is asked to, and jumps when it is asked to and stands on the ground. with
 * less motion (`still`) the eye is where it should be at once. the answer is whether anything the picture shows changed; what others hear of the frame is put in `said`.
 */
export function stepWalker(place: Place, w: Walker, intent: Intent, dt: number, still: boolean, said?: WalkEvent[]): boolean {
  const before = { x: w.x, z: w.z, yaw: w.yaw, pitch: w.pitch, eye: w.eye, lift: w.lift, facing: w.facing, gait: w.gait };
  w.yaw -= intent.lookX * LOOK_PER_PIXEL + intent.turn * LOOK_KEY_RATE * dt;
  w.pitch = clamp(w.pitch - intent.lookY * LOOK_PER_PIXEL, -PITCH_MOST, PITCH_MOST);
  const wants = intent.forward !== 0 || intent.right !== 0;
  if (w.sitting && (intent.stand || wants)) standUp(w);
  if (w.sitting) {
    const to = w.sitting;
    to.t = still ? 1 : Math.min(1, to.t + dt * SEAT_FOLLOW);
    w.eye = settleEye(w.eye, seatEye(to.seat), dt, still);
    w.gait = "stand";
  } else {
    let gone = 0;
    const run = intent.run === true && !w.carry;
    if (wants) {
      const [ax, az] = aheadOf(w.yaw);
      const [rx, rz] = rightOf(w.yaw);
      let dx = ax * intent.forward + rx * intent.right;
      let dz = az * intent.forward + rz * intent.right;
      const length = Math.hypot(dx, dz);
      // a diagonal is no faster than a straight line
      if (length > 1) {
        dx /= length;
        dz /= length;
      }
      const pace = speedAt(place, w) * (run ? RUN_FACTOR : 1) * waterPace(place, w) * dt;
      const x0 = w.x;
      const z0 = w.z;
      // on the ground the hero goes by the grid (or steps off the bank into the water); in the air, and on the top of a thing it jumped on, it goes over what its feet are above
      gone = w.lift > 0 || w.perched ? fly(place, w, dx * pace, dz * pace) : stepInto(place, w, dx * pace, dz * pace) || slide(place.cells, w, dx * pace, dz * pace);
      if (keepOff(place, w)) {
        gone = Math.hypot(w.x - x0, w.z - z0);
        if (gone < pace * HELD_STILL) gone = 0;
      }
      // the body turns to the way it went (to the way it was asked to go when a wall stopped it)
      const fx = gone > 0 ? w.x - x0 : dx;
      const fz = gone > 0 ? w.z - z0 : dz;
      if (fx !== 0 || fz !== 0) w.facing = turnTo(w.facing, Math.atan2(fx, fz), still ? TURN : FACE_RATE * dt);
    } else keepOff(place, w);
    w.gait = gone > 0 ? (run ? "run" : "walk") : "stand";
    // the jump: up from the ground it stands on, and down again by its weight
    // out of the water the jump is higher, so a bank over the water is always jumped onto
    if (intent.jump === true && w.lift === 0 && w.rise === 0) {
      const wet = inWater(place, w);
      w.rise = wet ? WATER_JUMP_SPEED : w.carry ? CARRY_JUMP_SPEED : JUMP_SPEED;
      said?.push({ type: "jump", place: place.id, x: w.x, z: w.z, floor: w.floor, ...(wet ? WET : {}) });
    }
    if (w.rise !== 0 || w.lift > 0) {
      w.lift += w.rise * dt;
      w.rise -= GRAVITY * dt;
      // what is over the head stops the rise
      const here = cellOf(place.cells, w.x, w.z);
      const roof = here >= 0 ? (place.heights?.roof[here] ?? Infinity) : Infinity;
      if (w.floor < roof && w.floor + w.lift + STOP_HEIGHT > roof) {
        w.lift = Math.max(0, roof - STOP_HEIGHT - w.floor);
        w.rise = Math.min(w.rise, 0);
      }
      if (w.lift <= 0) {
        w.lift = 0;
        w.rise = 0;
        said?.push({ type: "land", place: place.id, x: w.x, z: w.z, floor: w.floor, ...(inWater(place, w) ? WET : {}) });
      }
    }
    // the steps: one is said each stride walked on the ground
    if (gone > 0 && w.lift === 0) {
      w.stride += gone;
      if (w.stride >= (run ? STRIDE_RUN : STRIDE_WALK)) {
        w.stride = 0;
        said?.push({ type: "step", place: place.id, x: w.x, z: w.z, floor: w.floor, run, ...(inWater(place, w) ? WET : {}) });
      }
    }
    w.eye = settleEye(w.eye, w.floor + EYE, dt, still);
  }
  const sitting = w.sitting !== null && w.sitting.t < 1;
  return before.x !== w.x || before.z !== w.z || before.yaw !== w.yaw || before.pitch !== w.pitch || before.eye !== w.eye || before.lift !== w.lift || before.facing !== w.facing || before.gait !== w.gait || sitting;
}

/** the eye comes to its height by a curve that slows as it comes, and is there when it is within a hair of it; at once with less motion */
function settleEye(eye: number, target: number, dt: number, still: boolean): number {
  if (still || Math.abs(target - eye) < EYE_SNAP) return target;
  return eye + (target - eye) * (1 - Math.exp(-dt * EYE_FOLLOW));
}

/** where the eye is, in the room's own coordinates: on the walker (lifted by a jump), or on the way to the seat */
export function eyeOf(w: Walker): Vec3 {
  if (!w.sitting) return [w.x, w.eye + w.lift, w.z];
  const { seat, from, t } = w.sitting;
  const a = ease(t);
  return [from.x + (seat.at[0] - from.x) * a, w.eye, from.z + (seat.at[2] - from.z) * a];
}

/**
 * where the body is, for the one that draws it and for the camera behind it: the point under the feet (the top of the seat when it sits), which follows the floor as smoothly as the eye
 * does, so a stair is climbed with no jolt; and how far it has sat down, 0 to 1
 */
export function bodyOf(w: Walker): { at: Vec3; sat: number } {
  const eye = eyeOf(w);
  if (!w.sitting) return { at: [eye[0], w.eye - EYE + w.lift, eye[2]], sat: 0 };
  const a = ease(w.sitting.t);
  const stood = w.sitting.from.floor;
  const top = w.sitting.seat.at[1] + w.sitting.seat.height;
  return { at: [eye[0], stood + (top - stood) * a, eye[2]], sat: a };
}

/** the point the eye looks at: a little way along the look */
export function lookOf(w: Walker, reach: number): Vec3 {
  const eye = eyeOf(w);
  const [ax, az] = aheadOf(w.yaw);
  const flat = Math.cos(w.pitch);
  return [eye[0] + ax * flat * reach, eye[1] + Math.sin(w.pitch) * reach, eye[2] + az * flat * reach];
}

/** the walker, if its cell is taken (a seat that went, a body that came), moved to the nearest free place within `reach`, or put where one comes in; true when it was moved */
export function eject(place: Place, w: Walker, reach: number, home: Spawn): boolean {
  if (w.sitting) return false;
  if (standsOn(place, w)) return false;
  w.perched = false;
  const free = nearestFree(place.cells, w, reach);
  if (free) {
    w.x = free.x;
    w.z = free.z;
    w.floor = free.floor;
  } else putAt(w, home);
  return true;
}
