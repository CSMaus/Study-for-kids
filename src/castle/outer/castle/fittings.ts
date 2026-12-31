import { archPts } from "../../kit/window";
import type { Vec3 } from "./data";
import type { Plan, Put } from "./plan";

/**
 * what the castle gets seen from near (11-EXTERIOR.md, section 5): a pointed frame with a lattice round a window, a leaf of carved panels and a gold handle in a doorway, and a lantern
 * on a wall by an entrance. they are placed by the castle's builders over the blocks of the prototype and change none of them; none is a solid, and none stands in the prototype.
 */

const FRAME_DEEP = 0.12;
const FRAME_OFF = 0.07;
const JAMB = 0.14;
const STEP = 0.16;
const BEAD = 0.18;

export type WindowAt = {
  /** the axis the wall runs along: "z" for a wall that lies across z (its face looks along z), "x" for a wall that lies across x */
  axis: "x" | "z";
  /** where the face of the wall is on its axis, and which way the face looks (+1 or -1) */
  face: number;
  dir: 1 | -1;
  /** the middle of the window along the wall, the height of its sill, its width and its height */
  centre: number;
  sill: number;
  w: number;
  h: number;
};

/** the frame and the lattice of a window: two jambs, the pointed arch in beads, a mullion and two bars, and a gold sill (the kit's archWindow, laid on the face of the wall) */
export function windowFrame(plan: Plan, put: Put, o: WindowAt, place: Placed = same): void {
  const front = place(o.axis === "z" ? 0 : o.dir, 0, o.axis === "z" ? o.dir : 0);
  const zero = place(0, 0, 0);
  plan.trim({ kind: "window", at: place(o.axis === "z" ? o.centre : o.face, o.sill, o.axis === "z" ? o.face : o.centre), high: o.h, wide: o.w, mat: "trim", way: [front[0] - zero[0], front[2] - zero[2]] }, () => blockFrame(put, o));
}

/** where a point of an annex whose numbers are written for the other side stands in the castle */
export type Placed = (x: number, y: number, z: number) => Vec3;
const same: Placed = (x, y, z) => [x, y, z];

function blockFrame(put: Put, o: WindowAt): void {
  const { axis, face, dir, centre, sill, w, h } = o;
  const ys = h - w * 0.8;
  const piece = (u: number, v: number, su: number, sv: number, mat: "trim" | "gold", off = FRAME_OFF) => {
    if (axis === "z") put(mat, centre + u, sill + v, face + dir * off, su, sv, FRAME_DEEP, false);
    else put(mat, face + dir * off, sill + v, centre + u, FRAME_DEEP, sv, su, false);
  };
  for (const s of [-1, 1]) piece((s * w) / 2, 0, JAMB, ys, "trim");
  const pts = archPts(w, h);
  for (let k = 1; k < pts.length - 2; k++) {
    const a = pts[k];
    const c = pts[k + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / STEP));
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      piece(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - BEAD / 2, BEAD, BEAD, "trim");
    }
  }
  piece(0, 0, 0.1, h - 0.2, "trim");
  piece(0, ys, w, 0.1, "trim");
  piece(0, ys * 0.5, w, 0.08, "trim");
  piece(0, -0.2, w + 0.5, 0.2, "gold", FRAME_OFF + 0.03);
  windowGlints(put, o);
}

/** the glints of the glass: a window smaller than this has none (a slit of a tower, the kitchen's little windows) */
const GLINT_WINDOW = 2;
const GLINT_BIGGEST = 0.8;
const GLINT_LEAST = 0.2;
const GLINT_OFF = 0.04;
const GLINT_THICK = 0.02;
/** the edge lines of a leaf of the lattice, and the gap the glints keep from the bars */
const GLINT_LINE = 0.05;
const GLINT_GAP = 0.1;

/**
 * the glints of the glass (the prototype's paneGlass), laid by the leaves of the lattice and not by a grid of blocks: in each of the four leaves a little square at the upper left and one at
 * the lower right, and a thin line along its top and its left edge; two squares in the point of the arch. they are thin plates of the pane's glass, whose faces lie at 0.03 and 0.05 in front
 * of the wall, between the plane of the wall and the plane of the frame's bars, so they share a plane with neither (11-EXTERIOR.md, section 5; none is a solid).
 */
export function windowGlints(put: Put, o: WindowAt): void {
  const { axis, face, dir, centre, sill, w, h } = o;
  if (h < GLINT_WINDOW) return;
  const ys = h - w * 0.8;
  const plate = (xa: number, ya: number, xb: number, yb: number) => {
    const u = (xa + xb) / 2;
    const su = xb - xa;
    const sv = yb - ya;
    if (axis === "z") put("pane", centre + u, sill + ya, face + dir * GLINT_OFF, su, sv, GLINT_THICK, false);
    else put("pane", face + dir * GLINT_OFF, sill + ya, centre + u, GLINT_THICK, sv, su, false);
  };
  const leaves: readonly (readonly [number, number, number, number])[] = [
    [-w / 2 + 0.09, 0, -0.05, ys * 0.5],
    [0.05, 0, w / 2 - 0.09, ys * 0.5],
    [-w / 2 + 0.09, ys * 0.5 + 0.08, -0.05, ys],
    [0.05, ys * 0.5 + 0.08, w / 2 - 0.09, ys],
  ];
  for (const [xa, ya, xb, yb] of leaves) {
    if (xb - xa < GLINT_LEAST || yb - ya < GLINT_LEAST) continue;
    const s = Math.min(GLINT_BIGGEST, (xb - xa) * 0.5, (yb - ya) * 0.5);
    plate(xa + GLINT_GAP, yb - GLINT_GAP - s, xa + GLINT_GAP + s, yb - GLINT_GAP);
    if (yb - ya > 2 * s + 0.3) plate(xb - GLINT_GAP - s, ya + GLINT_GAP, xb - GLINT_GAP, ya + GLINT_GAP + s);
    plate(xa, yb - GLINT_LINE, xb, yb);
    plate(xa, ya, xa + GLINT_LINE, yb - GLINT_LINE);
  }
  const sq = Math.min(GLINT_BIGGEST, w * 0.21);
  const top = ys + 0.15 + sq * 0.5 + (h - ys) * 0.08;
  for (const s of [-1, 1]) plate(s * w * 0.2 - sq / 2, top - sq / 2, s * w * 0.2 + sq / 2, top + sq / 2);
}

export type DoorAt = {
  axis: "x" | "z";
  /** where the leaf stands on the wall's axis, the middle along the wall, the height of the floor, the width and the height of the leaf, its thickness */
  at: number;
  centre: number;
  floor: number;
  w: number;
  h: number;
  thick: number;
  /** which way the doorway looks, to put the handle on that side */
  dir: 1 | -1;
  /** the leaf is a solid the walker meets (a gate's leaf is); the handle never is */
  body?: boolean;
};

/** a leaf of carved panels with a gold handle, in the place of a plain wooden door of the prototype */
export function doorLeaf(plan: Plan, put: Put, o: DoorAt, place: Placed = same): void {
  const front = place(o.axis === "z" ? 0 : o.dir, 0, o.axis === "z" ? o.dir : 0);
  const zero = place(0, 0, 0);
  plan.trim({ kind: "door", at: place(o.axis === "z" ? o.centre : o.at, o.floor, o.axis === "z" ? o.at : o.centre), high: o.h, wide: o.w, deep: o.thick, mat: "wood", way: [front[0] - zero[0], front[2] - zero[2]] }, () => blockLeaf(put, o));
}

function blockLeaf(put: Put, o: DoorAt): void {
  const turned = o.axis === "x";
  put("door", turned ? o.at : o.centre, o.floor, turned ? o.centre : o.at, turned ? o.thick : o.w, o.h, turned ? o.w : o.thick, o.body === true);
  const knob = 0.14;
  const reach = o.thick / 2 + knob / 2;
  const along = o.w / 2 - 0.35;
  const hand = o.floor + o.h * 0.45;
  if (turned) put("gold", o.at + o.dir * reach, hand, o.centre + along, knob, knob, knob, false);
  else put("gold", o.centre + along, hand, o.at + o.dir * reach, knob, knob, knob, false);
}

/** a lantern on a wall at (x, y, z) whose face looks along (nx, nz): a plate, an arm, a cap and a lamp that hangs under it */
export function lantern(plan: Plan, x: number, y: number, z: number, nx: number, nz: number): void {
  const across = nx !== 0;
  const put: Put = plan.P.bind(plan);
  put("dark", x + nx * 0.04, y - 0.3, z + nz * 0.04, across ? 0.08 : 0.2, 0.5, across ? 0.2 : 0.08, false);
  put("dark", x + nx * 0.22, y + 0.1, z + nz * 0.22, across ? 0.36 : 0.06, 0.06, across ? 0.06 : 0.36, false);
  plan.trim({ kind: "lantern", at: [x + nx * 0.4, y - 0.52, z + nz * 0.4], high: 0.64, wide: 0.46, mat: "glow" }, () => {
    put("dark", x + nx * 0.4, y + 0.04, z + nz * 0.4, 0.38, 0.06, 0.38, false);
    put("glow", x + nx * 0.4, y - 0.32, z + nz * 0.4, 0.3, 0.36, 0.3, false);
  });
}
