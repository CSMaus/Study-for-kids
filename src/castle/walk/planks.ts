import { built, covered, lay, lengthOf, putDown, take, takeOff, type Bridge, type Lying } from "../burrow/hall/bridge";
import { DECK, headOf, isFree, lyingBodies, type StageEvent } from "../burrow/hall/bridgeStage";
import { BANK, CUSHION, RIVER_ZONE, groundAt } from "../burrow/hall/data";
import { BOARD, CELL, POLES } from "../burrow/hall/things";
import { ROOT_FEET } from "../burrow/hall/tubes";
import { cellOf } from "./grid";
import type { Place } from "./place";
import type { Walker } from "./walker";

/**
 * what the key of action does with the boards of the hall's bridge (.local/tasks/hall-truth.md, step 5): a board is taken from the ground onto the shoulder, carried, put down on the
 * ground before the hero or laid into the bridge from where its boards end, and the last board of the bridge is taken off again. this finds what the key would do where the hero stands,
 * and does it to the riddle (hall/bridge.ts); it draws nothing and makes no place: the page makes the place again after a move (WalkView.tsx).
 */

export type PlankAct = { kind: "take"; board: number } | { kind: "put"; at: Lying } | { kind: "lay" } | { kind: "takeoff" };

/** a board on the ground is taken from this near */
const REACH = 2;
/** a board is put down with its near end this far before the hero */
const AHEAD = 0.7;
/** the hero lays a board, or takes the last one off, standing this far back from where the boards end, and this far to each side of the poles */
const HEAD = { back: 1.5, on: 0.2, side: 0.5 } as const;
/** two heights are one within this much */
const NEAR = 0.1;
/** the grid of the walk: a cell, half of one, how many cells to a block; and a floor is level within `level` */
const GRID = { cell: 0.25, half: 0.125, toBlock: 4, level: 1e-3 } as const;
/** how far aside of the way before the hero a board may be put down, tried in this order */
const ASIDE: readonly number[] = [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1, -1];
/** degrees: a quarter of a turn, a whole turn */
const DEGREES = { quarter: 90, turn: 360 } as const;

type Hero = Pick<Walker, "x" | "z" | "floor" | "lift" | "facing">;

/** the hero stands where the bridge of so many cells ends: on the near bank by the poles when it has none, else on the end of its last board */
function atHead(w: Hero, cells: number): boolean {
  const z = headOf(cells);
  if (w.x < POLES.west - HEAD.side || w.x > POLES.east + HEAD.side || w.z > z + HEAD.back) return false;
  return cells === 0 ? w.z >= z && w.floor >= BANK.top - NEAR && w.floor <= BANK.top + BOARD.thick + NEAR : w.z >= z - HEAD.on && Math.abs(w.floor - DECK) < NEAR;
}

/** every cell of a piece of a bank is its bare dry floor: no thing stands on it, no board lies on it, and it is not the moss under the stair */
function bare(place: Place, x0: number, x1: number, z0: number, z1: number, floor: number): boolean {
  const c = place.cells;
  if (x0 < CUSHION.x1 && x1 > CUSHION.x0 && z0 < CUSHION.z1 && z1 > CUSHION.z0) return false;
  // (nor is it the toes of a root: they lie on the floor and have no body)
  if (ROOT_FEET.some((f) => x0 < f.x1 && x1 > f.x0 && z0 < f.z1 && z1 > f.z0)) return false;
  for (let x = x0 + GRID.half; x < x1; x += GRID.cell) {
    for (let z = z0 + GRID.half; z < z1; z += GRID.cell) {
      const n = cellOf(c, x, z);
      if (n < 0 || c.taken[n] !== 0 || c.deck[n] > 0 || Math.abs(c.floor[n] - floor) > GRID.level || groundAt(x, z) !== floor) return false;
    }
  }
  return true;
}

/**
 * where the board on the shoulder would lie if it were put down: before the hero, along the way its body faces (to the nearest of the four straight ways, so it lies straight and its
 * body is itself), a little to one side when that is what makes room; only on the bare dry floor of the near bank or of the far one. null when there is no room
 */
function putSpot(place: Place, s: Bridge, w: Hero): Lying | null {
  if (s.held === null) return null;
  const bank = w.z >= RIVER_ZONE.z1 ? BANK.top : w.z <= RIVER_ZONE.z0 ? 0 : null;
  if (bank === null || groundAt(w.x, w.z) !== bank || w.floor > bank + BOARD.thick * 2 + NEAR) return null;
  const q = Math.round(w.facing / (Math.PI / 2));
  const [dx, dz] = [Math.round(Math.sin((q * Math.PI) / 2)), Math.round(Math.cos((q * Math.PI) / 2))];
  const long = lengthOf(s.held) * CELL;
  const [hx, hz] = dx !== 0 ? [long / 2, BOARD.wide / 2] : [BOARD.wide / 2, long / 2];
  const snap = (v: number): number => Math.round(v * GRID.toBlock) / GRID.toBlock;
  for (const side of ASIDE) {
    const [x, z] = [snap(w.x + dx * (long / 2 + AHEAD) + dz * side), snap(w.z + dz * (long / 2 + AHEAD) - dx * side)];
    // (its number is at the end nearest the hero)
    if (bare(place, x - hx, x + hx, z - hz, z + hz, bank)) return { x, z, yaw: (((q - 1) * DEGREES.quarter) % DEGREES.turn + DEGREES.turn) % DEGREES.turn };
  }
  return null;
}

/** what the key of action would do with the boards where the hero stands; null when nothing */
export function plankAct(place: Place, s: Bridge, w: Hero): PlankAct | null {
  if (w.lift !== 0) return null;
  if (s.held !== null) {
    if (!built(s) && atHead(w, covered(s))) return { kind: "lay" };
    const at = putSpot(place, s, w);
    return at ? { kind: "put", at } : null;
  }
  // the nearest board on the ground that nothing lies on and the hero does not stand on
  let best: number | null = null;
  let least = REACH;
  for (const [k, l] of Object.entries(s.lying)) {
    const board = Number(k);
    if (!isFree(s, board)) continue;
    let far = Infinity;
    for (const b of lyingBodies(board, l)) {
      if (b.shape === "box" && Math.abs(b.max[1] - w.floor) <= 1) far = Math.min(far, Math.hypot(Math.max(b.min[0] - w.x, 0, w.x - b.max[0]), Math.max(b.min[2] - w.z, 0, w.z - b.max[2])));
    }
    if (far > 0 && far < least) [least, best] = [far, board];
  }
  if (best !== null) return { kind: "take", board: best };
  if (s.laid.length > 0 && !built(s) && atHead(w, covered(s) - lengthOf(s.laid[s.laid.length - 1]))) return { kind: "takeoff" };
  return null;
}

/** the riddle after the act, and what is told of it; a board too long for what is left stays on the shoulder (`over`); null when the act cannot be done */
export function doPlank(s: Bridge, act: PlankAct): { next: Bridge; event: StageEvent } | null {
  if (act.kind === "take") {
    const next = take(s, act.board);
    return next && { next, event: "taken" };
  }
  if (act.kind === "put") {
    const next = putDown(s, act.at);
    return next && { next, event: "put" };
  }
  if (act.kind === "takeoff") {
    const next = takeOff(s);
    return next && { next, event: "off" };
  }
  const laid = lay(s);
  if (!laid) return null;
  return "next" in laid ? { next: laid.next, event: built(laid.next) ? "built" : "laid" } : { next: s, event: "over" };
}

/** the line of the key of action for an act with the boards */
export const plankLine = (act: PlankAct): string => (act.kind === "take" ? `walk.burrow.take${lengthOf(act.board)}` : `walk.burrow.${act.kind}`);
export const PLANK_LINES = ["walk.burrow.take1", "walk.burrow.take2", "walk.burrow.take3", "walk.burrow.take4", "walk.burrow.put", "walk.burrow.lay", "walk.burrow.takeoff"] as const;
