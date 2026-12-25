import { CELL, drain, SLICE_CELLS, STEP_MOST, type Cells, type Steps } from "../kit/reach";
import { EJECT_REACH, STEP_MOST_LENGTH } from "./tuning";

/**
 * the grid the child walks on (docs/story-pack-k2-cas/40-WALK.md, section 3), made of the kit's `Cells`: a flat grid of cells of 0.25 of a block, each taken or free, each with
 * the height of its floor and, over a passage, a second floor (a deck). a walker stands on one surface of a cell at a time. it goes from a cell to a next one when the next is free on a
 * surface no more than a step (0.5) from the one it stands on, so an edge, a fall and a wall are the same thing here: a cell it may not go to. nothing here draws and nothing is random.
 */

/** where a walker stands: a point of the ground and the height of the surface it stands on */
export type Stand = { x: number; z: number; floor: number };

const NEAR_ENOUGH = 1e-6;
/** a move is slid along an axis when its part along that axis is at least this share of its part along the other (a move within some 17 degrees of head on is not a slide: it goes round a corner) */
const SLIDE_LEAST = 0.3;
/** the height a thing may be above or below a surface and still be touched from it, and the most cells a free area may have and not be called a pocket */
const TOUCH_HIGH = 1.2;
const POCKET_MOST = 4;
/** the nodes `reachSteps` looks round between two stops: each is eight neighbours looked at, so a piece is some `SLICE_CELLS` cells, as the other makings in pieces */
const REACH_SLICE = SLICE_CELLS / 8;

/** the number of the cell a point is in, or -1 when the point is off the grid */
export function cellOf(c: Cells, x: number, z: number): number {
  const i = Math.floor((x - c.x0) / CELL);
  const j = Math.floor((z - c.z0) / CELL);
  return i < 0 || j < 0 || i >= c.w || j >= c.h ? -1 : j * c.w + i;
}

export const centreX = (c: Cells, n: number): number => c.x0 + ((n % c.w) + 1 / 2) * CELL;
export const centreZ = (c: Cells, n: number): number => c.z0 + (Math.floor(n / c.w) + 1 / 2) * CELL;

/** the surfaces of a cell that may be stood on: its floor when it is free, its deck when that is free */
export function surfaces(c: Cells, n: number): number[] {
  const out: number[] = [];
  if (c.taken[n] === 0) out.push(c.floor[n]);
  if (c.deck[n] > 0 && c.deckTaken[n] === 0) out.push(c.deck[n]);
  return out;
}

/** the surface of a cell a walker standing at height `from` goes to: the nearest that is no more than a step from it, or null */
export function surfaceFrom(c: Cells, n: number, from: number): number | null {
  let best: number | null = null;
  if (c.taken[n] === 0) {
    const s = c.floor[n];
    if (Math.abs(s - from) <= STEP_MOST + NEAR_ENOUGH) best = s;
  }
  if (c.deck[n] > 0 && c.deckTaken[n] === 0) {
    const s = c.deck[n];
    const gap = Math.abs(s - from);
    if (gap <= STEP_MOST + NEAR_ENOUGH && (best === null || gap < Math.abs(best - from))) best = s;
  }
  return best;
}

/** the number of a node of the walk: a cell and which of its two surfaces */
export const nodeOf = (c: Cells, n: number, surface: number): number => n * 2 + (c.deck[n] > 0 && surface === c.deck[n] && surface !== c.floor[n] ? 1 : 0);
export const cellOfNode = (node: number): number => Math.floor(node / 2);
export const surfaceOfNode = (c: Cells, node: number): number => (node % 2 === 1 ? c.deck[cellOfNode(node)] : c.floor[cellOfNode(node)]);

/** whether a walker on a surface of a cell may go to a neighbour cell: free there on a surface within a step, and a diagonal does not cut the corner of a taken cell */
function neighbour(c: Cells, n: number, surface: number, m: number): number | null {
  const s = surfaceFrom(c, m, surface);
  if (s === null) return null;
  const di = (m % c.w) - (n % c.w);
  const dj = Math.floor(m / c.w) - Math.floor(n / c.w);
  if (di !== 0 && dj !== 0) {
    const beside = [n + di, n + dj * c.w];
    if (beside.some((b) => surfaceFrom(c, b, surface) === null)) return null;
  }
  return s;
}

/** the nodes reached from a place by steps to the eight neighbours; empty when the place itself is not free. with `most`, the search ends as soon as more than that many are found (the question "is this a pocket" needs no more) */
export function reach(c: Cells, from: Stand, most = Infinity): Set<number> {
  const seen = new Set<number>();
  const n0 = cellOf(c, from.x, from.z);
  if (n0 < 0) return seen;
  const s0 = surfaceFrom(c, n0, from.floor);
  if (s0 === null) return seen;
  const first = nodeOf(c, n0, s0);
  seen.add(first);
  const stack = [first];
  while (stack.length > 0 && seen.size <= most) {
    const node = stack.pop() as number;
    const n = cellOfNode(node);
    const s = surfaceOfNode(c, node);
    const i = n % c.w;
    const j = (n - i) / c.w;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const a = i + di;
        const b = j + dj;
        if ((di === 0 && dj === 0) || a < 0 || b < 0 || a >= c.w || b >= c.h) continue;
        const m = b * c.w + a;
        const t = neighbour(c, n, s, m);
        if (t === null) continue;
        const next = nodeOf(c, m, t);
        if (!seen.has(next)) {
          seen.add(next);
          stack.push(next);
        }
      }
    }
  }
  return seen;
}

/**
 * the nodes `reach` finds, in the very order it finds them, as a list: for a question that only walks the found nodes over (the world's places where one comes in). a set of a few hundred
 * thousand numbers took the start of the walk some 20 ms each time; a mark for each node and a list of numbers take a few
 */
export function reachList(c: Cells, from: Stand): Int32Array {
  return drain(reachSteps(c, from));
}

/** `reachList` in pieces (kit/reach.ts, `Steps`): a stop after each `REACH_SLICE` nodes looked round */
export function* reachSteps(c: Cells, from: Stand): Steps<Int32Array> {
  const n0 = cellOf(c, from.x, from.z);
  const s0 = n0 < 0 ? null : surfaceFrom(c, n0, from.floor);
  if (s0 === null) return new Int32Array(0);
  const seen = new Uint8Array(c.w * c.h * 2);
  const order = new Int32Array(c.w * c.h * 2);
  let found = 0;
  const first = nodeOf(c, n0, s0);
  seen[first] = 1;
  order[found++] = first;
  const stack = [first];
  let looked = 0;
  while (stack.length > 0) {
    if (++looked >= REACH_SLICE) {
      looked = 0;
      yield;
    }
    const node = stack.pop() as number;
    const n = cellOfNode(node);
    const s = surfaceOfNode(c, node);
    const i = n % c.w;
    const j = (n - i) / c.w;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const a = i + di;
        const b = j + dj;
        if ((di === 0 && dj === 0) || a < 0 || b < 0 || a >= c.w || b >= c.h) continue;
        const m = b * c.w + a;
        const t = neighbour(c, n, s, m);
        if (t === null) continue;
        const next = nodeOf(c, m, t);
        if (seen[next] === 0) {
          seen[next] = 1;
          order[found++] = next;
          stack.push(next);
        }
      }
    }
  }
  return order.subarray(0, found);
}

/** whether a point (with the height of what is there) can be touched from a reached node: some node within `within` of it, on a surface within `high` of its height */
export function touchedFrom(c: Cells, seen: ReadonlySet<number>, at: readonly [number, number, number], within: number, high = TOUCH_HIGH): boolean {
  const n0 = cellOf(c, at[0], at[2]);
  const i0 = n0 < 0 ? Math.floor((at[0] - c.x0) / CELL) : n0 % c.w;
  const j0 = n0 < 0 ? Math.floor((at[2] - c.z0) / CELL) : Math.floor(n0 / c.w);
  const span = Math.ceil(within / CELL);
  for (let a = i0 - span; a <= i0 + span; a++) {
    for (let b = j0 - span; b <= j0 + span; b++) {
      if (a < 0 || b < 0 || a >= c.w || b >= c.h) continue;
      const m = b * c.w + a;
      if (Math.hypot(centreX(c, m) - at[0], centreZ(c, m) - at[2]) > within) continue;
      if ([m * 2, m * 2 + 1].some((node) => seen.has(node) && Math.abs(surfaceOfNode(c, node) - at[1]) <= high)) return true;
    }
  }
  return false;
}

/**
 * the way a walker goes from a place to another over the grid, as the middles of the cells it passes (the fewest steps to the eight neighbours, by the same rule `reach` and the walker use), or null when
 * there is none. the end is the cell of `to`, on the surface nearest to its height. `avoid` names ground the way keeps off (the doorways of the doors that are not the goal: a child goes through a door by walking into it). for the bot of the browser, which cannot see the grid, and for the tests that ask whether a way exists
 */
export function routeOver(c: Cells, from: Stand, to: Stand, avoid: (x: number, z: number) => boolean = () => false): Stand[] | null {
  const n0 = cellOf(c, from.x, from.z);
  const n1 = cellOf(c, to.x, to.z);
  if (n0 < 0 || n1 < 0) return null;
  const s0 = surfaceFrom(c, n0, from.floor);
  if (s0 === null) return null;
  const first = nodeOf(c, n0, s0);
  const parent = new Map<number, number>([[first, -1]]);
  const queue = [first];
  let goal = -1;
  for (let head = 0; head < queue.length && goal < 0; head++) {
    const node = queue[head];
    const n = cellOfNode(node);
    const s = surfaceOfNode(c, node);
    if (n === n1 && Math.abs(s - to.floor) <= STEP_MOST + NEAR_ENOUGH) {
      goal = node;
      break;
    }
    const i = n % c.w;
    const j = (n - i) / c.w;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        const a = i + di;
        const b = j + dj;
        if ((di === 0 && dj === 0) || a < 0 || b < 0 || a >= c.w || b >= c.h) continue;
        const m = b * c.w + a;
        const t = neighbour(c, n, s, m);
        if (t === null || (m !== n1 && avoid(centreX(c, m), centreZ(c, m)))) continue;
        const next = nodeOf(c, m, t);
        if (parent.has(next)) continue;
        parent.set(next, node);
        queue.push(next);
      }
    }
  }
  if (goal < 0) return null;
  const out: Stand[] = [];
  for (let node = goal; node >= 0; node = parent.get(node) as number) out.push({ x: centreX(c, cellOfNode(node)), z: centreZ(c, cellOfNode(node)), floor: surfaceOfNode(c, node) });
  return out.reverse();
}

/** the free nodes that are not reached and are more than `most` together (by the four neighbours, on one surface): the pockets a move that clears a place could put one in */
export function pocketsOf(c: Cells, seen: ReadonlySet<number>, most = POCKET_MOST): number {
  const left = new Set<number>();
  for (let n = 0; n < c.taken.length; n++) {
    if (c.taken[n] === 0 && !seen.has(n * 2)) left.add(n * 2);
    if (c.deck[n] > 0 && c.deckTaken[n] === 0 && !seen.has(n * 2 + 1)) left.add(n * 2 + 1);
  }
  let big = 0;
  while (left.size > 0) {
    const first = left.values().next().value as number;
    left.delete(first);
    const stack = [first];
    let size = 0;
    while (stack.length > 0) {
      const node = stack.pop() as number;
      size++;
      const n = cellOfNode(node);
      const i = n % c.w;
      const level = node % 2;
      const around = [i > 0 ? n - 1 : -1, i < c.w - 1 ? n + 1 : -1, n - c.w, n + c.w];
      for (const m of around) if (m >= 0 && m < c.taken.length && left.delete(m * 2 + level)) stack.push(m * 2 + level);
    }
    if (size > most) big++;
  }
  return big;
}

/** whether a walker may stand at a point on a surface at that height (the cell is free there) */
export function canStand(c: Cells, x: number, z: number, floor: number): boolean {
  const n = cellOf(c, x, z);
  return n >= 0 && surfaceFrom(c, n, floor) !== null;
}

/**
 * one short step of a walker to a point: it goes when the cell of the point is the cell it is in, or a neighbour that is free on a surface within a step (a diagonal does not cut a
 * corner). it never goes to a taken cell or off the grid, so it cannot be put in a wall or let fall from an edge. the stand is changed in place; the answer is whether it went.
 */
export function stepTo(c: Cells, at: Stand, x: number, z: number): boolean {
  const here = cellOf(c, at.x, at.z);
  const there = cellOf(c, x, z);
  if (there < 0) return false;
  if (there === here) {
    at.x = x;
    at.z = z;
    return true;
  }
  const s = here < 0 ? surfaceFrom(c, there, at.floor) : neighbour(c, here, at.floor, there);
  if (s === null) return false;
  at.x = x;
  at.z = z;
  at.floor = s;
  return true;
}

/**
 * a move of (dx, dz): cut in steps of no more than half a cell, so no wall is jumped; each step is tried whole, then along x, then along z, so a walker that goes against a wall slides
 * along it. the answer is how far it went (blocks).
 */
export function slide(c: Cells, at: Stand, dx: number, dz: number): number {
  const length = Math.hypot(dx, dz);
  if (length === 0) return 0;
  const parts = Math.ceil(length / STEP_MOST_LENGTH);
  const ax = dx / parts;
  const az = dz / parts;
  let gone = 0;
  for (let k = 0; k < parts; k++) {
    const x0 = at.x;
    const z0 = at.z;
    // whole; then along each axis the move has a real part of (a wall met at an angle is slid along); then round a corner met head on; then along what little is left of an axis
    const alongX = Math.abs(ax) > Math.abs(az) * SLIDE_LEAST;
    const alongZ = Math.abs(az) > Math.abs(ax) * SLIDE_LEAST;
    const went =
      stepTo(c, at, x0 + ax, z0 + az) ||
      alongWall(c, at, ax, az) ||
      (alongX && stepTo(c, at, x0 + ax, z0)) ||
      (alongZ && stepTo(c, at, x0, z0 + az)) ||
      (!alongX && ax !== 0 && stepTo(c, at, x0 + ax, z0)) ||
      (!alongZ && az !== 0 && stepTo(c, at, x0, z0 + az));
    if (!went) continue;
    gone += Math.hypot(at.x - x0, at.z - z0);
  }
  return gone;
}

/** how many cells round the walker are asked for what stops it, and the least share of a step that is still a slide along it (less is a walk straight into it: the walker stands) */
const WALL_SPAN = 4;
const WALL_LEAST = 0.15;
/** how many steps of the grid ahead the way along a wall is looked for, and how much along the wall a cell must lie to be gone to (the cosine of the angle) */
const WALL_STEPS = 3;
const WALL_ALONG = 0.3;

/**
 * a walker stopped by a wall that runs along neither axis (the wall of a round room, the edge of a round floor, a thing set at an angle: in the grid they are stairs of cells) slides along
 * it: the way into the wall is taken from the cells round the walker that it cannot go to, and the step is the part of the move that lies across that way. the two tries along the axes
 * stop in every notch of such a stair when the move leans against it. the class this closes: sliding along what stops the walker at any angle. the answer is whether it moved
 */
function alongWall(c: Cells, at: Stand, ax: number, az: number): boolean {
  const here = cellOf(c, at.x, at.z);
  if (here < 0) return false;
  const i = here % c.w;
  const j = (here - i) / c.w;
  let nx = 0;
  let nz = 0;
  for (let di = -WALL_SPAN; di <= WALL_SPAN; di++) {
    for (let dj = -WALL_SPAN; dj <= WALL_SPAN; dj++) {
      if (di === 0 && dj === 0) continue;
      const a = i + di;
      const b = j + dj;
      const open = a >= 0 && b >= 0 && a < c.w && b < c.h && surfaceFrom(c, b * c.w + a, at.floor) !== null;
      if (open) continue;
      // a cell that stops it pulls the way into the wall toward itself, the nearer the more
      const far = di * di + dj * dj;
      nx += di / far;
      nz += dj / far;
    }
  }
  const n = Math.hypot(nx, nz);
  const length = Math.hypot(ax, az);
  if (n === 0 || length === 0) return false;
  const tx = -nz / n;
  const tz = nx / n;
  const along = ax * tx + az * tz;
  if (Math.abs(along) < length * WALL_LEAST) return false;
  // along a wall that is straight the step is the part of the move that lies along it, and no slower
  if (stepTo(c, at, at.x + tx * along, at.z + tz * along)) return true;
  // the way along the wall, to the side the move leans to
  const sx = tx * Math.sign(along);
  const sz = tz * Math.sign(along);
  // the cells it can come to in a few steps of the grid: the one that lies most along the wall from where it stands is where it goes, by the first cell of the way there. so it goes
  // round the riser of a stair of cells, and round the corner of a thing, by the cells that are free
  const first = new Map<number, number>([[here, -1]]);
  let ring: { n: number; s: number }[] = [{ n: here, s: at.floor }];
  let best = -1;
  let bestScore = WALL_ALONG;
  for (let depth = 0; depth < WALL_STEPS; depth++) {
    const next: { n: number; s: number }[] = [];
    for (const from of ring) {
      const fi = from.n % c.w;
      const fj = (from.n - fi) / c.w;
      for (let di = -1; di <= 1; di++) {
        for (let dj = -1; dj <= 1; dj++) {
          const a = fi + di;
          const b = fj + dj;
          if ((di === 0 && dj === 0) || a < 0 || b < 0 || a >= c.w || b >= c.h) continue;
          const m = b * c.w + a;
          if (first.has(m)) continue;
          const s = neighbour(c, from.n, from.s, m);
          if (s === null) continue;
          first.set(m, from.n === here ? m : (first.get(from.n) as number));
          next.push({ n: m, s });
          const vx = centreX(c, m) - at.x;
          const vz = centreZ(c, m) - at.z;
          const score = (vx * sx + vz * sz) / Math.hypot(vx, vz);
          if (score > bestScore) {
            bestScore = score;
            best = m;
          }
        }
      }
    }
    ring = next;
  }
  if (best < 0) return false;
  const hop = first.get(best) as number;
  const hx = centreX(c, hop) - at.x;
  const hz = centreZ(c, hop) - at.z;
  const far = Math.hypot(hx, hz);
  const step = Math.min(far, Math.abs(along));
  return far > 0 && stepTo(c, at, at.x + (hx / far) * step, at.z + (hz / far) * step);
}


/** the nearest free place for a walker that stands in a taken cell: the middle of the nearest free cell within `reach`, or null when there is none that near */
export function nearestFree(c: Cells, at: Stand, reach: number = EJECT_REACH): Stand | null {
  const n0 = cellOf(c, at.x, at.z);
  let best: Stand | null = null;
  let bestGap = Infinity;
  const span = Math.ceil(reach / CELL);
  const i0 = Math.floor((at.x - c.x0) / CELL);
  const j0 = Math.floor((at.z - c.z0) / CELL);
  for (let a = i0 - span; a <= i0 + span; a++) {
    for (let b = j0 - span; b <= j0 + span; b++) {
      if (a < 0 || b < 0 || a >= c.w || b >= c.h) continue;
      const m = b * c.w + a;
      const x = centreX(c, m);
      const z = centreZ(c, m);
      const gap = Math.hypot(x - at.x, z - at.z);
      if (gap > reach || gap >= bestGap) continue;
      // the surface it goes to is the one nearest to the one it stood on
      const list = surfaces(c, m);
      if (list.length === 0) continue;
      const s = list.reduce((p, q) => (Math.abs(q - at.floor) < Math.abs(p - at.floor) ? q : p));
      best = { x, z, floor: s };
      bestGap = gap;
    }
  }
  return n0 >= 0 && surfaceFrom(c, n0, at.floor) !== null ? { ...at } : best;
}

/** the free place nearest to a point, on the surface nearest to a height, searched ring by ring up to `reach`; for putting a thing on the grid where one comes in */
export function settle(c: Cells, x: number, z: number, floor: number, reach: number): Stand | null {
  return nearestFree(c, { x, z, floor }, reach);
}

/** the height of the surface a walker stands on at a point, for the eye (the same as `at.floor` when the cell is free) */
export function floorAtPoint(c: Cells, x: number, z: number, near: number): number {
  const n = cellOf(c, x, z);
  if (n < 0) return near;
  const list = surfaces(c, n);
  return list.length === 0 ? c.floor[n] : list.reduce((p, q) => (Math.abs(q - near) < Math.abs(p - near) ? q : p));
}
