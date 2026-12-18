import { FOV } from "./cameras";
import { PLATFORM_HALF } from "./layout";
import { GROUND_TOP, type Vec3 } from "./vocabulary";

/**
 * how the child moves the camera, as pure arithmetic with no `three` in it: moving the world along the ground, turning
 * the camera round what it looks at, coming nearer and farther, the keys that do these, and the borders none of them
 * may cross. the view (`view.ts`) holds the camera and the frame loop and asks these functions for the next pose.
 */

export const CAMERA_TOOLS = ["pan", "rotate"] as const;
/** `pan` moves the world along the ground under a finger or a mouse; `rotate` takes the camera round what it looks at */
export type CameraTool = (typeof CAMERA_TOOLS)[number];

/** the two kinds of screen that keep a tool of their own: the ones the child builds on, and the ones that hold a lesson or a house */
export const TOOL_SCREENS = ["build", "lesson"] as const;
export type ToolScreen = (typeof TOOL_SCREENS)[number];

/** the tool a screen has until the child chooses: the sandbox and the village move, the lesson and the house turn */
export const DEFAULT_TOOL: Record<ToolScreen, CameraTool> = { build: "pan", lesson: "rotate" };

export const isCameraTool = (x: unknown): x is CameraTool => x === "pan" || x === "rotate";

/** the data slot of the panel of tools: a key reaches the camera when the focus is on the world or inside this */
export const TOOLS_SLOT = "camera-tools";

/** the most a finger or a mouse may move, in pixels, and still make a tap and not a gesture of the camera */
export const TAP_PIXELS = 7;

/** how many blocks inside the edge of the platform the point the camera looks at must stay */
export const EDGE_MARGIN = 4;
/** the lowest the camera may be, in blocks above the ground */
export const CAMERA_FLOOR = 1;
/** one press of a key: the share of the distance to the target that the camera moves, the angle it turns, and the factor it comes nearer by */
export const KEY_MOVE_SHARE = 0.1;
export const KEY_TURN = Math.PI / 12;
export const KEY_ZOOM = 0.85;

export type Pose = { position: Vec3; target: Vec3 };
export type Size = { w: number; h: number };
export type Point = { x: number; y: number };

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => scale(a, 1 / Math.hypot(a[0], a[1], a[2]));
const UP: Vec3 = [0, 1, 0];

/** the ray from the camera through a point of the picture, as its start and way (the way is not of length one) */
export function rayThrough(pose: Pose, size: Size, point: Point): { origin: Vec3; way: Vec3 } {
  const forward = unit(sub(pose.target, pose.position));
  const right = unit(cross(forward, UP));
  const up = cross(right, forward);
  const tanV = Math.tan((FOV * Math.PI) / 360);
  const tanH = (tanV * size.w) / size.h;
  const across = (point.x / size.w) * 2 - 1;
  const down = 1 - (point.y / size.h) * 2;
  return { origin: pose.position, way: add(add(forward, scale(right, across * tanH)), scale(up, down * tanV)) };
}

/** the point of the ground under a point of the picture; null when the point is at or above the horizon, where the ray never lands */
export function groundAt(pose: Pose, size: Size, point: Point): Vec3 | null {
  const { origin, way } = rayThrough(pose, size, point);
  if (way[1] >= 0) return null;
  const reach = (GROUND_TOP - origin[1]) / way[1];
  if (reach <= 0) return null;
  return [origin[0] + way[0] * reach, GROUND_TOP, origin[2] + way[2] * reach];
}

/** the pose moved so that its target is inside the platform with the margin, and its camera is above the floor; nothing else about it changes */
export function clampPose(pose: Pose): Pose {
  const reach = PLATFORM_HALF - EDGE_MARGIN;
  const shiftX = Math.min(reach, Math.max(-reach, pose.target[0])) - pose.target[0];
  const shiftZ = Math.min(reach, Math.max(-reach, pose.target[2])) - pose.target[2];
  const lift = Math.max(0, GROUND_TOP + CAMERA_FLOOR - pose.position[1]);
  if (shiftX === 0 && shiftZ === 0 && lift === 0) return pose;
  const by: Vec3 = [shiftX, lift, shiftZ];
  return { position: add(pose.position, by), target: add(pose.target, by) };
}

/**
 * the pose that puts the point of the ground that was taken (`grab`) under a point of the picture: the camera and what it
 * looks at slide together along the ground, so the angle and the height stay as they were. when that point of the picture
 * is not on the ground (the horizon), the pose stays.
 */
export function panPose(pose: Pose, size: Size, grab: Vec3, point: Point): Pose {
  const under = groundAt(pose, size, point);
  if (!under) return pose;
  const by: Vec3 = [grab[0] - under[0], 0, grab[2] - under[2]];
  return clampPose({ position: add(pose.position, by), target: add(pose.target, by) });
}

/** the pose with the camera taken round the vertical line through what it looks at, by an angle; its height and its distance stay */
export function orbitPose(pose: Pose, angle: number): Pose {
  const from = sub(pose.position, pose.target);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const turned: Vec3 = [from[0] * cos + from[2] * sin, from[1], -from[0] * sin + from[2] * cos];
  return clampPose({ position: add(pose.target, turned), target: pose.target });
}

/** the pose with the camera nearer (factor under 1) or farther (over 1) on the line to what it looks at, by no less than `least` and no more than `most` */
export function zoomPose(pose: Pose, factor: number, least: number, most: number): Pose {
  const from = sub(pose.position, pose.target);
  const distance = Math.hypot(from[0], from[1], from[2]);
  if (distance === 0) return pose;
  const goal = Math.min(most, Math.max(least, distance * factor));
  return clampPose({ position: add(pose.target, scale(from, goal / distance)), target: pose.target });
}

/** the pose moved along the ground, forward and to the right, by shares of the distance to the target */
export function stepPose(pose: Pose, forward: number, right: number): Pose {
  const way = sub(pose.target, pose.position);
  const flat = Math.hypot(way[0], way[2]);
  if (flat === 0) return pose;
  const ahead: Vec3 = [way[0] / flat, 0, way[2] / flat];
  const aside: Vec3 = [-ahead[2], 0, ahead[0]];
  const distance = Math.hypot(...sub(pose.position, pose.target));
  const by = scale(add(scale(ahead, forward), scale(aside, right)), distance * KEY_MOVE_SHARE);
  return clampPose({ position: add(pose.position, by), target: add(pose.target, by) });
}

/** what a key of the camera does */
export type Command =
  | { kind: "move"; forward: number; right: number }
  | { kind: "turn"; angle: number }
  | { kind: "zoom"; factor: number }
  | { kind: "tool"; tool: CameraTool };

export type KeyLike = { key: string; code?: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean };

/**
 * the command a key gives, or null: the arrows move, Q and E turn, plus and minus come nearer and go farther, 1 and 2 choose
 * the tool. the letters are known by their place on the keyboard too, so they work in every layout. a key held with
 * control, command or alt is the browser's own and gives nothing.
 */
export function commandOf(event: KeyLike): Command | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const key = event.key;
  const code = event.code ?? "";
  if (key === "ArrowUp") return { kind: "move", forward: 1, right: 0 };
  if (key === "ArrowDown") return { kind: "move", forward: -1, right: 0 };
  if (key === "ArrowLeft") return { kind: "move", forward: 0, right: -1 };
  if (key === "ArrowRight") return { kind: "move", forward: 0, right: 1 };
  if (code === "KeyQ" || key.toLowerCase() === "q") return { kind: "turn", angle: -KEY_TURN };
  if (code === "KeyE" || key.toLowerCase() === "e") return { kind: "turn", angle: KEY_TURN };
  if (key === "+" || key === "=" || code === "NumpadAdd") return { kind: "zoom", factor: KEY_ZOOM };
  if (key === "-" || key === "_" || code === "NumpadSubtract") return { kind: "zoom", factor: 1 / KEY_ZOOM };
  if (key === "1" || code === "Digit1" || code === "Numpad1") return { kind: "tool", tool: "pan" };
  if (key === "2" || code === "Digit2" || code === "Numpad2") return { kind: "tool", tool: "rotate" };
  return null;
}

/** the pose a command gives from a pose; a tool command gives the same pose, the tool being the page's to change */
export function applyCommand(pose: Pose, command: Command, least: number, most: number): Pose {
  if (command.kind === "move") return stepPose(pose, command.forward, command.right);
  if (command.kind === "turn") return orbitPose(pose, command.angle);
  if (command.kind === "zoom") return zoomPose(pose, command.factor, least, most);
  return pose;
}

/** whether the keys of the camera are for what holds the focus: the world itself, or the panel of tools; not the field of an answer, nor a button of the task */
export function keysReach(target: EventTarget | null, world: Element): boolean {
  if (target === world) return true;
  return target instanceof Element && target.closest(`[data-slot="${TOOLS_SLOT}"]`) !== null;
}

/** whether a finger or a mouse that went down at one point and is now at another has moved far enough to be a gesture and no tap */
export const movedFar = (from: Point, to: Point): boolean => Math.hypot(to.x - from.x, to.y - from.y) >= TAP_PIXELS;

/**
 * what a one-finger gesture of a tool has done by now. a gesture that has not moved far is a tap, whatever the tool is; one
 * that has, moves the world with `pan` and turns the camera with `rotate` (the turning is the controls' own, so here it is
 * only named). `grab` is the point of the ground that was under the finger at the start.
 */
export type Gesture = { tool: CameraTool; start: Point; grab: Vec3 | null; active: boolean };
export type GestureResult = { tap: boolean; active: boolean; pose: Pose };

/** a gesture that has once moved far stays a gesture, even when the finger comes back to where it began */
export function gestureAt(gesture: Gesture, pose: Pose, size: Size, now: Point): GestureResult {
  const active = gesture.active || movedFar(gesture.start, now);
  if (!active) return { tap: true, active, pose };
  if (gesture.tool === "pan" && gesture.grab) return { tap: false, active, pose: panPose(pose, size, gesture.grab, now) };
  return { tap: false, active, pose };
}
