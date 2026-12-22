import { GROUND_TOP } from "@/world/vocabulary";
import { CELL, HIGH, LOW, type Cells } from "../kit/reach";

/**
 * the doors of the houses of the village (the owner's word of 22.12.2026: "one press of F opens the door, another closes it, like in Minecraft"). a door is a leaf on a hinge in the doorway of
 * a house: shut, it stands across the doorway and the walker does not pass; open, it lies along the wall inside and the doorway is free. the village says where each door is (src/lib, through
 * the page), the walk patches the cells of its grid under the leaf when the door is opened or shut, and the leaves are drawn as a guest of the world (gateLeaves.ts).
 */

/** a door of a house: the hinge on the ground (blocks of the world), the way the house looks out (0 toward +z, a quarter turn toward +x), the leaf (width along the wall, height, thickness), and the height of its foot in the picture */
export type Gate = {
  readonly id: string;
  readonly hinge: readonly [number, number];
  readonly yaw: number;
  readonly size: readonly [number, number, number];
  readonly foot: number;
};

/** a door as the walk holds it: the door, the middle of its leaf when shut (walk heights), the cells the shut leaf takes that are free without it, and whether it is open */
export type PlaceGate = { gate: Gate; at: readonly [number, number, number]; cells: readonly number[]; open: boolean };

/** the leaf turns a quarter turn inward to open */
export const GATE_OPEN = Math.PI / 2;
/** how far from the middle of a shut leaf the key of action reaches it, in blocks: from the porch in front of the door, and not as far as the board inside a house of a training (src/lib/villageHouse.ts) */
export const GATE_REACH = 2;

/** a point of the leaf, from its hinge in its own frame, turned by the house and the opening and put at the hinge (three's turn about the vertical) */
function leafPoint(g: Gate, angle: number, x: number, z: number): [number, number] {
  const a = g.yaw + angle;
  return [g.hinge[0] + x * Math.cos(a) + z * Math.sin(a), g.hinge[1] - x * Math.sin(a) + z * Math.cos(a)];
}

/** the box the leaf takes at an opening, in walk heights (the ground at 0): the leaf runs from the hinge along its width and lies its thickness inward */
export function leafBox(g: Gate, angle: number): { min: [number, number, number]; max: [number, number, number] } {
  const [w, h, t] = g.size;
  const corners = [leafPoint(g, angle, 0, 0), leafPoint(g, angle, w, 0), leafPoint(g, angle, 0, -t), leafPoint(g, angle, w, -t)];
  const xs = corners.map((c) => c[0]);
  const zs = corners.map((c) => c[1]);
  const foot = g.foot - GROUND_TOP;
  return { min: [Math.min(...xs), foot, Math.min(...zs)], max: [Math.max(...xs), foot + h, Math.max(...zs)] };
}

/** the middle of the shut leaf, in walk heights */
export function leafMiddle(g: Gate): [number, number, number] {
  const b = leafBox(g, 0);
  return [(b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2];
}

/** the cells of a grid the shut leaf takes (by the grid's own rule: within the walker's radius, in the band of its body) that are free without it */
export function gateCells(cells: Cells, g: Gate, radius: number): number[] {
  const b = leafBox(g, 0);
  const out: number[] = [];
  const i0 = Math.max(0, Math.floor((b.min[0] - radius - cells.x0) / CELL));
  const i1 = Math.min(cells.w - 1, Math.ceil((b.max[0] + radius - cells.x0) / CELL));
  const j0 = Math.max(0, Math.floor((b.min[2] - radius - cells.z0) / CELL));
  const j1 = Math.min(cells.h - 1, Math.ceil((b.max[2] + radius - cells.z0) / CELL));
  for (let i = i0; i <= i1; i++) {
    for (let j = j0; j <= j1; j++) {
      const x = cells.x0 + (i + 1 / 2) * CELL;
      const z = cells.z0 + (j + 1 / 2) * CELL;
      const d = Math.hypot(Math.max(b.min[0] - x, 0, x - b.max[0]), Math.max(b.min[2] - z, 0, z - b.max[2]));
      const n = j * cells.w + i;
      const ground = cells.floor[n];
      if (d < radius && b.max[1] > ground + LOW && b.min[1] < ground + HIGH && cells.taken[n] === 0) out.push(n);
    }
  }
  return out;
}

/** the doors of a place on its grid, all shut but those named open: the cells of each shut leaf are taken */
export function placeGates(cells: Cells, gates: readonly Gate[], radius: number, open: ReadonlySet<string>): PlaceGate[] {
  const list = gates.map((gate): PlaceGate => ({ gate, at: leafMiddle(gate), cells: gateCells(cells, gate, radius), open: open.has(gate.id) }));
  for (const g of list) if (!g.open) for (const n of g.cells) cells.taken[n] = 1;
  return list;
}

/** a door is opened or shut: the cells of its leaf are freed or taken. a door is not shut on a walker that stands in its doorway; the answer is whether the door changed */
export function setGate(cells: Cells, g: PlaceGate, open: boolean, walker?: { x: number; z: number }): boolean {
  if (g.open === open) return false;
  if (!open && walker) {
    const i = Math.floor((walker.x - cells.x0) / CELL);
    const j = Math.floor((walker.z - cells.z0) / CELL);
    if (g.cells.includes(j * cells.w + i)) return false;
  }
  g.open = open;
  for (const n of g.cells) cells.taken[n] = open ? 0 : 1;
  return true;
}

/** the door the hero is at: the nearest whose shut leaf is within reach of it, on its floor */
export function gateNear(gates: readonly PlaceGate[] | undefined, x: number, z: number, floor: number, reach: number = GATE_REACH): PlaceGate | null {
  let best: PlaceGate | null = null;
  let least = reach;
  for (const g of gates ?? []) {
    const far = Math.hypot(g.at[0] - x, g.at[2] - z);
    if (far <= least && Math.abs(g.at[1] - floor) <= 1) {
      best = g;
      least = far;
    }
  }
  return best;
}
