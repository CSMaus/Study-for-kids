import { PLOT_HIGH, blockAt, columnHigh, isBare, place, remove, type Block, type BuildMaterial, type Cell, type PlotSpec } from "./plots";

/**
 * building by hand, the part that is counted and not drawn (.local/tasks/village-build.md, item 4): where the camera stands over a plot so that all of it is in the picture, which column
 * of the plot a press on the picture points at, and what the press does there with the tool in the hand. the child does not choose a cell in the air: a press on a column (its sand or
 * any block of it) puts a block on its top, and with the spade takes its top block off. it knows nothing of three or of the browser
 */

export type V3 = readonly [number, number, number];
/** the camera over a plot: where it is, what it looks at, its angle (degrees, upright) */
export type Above = { position: V3; target: V3; fov: number };
/** the box of a plot in the world: its west and north edges (the outer faces of its first cells), the top of its sand, and its size in cells */
export type PlotBox = { x0: number; z0: number; base: number; wide: number; deep: number };
/** what the child holds: a material, or the spade */
export type Tool = BuildMaterial | "spade";
export const SPADE = "spade";

/** a narrow angle, from farther off: the cells of the far row are then nearly as large on the picture as those of the near one */
const ABOVE_FOV = 22;
/** the camera looks down at this angle from the side of the plot it stands at */
const ABOVE_TILT = (55 * Math.PI) / 180;
/**
 * this much of what is built is kept in the picture above the sand at the far side of the plot. it is little, so the plot takes nearly all the height of the picture and a cell is large
 * under a finger (item 7a); a tall thing at the far side is seen whole from another side (the quarter turns of item 7b)
 */
const SHOWN_HIGH = 0.75;
/** the picture's edges are kept free by this much (of the half picture) at the sides, at the top and at the foot */
const EDGE_SIDE = 0.04;
const EDGE_TOP = 0.04;
const EDGE_FOOT = 0.03;
/** the camera is tried from this near to this far, and the look moved this far toward the camera or away, in these steps */
const NEAREST = 6;
const FARTHEST = 70;
const STEP = 0.25;
const SHIFT_MOST = 8;
const RIM = 0.15;
/** a quarter of a turn, and the four sides the camera stands at: 0 from the south, 1 from the east, 2 from the north, 3 from the west */
export const QUARTER = Math.PI / 2;
export const TURNS = 4;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const UP: V3 = [0, 1, 0];

/** the camera's own axes: ahead, to the right, up */
function axes(cam: Above): { ahead: V3; right: V3; up: V3 } {
  const ahead = unit(sub(cam.target, cam.position));
  const right = unit(cross(ahead, UP));
  return { ahead, right, up: cross(right, ahead) };
}

/** where a point of the world is on the picture (-1 to 1 each way, up is 1) */
export function onPicture(cam: Above, aspect: number, p: V3): { nx: number; ny: number } {
  const { ahead, right, up } = axes(cam);
  const v = sub(p, cam.position);
  const far = dot(v, ahead);
  const half = Math.tan((cam.fov * Math.PI) / 360);
  return { nx: dot(v, right) / (far * half * aspect), ny: dot(v, up) / (far * half) };
}

/** how the camera stands at a plot: how far from what it looks at, and how far that point is moved from the middle of the plot toward the camera (`back`) and to the camera's right (`aside`) */
export type Stand = { far: number; back: number; aside: number };

/** the camera of a stand, at an angle round the plot (0 from the south, a quarter turn from the east, and on): any angle, so a turn from side to side is drawn all the way */
export function aboveAt(box: PlotBox, stand: Stand, angle: number): Above {
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const target: V3 = [box.x0 + box.wide / 2 + sin * stand.back + cos * stand.aside, box.base, box.z0 + box.deep / 2 + cos * stand.back - sin * stand.aside];
  const level = Math.cos(ABOVE_TILT) * stand.far;
  return { position: [target[0] + sin * level, target[1] + Math.sin(ABOVE_TILT) * stand.far, target[2] + cos * level], target, fov: ABOVE_FOV };
}

/**
 * where the camera stands at a plot, seen from the side `turn` (0 to 3): as near as keeps the whole plot, and `SHOWN_HIGH` over it, in the part of the picture that the belt of
 * materials leaves free. `foot`: how much of the picture's height a belt at the foot takes; `side`: how much of its width a belt at the left takes (both 0 to 1). the plots beside
 * may go over the edge
 */
export function standOf(box: PlotBox, aspect: number, foot: number, turn = 0, side = 0): Stand {
  const angle = turn * QUARTER;
  const corners: V3[] = [];
  for (const x of [box.x0 - RIM, box.x0 + box.wide + RIM]) for (const z of [box.z0 - RIM, box.z0 + box.deep + RIM]) for (const y of [box.base, box.base + SHOWN_HIGH]) corners.push([x, y, z]);
  const low = -1 + 2 * Math.min(Math.max(foot, 0), 0.6) + EDGE_FOOT;
  const left = -1 + 2 * Math.min(Math.max(side, 0), 0.6) + EDGE_SIDE;
  const half = Math.tan((ABOVE_FOV * Math.PI) / 360);
  for (let far = NEAREST; far <= FARTHEST; far += STEP) {
    // the plot stands in the middle of the free part of the picture: the look is moved to the left by as much as the belt at the left takes
    const aside = -Math.min(Math.max(side, 0), 0.6) * far * half * aspect;
    for (let back = -SHIFT_MOST; back <= SHIFT_MOST; back += STEP) {
      const stand = { far, back, aside };
      const cam = aboveAt(box, stand, angle);
      const fits = corners.every((c) => {
        const { nx, ny } = onPicture(cam, aspect, c);
        return nx >= left && nx <= 1 - EDGE_SIDE && ny >= low && ny <= 1 - EDGE_TOP;
      });
      if (fits) return stand;
    }
  }
  return { far: FARTHEST, back: 0, aside: 0 };
}

/** the camera over a plot from the side `turn`, clear of the belt (`standOf`) */
export function aboveOf(box: PlotBox, aspect: number, foot: number, turn = 0, side = 0): Above {
  return aboveAt(box, standOf(box, aspect, foot, turn, side), turn * QUARTER);
}

/** a stand part of the way from one to another (a turn that is drawn) */
export const mixStand = (a: Stand, b: Stand, k: number): Stand => ({ far: a.far + (b.far - a.far) * k, back: a.back + (b.back - a.back) * k, aside: a.aside + (b.aside - a.aside) * k });

/**
 * the step of an arrow key on the plot, as the child sees it from the side `turn`: [right, away] of the picture give the change of the column [x, z] (from the south, right is east and
 * away is north)
 */
export function stepOf(turn: number, right: number, away: number): { x: number; z: number } {
  const angle = (((turn % TURNS) + TURNS) % TURNS) * QUARTER;
  const [sin, cos] = [Math.round(Math.sin(angle)), Math.round(Math.cos(angle))];
  return { x: cos * right - sin * away + 0, z: -sin * right - cos * away + 0 };
}

/** the ray of a point of the picture (-1 to 1 each way, up is 1): where it starts and the way it goes */
export function rayOf(cam: Above, aspect: number, nx: number, ny: number): { from: V3; dir: V3 } {
  const { ahead, right, up } = axes(cam);
  const half = Math.tan((cam.fov * Math.PI) / 360);
  const dir = unit([0, 1, 2].map((k) => ahead[k] + right[k] * nx * half * aspect + up[k] * ny * half) as unknown as V3);
  return { from: cam.position, dir };
}

/** how far along a ray it enters a box, or null when it misses it */
function enters(from: V3, dir: V3, lo: V3, hi: V3): number | null {
  let t0 = 0;
  let t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    if (dir[k] === 0) {
      if (from[k] < lo[k] || from[k] > hi[k]) return null;
      continue;
    }
    const a = (lo[k] - from[k]) / dir[k];
    const b = (hi[k] - from[k]) / dir[k];
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  return t0 <= t1 ? t0 : null;
}

/** the column of a plot a ray points at: the nearest column of blocks it enters, else the cell of sand it comes down on; null when it misses the plot */
export function columnAt(box: PlotBox, blocks: readonly Block[], ray: { from: V3; dir: V3 }): { x: number; z: number } | null {
  let best: { x: number; z: number } | null = null;
  let least = Infinity;
  const seen = new Set<number>();
  for (const b of blocks) {
    const key = b.z * box.wide + b.x;
    if (seen.has(key)) continue;
    seen.add(key);
    const high = columnHigh(blocks, b.x, b.z);
    const t = enters(ray.from, ray.dir, [box.x0 + b.x, box.base, box.z0 + b.z], [box.x0 + b.x + 1, box.base + high, box.z0 + b.z + 1]);
    if (t !== null && t < least) {
      least = t;
      best = { x: b.x, z: b.z };
    }
  }
  if (ray.dir[1] < 0) {
    const t = (box.base - ray.from[1]) / ray.dir[1];
    const x = Math.floor(ray.from[0] + ray.dir[0] * t - box.x0);
    const z = Math.floor(ray.from[2] + ray.dir[2] * t - box.z0);
    if (t > 0 && t < least && x >= 0 && x < box.wide && z >= 0 && z < box.deep) best = { x, z };
  }
  return best;
}

/** what a press on a column would do with the tool in the hand: the cell a block would stand in, or the block the spade would take; null when nothing can be done there */
export type Aim = { kind: "put"; cell: Cell; material: BuildMaterial } | { kind: "take"; cell: Cell; material: BuildMaterial };
export function aimOf(blocks: readonly Block[], column: { x: number; z: number }, tool: Tool): Aim | null {
  const high = columnHigh(blocks, column.x, column.z);
  if (tool === SPADE) {
    const top = high > 0 ? blockAt(blocks, { x: column.x, y: high - 1, z: column.z }) : null;
    return top ? { kind: "take", cell: { x: top.x, y: top.y, z: top.z }, material: top.material } : null;
  }
  // nothing is put on a lantern or on a bed of flowers
  const under = high > 0 ? blockAt(blocks, { x: column.x, y: high - 1, z: column.z }) : null;
  if (under && isBare(under.material)) return null;
  return high < PLOT_HIGH ? { kind: "put", cell: { x: column.x, y: high, z: column.z }, material: tool } : null;
}

/** the blocks after the move of an aim, or null when the rules of the plot refuse it (plots.ts) */
export function moved(plot: PlotSpec, blocks: readonly Block[], aim: Aim): readonly Block[] | null {
  return aim.kind === "put" ? place(plot, blocks, { ...aim.cell, material: aim.material }) : remove(plot, blocks, aim.cell);
}
