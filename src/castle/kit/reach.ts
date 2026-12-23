import type { Solid, Vec3 } from "../types";

/**
 * where a walker can stand in a room, on a flat grid, from the solids the builder recorded (40-WALK.md, section 3): a cell is taken when a solid that is
 * between 0.3 and 1.8 above the floor comes within the walker's radius of its middle. the walk itself is the walk's task; this is the check the rooms are
 * held to without a browser: the place where one comes in is free, and from it every seat, every chest and every find can be reached by a way wide enough.
 */

export const CELL = 0.25;
/** the radius of the walker (a capsule 0.35 across the middle), and the radius that leaves a way of 0.9 */
export const WALKER = 0.35;
export const WIDE_WAY = 0.45;
/** the heights between which a solid stops the walker */
export const LOW = 0.3;
export const HIGH = 1.8;
/** how near to a thing the walker may be and touch it: a seat, a chest, a find */
export const TOUCH = 2;

/** the most a step may rise above the floor beside it for the walker to climb it: the height of one step of a dais */
export const STEP_MOST = 0.5;

/**
 * `floor` is the height of the floor in each cell: 0, or the top of the step that covers the middle of the cell. `deck` is a second floor over the first (a gallery over a
 * passage): 0 where there is none, else its height; `deckTaken` is what stops a walker who stands on it. the checks of the rooms look at the first floor only, the walk at both.
 */
export type Cells = { x0: number; z0: number; w: number; h: number; taken: Uint8Array; floor: Float32Array; deck: Float32Array; deckTaken: Uint8Array };

/**
 * the distance from a point to a box on the ground, from how far the point is outside the box along each side (0 when it is within the box's span on that side). it is the same number
 * `Math.hypot` gives, without its slow call where one side is 0, as it is for most cells near a block: the grid of the world counts it a few hundred thousand times when the walk begins
 */
export const gapOf = (dx: number, dz: number): number => (dx === 0 ? dz : dz === 0 ? dx : Math.hypot(dx, dz));

/** the box a step fills, or null when the solid is no step */
function stepBox(s: Solid): { x0: number; x1: number; z0: number; z1: number; top: number; deck: boolean } | null {
  const b = s.body;
  return b.shape === "box" && b.step ? { x0: b.min[0], x1: b.max[0], z0: b.min[2], z1: b.max[2], top: b.max[1], deck: b.deck === true } : null;
}

/**
 * the height of the floor at a point: the top of the highest step that covers it, or 0. this is what a walk lifts the walker by. a walker who stands where
 * a step ends and a higher one begins stands on the higher
 */
export function floorHeight(solids: readonly Solid[], x: number, z: number): number {
  let top = 0;
  for (const s of solids) {
    const f = stepBox(s);
    if (f && !f.deck && x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) top = Math.max(top, f.top);
  }
  return top;
}

/**
 * the grid of a rectangle of floor, from -half to +half of each side, taken where a solid is within `radius` and outside `inside` (a test of the floor).
 * a step is no obstacle: it raises the floor of the cells it covers, and a solid stops the walker when it is between 0.3 and 1.8 above the floor of the cell
 */
export function cellsOf(half: readonly [number, number], solids: readonly Solid[], radius: number, onFloor: (x: number, z: number) => boolean, middle: readonly [number, number] = [0, 0]): Cells {
  return drain(cellsSteps(half, solids, radius, onFloor, middle));
}

/**
 * a long making in pieces: a generator that stops (`yield`) after each piece of about `SLICE_CELLS` cells, so whoever makes it may give the page its frames between the pieces (the grid of
 * the world, a hundred thousand cells and more, held the start of the walk a fifth of a second in one step). `drain` makes it to its end at once, as the checks and the rooms do
 */
export type Steps<T> = Generator<void, T, void>;
export const SLICE_CELLS = 20000;

export function drain<T>(steps: Steps<T>): T {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/** `cellsOf` in pieces (`Steps`): the very same grid */
export function* cellsSteps(half: readonly [number, number], solids: readonly Solid[], radius: number, onFloor: (x: number, z: number) => boolean, middle: readonly [number, number] = [0, 0]): Steps<Cells> {
  const w = Math.ceil((half[0] * 2) / CELL);
  const h = Math.ceil((half[1] * 2) / CELL);
  const cells: Cells = { x0: middle[0] - half[0], z0: middle[1] - half[1], w, h, taken: new Uint8Array(w * h), floor: new Float32Array(w * h), deck: new Float32Array(w * h), deckTaken: new Uint8Array(w * h) };
  let done = 0;
  for (let i = 0; i < w; i++) {
    for (let j = 0; j < h; j++) if (!onFloor(cells.x0 + (i + 0.5) * CELL, cells.z0 + (j + 0.5) * CELL)) cells.taken[j * w + i] = 1;
    done += h;
    if (done >= SLICE_CELLS) {
      done = 0;
      yield;
    }
  }
  for (const s of solids) {
    const f = stepBox(s);
    if (!f) continue;
    const i0 = Math.max(0, Math.floor((f.x0 - cells.x0) / CELL));
    const i1 = Math.min(w - 1, Math.ceil((f.x1 - cells.x0) / CELL));
    const j0 = Math.max(0, Math.floor((f.z0 - cells.z0) / CELL));
    const j1 = Math.min(h - 1, Math.ceil((f.z1 - cells.z0) / CELL));
    done += Math.max(0, (i1 - i0 + 1) * (j1 - j0 + 1));
    if (done >= SLICE_CELLS) {
      done = 0;
      yield;
    }
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const x = cells.x0 + (i + 0.5) * CELL;
        const z = cells.z0 + (j + 0.5) * CELL;
        if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue;
        const own = f.deck ? cells.deck : cells.floor;
        own[j * w + i] = Math.max(own[j * w + i], f.top);
      }
    }
  }
  for (const s of solids) {
    if (stepBox(s)) continue;
    const b = s.body;
    const [lo, hi, x0, x1, z0, z1, r] = b.shape === "box" ? [b.min[1], b.max[1], b.min[0], b.max[0], b.min[2], b.max[2], 0] : [b.at[1], b.at[1] + b.height, b.at[0] - b.radius, b.at[0] + b.radius, b.at[2] - b.radius, b.at[2] + b.radius, b.radius];
    const reach = radius;
    const i0 = Math.max(0, Math.floor((x0 - reach - cells.x0) / CELL));
    const i1 = Math.min(w - 1, Math.ceil((x1 + reach - cells.x0) / CELL));
    const j0 = Math.max(0, Math.floor((z0 - reach - cells.z0) / CELL));
    const j1 = Math.min(h - 1, Math.ceil((z1 + reach - cells.z0) / CELL));
    done += Math.max(0, (i1 - i0 + 1) * (j1 - j0 + 1));
    if (done >= SLICE_CELLS) {
      done = 0;
      yield;
    }
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const x = cells.x0 + (i + 0.5) * CELL;
        const z = cells.z0 + (j + 0.5) * CELL;
        const d = b.shape === "box" ? gapOf(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) : Math.max(0, Math.hypot(x - b.at[0], z - b.at[2]) - r);
        const ground = cells.floor[j * w + i];
        if (d < reach && hi > ground + LOW && lo < ground + HIGH) cells.taken[j * w + i] = 1;
        const top = cells.deck[j * w + i];
        if (top > 0 && d < reach && hi > top + LOW && lo < top + HIGH) cells.deckTaken[j * w + i] = 1;
      }
    }
  }
  return cells;
}

const cellAt = (c: Cells, x: number, z: number): [number, number] => [Math.floor((x - c.x0) / CELL), Math.floor((z - c.z0) / CELL)];

export function isFree(c: Cells, x: number, z: number): boolean {
  const [i, j] = cellAt(c, x, z);
  return i >= 0 && j >= 0 && i < c.w && j < c.h && c.taken[j * c.w + i] === 0;
}

/** the height of the floor of the cell a point is in (0 outside the grid) */
export function floorAt(c: Cells, x: number, z: number): number {
  const [i, j] = cellAt(c, x, z);
  return i >= 0 && j >= 0 && i < c.w && j < c.h ? c.floor[j * c.w + i] : 0;
}

/** the cells reached from a point by steps to the eight neighbours over free cells; an empty set when the point itself is not free */
export function reached(c: Cells, from: Vec3): Set<number> {
  const seen = new Set<number>();
  const [i0, j0] = cellAt(c, from[0], from[2]);
  if (i0 < 0 || j0 < 0 || i0 >= c.w || j0 >= c.h || c.taken[j0 * c.w + i0]) return seen;
  const stack = [j0 * c.w + i0];
  seen.add(stack[0]);
  while (stack.length > 0) {
    const n = stack.pop() as number;
    const i = n % c.w;
    const j = (n - i) / c.w;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const a = i + di;
        const b = j + dj;
        if (a < 0 || b < 0 || a >= c.w || b >= c.h || c.taken[b * c.w + a]) continue;
        // a diagonal step may not cut the corner of a taken cell
        if (di !== 0 && dj !== 0 && (c.taken[j * c.w + a] || c.taken[b * c.w + i])) continue;
        const m = b * c.w + a;
        // a step higher than the walker climbs is a wall
        if (Math.abs(c.floor[m] - c.floor[n]) > STEP_MOST + 1e-6) continue;
        if (!seen.has(m)) {
          seen.add(m);
          stack.push(m);
        }
      }
    }
  }
  return seen;
}

/** whether a thing at a point can be touched from a reached cell: some reached cell lies within `within` of it */
export function touchable(c: Cells, seen: ReadonlySet<number>, at: Vec3, within: number = TOUCH): boolean {
  const [i, j] = cellAt(c, at[0], at[2]);
  const span = Math.ceil(within / CELL);
  for (let a = i - span; a <= i + span; a++) {
    for (let b = j - span; b <= j + span; b++) {
      if (a < 0 || b < 0 || a >= c.w || b >= c.h || !seen.has(b * c.w + a)) continue;
      if (Math.hypot((a - i) * CELL, (b - j) * CELL) <= within) return true;
    }
  }
  return false;
}

/** the number of taken cells within `radius` of a point: the place where one comes in is free when it is none */
export function takenNear(c: Cells, at: Vec3, radius: number): number {
  let n = 0;
  const span = Math.ceil(radius / CELL);
  const [i, j] = cellAt(c, at[0], at[2]);
  for (let a = i - span; a <= i + span; a++) {
    for (let b = j - span; b <= j + span; b++) {
      if (Math.hypot((a - i) * CELL, (b - j) * CELL) > radius) continue;
      if (a < 0 || b < 0 || a >= c.w || b >= c.h || c.taken[b * c.w + a]) n++;
    }
  }
  return n;
}

/** free cells that cannot be reached from where one comes in and are more than `most` together: pockets one could be put in by a move that clears a place */
export function pockets(c: Cells, seen: ReadonlySet<number>, most = 4): number {
  const left = new Set<number>();
  c.taken.forEach((t, n) => {
    if (!t && !seen.has(n)) left.add(n);
  });
  let big = 0;
  while (left.size > 0) {
    const first = left.values().next().value as number;
    const stack = [first];
    left.delete(first);
    let size = 0;
    while (stack.length > 0) {
      const n = stack.pop() as number;
      size++;
      const i = n % c.w;
      // the four neighbours; the left and right ones do not wrap round the edge of a row
      const next = [i > 0 ? n - 1 : -1, i < c.w - 1 ? n + 1 : -1, n - c.w, n + c.w];
      for (const m of next) if (m >= 0 && left.delete(m)) stack.push(m);
    }
    if (size > most) big++;
  }
  return big;
}
