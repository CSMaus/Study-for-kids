import type { Solid, Vec3 } from "../types";
import type { Place } from "./place";
import { CAMERA_FIRST_AT, CAMERA_FOLLOW_DELAY, CAMERA_FOLLOW_MOST, CAMERA_FOLLOW_RATE, CAMERA_FOLLOW_WITHIN, CAMERA_LEAST, CAMERA_LOW, CAMERA_MARGIN, CAMERA_PIVOT, CAMERA_PIVOT_SEATED, CAMERA_RETURN, CAMERA_SIDE, CAMERA_THIRD_AT, CAMERA_UNDER } from "./tuning";
import { aheadOf, bodyOf, eyeOf, rightOf, type Walker } from "./walker";

/**
 * the camera behind the hero (docs/story-pack-k2-cas-fix/21-CONTROLS.md, "герой и камера"), as numbers, with nothing drawn: where it stands and what it looks at, for a hero, a place and
 * the distance asked for. it looks from behind and above the right shoulder. it never goes through a wall or a thing: the way from the point above the shoulder back to where it would stand
 * is held against the solids of the place (the same the grid of the walk is made from), the edge of the place's floor, its top and the bodies that move (the dragon), and the camera stands
 * as far as that way is clear, a margin short of what stops it; so the hero is never hidden by a wall, the camera comes to it. where the way is shorter than a step the eye goes into the
 * head (the first person) and comes out again when there is room. it comes nearer at once and goes back slowly, so it never passes through what it came nearer for.
 *
 * `inside` asks the same of a point in another way (is the point in a solid, is every point of the line of sight free), for the check that holds the camera to its rule.
 */

export type CameraMode = "third" | "first";

/** a body that moves and that the camera does not enter: a capsule (the dragon's bones) */
export type Blocker = { a: Vec3; b: Vec3; radius: number };

/** what the camera keeps between frames: the distance asked for (the wheel), the distance it stands at, whether the eye is in the head for want of room, and the seconds since the look was turned by hand */
export type Rig = { asked: number; distance: number; close: boolean; idle: number };

export type CameraView = {
  position: Vec3;
  target: Vec3;
  /** the view that is shown: the first person when it was asked for, or when there is no room behind the hero */
  mode: CameraMode;
  /** how far behind the point above the shoulder the camera stands (0 in the first person) */
  distance: number;
  /** the point above the shoulder the camera turns about */
  pivot: Vec3;
  /** how far aside of the head that point is (none in the first person) */
  side?: number;
};

const NO_BLOCKERS: readonly Blocker[] = [];
/** a whole turn, in radians */
const TURN = Math.PI * 2;
const BOX = 6;
/** a box is kept as its low corner and then its high corner, a number an axis */
const AXES = 3;
/** the step of the walk along the way of the camera where the floor's edge, the top and the moving bodies are asked, and of the walk along the line of sight in the check */
const MARCH = 0.1;
const SIGHT = 0.05;
/** a ray that runs along a face is taken as beside it */
const FLAT = 1e-9;
/** a way that begins this near the margin of a solid, or nearer, begins on it */
const ON_MARGIN = 0.01;
const LOOK_REACH = 10;
/** how far round the camera its near plane reaches (the plane is 0.08 ahead and a little wider), and the six ways it is asked */
const NEAR_REACH = 0.12;
const AROUND: readonly Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const boxes = new WeakMap<readonly Solid[], Float32Array>();

/** the boxes of the solids of a place, six numbers each (a round body is the box round it), made once for a list */
function boxesOf(solids: readonly Solid[]): Float32Array {
  const known = boxes.get(solids);
  if (known) return known;
  const out = new Float32Array(solids.length * BOX);
  solids.forEach((s, n) => {
    const b = s.body;
    const lo: Vec3 = b.shape === "box" ? b.min : [b.at[0] - b.radius, b.at[1], b.at[2] - b.radius];
    const hi: Vec3 = b.shape === "box" ? b.max : [b.at[0] + b.radius, b.at[1] + b.height, b.at[2] + b.radius];
    out.set([lo[0], lo[1], lo[2], hi[0], hi[1], hi[2]], n * BOX);
  });
  boxes.set(solids, out);
  return out;
}

/** how far along a ray a box grown by `grow` is entered: Infinity when it is not within `most`, and -1 when the ray begins inside it */
function enters(b: Float32Array, k: number, from: Vec3, dir: Vec3, grow: number, most: number): number {
  let near = -Infinity;
  let far = Infinity;
  for (let axis = 0; axis < AXES; axis++) {
    const lo = b[k + axis] - grow;
    const hi = b[k + AXES + axis] + grow;
    const o = from[axis];
    const d = dir[axis];
    if (Math.abs(d) < FLAT) {
      if (o <= lo || o >= hi) return Infinity;
      continue;
    }
    const t0 = (lo - o) / d;
    const t1 = (hi - o) / d;
    near = Math.max(near, Math.min(t0, t1));
    far = Math.min(far, Math.max(t0, t1));
    if (near > far || far <= 0 || near >= most) return Infinity;
  }
  return near < 0 ? -1 : near;
}

const gapTo = (c: Blocker, p: Vec3): number => {
  const bx = c.b[0] - c.a[0];
  const by = c.b[1] - c.a[1];
  const bz = c.b[2] - c.a[2];
  const len = bx * bx + by * by + bz * bz;
  const t = len > 0 ? Math.max(0, Math.min(1, ((p[0] - c.a[0]) * bx + (p[1] - c.a[1]) * by + (p[2] - c.a[2]) * bz) / len)) : 0;
  return Math.hypot(p[0] - (c.a[0] + bx * t), p[1] - (c.a[1] + by * t), p[2] - (c.a[2] + bz * t));
};

/** whether a point is in the open space of a place: over its floor, above the ground, under its top, and `clear` away from every moving body */
function open(place: Place, p: Vec3, blockers: readonly Blocker[], clear: number): boolean {
  const shell = place.shell;
  // (a place whose ground goes under 0, the river of the burrow, says how low the camera may go: `Shell.low`)
  if (p[1] < (shell?.low ?? CAMERA_LOW)) return false;
  if (shell && (p[1] > shell.top || !shell.inside(p[0], p[2]))) return false;
  return !blockers.some((c) => gapTo(c, p) < c.radius + clear);
}

/**
 * how far a camera can go from a point along a way (a unit vector), up to `most`, and stay `CAMERA_MARGIN` short of what stops it. a solid the way begins within the margin of (the hero
 * stands by a wall) is kept `CAMERA_LEAST` from; a solid the way begins nearer to than that leaves no way at all.
 */
export function clearWay(place: Place, from: Vec3, dir: Vec3, most: number, blockers: readonly Blocker[] = NO_BLOCKERS): number {
  const b = boxesOf(place.solids);
  let free = most;
  for (let k = 0; k < b.length; k += BOX) {
    let t = enters(b, k, from, dir, CAMERA_MARGIN, free);
    if (t === Infinity) continue;
    // a way that begins on the margin itself is a way that begins within it: the point above the shoulder is set the margin from a wall beside it (the jamb of a doorway), and a way back
    // that leans the least toward that wall met its margin at once and put the camera into the head
    if (t < 0 || enters(b, k, from, dir, CAMERA_MARGIN + ON_MARGIN, free) < 0) {
      // the way begins within the margin of this solid (the hero stands by a wall): the camera keeps the least distance its near plane needs, and there is no way at all from nearer than that
      t = enters(b, k, from, dir, CAMERA_LEAST, free);
      if (t === Infinity) continue;
      if (t < 0) return 0;
    }
    if (t < free) free = t;
  }
  for (let t = 0; ; t += MARCH) {
    const at = Math.min(t, free);
    if (!open(place, [from[0] + dir[0] * at, from[1] + dir[1] * at, from[2] + dir[2] * at], blockers, CAMERA_MARGIN)) return Math.max(0, at - MARCH);
    if (at >= free) return free;
  }
}

/** whether a point is in a solid of a place, itself and not the margin round it */
function inSolid(place: Place, p: Vec3): boolean {
  for (const s of place.solids) {
    const b = s.body;
    if (b.shape === "box") {
      if (p[0] > b.min[0] && p[0] < b.max[0] && p[1] > b.min[1] && p[1] < b.max[1] && p[2] > b.min[2] && p[2] < b.max[2]) return true;
    } else if (p[1] > b.at[1] && p[1] < b.at[1] + b.height && Math.hypot(p[0] - b.at[0], p[2] - b.at[2]) < b.radius) return true;
  }
  return false;
}

/**
 * the check of a camera, asked another way than it was placed: the camera is in the open space of the place and in no solid and no moving body, and every point of the line from the point
 * above the shoulder to it is free, so no wall is between the hero and the camera and the camera is not behind one. true in the first person (the eye is in the head).
 */
export function inside(place: Place, view: CameraView, blockers: readonly Blocker[] = NO_BLOCKERS): boolean {
  if (view.mode === "first") return true;
  const [ax, ay, az] = view.pivot;
  const dx = view.position[0] - ax;
  const dy = view.position[1] - ay;
  const dz = view.position[2] - az;
  const length = Math.hypot(dx, dy, dz);
  const parts = Math.max(1, Math.ceil(length / SIGHT));
  for (let n = 0; n <= parts; n++) {
    const a = n / parts;
    const p: Vec3 = [ax + dx * a, ay + dy * a, az + dz * a];
    if (!open(place, p, blockers, 0) || inSolid(place, p)) return false;
  }
  // the near plane of the camera is not in a solid either: nothing is within its reach of the camera
  const [px, py, pz] = view.position;
  for (const [ox, oy, oz] of AROUND) if (inSolid(place, [px + ox * NEAR_REACH, py + oy * NEAR_REACH, pz + oz * NEAR_REACH])) return false;
  return true;
}

/**
 * the camera that is shown. `cameraOf` puts it at once before what comes between it and the hero (a tree, a lamp, a corner), which is a leap of some blocks from one frame to the next. here
 * a leap is made a short glide: what the camera has leapt is kept as a slip along its way back, which dies out with no jerk at either end. what goes smoothly by itself is not touched
 */
export type Glide = { slip: [number, number, number]; speed: [number, number, number]; last: CameraView | null };
export const newGlide = (): Glide => ({ slip: [0, 0, 0], speed: [0, 0, 0], last: null });
/** a change of the distance larger than this in one frame is a leap, in blocks; how stiff the glide is (a second); a slip under this is none; a hero that went this far in a frame was brought elsewhere */
const LEAP = 0.12;
const LEAP_IN = 0.02;
const LEAP_ASIDE = 0.03;
const GLIDE_RATE = 13;
const GLIDE_END = 0.004;
const BROUGHT = 1.5;

export function glided(view: CameraView, g: Glide, dt: number): CameraView {
  const drawn = g.last;
  g.last = view;
  const { slip, speed } = g;
  const stop = (): CameraView => {
    slip.fill(0);
    speed.fill(0);
    return view;
  };
  if (drawn === null || Math.hypot(view.pivot[0] - drawn.pivot[0], view.pivot[1] - drawn.pivot[1], view.pivot[2] - drawn.pivot[2]) > BROUGHT) return stop();
  // (the point above the shoulder leaps too: beside a trunk it is drawn in for a frame or two, and the whole picture went a third of a block aside and back)
  const aside = Math.abs((drawn.side ?? 0) - (view.side ?? 0)) > LEAP_ASIDE;
  // (inward the camera is put at once, so even a small step in is a leap: as the look turns past a crown it came in by tenths of a block, a frame yes and two frames no)
  if (Math.abs(drawn.distance - view.distance) > LEAP || drawn.distance - view.distance > LEAP_IN || aside || drawn.mode !== view.mode) for (let i = 0; i < AXES; i++) slip[i] += drawn.position[i] - view.position[i];
  if (slip[0] === 0 && slip[1] === 0 && slip[2] === 0) return view;
  // a spring with no swing, counted exactly, so a long frame does not throw it
  const fade = Math.exp(-GLIDE_RATE * dt);
  for (let i = 0; i < AXES; i++) {
    const push = (speed[i] + GLIDE_RATE * slip[i]) * dt;
    speed[i] = (speed[i] - GLIDE_RATE * push) * fade;
    slip[i] = (slip[i] + push) * fade;
  }
  if (Math.hypot(...slip) < GLIDE_END) return stop();
  const move = (p: Vec3): Vec3 => [p[0] + slip[0], p[1] + slip[1], p[2] + slip[2]];
  return { ...view, position: move(view.position), target: move(view.target) };
}

export const newRig =(asked: number): Rig => ({ asked, distance: asked, close: false, idle: 0 });

/**
 * the camera of the third person comes round behind the hero's back (tuning.ts, `CAMERA_FOLLOW_*`): the look is turned toward the way the body faces while the hero goes, a while after the
 * child last turned the look by hand, so it never pulls against the child's own turn. a hero that stands, sits or goes toward the camera is not come round to, and with less motion (`still`)
 * the camera does not turn by itself at all. it is asked only in the third person.
 */
export function followBehind(w: Walker, rig: Rig, turned: boolean, dt: number, still: boolean): void {
  if (turned) {
    rig.idle = 0;
    return;
  }
  rig.idle += dt;
  if (still || rig.idle < CAMERA_FOLLOW_DELAY || w.sitting !== null || w.gait === "stand") return;
  let gap = (w.facing - w.yaw) % TURN;
  if (gap > Math.PI) gap -= TURN;
  if (gap < -Math.PI) gap += TURN;
  if (Math.abs(gap) > CAMERA_FOLLOW_WITHIN) return;
  const step = Math.min(Math.abs(gap) * (1 - Math.exp(-dt * CAMERA_FOLLOW_RATE)), CAMERA_FOLLOW_MOST * dt);
  w.yaw += Math.sign(gap) * step;
}

/**
 * the camera of a frame. in the first person it is the eye. in the third it turns about the point above the right shoulder (lower when the hero sits), stands behind it against the look, as
 * far as the way is clear, and looks along the look; it is never more than a little below that point, so a look up does not take it under the ground. `rig` is brought to the frame.
 */
export function cameraOf(place: Place, w: Walker, wanted: CameraMode, rig: Rig, dt: number, blockers: readonly Blocker[] = NO_BLOCKERS): CameraView {
  const [ax, az] = aheadOf(w.yaw);
  const flat = Math.cos(w.pitch);
  const look: Vec3 = [ax * flat, Math.sin(w.pitch), az * flat];
  const eye = eyeOf(w);
  const first = (): CameraView => ({ position: eye, target: [eye[0] + look[0] * LOOK_REACH, eye[1] + look[1] * LOOK_REACH, eye[2] + look[2] * LOOK_REACH], mode: "first", distance: 0, pivot: eye });
  if (wanted === "first") return first();
  const body = bodyOf(w);
  const top: Vec3 = [body.at[0], body.at[1] + CAMERA_PIVOT + (CAMERA_PIVOT_SEATED - CAMERA_PIVOT) * body.sat, body.at[2]];
  const [rx, rz] = rightOf(w.yaw);
  const side = clearWay(place, top, [rx, 0, rz], CAMERA_SIDE, blockers);
  const pivot: Vec3 = [top[0] + rx * side, top[1], top[2] + rz * side];
  const tilt = Math.min(w.pitch, CAMERA_UNDER);
  const back: Vec3 = [-ax * Math.cos(tilt), -Math.sin(tilt), -az * Math.cos(tilt)];
  const free = clearWay(place, pivot, back, rig.asked, blockers);
  const goal = Math.min(free, rig.asked);
  rig.distance = goal <= rig.distance ? goal : Math.min(goal, rig.distance + (goal - rig.distance) * (1 - Math.exp(-dt * CAMERA_RETURN)) + dt);
  rig.close = rig.close ? free < CAMERA_THIRD_AT : rig.distance < CAMERA_FIRST_AT;
  if (rig.close) {
    // when there is room again the camera comes out from the head, not from where it stood before
    rig.distance = Math.min(rig.distance, CAMERA_FIRST_AT);
    return first();
  }
  const position: Vec3 = [pivot[0] + back[0] * rig.distance, pivot[1] + back[1] * rig.distance, pivot[2] + back[2] * rig.distance];
  return { position, target: [position[0] + look[0] * LOOK_REACH, position[1] + look[1] * LOOK_REACH, position[2] + look[2] * LOOK_REACH], mode: "third", distance: rig.distance, pivot, side };
}
