import { THIN_LEAST } from "./shapes";
import type { Anchor, AnchorSpot, Box3, Vec3 } from "./vocabulary";

/**
 * the four cameras and the maths to put a point on the screen the way the picture will. the numbers here are the
 * same ones the picture's camera is made from, so a test can say where a block lands on a phone without a canvas.
 */

export const CAMERA_NAMES = ["lesson", "house", "village", "sandbox", "example"] as const;
export type CameraName = (typeof CAMERA_NAMES)[number];

/** the vertical angle of view, in degrees */
export const FOV = 60;
/**
 * the planes of the depth buffer: the blocks stand a few blocks to a hundred from the camera and the hills far behind,
 * so the near plane is a whole block (the nearest a child may bring the camera is several) and the far plane is the
 * dome of the sky and no more. a near plane of a tenth would leave the buffer too coarse to tell two faces a hundredth
 * apart on the village camera
 */
export const NEAR = 1;
export const FAR = 600;
/** the bits of the depth buffer a phone may be counted on for, and the closest two faces of the scene may be to say apart */
export const DEPTH_BITS = 24;
export const MIN_GAP = 0.01;

/** the least step of depth the buffer tells apart at a distance from the camera */
export function depthStep(distance: number): number {
  return (distance * distance) / (NEAR * 2 ** DEPTH_BITS);
}

/** the thinnest a thing may be on the screen and still be drawn the same in every frame, in pixels */
export const THIN_PIXELS = 1.5;
/** how much a thin thing (a flower, a rail) may be made thicker when the camera is far, so it stays a pixel and a half, and in what steps (so it is not rewritten every frame) */
export const THIN_BOOST_MOST = 2.5;
const THIN_BOOST_STEP = 0.25;

/** how many pixels a block of the scene is across, at a distance from the camera, on a picture of the given height */
export function pixelsPerBlock(distance: number, height: number): number {
  return height / (2 * distance * Math.tan(radians(FOV) / 2));
}

/** how much thicker than drawn the thinnest things are made at this many pixels to a block, so that none is thinner than `THIN_PIXELS` (as far as `THIN_BOOST_MOST` reaches) */
export function thinBoost(perBlock: number): number {
  const need = THIN_PIXELS / (THIN_LEAST * perBlock);
  return Math.min(THIN_BOOST_MOST, Math.max(1, Math.ceil(need / THIN_BOOST_STEP) * THIN_BOOST_STEP));
}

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
  /** the boxes that must be wholly in the picture; the camera is as near as it can be with them in (each a range per axis, `Keep`) */
  keep: readonly Keep[];
  /** the camera comes in as near as the boxes allow, whatever the span says */
  tight?: boolean;
  /**
   * with what the picture names, the camera holds that and no more: the box of what stands and is going up now, with this
   * much room round it, and never a box smaller than `least` (a block alone does not fill the picture)
   */
  room?: { pad: Vec3; least: Vec3 };
  /**
   * the boxes are put in the middle of the part of the picture the bands leave free, and the camera comes in as near as that allows. without it the place stays at the middle of the
   * picture on the ground, and a tall thing under a wide band at the top kept the camera far away (the owner, 23.12.2026: on a phone held upright the example was tiny)
   */
  centre?: boolean;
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
    // the house camera holds the whole house the picture names, with room round it, and does not move while it is built
    // a little room round the house: the camera comes a little nearer than with [1.5, 1, 1.5] (the owner, 22.12.2026)
    room: { pad: [0.9, 0.6, 0.9], least: [7, 4, 7] },
  },
  village: {
    target: [0, 1.5, 0],
    yaw: 0.5,
    pitch: 0.5,
    tilt: 0.15,
    span: 30,
    spanV: 14,
    keep: [{ x: [-8, 8], y: [0.5, 3], z: [-4, 8] }],
    // the plots fill the width: the camera is as near as the plots with their signs allow
    room: { pad: [0.5, 0.5, 0.5], least: [4, 2, 4] },
  },
  sandbox: { target: [0, 2, 0], yaw: 0.35, pitch: 0.5, tilt: 0.12, span: 16, spanV: 12, keep: [{ x: [-6, 6], y: [0.5, 8], z: [-2, 2] }] },
  // the tab "Пример" of the sandbox: close to the example shown, so its blocks are large; the whole of it with a little room, and clear of the line over the picture and of the buttons
  // of the steps, which the page keeps as bands (`keepBands`). the owner, 23.12.2026: the blocks were small and a tower went out of the picture
  // it looks a little less from the side (yaw 0.25, was 0.35): what stands at the left of a wide row was far from it, and its numbers small on a phone
  example: { target: [0, 1, 0], yaw: 0.25, pitch: 0.45, tilt: 0.08, span: 10, spanV: 8, keep: [{ x: [-4, 4], y: [0.5, 3], z: [-2, 2] }], tight: true, room: { pad: [0.25, 0.15, 0.25], least: [7, 2, 1] }, centre: true },
  // the room round each part is small: the camera holds a step part by part (`cameraFor` with parts), and a larger room kept a phone's numbers too small to read (the owner, 23.12.2026).
  // the least box is large, so a step of a few things is not looked at from twice as near as the step before it: the camera glides, it does not leap in and out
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

/** the share of the picture's width and height that is kept clear on each side, over the margins: where the panel of camera tools lies on it */
export type Reserve = { left: number; right: number; top: number; bottom: number };
const NO_RESERVE: Reserve = { left: 0, right: 0, top: 0, bottom: 0 };

/** the side, in pixels, of the band the panel of tools takes at the edge of the world: a button no smaller than a finger with its label, and the gap round it (the kit's sheet gives the panel this room) */
export const TOOLS_BAND = 80;
/** the width of the page, in pixels, up to which the panel of tools stands in a column at the right edge and not in a row along the bottom (the kit's narrow screen) */
export const NARROW_PAGE = 899;
/** the cameras of the lesson and the house keep what is done clear of the panel of tools */
const TOOLED: readonly CameraName[] = ["lesson", "house"];

/** the room the panel of tools takes on a picture of the given size: a column at the right on a narrow page, a row along the bottom on a wide one; none for the cameras that hold no task */
export function toolsReserve(name: CameraName, width: number, height: number, narrow: boolean): Reserve {
  if (!TOOLED.includes(name) || width <= 0 || height <= 0) return NO_RESERVE;
  return narrow ? { ...NO_RESERVE, right: TOOLS_BAND / width } : { ...NO_RESERVE, bottom: TOOLS_BAND / height };
}

/** bands at the edges of the picture, in pixels, that the page lays its own things over (the line of the example at the top, the buttons of the steps at the foot) */
export type Bands = { left: number; right: number; top: number; bottom: number };
export const NO_BANDS: Bands = { left: 0, right: 0, top: 0, bottom: 0 };
/** the most of the width or the height the bands and the panel of tools together may take */
const BANDS_MOST = 0.7;

/** the room of the panel of tools and the page's bands together, as shares of a picture of the given size: each side the larger of the two */
export function withBands(reserve: Reserve, bands: Bands, width: number, height: number): Reserve {
  if (width <= 0 || height <= 0) return reserve;
  const shares = {
    left: Math.max(reserve.left, bands.left / width),
    right: Math.max(reserve.right, bands.right / width),
    top: Math.max(reserve.top, bands.top / height),
    bottom: Math.max(reserve.bottom, bands.bottom / height),
  };
  // a picture too small for its bands still shows something: the bands of a side never take more than most of it
  const across = shares.left + shares.right;
  const down = shares.top + shares.bottom;
  const x = across > BANDS_MOST ? BANDS_MOST / across : 1;
  const y = down > BANDS_MOST ? BANDS_MOST / down : 1;
  return { left: shares.left * x, right: shares.right * x, top: shares.top * y, bottom: shares.bottom * y };
}

/** whether every corner of the boxes lands inside the picture, with the margins left */
function holds(keep: readonly Keep[], pose: CameraPose, aspect: number, reserve: Reserve): boolean {
  const screen = screenOf(pose, aspect, 1);
  for (const box of keep) {
    for (const x of box.x) {
      for (const y of box.y) {
        for (const z of box.z) {
          const spot = screen([x, y, z]);
          if (!spot) return false;
          const across = spot.x / aspect;
          if (across < MARGIN_X + reserve.left || across > 1 - MARGIN_X - reserve.right || spot.y < MARGIN_Y + reserve.top || spot.y > 1 - MARGIN_Y - reserve.bottom) return false;
        }
      }
    }
  }
  return true;
}

/** the least distance at which the boxes are wholly in a picture of the given width over height */
function nearestFit(p: Preset, aspect: number, reserve: Reserve): number {
  let near = FIT_NEAREST;
  let far = FIT_FARTHEST;
  for (let i = 0; i < FIT_STEPS; i++) {
    const mid = (near + far) / 2;
    if (holds(p.keep, poseAt(p, mid), aspect, reserve)) far = mid;
    else near = mid;
  }
  return far;
}

/** the preset with what the picture names added to its boxes (the building with its roof, the garden, the fence, the plots), and its place moved to the middle of them all on the ground */
function withNamed(p: Preset, named: Keep | null | undefined, parts?: readonly Keep[] | null): Preset {
  if (!named) return p;
  if (p.room) {
    const { pad, least } = p.room;
    const middle = (axis: "x" | "z"): number => (named[axis][0] + named[axis][1]) / 2;
    const grow = (box: Keep): Keep => ({ x: [box.x[0] - pad[0], box.x[1] + pad[0]], y: [box.y[0], box.y[1] + pad[1]], z: [box.z[0] - pad[2], box.z[1] + pad[2]] });
    const floor: Keep = { x: [middle("x") - least[0] / 2, middle("x") + least[0] / 2], y: [named.y[0], named.y[0] + least[1]], z: [middle("z") - least[2] / 2, middle("z") + least[2] / 2] };
    // with its parts (each thing and each sign of a scene) the camera holds them and not the corners of the box round them all: a tall tower at the back and a low row in front
    // left the box's empty front top corner far over the picture, and the camera far away (the owner, 23.12.2026: on a phone the numbers could not be read)
    const keep = parts && parts.length > 0 ? [...parts.map(grow), floor] : [grow(named), floor];
    const across = (axis: "x" | "z"): number => (Math.min(...keep.map((k) => k[axis][0])) + Math.max(...keep.map((k) => k[axis][1]))) / 2;
    return { ...p, keep, tight: true, target: [across("x"), p.target[1], across("z")] };
  }
  const keep = [...p.keep, named];
  const across = (axis: "x" | "z"): number => (Math.min(...keep.map((k) => k[axis][0])) + Math.max(...keep.map((k) => k[axis][1]))) / 2;
  return { ...p, keep, target: [across("x"), p.target[1], across("z")] };
}

/** the side the camera looks from, in the words of a preset: the yaw round the vertical, and the pitch above the ground (the player turned the camera there) */
export type Side = { yaw: number; pitch: number };

/** the side a camera at `position` looking at `target` looks from, in the words of the preset `name` (its pitch is the way it looks turned back down by the preset's tilt) */
export function sideOf(name: CameraName, position: Vec3, target: Vec3): Side {
  const d = sub(position, target);
  const length = Math.hypot(d[0], d[1], d[2]) || 1;
  return { yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(Math.max(-1, Math.min(1, d[1] / length))) + PRESETS[name].tilt };
}

/**
 * where the camera stands and what it looks at, so the preset's boxes, and the box of what the picture names when it is
 * given, are wholly in a picture of the given width over height, and clear of the part the reserve names. with a side, it
 * looks from that side (the one the player turned it to) and not from the preset's
 */
export function cameraFor(name: CameraName, aspect: number, named?: Keep | null, reserve: Reserve = NO_RESERVE, side: Side | null = null, parts?: readonly Keep[] | null): CameraPose {
  const p = { ...withNamed(PRESETS[name], named, parts), ...(side ?? {}) };
  const tanV = Math.tan(radians(FOV) / 2);
  if (p.centre) return centred(p, aspect, reserve);
  const fit = nearestFit(p, aspect, reserve);
  const distance = p.tight ? fit : Math.max(fit, p.span / (2 * tanV * aspect), p.spanV / (2 * tanV));
  return poseAt(p, distance);
}

/** how many times the place is moved to the middle of the free part and the camera brought in again; each time the boxes land nearer the middle */
const CENTRE_ROUNDS = 5;

/** the pose that holds the boxes in the middle of the part of the picture the reserve leaves free, as near as they fit (a preset with `centre`) */
function centred(preset: Preset, aspect: number, reserve: Reserve): CameraPose {
  const ys = preset.keep.flatMap((k) => k.y);
  let p: Preset = { ...preset, target: [preset.target[0], (Math.min(...ys) + Math.max(...ys)) / 2, preset.target[2]] };
  let distance = nearestFit(p, aspect, reserve);
  const tanV = Math.tan(radians(FOV) / 2);
  for (let round = 0; round < CENTRE_ROUNDS; round++) {
    const pose = poseAt(p, distance);
    const screen = screenOf(pose, aspect, 1);
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    let depth = 0;
    let corners = 0;
    for (const box of p.keep)
      for (const x of box.x)
        for (const y of box.y)
          for (const z of box.z) {
            const spot = screen([x, y, z]);
            if (!spot) continue;
            left = Math.min(left, spot.x / aspect);
            right = Math.max(right, spot.x / aspect);
            top = Math.min(top, spot.y);
            bottom = Math.max(bottom, spot.y);
            depth += spot.depth;
            corners++;
          }
    if (!corners) break;
    depth /= corners;
    // the boxes are moved on the screen by the share each way that puts their middle at the middle of the free part
    const dx = (MARGIN_X + reserve.left + 1 - MARGIN_X - reserve.right) / 2 - (left + right) / 2;
    const dy = (MARGIN_Y + reserve.top + 1 - MARGIN_Y - reserve.bottom) / 2 - (top + bottom) / 2;
    const forward = unit(sub(pose.target, pose.position));
    const side = unit(cross(forward, UP));
    const up = cross(side, forward);
    // the camera goes the other way: to move a thing right on the screen, the camera goes left
    const across = -dx * 2 * tanV * aspect * depth;
    const along = dy * 2 * tanV * depth;
    p = { ...p, target: [p.target[0] + side[0] * across + up[0] * along, p.target[1] + side[1] * across + up[1] * along, p.target[2] + side[2] * across + up[2] * along] };
    distance = nearestFit(p, aspect, reserve);
  }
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
