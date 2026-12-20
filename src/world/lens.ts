import type { Quality } from "./quality";
import type { Vec3 } from "./vocabulary";

/**
 * the lens of a picture that is looked at and not played in (the ground of a start screen): one point of the world is sharp, with a band of depth before and behind it, and what is nearer
 * or farther than the band is blurred the more the farther from it it lies, up to a most. a page asks for it through the world (`lens` of World.tsx); no page that does not ask pays
 * for it or changes by a point. nothing here reads three.js: the numbers are the page's, and the pass that draws with them is lensPass.ts, whose shader counts the same blur as `blurOf`.
 */
export type Lens = {
  /** the point of the world that is sharp: the depth of the sharp plane is the depth of this point from the camera, so it follows a camera that moves */
  at: Vec3;
  /** how far before and behind that plane everything is still sharp, in blocks */
  band: number;
  /** the blocks over which the blur grows from none to the most, on the near side of the band and on the far side */
  near: number;
  far: number;
  /** the radius of the widest blur, as a share of the height of the picture */
  most: number;
  /** the share of the most that the far side comes to (the near side comes to all of it): what is far is small on the screen and is lost in a blur as wide as that of a branch near the camera */
  farShare: number;
};

/** the depth of a point from a camera: how far in front of the camera it lies along the line the camera looks along */
export function depthOf(position: Vec3, target: Vec3, point: Vec3): number {
  const forward: Vec3 = [target[0] - position[0], target[1] - position[1], target[2] - position[2]];
  const length = Math.hypot(forward[0], forward[1], forward[2]) || 1;
  return ((point[0] - position[0]) * forward[0] + (point[1] - position[1]) * forward[1] + (point[2] - position[2]) * forward[2]) / length;
}

/** the blur of what lies at a depth, as a share of the widest blur, 0 to 1: none inside the band round the sharp depth, then growing evenly with the distance from the band */
export function blurOf(depth: number, sharp: number, lens: Lens): number {
  const off = Math.abs(depth - sharp) - lens.band;
  if (off <= 0) return 0;
  return depth < sharp ? Math.min(1, off / lens.near) : Math.min(1, off / lens.far) * lens.farShare;
}

/** the radius of the widest blur in points of the screen, for a picture this many points high */
export function mostOf(lens: Lens, height: number): number {
  return lens.most * height;
}

/** a quality that draws fewer points than the page has is a low one: the lens is left out, and the picture is drawn as it is */
export function lensAllowed(quality: Quality | null): boolean {
  return quality === null || quality.pixelRatio >= 1;
}
