import type { Guest, Tick } from "@/world/guest";
import type { Lens } from "@/world/lens";
import { DRAGON_PERCH, PART_IDS, type PartId, type Vec3 } from "../outer/castle/data";
import { inWorld } from "../outer/castle/focus";
import type { Pose } from "./frame";

/**
 * the picture behind the start screen of the game: the castle that is built whole, with the dragon on its tower, seen from one place chosen for the look of it, through a lens that keeps
 * the castle sharp and blurs what is nearer and farther (world/lens.ts). the book of the menu lies over the middle of the window, so the place of the camera is counted from the window:
 * the dragon is put in the middle of the strip that is clear above the book, whatever the shape of the window, and as large as that strip lets it be. nothing here draws or keeps a value:
 * the numbers of the look are named here, and the camera's place is a function of the window and of the time.
 */

/** the castle of the title picture: every part stands, whatever the child has built, because the dragon comes with the last of them and is to be seen */
export const TITLE_PARTS: readonly PartId[] = PART_IDS;

/** the window the picture is drawn in, in points of the page, and how many of them are clear above the book of the menu */
export type TitleFrame = { width: number; height: number; clear: number };

const DEGREE = Math.PI / 180;

export const TITLE = {
  /** the field of the camera, top to bottom, in degrees: a long lens, which brings the towers together and makes the blur of the distance read as a lens's */
  field: 30,
  planes: { near: 0.5, far: 600 },
  /** the side the castle is seen from: this far round from the south (the gate) toward the east, in degrees */
  side: 12,
  /** how high over the ground the camera stands, in blocks */
  eye: 36,
  /** the middle of the dragon over the straw it sits on, and the box that holds it in any of its states of rest (half its width, its height), in blocks */
  dragon: { lift: 3, half: 4.2, height: 6 },
  /** how many points of the page a block is at the dragon, as a share of the points clear above the book; and the least and the most the camera stands from the dragon, in blocks */
  points: 0.12,
  nearest: 102,
  farthest: 135,
  /** where the dragon is put when the book leaves no strip to speak of: not higher in the window than this share of the half of it */
  highest: 0.86,
  lowest: 0.5,
  /** the camera sways round the dragon by this many degrees each way and comes nearer by this share, one sway in this many seconds */
  sway: { turn: 2.4, dolly: 0.03, seconds: 46 },
} as const;

/** the point of the dragon that the camera holds in its place in the window, in the blocks of the world */
export const TITLE_DRAGON: Vec3 = inWorld([DRAGON_PERCH.at[0], DRAGON_PERCH.at[1] + TITLE.dragon.lift, DRAGON_PERCH.at[2]]);

/** the lens of the title picture: sharp at the dragon and through the depth of the castle; the village and the wood near the camera, and the land behind the castle, are blurred */
export const TITLE_LENS: Lens = { at: TITLE_DRAGON, band: 26, near: 18, far: 55, most: 0.014, farShare: 0.85 };

const clamp = (v: number, low: number, high: number): number => Math.min(high, Math.max(low, v));

/**
 * a guest of the title picture that, while the picture stands at its first moment (`standing`), is told that moment and no other: no time has passed and it is in its moving pose, not
 * its quiet one. the picture kept of that moment and the live one let go from it then show the same, and the live one moves on from there (TitleView.tsx)
 */
export function atFirstMoment(guest: Guest, standing: () => boolean): Guest {
  const first = (tick: Tick): Tick => ({ ...tick, time: 0, dt: 0, still: false });
  // the ground the guest gives the grass of the world is asked of the guest itself each time, as it changes when the castle is built
  const grass = guest.grass ? { grass: () => (guest.grass as NonNullable<Guest["grass"]>).call(guest) } : {};
  return { id: guest.id, object: guest.object, footprints: guest.footprints, keepOut: guest.keepOut, holds: guest.holds, ...grass, advance: (tick) => guest.advance(standing() ? first(tick) : tick), dispose: () => guest.dispose() };
}

/** how far the camera has swayed at a time of the world, -1 to 1; a world that stands is asked for the time 0 and has not swayed */
export function swayAt(time: number): number {
  return Math.sin((time / TITLE.sway.seconds) * Math.PI * 2);
}

/**
 * where the camera stands for a window: on the chosen side of the dragon, at a distance that makes the dragon as large as the strip above the book lets it be, and turned down from the
 * dragon just so far that the dragon lies in the middle of that strip. the camera does not lean, so the dragon is in the middle of the window from side to side
 */
export function titlePose(frame: TitleFrame, sway: number = 0): Pose {
  const half = Math.tan((TITLE.field * DEGREE) / 2);
  const height = Math.max(1, frame.height);
  const clear = clamp(frame.clear, 0, height / 2);
  const points = Math.max(1, clear * TITLE.points);
  const distance = clamp(height / (2 * half * points), TITLE.nearest, TITLE.farthest) * (1 - TITLE.sway.dolly * sway);
  const rise = TITLE_DRAGON[1] - TITLE.eye;
  const flat = Math.sqrt(Math.max(1, distance * distance - rise * rise));
  const side = (TITLE.side + TITLE.sway.turn * sway) * DEGREE;
  const position: Vec3 = [TITLE_DRAGON[0] + Math.sin(side) * flat, TITLE.eye, TITLE_DRAGON[2] + Math.cos(side) * flat];
  // how high in the window the dragon is to lie, from the middle (0) to the top edge (1): the middle of the clear strip
  const up = clamp(1 - clear / height, TITLE.lowest, TITLE.highest);
  // the camera looks lower than the dragon by the angle that puts the dragon there
  const tilt = Math.atan2(rise, flat) - Math.atan(up * half);
  const reach = Math.cos(tilt) * distance;
  return { position, target: [position[0] - Math.sin(side) * reach, position[1] + Math.sin(tilt) * distance, position[2] - Math.cos(side) * reach] };
}

/** where a point of the world lies in the window as the camera of a pose sees it, in points of the page from the top left corner, and how deep it lies from the camera */
export function titleSpot(point: Vec3, pose: Pose, frame: TitleFrame): { x: number; y: number; depth: number } {
  const f: Vec3 = [pose.target[0] - pose.position[0], pose.target[1] - pose.position[1], pose.target[2] - pose.position[2]];
  const length = Math.hypot(f[0], f[1], f[2]) || 1;
  const forward: Vec3 = [f[0] / length, f[1] / length, f[2] / length];
  const flat = Math.hypot(forward[0], forward[2]) || 1;
  // the camera's right lies flat, and its up is right x forward
  const right: Vec3 = [-forward[2] / flat, 0, forward[0] / flat];
  const above: Vec3 = [right[1] * forward[2] - right[2] * forward[1], right[2] * forward[0] - right[0] * forward[2], right[0] * forward[1] - right[1] * forward[0]];
  const d: Vec3 = [point[0] - pose.position[0], point[1] - pose.position[1], point[2] - pose.position[2]];
  const depth = d[0] * forward[0] + d[1] * forward[1] + d[2] * forward[2];
  const half = Math.tan((TITLE.field * DEGREE) / 2);
  const across = (d[0] * right[0] + d[1] * right[1] + d[2] * right[2]) / (depth * half);
  const along = (d[0] * above[0] + d[1] * above[1] + d[2] * above[2]) / (depth * half);
  return { x: frame.width / 2 + (across * frame.height) / 2, y: frame.height / 2 - (along * frame.height) / 2, depth };
}

/** the corners of the box that holds the dragon on its perch, in the blocks of the world */
export function titleDragonBox(): Vec3[] {
  const [x, y, z] = inWorld(DRAGON_PERCH.at);
  const out: Vec3[] = [];
  for (const dx of [-1, 1]) for (const dz of [-1, 1]) for (const dy of [0, 1]) out.push([x + dx * TITLE.dragon.half, y + dy * TITLE.dragon.height, z + dz * TITLE.dragon.half]);
  return out;
}
