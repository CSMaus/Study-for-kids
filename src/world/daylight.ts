import * as P from "./palette";
import { channels } from "./palette";
import type { Item, Vec3 } from "./vocabulary";

/**
 * day and night as one number, 0 for day to 1 for night, and everything that changes with it: the sky, the haze,
 * how bright the light is, the glow of windows and lamps, the stars. the number moves toward the one the picture
 * asks for over a couple of seconds, and with less motion it is there at once.
 */

/** the seconds a change from day to night or back takes */
export const TURN_SECONDS = 2.2;

export type Light = {
  sky: number;
  haze: number;
  ambient: number;
  /** the colour of the ambient light: white by day, blue by night */
  ambientColour: number;
  sun: number;
  /** the point light by the door and the glow of windows and lamps */
  lamp: number;
  glow: number;
  lampGlow: number;
  stars: number;
  /** how much of its colour a cloud keeps, per channel */
  cloud: readonly [number, number, number];
  /** how much of its colour the dome of the sky keeps, per channel: the day gradient goes dark and blue at night */
  tint: readonly [number, number, number];
};

/** by night the ground and the house are much darker than by day, and what light is left is blue; the windows, the lamps and the door glow warm */
const AMBIENT_DAY = 0.72;
const AMBIENT_DROP = 0.5;
const AMBIENT_NIGHT_COLOUR = 0x7f8cd8;
const SUN_DAY = 0.62;
const SUN_DROP = 0.57;
const LAMP_FULL = 3.2;
const LAMP_GLOW_FULL = 1.6;
const DOOR_LAMP_FRONT = 1.8;
const DOOR_LAMP_HEIGHT = 2.2;
const CLOUD_DROP = [0.72, 0.7, 0.58] as const;
const TINT_DROP = [0.9, 0.88, 0.72] as const;
/** the sun is up until the night is this far on, and the moon after it */
export const MOON_FROM = 0.5;

function mix(a: number, b: number, t: number): number {
  const [ar, ag, ab] = channels(a);
  const [br, bg, bb] = channels(b);
  const blend = (x: number, y: number) => Math.round(x + (y - x) * t);
  return (blend(ar, br) << 16) | (blend(ag, bg) << 8) | blend(ab, bb);
}

/** the light at a moment of the day, 0 for full day to 1 for full night */
export function lightAt(night: number): Light {
  return {
    sky: mix(P.SKY_DAY, P.SKY_NIGHT, night),
    haze: mix(P.HAZE_DAY, P.SKY_NIGHT, night),
    ambient: AMBIENT_DAY - AMBIENT_DROP * night,
    ambientColour: mix(P.WHITE, AMBIENT_NIGHT_COLOUR, night),
    sun: SUN_DAY - SUN_DROP * night,
    lamp: LAMP_FULL * night,
    glow: night,
    lampGlow: LAMP_GLOW_FULL * night,
    stars: night,
    cloud: [1 - CLOUD_DROP[0] * night, 1 - CLOUD_DROP[1] * night, 1 - CLOUD_DROP[2] * night],
    tint: [1 - TINT_DROP[0] * night, 1 - TINT_DROP[1] * night, 1 - TINT_DROP[2] * night],
  };
}

/** where the light of the door stands: in front of the door of the picture, a little above the porch; where the picture has no door, a place before the middle */
export function doorLampAt(items: readonly Item[], fallback: Vec3): Vec3 {
  const door = items.find((i) => i.kind === "box" && i.material === "doorLeaf");
  return door ? [door.at[0], DOOR_LAMP_HEIGHT, door.at[2] + DOOR_LAMP_FRONT] : fallback;
}

/**
 * the night given from outside the picture: a game that has a time of day of its own (the castle: src/lib/castleAmbience.ts) gives the number, 0 to 1, and every picture of the world shows
 * it as it is, with no easing of its own (the game eases it) and whatever the picture or the page asked. while nothing is given (`null`) a picture decides for itself, as before.
 */
let nightSource: (() => number) | null = null;

export function setNightSource(source: (() => number) | null): void {
  nightSource = source;
}

/** the night that is given now, held between 0 and 1, or null when none is given */
export function nightGiven(): number | null {
  if (!nightSource) return null;
  const n = nightSource();
  return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : null;
}

/** the number a frame later: it moves toward its goal by dt over the turn, and stops on it; with less motion it is the goal */
export function moveNight(night: number, goal: number, dt: number, still: boolean): number {
  if (still) return goal;
  const step = dt / TURN_SECONDS;
  return night < goal ? Math.min(goal, night + step) : Math.max(goal, night - step);
}
