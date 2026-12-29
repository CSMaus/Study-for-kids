import type * as THREE from "three";
import type { GrassGround } from "./grass";
import type { Box3, Vec3 } from "./vocabulary";

/**
 * what a guest of the world is: a part of the scene that the world does not make and does not know the words of (the castle
 * seen from outside, a dragon), the camera that a walk drives, and a whole scene of its own that the world's one frame loop
 * draws in the place of the world (a room of the castle). the world takes all three through its page and imports none of them:
 * it stays free of the rest of the app (src/test/boundaries.ts). a guest draws in the world's one loop and never starts one.
 */

/** one frame of the loop, as a guest is told it */
export type Tick = {
  /** the story's time in seconds; it stands when the story stands */
  time: number;
  /** the length of this frame in seconds (never more than the loop's cap) */
  dt: number;
  /** nothing is to move: less motion, a pause, a hidden tab. a guest stands in its quiet pose */
  still: boolean;
  /** the night, 0 by day to 1 by night, as the world's own sky has it now (it eases between the two) */
  night: number;
  /** blocks of the world's own picture are still growing in or going away (what the child built is not yet as it will stand); none said is none growing */
  growing?: boolean;
};

/** a flat piece of the ground, in blocks of the world: x from x0 to x1, z from z0 to z1 */
export type Rect = { x0: number; x1: number; z0: number; z1: number };

/** whether a point of the ground is inside the ground of a guest (the edge is not inside) */
export function insideRects(rects: readonly Rect[], x: number, z: number): boolean {
  return rects.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
}

/** whether a piece of ground shares ground with a guest */
export function touchesRects(rects: readonly Rect[], f: Rect): boolean {
  return rects.some((r) => f.x0 < r.x1 && f.x1 > r.x0 && f.z0 < r.z1 && f.z1 > r.z0);
}

/** whether a box centred at (x, z) with a width and a depth shares ground with a guest: a puff of cloud over a tower */
export function overRects(rects: readonly Rect[], x: number, z: number, w: number, d: number): boolean {
  return touchesRects(rects, { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
}
/** how far a flat thing with its middle at x, z is from the nearest of the rects: 0 when it is over one */
export function awayFromRects(rects: readonly Rect[], x: number, z: number, w: number, d: number): number {
  let least = Infinity;
  for (const r of rects) least = Math.min(least, Math.hypot(Math.max(0, r.x0 - x - w / 2, x - w / 2 - r.x1), Math.max(0, r.z0 - z - d / 2, z - d / 2 - r.z1)));
  return least;
}

/** the least box that holds all the boxes given (none left out); null when none is given */
export function unionBoxes(boxes: readonly (Box3 | null | undefined)[]): Box3 | null {
  const list = boxes.filter((b): b is Box3 => Boolean(b));
  if (list.length === 0) return null;
  const span = (axis: "x" | "y" | "z"): readonly [number, number] => [Math.min(...list.map((b) => b[axis][0])), Math.max(...list.map((b) => b[axis][1]))];
  return { x: span("x"), y: span("y"), z: span("z") };
}

export type Guest = {
  id: string;
  /** a group of the three.js scene; the world adds it to its scene and takes it away */
  object: THREE.Object3D;
  /** the ground the guest stands on: no tree or bush of the world stands in it, no animal walks in it, no cloud passes over it */
  footprints: readonly Rect[];
  /** more ground the animals keep off, and nothing else does (the site of a castle before it is built, where plants may stand and clouds pass but a child walks); left out, none */
  keepOut?: readonly Rect[];
  /** the box the camera holds in the picture with what the picture names (the example of the sandbox); left out, none */
  holds?: Box3;
  /** the parts of what it holds (each thing and each number of a step): the camera holds these, not the corners of the box round them (cameras.ts, `cameraFor`) */
  holdParts?: readonly Box3[];
  /**
   * where the blades of grass grow on the guest's ground (grass.ts): lawns it lays and the ground it covers. the world asks each frame and makes its picture of the grass again only
   * when another object is given, so the guest gives the same one until its ground changed. left out, no grass grows on the guest's footprints
   */
  grass?(): GrassGround;
  /**
   * lamps of the guest that are off (not visible) most of the time and lit now and then (the fire of the dragon by the field of a house): the world makes the shaders of what it shows
   * with them lit too, ahead (view.ts, `prepare`), so the first time one is lit nothing is made in that frame. left out, none
   */
  lamps?: readonly THREE.Light[];
  /** its great walls as boxes with no opening in them, in the blocks of the world: what stands wholly behind one is not drawn (hidden.ts). asked each frame; left out, none */
  walls?(): readonly Box3[];
  /** called each frame; true when something of the guest moves, so the frame is drawn though nothing else changed */
  advance(tick: Tick): boolean;
  dispose(): void;
};

/**
 * where a driver puts the camera in a frame; `near` and `far` are its own (a walk needs a nearer plane than the world's); `haze`: how many times farther than on the ground the haze begins and
 * ends (a camera that goes high over the world sees it clear and not white), 1 when it is left out
 */
export type DriverFrame = { position: Vec3; target: Vec3; near: number; far: number; fov?: number; haze?: number; moving: boolean };

/** whoever leads the camera for a time: the fly-round of the castle with its own bounds, the walk with its own near plane. the controls of the world stand while a driver leads */
export type Driver = {
  frame(tick: Tick, aspect: number): DriverFrame;
  /** just before the frame's one drawing, with the renderer of the page (the small map of the walk lays a square of its picture there, which the drawing then covers) */
  beforeDraw?(renderer: THREE.WebGLRenderer): void;
};

/**
 * a scene of its own that the world's loop draws, with its own camera, in the place of the world's scene (a room of the castle).
 * the world keeps the one `renderer.render`: it only chooses what it is given. while a stage is shown the pixel density is held
 * to `pixelRatioMax`, and the output is not converted when `raw` is set, which keeps a scene made in the old way of three.js
 * (colours as they are written, no conversion) as it was seen.
 */
export type Stage = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  pixelRatioMax: number;
  raw: boolean;
  /** the canvas it may listen to (its own controls), the call that asks for one drawing, and the renderer of the page, for a stage that sends things to the screen ahead of the frame that shows them */
  attach(canvas: HTMLCanvasElement, redraw: () => void, renderer?: THREE.WebGLRenderer): void;
  /** the size of the canvas, and how much of it a dialogue covers at the right and at the foot: the scene is framed for what is left free */
  resize(width: number, height: number, coveredRight?: number, coveredFoot?: number): void;
  /** true when something moves, so the frame is drawn though nothing else changed */
  advance(tick: Tick): boolean;
  /** just before the frame's one drawing of the stage, with the renderer of the page (the driver that leads the stage is told it, as `Driver.beforeDraw`) */
  beforeDraw?(renderer: THREE.WebGLRenderer): void;
  detach(): void;
};
