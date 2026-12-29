import { SEA } from "@/world/far";
import { GROUND_TOP } from "@/world/vocabulary";
import { LAND, MOUNTAIN_FRONT } from "../outer/dragons/mountain";
import { dragonsHere } from "../outer/dragons/plan";
import { ROOM_IDS, type RoomId } from "../ids";
import type { PartId, Vec3 } from "../outer/castle/data";
import type { Focus } from "../outer/castle/focus";
import type { Piece } from "../outer/castle/plan";
import { CASTLE_AT, CASTLE_HALF } from "../outer/place";
import type { RoomData } from "../types";
import { outerOf } from "./aim";
import { aimAtFoci, SITE_AIM, type Aim } from "./fly-view";
import { distanceOf, outOfFrame, seenShare, type Keep, type Pose } from "./frame";
import type { OrbitLimits } from "./orbit";

/**
 * the view of the castle as data and rules, with no page and no drawing (docs/story-pack-k2-cas-fix/96-PORTABILITY.md): what the player has chosen (a part of the castle, the room it is),
 * what lies under a press on the picture, whether a part is in sight, where the camera turns to bring it in sight, where it stands to take in the whole castle, and how far it may be moved
 * outside and in a room. the page keeps the choice and the picture shows it; a mode in which things are moved about is to choose things the same way.
 */

/** what is chosen: the parts of the castle that glow, and the room they are when they are one */
export type Chosen = { parts: readonly PartId[]; room: RoomId | null };

/** the room a part of the castle is seen as from outside, when it is one */
export const roomOfPart = (part: PartId): RoomId | null => ROOM_IDS.find((room) => outerOf(room).includes(part)) ?? null;

export const chosenRoom = (room: RoomId): Chosen => ({ parts: outerOf(room), room });
export const chosenPart = (part: PartId): Chosen => ({ parts: [part], room: roomOfPart(part) });

/* ---------- what lies under a press ---------- */

export type Ray = { from: Vec3; dir: Vec3 };

const HALF_TURN = 180;

/** the line of sight through a point of the picture: `x` and `y` from -1 to 1 across and up the picture, `fov` the field across its height in degrees */
export function rayOf(pose: Pose, x: number, y: number, aspect: number, fov: number): Ray {
  const f: Vec3 = [pose.target[0] - pose.position[0], pose.target[1] - pose.position[1], pose.target[2] - pose.position[2]];
  const length = Math.hypot(f[0], f[1], f[2]) || 1;
  const forward: Vec3 = [f[0] / length, f[1] / length, f[2] / length];
  const flat = Math.hypot(forward[0], forward[2]) || 1;
  const right: Vec3 = [-forward[2] / flat, 0, forward[0] / flat];
  const up: Vec3 = [right[1] * forward[2] - right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1] - right[1] * forward[0]];
  const half = Math.tan((fov * Math.PI) / HALF_TURN / 2);
  const sx = x * half * aspect;
  const sy = y * half;
  return { from: pose.position, dir: [forward[0] + right[0] * sx + up[0] * sy, forward[1] + right[1] * sx + up[1] * sy, forward[2] + right[2] * sx + up[2] * sy] };
}

/** how far along a ray it enters a box, or null when it misses it */
function enters(ray: Ray, low: Vec3, high: Vec3): number | null {
  let near = 0;
  let far = Infinity;
  for (let k = 0; k < low.length; k++) {
    if (ray.dir[k] === 0) {
      if (ray.from[k] < low[k] || ray.from[k] > high[k]) return null;
      continue;
    }
    const a = (low[k] - ray.from[k]) / ray.dir[k];
    const b = (high[k] - ray.from[k]) / ray.dir[k];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return near;
}

/** the part of the castle a ray meets first, among the parts that stand; null when it meets none (the pieces are the castle's own blocks, about its middle on the ground) */
export function partAt(pieces: readonly Piece[], standing: readonly PartId[], ray: Ray): PartId | null {
  const from: Vec3 = [ray.from[0] - CASTLE_AT.x, ray.from[1] - GROUND_TOP, ray.from[2] - CASTLE_AT.z];
  const local: Ray = { from, dir: ray.dir };
  let best: { part: PartId; at: number } | null = null;
  for (const p of pieces) {
    if (!standing.includes(p.part)) continue;
    const at = enters(local, [p.at[0] - p.size[0] / 2, p.at[1], p.at[2] - p.size[2] / 2], [p.at[0] + p.size[0] / 2, p.at[1] + p.size[1], p.at[2] + p.size[2] / 2]);
    if (at !== null && (!best || at < best.at)) best = { part: p.part, at };
  }
  return best?.part ?? null;
}

/* ---------- whether a part is in sight, and where the camera turns to bring it there ---------- */

/**
 * the middle of what is kept in the frame is this near the middle of the picture at the most (1 is the edge), and this share of its marks is seen at the least, for it to be in sight: the
 * camera is the player's, and is taken only when next to nothing of the part shows (a tower stands before a hall and hides half of it, and the hall is in sight all the same)
 */
const IN_FRAME = 0.9;
const IN_SIGHT = 0.1;

const middleOf = (keep: Keep): Vec3 | null => {
  if (keep.show.length === 0) return null;
  const sum = [0, 0, 0];
  for (const box of keep.show) for (let k = 0; k < sum.length; k++) sum[k] += (box.low[k] + box.high[k]) / 2;
  return [sum[0] / keep.show.length, sum[1] / keep.show.length, sum[2] / keep.show.length];
};

/** whether the parts a camera is to keep to are in sight from where it stands: in the frame, and not hidden behind what stands */
export function inSight(pose: Pose, aspect: number, keep: Keep): boolean {
  const middle = middleOf(keep);
  if (!middle) return true;
  return outOfFrame(middle, pose, aspect) <= IN_FRAME && seenShare(pose.position, keep) >= IN_SIGHT;
}

/**
 * where the camera turns to bring parts in sight: it keeps the side it is on and how far it is when it can, comes no nearer than a part is taken in from, and goes round, up and back only as
 * far as it has to (frame.ts)
 */
export function revealAim(pose: Pose, aspect: number, foci: readonly Focus[], keep: Keep): Aim | null {
  const aim = aimAtFoci(foci, keep);
  if (!aim) return null;
  const dir: Vec3 = [pose.position[0] - pose.target[0], pose.position[1] - pose.target[1], pose.position[2] - pose.target[2]];
  const far = Math.hypot(dir[0], dir[1], dir[2]);
  // the radius the camera takes in from where it is now: it is not brought nearer than it was
  const held = far / distanceOf(1, aspect);
  return { ...aim, radius: Math.max(aim.radius, held), dir: far > 0 ? dir : aim.dir };
}

/** the whole castle that stands, from outside: the box of all its parts in the frame; the site when nothing stands */
export function wholeAim(foci: readonly Focus[], keep?: Keep): Aim {
  return aimAtFoci(foci, keep) ?? SITE_AIM;
}

/* ---------- how far the camera may be moved ---------- */

/** outside: how near and how far, how low and how high it looks from, how far round the castle its point may go, how high the point may be, and the least height of the camera over the ground */
const OUTER = { near: 12, far: dragonsHere() ? 520 : 320, low: 0.06, high: 1.5, round: 45, top: 45, over: 1.5 } as const;
/** from this far off the haze and the planes of the camera outside go back with it (editor-camera.ts, `high`): the village and the castle fill the picture from here */
export const HIGH = 90;
/** in a room, as the preview of the rooms has it: how near and how far, how low and how high, how far past the walls its point may go, and the least height of the camera over the floor */
const ROOM = { near: 3, far: 140, low: 0.07, high: 1.5, past: 4, over: 0.4 } as const;

/** how far south of the castle the point of the camera may go: over the river and the whole village, past its last row */
const VILLAGE_SOUTH = 60;

/** how far the point of the camera may go in the new look: west over the mountain of the dragons to its back, east over the sea past its shore, north and south as wide as the mountain is */
const LANDS = { west: MOUNTAIN_FRONT - LAND.deep, east: SEA.west + 90, half: LAND.half } as const;

/**
 * the whole world from above, what the view from above opens on: the mountain of the dragons on the left, the village and the castle in the middle, the sea on the right (the owner,
 * 29.12.2026). the old look has the village and the castle alone
 */
export const WORLD_AIM: Aim = dragonsHere()
  ? { at: [-88, GROUND_TOP, -14], radius: 112, dir: [0.02, 0.84, 0.54] }
  : { at: [CASTLE_AT.x / 2, GROUND_TOP, -12], radius: 26, dir: [0.1, 0.88, 0.46] };

/**
 * the castle being built, in the view from above: over the castle and its ground, and not over the whole world (WORLD_AIM is what the view opens on). the step of building that names no
 * part (the empty site) is seen from here; the farthest a step of building is seen from (the owner, 22.12.2026)
 */
export const CASTLE_BUILD_AIM: Aim = { at: [CASTLE_AT.x, GROUND_TOP + 4, CASTLE_AT.z + 4], radius: 30, dir: [0.1, 0.8, 0.59] };
/** the least radius a step of building is seen with from above: a tower alone does not fill the picture */
const BUILD_AIM_LEAST = 12;

/**
 * a step of building in the view from above: the camera moves a little to the parts it builds, from above the castle, and never farther out than over the whole castle nor nearer than
 * the least radius. the aim of a part alone kept its parts wholly in the frame from its own side, and flew far out for a part as wide as the terrace (the owner, 22.12.2026)
 */
export function buildAim(part: Aim): Aim {
  return { at: part.at, radius: Math.min(CASTLE_BUILD_AIM.radius, Math.max(BUILD_AIM_LEAST, part.radius)), dir: CASTLE_BUILD_AIM.dir };
}

/** how little a ray may go down and still be taken as meeting the ground: less than this, it looks along it */
const ALONG = 1e-6;

/** where a ray meets the ground, as a point of the world; null when it looks up or along it */
export function groundAt(ray: Ray): [number, number] | null {
  if (ray.dir[1] >= -ALONG) return null;
  const far = (GROUND_TOP - ray.from[1]) / ray.dir[1];
  return far > 0 ? [ray.from[0] + ray.dir[0] * far, ray.from[2] + ray.dir[2] * far] : null;
}

/** the limits of the camera outside; `blocked` says whether a point is inside a block that stands */
export function outerLimits(blocked?: (point: Vec3) => boolean): OrbitLimits {
  const wide = dragonsHere();
  const [west, east] = [CASTLE_AT.x - CASTLE_HALF.x - OUTER.round, CASTLE_AT.x + CASTLE_HALF.x + OUTER.round];
  const [north, south] = [CASTLE_AT.z - CASTLE_HALF.z - OUTER.round, Math.max(CASTLE_AT.z + CASTLE_HALF.z + OUTER.round, VILLAGE_SOUTH)];
  return {
    distance: [OUTER.near, OUTER.far],
    pitch: [OUTER.low, OUTER.high],
    low: [wide ? Math.min(west, LANDS.west) : west, GROUND_TOP, wide ? Math.min(north, -LANDS.half) : north],
    high: [wide ? Math.max(east, LANDS.east) : east, GROUND_TOP + OUTER.top, wide ? Math.max(south, LANDS.half) : south],
    floor: GROUND_TOP + OUTER.over,
    blocked,
  };
}

/** the views of a room are set for a wide picture of this shape, with this field across its height; on a tall picture the room's stage takes the wider field */
const ROOM_SHAPE = 1.6;
const ROOM_FIELDS = { wide: 45, tall: 62 } as const;
const halfTan = (degrees: number): number => Math.tan((degrees * Math.PI) / HALF_TURN / 2);

/**
 * a view of a room for a picture of another shape: the camera stands back along its line of sight as far as the narrower picture asks, so the room is as whole across the picture as its
 * view has it on a wide one; a wider picture is left as it is
 */
export function roomView(view: Pose, aspect: number): Pose {
  const across = aspect * halfTan(aspect < 1 ? ROOM_FIELDS.tall : ROOM_FIELDS.wide);
  const back = Math.max(1, (ROOM_SHAPE * halfTan(ROOM_FIELDS.wide)) / across);
  return { target: view.target, position: [view.target[0] + (view.position[0] - view.target[0]) * back, view.target[1] + (view.position[1] - view.target[1]) * back, view.target[2] + (view.position[2] - view.target[2]) * back] };
}

/** the limits of the camera in a room: its point stays within the walls and a little past them */
export function roomLimits(data: RoomData): OrbitLimits {
  const x = data.grid.w / 2 + ROOM.past;
  const z = data.grid.h / 2 + ROOM.past;
  return { distance: [ROOM.near, ROOM.far], pitch: [ROOM.low, ROOM.high], low: [-x, 0, -z], high: [x, data.grid.wallHeight + ROOM.past, z], floor: ROOM.over };
}
