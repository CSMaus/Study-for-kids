import type { Layer, RoomData, RoomModule, Solid } from "../types";
import { recordRoom, solidsShown } from "./builder";
import { facesOf, flickering, entering, type Entering, type Flicker } from "./faces";
import { CELL, WALKER, WIDE_WAY, cellsOf, pockets, reached, takenNear, touchable } from "./reach";

/**
 * the checks every room is held to without a browser, written once and run for every room of the registry in every state of its layers (the three
 * states of 20-ROOMS.md, section 6): the walls and the furniture a walker meets, the place where one comes in, the way to every seat, chest, find and door,
 * the faces that shimmer and the solids that enter one another. a room's own test names the pairs that are meant to touch.
 */

/** the three states of a room's layers: only what is there at once, with the set, with the set and the finds */
export const STATES: readonly { name: string; layers: readonly Layer[] }[] = [
  { name: "at once", layers: ["always"] },
  { name: "with the set", layers: ["always", "set"] },
  { name: "with the set and the finds", layers: ["always", "set", "finds"] },
];

/** how near to the place where one comes in nothing may be (beyond the walker's own radius), in blocks */
export const SPAWN_CLEAR = 0.6;

/** a point is on the floor when its cell has floor: the middle of the room is the middle of the grid */
export function onFloorOf(data: RoomData): (x: number, z: number) => boolean {
  const { w, h } = data.grid;
  return (x, z) => data.floor(Math.round(x + (w - 1) / 2), Math.round(z + (h - 1) / 2));
}

export type WalkReport = {
  solids: number;
  /** by door: the cells taken near the place where one comes in, and the cells reached from it */
  spawns: { door: string; taken: number; reached: number }[];
  /** the seats, chests, finds and doors that cannot be touched from the place where one comes in, with the walker of this radius */
  unreachable: string[];
  /** the pockets: free ground that cannot be reached and is more than four cells */
  pockets: number;
};

/** the walk check of a room in a state of its layers, for a walker of the given radius (the walker's own, or the wide one that leaves a way of 0.9) */
export function walkReport(module: RoomModule, layers: readonly Layer[], radius: number = WALKER): WalkReport {
  const data = module.data;
  const solids = solidsShown(recordRoom(module).items, layers);
  const half: readonly [number, number] = [data.grid.w / 2, data.grid.h / 2];
  const cells = cellsOf(half, solids, radius, onFloorOf(data));
  const report: WalkReport = { solids: solids.length, spawns: [], unreachable: [], pockets: 0 };
  let seen = new Set<number>();
  for (const [door, spot] of Object.entries(data.spawn)) {
    const mine = reached(cells, spot.at);
    // the cells reached from the place where one comes in: those of the first door are the ones the rest is measured against
    if (report.spawns.length === 0) seen = mine;
    report.spawns.push({ door, taken: takenNear(cells, spot.at, SPAWN_CLEAR), reached: mine.size });
  }
  const shown = (l: Layer) => layers.includes(l);
  for (const s of data.seats) if (shown(s.layer) && !touchable(cells, seen, s.at)) report.unreachable.push(`seat ${s.id}`);
  for (const c of data.chests) if (!touchable(cells, seen, c.at)) report.unreachable.push(`chest ${c.id}`);
  for (const f of data.finds) if (shown(f.layer) && !touchable(cells, seen, f.at)) report.unreachable.push(`find ${f.id}`);
  for (const d of data.doors) if (!touchable(cells, seen, d.at)) report.unreachable.push(`door ${d.id}`);
  report.pockets = pockets(cells, seen);
  return report;
}

/** the solids that enter one another in a state of the layers, but for the pairs named */
export function enteringIn(module: RoomModule, layers: readonly Layer[], allowed: ReadonlySet<string>): Entering[] {
  return entering(solidsShown(recordRoom(module).items, layers), allowed);
}

/** a finding for each pair of things, with the deepest it goes, so a failure reads in a few lines: "a|b 0.15" */
export function summary(found: readonly Entering[]): string[] {
  const deepest = new Map<string, number>();
  for (const e of found) {
    const key = [e.first, e.second].sort().join("|");
    deepest.set(key, Math.max(deepest.get(key) ?? 0, e.depth));
  }
  return [...deepest].map(([pair, depth]) => `${pair} ${depth.toFixed(2)}`).sort();
}

/** a finding for each pair of faces, by what they are, the plane and the way they look, so a failure reads in a few lines: "bed/box~bed/box x+ at -4.00 0.10" */
export function flickerSummary(found: readonly Flicker[]): string[] {
  const out = new Map<string, number>();
  for (const f of found) {
    const key = `${[f.first, f.second].sort().join("~")} ${f.axis}${f.dir > 0 ? "+" : "-"} at ${f.at.toFixed(2)} (${f.where[0].toFixed(1)}, ${f.where[1].toFixed(1)})`;
    out.set(key, Math.max(out.get(key) ?? 0, f.area));
  }
  return [...out].map(([key, area]) => `${key} ${area.toFixed(2)}`).sort();
}

/** the faces that shimmer in a state of the layers: those of the layers shown, which look one way, lie in one plane and share an area */
export function flickerIn(module: RoomModule, layers: readonly Layer[]): Flicker[] {
  const items = recordRoom(module).items.filter((i) => layers.includes(i.layer));
  return flickering(facesOf(items));
}

/** the solids of a room in a state of its layers, for a test that wants to look at them */
export function solidsIn(module: RoomModule, layers: readonly Layer[]): Solid[] {
  return solidsShown(recordRoom(module).items, layers);
}

export { CELL, WIDE_WAY };
