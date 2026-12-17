import type { Anchor, AnchorSpot, Box3, Vec3 } from "./vocabulary";

/**
 * the four cameras and the maths to put a point on the screen the way the picture will. the numbers here are the
 * same ones the picture's camera is made from, so a test can say where a block lands on a phone without a canvas.
 */

export const CAMERA_NAMES = ["lesson", "house", "village", "sandbox"] as const;
export type CameraName = (typeof CAMERA_NAMES)[number];

/** the vertical angle of view, in degrees */
export const FOV = 60;
export const NEAR = 0.1;
export const FAR = 600;

/** a box of ground and what stands on it, as the range of x, y and z that must stay in the picture */
export type Keep = Box3;

type Preset = {
  /** the place the camera is for; it stands as far from it, at this yaw and pitch, as the preset's room asks */
  target: Vec3;
  /** how far round the vertical axis from the direction of the viewer, in radians */
  yaw: number;
  /** how far above the ground the camera looks down at the target, in radians */
  pitch: number;
  /** how far the way it looks is turned up from that, so the horizon, the mountains and the sky come into the top of the picture and the place sits lower */
  tilt: number;
  /** the width of ground that must fit across the picture, and the height of it */
  span: number;
  spanV: number;
  /** the boxes that must be wholly in the picture; the camera is as near as it can be with them in */
  keep: readonly Keep[];
  /** the camera comes in as near as the boxes allow, whatever the span says */
  tight?: boolean;
};

export const PRESETS: Record<CameraName, Preset> = {
  // close to the frames: both frames, and the blocks and chests beside them, fill the width and no more
  lesson: { target: [0, 0.9, 1.6], yaw: 0.28, pitch: 0.46, tilt: 0.08, span: 13, spanV: 8, keep: [{ x: [-5.5, 5.5], y: [0.5, 2], z: [-0.5, 4.5] }], tight: true },
  house: {
    target: [0, 2, 1.5],
    yaw: 0.55,
    pitch: 0.46,
    tilt: 0.12,
    span: 17,
    spanV: 9,
    keep: [
      { x: [-3.5, 3.5], y: [0.5, 8], z: [-2.5, 2.5] },
      { x: [-7.5, 7.5], y: [0.5, 2], z: [2, 7.5] },
    ],
  },
  village: { target: [0, 1.5, 0], yaw: 0.5, pitch: 0.5, tilt: 0.15, span: 30, spanV: 14, keep: [{ x: [-8, 8], y: [0.5, 3], z: [-4, 8] }] },
  sandbox: { target: [0, 2, 0], yaw: 0.35, pitch: 0.5, tilt: 0.12, span: 16, spanV: 12, keep: [{ x: [-6, 6], y: [0.5, 8], z: [-2, 2] }] },
};

export type CameraPose = { position: Vec3; target: Vec3; fov: number; distance: number; minDistance: number; maxDistance: number };

/** how near and how far a child may bring the camera, as a share of its home distance */
export const NEAREST_SHARE = 0.35;
export const FARTHEST_SHARE = 2;

/** how much of the picture's width and height is left empty round the boxes a camera keeps in */
export const MARGIN_X = 0.03;
export const MARGIN_Y = 0.04;
const FIT_STEPS = 48;
const FIT_NEAREST = 1;
const FIT_FARTHEST = 600;

const radians = (degrees: number): number => (degrees * Math.PI) / 180;

/** the pose of a preset at a distance from its place: the camera looks at a point turned up from the place by the tilt */
function poseAt(p: Preset, distance: number): CameraPose {
  const flat = Math.cos(p.pitch) * distance;
  const position: Vec3 = [p.target[0] + Math.sin(p.yaw) * flat, p.target[1] + Math.sin(p.pitch) * distance, p.target[2] + Math.cos(p.yaw) * flat];
  const look = p.pitch - p.tilt;
  const aim: Vec3 = [position[0] - Math.sin(p.yaw) * Math.cos(look) * distance, position[1] - Math.sin(look) * distance, position[2] - Math.cos(p.yaw) * Math.cos(look) * distance];
  return { position, target: aim, fov: FOV, distance, minDistance: distance * NEAREST_SHARE, maxDistance: distance * FARTHEST_SHARE };
}

/** whether every corner of the boxes lands inside the picture, with the margins left */
function holds(keep: readonly Keep[], pose: CameraPose, aspect: number): boolean {
  const screen = screenOf(pose, aspect, 1);
  for (const box of keep) {
    for (const x of box.x) {
      for (const y of box.y) {
        for (const z of box.z) {
          const spot = screen([x, y, z]);
          if (!spot) return false;
          const across = spot.x / aspect;
          if (across < MARGIN_X || across > 1 - MARGIN_X || spot.y < MARGIN_Y || spot.y > 1 - MARGIN_Y) return false;
        }
      }
    }
  }
  return true;
}

/** the least distance at which the boxes are wholly in a picture of the given width over height */
function nearestFit(p: Preset, aspect: number): number {
  let near = FIT_NEAREST;
  let far = FIT_FARTHEST;
  for (let i = 0; i < FIT_STEPS; i++) {
    const mid = (near + far) / 2;
    if (holds(p.keep, poseAt(p, mid), aspect)) far = mid;
    else near = mid;
  }
  return far;
}

/** the preset with what the picture names added to its boxes (the building with its roof, the garden, the fence, the plots), and its place moved to the middle of them all on the ground */
function withNamed(p: Preset, named: Keep | null | undefined): Preset {
  if (!named) return p;
  const keep = [...p.keep, named];
  const across = (axis: "x" | "z"): number => (Math.min(...keep.map((k) => k[axis][0])) + Math.max(...keep.map((k) => k[axis][1]))) / 2;
  return { ...p, keep, target: [across("x"), p.target[1], across("z")] };
}

/**
 * where the camera stands and what it looks at, so the preset's boxes, and the box of what the picture names when it is
 * given, are wholly in a picture of the given width over height
 */
export function cameraFor(name: CameraName, aspect: number, named?: Keep | null): CameraPose {
  const p = withNamed(PRESETS[name], named);
  const tanV = Math.tan(radians(FOV) / 2);
  const fit = nearestFit(p, aspect);
  const distance = p.tight ? fit : Math.max(fit, p.span / (2 * tanV * aspect), p.spanV / (2 * tanV));
  return poseAt(p, distance);
}

/** a circle on the screen: its middle and its radius, in pixels from the top left */
export type Disc = { x: number; y: number; r: number };
/** where a ball of the given width, in world units, centred on a point, lands on the screen; null when it is behind the camera */
export type Projector = (at: Vec3, width: number) => Disc | null;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const n = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / n, a[1] / n, a[2] / n];
};

const UP: Vec3 = [0, 1, 0];

/** a point on the screen, in pixels from the top left, and how far it is from the camera along the way it looks */
export type Spot = { x: number; y: number; depth: number };
export type Screen = (at: Vec3) => Spot | null;

/** where a point lands on a picture of the given size in pixels, for a pose */
export function screenOf(pose: CameraPose, width: number, height: number): Screen {
  const forward = unit(sub(pose.target, pose.position));
  const right = unit(cross(forward, UP));
  const up = cross(right, forward);
  const tanV = Math.tan(radians(pose.fov) / 2);
  const tanH = (tanV * width) / height;
  return (at) => {
    const v = sub(at, pose.position);
    const depth = dot(v, forward);
    if (depth <= NEAR) return null;
    return {
      x: ((dot(v, right) / (depth * tanH)) * 0.5 + 0.5) * width,
      y: (0.5 - (dot(v, up) / (depth * tanV)) * 0.5) * height,
      depth,
    };
  };
}

/** the projection of a pose onto a picture of the given size in pixels */
export function makeProjector(pose: CameraPose, width: number, height: number): Projector {
  const screen = screenOf(pose, width, height);
  const tanV = Math.tan(radians(pose.fov) / 2);
  return (at, size) => {
    const spot = screen(at);
    return spot ? { x: spot.x, y: spot.y, r: (size / 2 / (spot.depth * tanV)) * (height / 2) } : null;
  };
}

/** where each of the anchors lands on a picture of the given size, and whether it is in front of the camera and inside the picture */
export function anchorSpots(pose: CameraPose, width: number, height: number, anchors: readonly Anchor[]): AnchorSpot[] {
  const screen = screenOf(pose, width, height);
  return anchors.map((anchor) => {
    const spot = screen(anchor.at);
    if (!spot) return { id: anchor.id, x: 0, y: 0, visible: false };
    const visible = spot.x >= 0 && spot.x <= width && spot.y >= 0 && spot.y <= height;
    return { id: anchor.id, x: spot.x, y: spot.y, visible };
  });
}

/** the projector of a camera at its home pose */
export function projectorFor(name: CameraName, width: number, height: number, named?: Keep | null): Projector {
  return makeProjector(cameraFor(name, width / height, named), width, height);
}
