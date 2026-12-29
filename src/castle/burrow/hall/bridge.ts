import { RIVER_ZONE } from "./data";
import { BOARDS, CELL, POLES, RAMP } from "./things";

/**
 * the riddle of the bridge as numbers (.local/labyrinth/v2/pieces/04-planks.md): the river is seven cells across, and five boards lie on the near bank, 1, 2, 3, 4 and 2 cells long. a
 * board is taken on the shoulder, carried, put down on the ground or laid in the free notches next to the near bank; the bridge is built when its boards are seven cells together, in any
 * order. a board longer than what is left does not lie: it is told how many cells it is over, and stays on the shoulder. the last board laid may be taken off again, till the bridge is
 * built. nothing here draws, walks or keeps time: this is what is where, and what a move makes of it.
 */

/** where a board that is not in the bridge and not on the shoulder lies: its middle on the ground and how it is turned (degrees) */
export type Lying = { x: number; z: number; yaw: number };
/** the riddle at a moment: the board on the shoulder (its place in `BOARDS`) or null, the boards of the bridge from the near bank on, and where each of the others lies */
/** (`rails`: how many pairs of posts of the railing stand on the built bridge, from the near bank on; left out while there are none, so a riddle with no railing is written as it always was) */
/**
 * (`ramp`: the boards laid into the ramp to the ledge of the far bank, from its foot up; left out while there are none. the boards the built bridge left over are 5 cells together,
 * whatever it was built of (the five boards are 12 cells, the river is 7), and the ramp is 5 cells: .local/tasks/hall-chest.md)
 */
export type Bridge = { held: number | null; laid: readonly number[]; lying: Readonly<Record<number, Lying>>; rails?: number; ramp?: readonly number[] };

export const CELLS = POLES.cells;
export const RAMP_CELLS = RAMP.cells;

/* ---------- a span: a row of cells that boards are laid into one after another (the bridge is one, the ramp is another) ---------- */

/** how many cells the boards of a span cover */
const sumOf = (laid: readonly number[]): number => laid.reduce((sum, k) => sum + BOARDS[k].n, 0);
/** a board laid after the boards of a span of so many cells: the boards with it, or how many cells too long it is; null when the span is whole */
function layIn(cells: number, laid: readonly number[], board: number): { laid: number[] } | { over: number } | null {
  const left = cells - sumOf(laid);
  if (left <= 0) return null;
  const n = BOARDS[board].n;
  return n > left ? { over: n - left } : { laid: [...laid, board] };
}
/** the last board of a span taken off: it and the boards left; null when the span is whole (it is pegged) or empty */
function offOf(cells: number, laid: readonly number[]): { board: number; laid: number[] } | null {
  if (laid.length === 0 || sumOf(laid) === cells) return null;
  return { board: laid[laid.length - 1], laid: laid.slice(0, -1) };
}
/** what is burnt of a whole span: the lengths as they were laid and their sum; null before */
const recordOf = (cells: number, laid: readonly number[]): string | null => (sumOf(laid) === cells ? `${laid.map((k) => BOARDS[k].n).join(" + ")} = ${cells}` : null);
/** the railing of the built bridge is a pair of posts at each end of each cell */
export const RAIL_PAIRS = CELLS + 1;
/** how many pairs of posts stand (none till the bridge is built) */
export const railsOf = (s: Bridge): number => (covered(s) === CELLS ? Math.min(RAIL_PAIRS, Math.max(0, Math.floor(s.rails ?? 0))) : 0);
/** the riddle with the next pair of posts set (a rail goes to it from the pair before); null when the bridge is not built or the railing is whole */
export function setRail(s: Bridge): Bridge | null {
  if (covered(s) !== CELLS || railsOf(s) >= RAIL_PAIRS) return null;
  return { ...railed(s), held: s.held, laid: s.laid, lying: s.lying, rails: railsOf(s) + 1 };
}
/** the boards of the ramp, from its foot up (none till the bridge is built: only what the bridge left over goes into it) */
export const rampOf = (s: Bridge): readonly number[] => (covered(s) === CELLS ? (s.ramp ?? []) : []);
export const rampCovered = (s: Bridge): number => sumOf(rampOf(s));
export const rampBuilt = (s: Bridge): boolean => rampCovered(s) === RAMP_CELLS;
/** the railing and the ramp a riddle has, as the part of it that is carried into the next riddle */
const railed = (s: Bridge): { rails?: number; ramp?: readonly number[] } => ({ ...(railsOf(s) > 0 ? { rails: railsOf(s) } : {}), ...(rampOf(s).length > 0 ? { ramp: rampOf(s) } : {}) });
/** what laying the board on the shoulder into the ramp gives, as `lay` does for the bridge; null when there is nothing to lay, the bridge is not built or the ramp is whole */
export function layRamp(s: Bridge): { next: Bridge } | { over: number } | null {
  if (s.held === null || covered(s) !== CELLS) return null;
  const into = layIn(RAMP_CELLS, rampOf(s), s.held);
  if (!into || "over" in into) return into;
  return { next: { ...railed(s), held: null, laid: s.laid, lying: s.lying, ramp: into.laid } };
}
/** the last board of the ramp is taken off onto a free shoulder; null when the ramp is whole (it is pegged), or empty, or the shoulder is not free */
export function takeOffRamp(s: Bridge): Bridge | null {
  const off = s.held === null ? offOf(RAMP_CELLS, rampOf(s)) : null;
  if (!off) return null;
  const rest = unramped({ ...railed(s), held: off.board, laid: s.laid, lying: s.lying });
  return off.laid.length > 0 ? { ...rest, ramp: off.laid } : rest;
}
/** what is burnt when the ramp is whole, as "1 + 2 + 2 = 5"; null before */
export const rampRecord = (s: Bridge): string | null => recordOf(RAMP_CELLS, rampOf(s));
/** the riddle without its ramp, and the boards of its ramp: the two parts it is kept as (state/shape.ts) */
export function unramped(s: Bridge): Bridge {
  const rest = { ...s };
  delete rest.ramp;
  return rest;
}
export const lengthOf = (board: number): number => BOARDS[board].n;

/** the riddle as one finds it: every board where it lies in the beam */
export function fresh(): Bridge {
  return { held: null, laid: [], lying: Object.fromEntries(BOARDS.map((b, k) => [k, { x: b.at[0], z: b.at[2], yaw: b.yaw }])) };
}

/** how many cells of the bridge are covered, and whether it is built */
export const covered = (s: Bridge): number => sumOf(s.laid);
export const built = (s: Bridge): boolean => covered(s) === CELLS;

/** a board is taken from the ground onto a free shoulder; null when it may not be */
export function take(s: Bridge, board: number): Bridge | null {
  if (s.held !== null || !(board in s.lying)) return null;
  return { held: board, laid: s.laid, lying: Object.fromEntries(Object.entries(s.lying).filter(([k]) => Number(k) !== board)), ...railed(s) };
}

/** the board on the shoulder is put down on the ground at a place; null when the shoulder is free */
export function putDown(s: Bridge, at: Lying): Bridge | null {
  if (s.held === null) return null;
  return { held: null, laid: s.laid, lying: { ...s.lying, [s.held]: at }, ...railed(s) };
}

/** what laying the board on the shoulder into the bridge gives: the riddle with it laid, or how many cells too long it is (it stays on the shoulder); null when there is nothing to lay */
export function lay(s: Bridge): { next: Bridge } | { over: number } | null {
  const into = s.held === null ? null : layIn(CELLS, s.laid, s.held);
  if (!into || "over" in into) return into;
  return { next: { held: null, laid: into.laid, lying: s.lying } };
}

/** the last board of the bridge is taken off onto a free shoulder; null when the bridge is built (it is pegged), or empty, or the shoulder is not free */
export function takeOff(s: Bridge): Bridge | null {
  const off = s.held === null ? offOf(CELLS, s.laid) : null;
  return off && { held: off.board, laid: off.laid, lying: s.lying };
}

/** where each board of the bridge lies across the river: from the near bank north, a board after a board. `z1` is its near end, `z0` its far end */
export function spans(s: Bridge): { board: number; z0: number; z1: number }[] {
  let cell = 0;
  return s.laid.map((board) => {
    const z1 = RIVER_ZONE.z1 - cell * CELL;
    cell += lengthOf(board);
    return { board, z0: RIVER_ZONE.z1 - cell * CELL, z1 };
  });
}

/** the notches that are still free (they glow): their numbers from the near bank, 0 the first */
export const freeCells = (s: Bridge): number[] => Array.from({ length: CELLS - covered(s) }, (_, k) => covered(s) + k);

/** what is burnt on the rail when the bridge is built: the lengths as they were laid and their sum, as "3 + 4 = 7"; null before */
export function record(s: Bridge): string | null {
  return recordOf(CELLS, s.laid);
}

/**
 * the riddle as it is kept between visits, and back; a kept thing that is no riddle of these boards gives the fresh one. what is read is written anew from its three parts, so nothing else
 * that the text held is carried, and the same riddle is always the same text
 */
export const keep = (s: Bridge): string => JSON.stringify(s);
/** (`ramp`: the boards of the ramp when they are kept apart from the text, as the state of the castle keeps them; left out, the text's own are read) */
export function kept(text: string | null, ramp?: unknown): Bridge {
  try {
    const raw = JSON.parse(text ?? "") as Bridge;
    const lying = Object.fromEntries(Object.entries(raw.lying).map(([k, l]) => [k, { x: l.x, z: l.z, yaw: l.yaw }]));
    // (a kept riddle with no railing, or with one that is no number, has none: so the riddles kept before there was a railing are read)
    const bare: Bridge = { held: raw.held, laid: [...raw.laid], lying };
    // (and one with no ramp, or with one that is no row of boards, has none: so the riddles kept before there was a ramp are read)
    const up: unknown = ramp === undefined ? raw.ramp : ramp;
    const boards = Array.isArray(up) && up.every((k) => Number.isInteger(k)) ? (up as number[]) : [];
    const s: Bridge = { ...bare, ...railed({ ...bare, ...(typeof raw.rails === "number" && Number.isFinite(raw.rails) ? { rails: raw.rails } : {}), ramp: boards }) };
    const all = [...s.laid, ...boards, ...Object.keys(s.lying).map(Number), ...(s.held === null ? [] : [s.held])].sort((a, b) => a - b);
    const whole = all.length === BOARDS.length && all.every((k, i) => k === i);
    // (every board on the ground lies at a place that is numbers)
    const placed = Object.values(lying).every((l) => Number.isFinite(l.x) && Number.isFinite(l.z) && Number.isFinite(l.yaw));
    // (a board on the shoulder when one left is put back where it lay at first)
    if (!whole || !placed || covered(s) > CELLS || rampOf(s).length !== boards.length || rampCovered(s) > RAMP_CELLS) return fresh();
    return s.held === null ? s : (putDown(s, fresh().lying[s.held]) ?? fresh());
  } catch {
    return fresh();
  }
}
