import { RIVER_ZONE } from "./data";
import { BOARDS, CELL, POLES } from "./things";

/**
 * the riddle of the bridge as numbers (.local/labyrinth/v2/pieces/04-planks.md): the river is seven cells across, and five boards lie on the near bank, 1, 2, 3, 4 and 2 cells long. a
 * board is taken on the shoulder, carried, put down on the ground or laid in the free notches next to the near bank; the bridge is built when its boards are seven cells together, in any
 * order. a board longer than what is left does not lie: it is told how many cells it is over, and stays on the shoulder. the last board laid may be taken off again, till the bridge is
 * built. nothing here draws, walks or keeps time: this is what is where, and what a move makes of it.
 */

/** where a board that is not in the bridge and not on the shoulder lies: its middle on the ground and how it is turned (degrees) */
export type Lying = { x: number; z: number; yaw: number };
/** the riddle at a moment: the board on the shoulder (its place in `BOARDS`) or null, the boards of the bridge from the near bank on, and where each of the others lies */
export type Bridge = { held: number | null; laid: readonly number[]; lying: Readonly<Record<number, Lying>> };

export const CELLS = POLES.cells;
export const lengthOf = (board: number): number => BOARDS[board].n;

/** the riddle as one finds it: every board where it lies in the beam */
export function fresh(): Bridge {
  return { held: null, laid: [], lying: Object.fromEntries(BOARDS.map((b, k) => [k, { x: b.at[0], z: b.at[2], yaw: b.yaw }])) };
}

/** how many cells of the bridge are covered, and whether it is built */
export const covered = (s: Bridge): number => s.laid.reduce((sum, k) => sum + lengthOf(k), 0);
export const built = (s: Bridge): boolean => covered(s) === CELLS;

/** a board is taken from the ground onto a free shoulder; null when it may not be */
export function take(s: Bridge, board: number): Bridge | null {
  if (s.held !== null || !(board in s.lying)) return null;
  return { ...s, held: board, lying: Object.fromEntries(Object.entries(s.lying).filter(([k]) => Number(k) !== board)) };
}

/** the board on the shoulder is put down on the ground at a place; null when the shoulder is free */
export function putDown(s: Bridge, at: Lying): Bridge | null {
  if (s.held === null) return null;
  return { held: null, laid: s.laid, lying: { ...s.lying, [s.held]: at } };
}

/** what laying the board on the shoulder into the bridge gives: the riddle with it laid, or how many cells too long it is (it stays on the shoulder); null when there is nothing to lay */
export function lay(s: Bridge): { next: Bridge } | { over: number } | null {
  if (s.held === null || built(s)) return null;
  const left = CELLS - covered(s);
  const n = lengthOf(s.held);
  if (n > left) return { over: n - left };
  return { next: { held: null, laid: [...s.laid, s.held], lying: s.lying } };
}

/** the last board of the bridge is taken off onto a free shoulder; null when the bridge is built (it is pegged), or empty, or the shoulder is not free */
export function takeOff(s: Bridge): Bridge | null {
  if (s.held !== null || s.laid.length === 0 || built(s)) return null;
  return { held: s.laid[s.laid.length - 1], laid: s.laid.slice(0, -1), lying: s.lying };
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
  return built(s) ? `${s.laid.map(lengthOf).join(" + ")} = ${CELLS}` : null;
}

/**
 * the riddle as it is kept between visits, and back; a kept thing that is no riddle of these boards gives the fresh one. what is read is written anew from its three parts, so nothing else
 * that the text held is carried, and the same riddle is always the same text
 */
export const keep = (s: Bridge): string => JSON.stringify(s);
export function kept(text: string | null): Bridge {
  try {
    const raw = JSON.parse(text ?? "") as Bridge;
    const lying = Object.fromEntries(Object.entries(raw.lying).map(([k, l]) => [k, { x: l.x, z: l.z, yaw: l.yaw }]));
    const s: Bridge = { held: raw.held, laid: [...raw.laid], lying };
    const all = [...s.laid, ...Object.keys(s.lying).map(Number), ...(s.held === null ? [] : [s.held])].sort((a, b) => a - b);
    const whole = all.length === BOARDS.length && all.every((k, i) => k === i);
    // (every board on the ground lies at a place that is numbers)
    const placed = Object.values(lying).every((l) => Number.isFinite(l.x) && Number.isFinite(l.z) && Number.isFinite(l.yaw));
    // (a board on the shoulder when one left is put back where it lay at first)
    if (!whole || !placed || covered(s) > CELLS) return fresh();
    return s.held === null ? s : (putDown(s, fresh().lying[s.held]) ?? fresh());
  } catch {
    return fresh();
  }
}
