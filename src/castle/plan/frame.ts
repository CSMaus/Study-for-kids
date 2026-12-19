import { GROUND_TOP } from "@/world/vocabulary";
import { PART_IDS, type PartId, type Vec3 } from "../outer/castle/data";
import type { Focus } from "../outer/castle/focus";
import type { Plan } from "../outer/castle/plan";
import { CASTLE_AT } from "../outer/place";
import type { Aim } from "./fly-view";

/**
 * where the camera of the building stands so that what was just built is seen: all of it in the frame, the camera never inside a block of the castle that stands, and the new part not
 * hidden behind what stood before. the side the camera likes (the direction of the aim) is tried first; when it is not good it goes round the castle, higher, and farther off, in that order
 * of cost, to the first place that is. the blocks are the castle's own record (the pieces of the plan that are solids), read as cells of one block, so the look is a walk of a few
 * hundred steps along a line and not a drawing.
 */

/** the field of view across the height of the picture, in degrees */
export const FIELD = 45;
/** the room round what is looked at, as a part of its radius */
export const MARGIN = 1.25;

export type Pose = { position: Vec3; target: Vec3 };
export type Box = { low: Vec3; high: Vec3 };

/** what the camera has to keep to when it is turned to new parts */
export type Keep = {
  /** the boxes of the new parts: every corner of each is in the frame */
  show: readonly Box[];
  /** whether a point of the world is inside a block of the castle that stands, the new parts included */
  inside: (p: Vec3) => boolean;
  /** whether a point of the world is inside a block of what stood before the new parts: it hides what is behind it */
  hides: (p: Vec3) => boolean;
  /** points of the new parts that the eye is to see some of */
  marks: readonly Vec3[];
};

const DEGREE = Math.PI / 180;
/** a step of the turn round the castle and of the lift, in radians, and what each costs when a place is chosen: a turn of a step, a lift of a step, and a step of the distance */
const TURN_STEP = 20 * DEGREE;
const LIFT_STEP = 12 * DEGREE;
const LIFT_WEIGHT = 1.2;
const FAR_WEIGHT = 5;
/** half a block: a block of the castle is centred on a whole x and z, and a cell reaches half a block each way */
const HALF_BLOCK = 0.5;
/** the cells are numbers: the shares of the key (x and z are shifted up by the first, y by the last, and each is given the room of the second and third) */
const SHIFT_XZ = 512;
const ROOM_Z = 1024;
const ROOM_Y = 256;
const SHIFT_Y = 64;
/** how many sets of cells of parts that stand together are kept */
const KEPT = 6;

/** the corners of the box are this near the edge of the frame at the most, as a share of the half of the frame */
const EDGE = 0.96;
/** the share of the marks of the new parts that is seen at the least, for a place to be taken at once */
const SEEN = 0.4;
/** how far above the ground the camera is at the least, and how far ahead of it no block may stand (the near plane is a half block) */
const ABOVE = 1.5;
const AHEAD = [0.7, 1.4] as const;
/** the length of a step of the walk along a line of sight, and how near to a mark it stops (a mark lies in a block of its own part) */
const STEP = 0.7;
const STOP = 1.6;
const MARKS = 40;

/** the distance at which a ball of `radius` is taken in across the narrower side of the picture */
export function distanceOf(radius: number, aspect: number): number {
  const half = (FIELD * DEGREE) / 2;
  const across = Math.atan(Math.tan(half) * Math.min(1, aspect));
  return (radius / Math.sin(across)) * MARGIN;
}

/** how far the point is from the middle of the frame, as a share of the half of it: 1 is the edge, and more is out of the frame (a point behind the camera is out) */
export function outOfFrame(point: Vec3, pose: Pose, aspect: number): number {
  const unit = (v: Vec3): Vec3 => {
    const length = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / length, v[1] / length, v[2] / length];
  };
  const forward = unit([pose.target[0] - pose.position[0], pose.target[1] - pose.position[1], pose.target[2] - pose.position[2]]);
  // the camera's right is forward x up (up is y), its up is right x forward
  const r = unit([forward[2], 0, -forward[0]]);
  const u: Vec3 = [r[1] * forward[2] - r[2] * forward[1], r[2] * forward[0] - r[0] * forward[2], r[0] * forward[1] - r[1] * forward[0]];
  const d: Vec3 = [point[0] - pose.position[0], point[1] - pose.position[1], point[2] - pose.position[2]];
  const depth = d[0] * forward[0] + d[1] * forward[1] + d[2] * forward[2];
  if (depth <= 0) return Infinity;
  const x = d[0] * r[0] + d[1] * r[1] + d[2] * r[2];
  const y = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
  const half = Math.tan((FIELD * DEGREE) / 2);
  return Math.max(Math.abs(x / depth) / (half * aspect), Math.abs(y / depth) / half);
}

export const cornersOf = (boxes: readonly Box[]): Vec3[] => {
  const out: Vec3[] = [];
  for (const b of boxes) for (const x of [b.low[0], b.high[0]]) for (const y of [b.low[1], b.high[1]]) for (const z of [b.low[2], b.high[2]]) out.push([x, y, z]);
  return out;
};

/** the share of the marks that the eye sees from `from`: a mark is seen when no block of what stood before lies on the line to it */
export function seenShare(from: Vec3, keep: Keep): number {
  if (keep.marks.length === 0) return 1;
  let seen = 0;
  for (const m of keep.marks) {
    const length = Math.hypot(m[0] - from[0], m[1] - from[1], m[2] - from[2]);
    const steps = Math.floor((length - STOP) / STEP);
    let hidden = false;
    for (let i = 1; i <= steps && !hidden; i++) {
      const t = (i * STEP) / length;
      hidden = keep.hides([from[0] + (m[0] - from[0]) * t, from[1] + (m[1] - from[1]) * t, from[2] + (m[2] - from[2]) * t]);
    }
    if (!hidden) seen++;
  }
  return seen / keep.marks.length;
}

/* ---------- the places the camera may take, nearest to the one it likes first ---------- */

const TURNS = [0, 20, -20, 40, -40, 60, -60, 80, -80, 100, -100, 130, -130, 160, -160, 180].map((d) => d * DEGREE);
const LIFTS = [0, 12, 24, 36, 48, -10].map((d) => d * DEGREE);
const FARTHER = [1, 1.15, 1.35, 1.6, 1.9];
const LIFT_MOST = 78 * DEGREE;

type Candidate = { turn: number; lift: number; far: number; cost: number };
const CANDIDATES: readonly Candidate[] = FARTHER.flatMap((far) => LIFTS.flatMap((lift) => TURNS.map((turn) => ({ turn, lift, far, cost: Math.abs(turn) / TURN_STEP + (Math.abs(lift) / LIFT_STEP) * LIFT_WEIGHT + (far - 1) * FAR_WEIGHT })))).sort(
  (a, b) => a.cost - b.cost,
);

/** the pose for an aim that has something to keep to: the first place, in the order of cost, where all is kept; failing that the one that shows most of the new parts; none when no place is clear */
export function placeOf(aim: Aim, aspect: number): Pose | null {
  const keep = aim.keep;
  if (!keep) return null;
  const base = distanceOf(aim.radius, aspect);
  const length = Math.hypot(...aim.dir) || 1;
  const lift0 = Math.asin(aim.dir[1] / length);
  const turn0 = Math.atan2(aim.dir[2], aim.dir[0]);
  const corners = cornersOf(keep.show);
  let best: { pose: Pose; seen: number } | null = null;
  for (const c of CANDIDATES) {
    const lift = Math.min(LIFT_MOST, lift0 + c.lift);
    const turn = turn0 + c.turn;
    const flat = Math.cos(lift);
    const dir: Vec3 = [Math.cos(turn) * flat, Math.sin(lift), Math.sin(turn) * flat];
    const distance = base * c.far;
    const position: Vec3 = [aim.at[0] + dir[0] * distance, aim.at[1] + dir[1] * distance, aim.at[2] + dir[2] * distance];
    if (position[1] < GROUND_TOP + ABOVE) continue;
    if (keep.inside(position) || AHEAD.some((a) => keep.inside([position[0] - dir[0] * a, position[1] - dir[1] * a, position[2] - dir[2] * a]))) continue;
    const pose: Pose = { position, target: aim.at };
    if (corners.some((p) => outOfFrame(p, pose, aspect) > EDGE)) continue;
    const seen = seenShare(position, keep);
    if (seen >= SEEN) return pose;
    if (!best || seen > best.seen) best = { pose, seen };
  }
  return best?.pose ?? null;
}

/* ---------- the blocks of the castle as cells ---------- */

const EPS = 1e-6;
/** a cell of one block as a number: blocks of the castle lie within a hundred blocks of its middle and thirty above the ground */
const keyOf = (i: number, j: number, k: number): number => ((i + SHIFT_XZ) * ROOM_Z + (k + SHIFT_XZ)) * ROOM_Y + (j + SHIFT_Y);

/** the cell of a point of the world: the castle's blocks are centred on whole x and z and stand on whole y */
export function cellKey(p: Vec3): number {
  return keyOf(Math.round(p[0] - CASTLE_AT.x), Math.floor(p[1] - GROUND_TOP), Math.round(p[2] - CASTLE_AT.z));}

export type Framer = {
  /** what the camera keeps to for `show`, the parts just built, with `standing` the parts that stand (the new ones included) */
  keep(show: readonly PartId[], standing: readonly PartId[]): Keep;
};

/** the keeper of a castle's plan and the boxes of its parts */
export function framerOf(plan: Plan, foci: ReadonlyMap<PartId, Focus>): Framer {
  const own = new Map<PartId, Set<number>>();
  const cellsOf = (part: PartId): Set<number> => {
    const known = own.get(part);
    if (known) return known;
    const cells = new Set<number>();
    for (const p of plan.pieces) {
      if (p.part !== part || !p.body) continue;
      const lo: Vec3 = [p.at[0] - p.size[0] / 2, p.at[1], p.at[2] - p.size[2] / 2];
      const hi: Vec3 = [p.at[0] + p.size[0] / 2, p.at[1] + p.size[1], p.at[2] + p.size[2] / 2];
      for (let i = Math.floor(lo[0] - HALF_BLOCK + EPS) + 1; i <= Math.ceil(hi[0] + HALF_BLOCK - EPS) - 1; i++)
        for (let j = Math.floor(lo[1] + EPS); j <= Math.ceil(hi[1] - EPS) - 1; j++) for (let k = Math.floor(lo[2] - HALF_BLOCK + EPS) + 1; k <= Math.ceil(hi[2] + HALF_BLOCK - EPS) - 1; k++) cells.add(keyOf(i, j, k));
    }
    own.set(part, cells);
    return cells;
  };
  const unions = new Map<string, Set<number>>();
  const union = (parts: readonly PartId[]): Set<number> => {
    const list = PART_IDS.filter((id) => parts.includes(id));
    const name = list.join();
    const known = unions.get(name);
    if (known) return known;
    const all = new Set<number>();
    for (const id of list) for (const cell of cellsOf(id)) all.add(cell);
    // the sets are as big as the castle: only the last few are kept
    if (unions.size >= KEPT) unions.delete(unions.keys().next().value as string);
    unions.set(name, all);
    return all;
  };
  return {
    keep(show, standing) {
      const before = union(standing.filter((id) => !show.includes(id)));
      const all = union([...standing, ...show]);
      const pieces = plan.pieces.filter((p) => p.body && show.includes(p.part));
      const stride = Math.max(1, Math.floor(pieces.length / MARKS));
      const marks: Vec3[] = [];
      for (let i = 0; i < pieces.length; i += stride) {
        const p = pieces[i];
        marks.push([CASTLE_AT.x + p.at[0], GROUND_TOP + p.at[1] + p.size[1] / 2, CASTLE_AT.z + p.at[2]]);
      }
      return {
        show: show.flatMap((id) => foci.get(id) ?? []),
        inside: (p) => all.has(cellKey(p)),
        hides: (p) => before.has(cellKey(p)),
        marks,
      };
    },
  };
}
