import * as P from "./palette";
import { channels } from "./palette";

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

const AMBIENT_DAY = 0.72;
const AMBIENT_DROP = 0.26;
const SUN_DAY = 0.62;
const SUN_DROP = 0.5;
const LAMP_FULL = 1.4;
const LAMP_GLOW_FULL = 1.2;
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
    sun: SUN_DAY - SUN_DROP * night,
    lamp: LAMP_FULL * night,
    glow: night,
    lampGlow: LAMP_GLOW_FULL * night,
    stars: night,
    cloud: [1 - CLOUD_DROP[0] * night, 1 - CLOUD_DROP[1] * night, 1 - CLOUD_DROP[2] * night],
    tint: [1 - TINT_DROP[0] * night, 1 - TINT_DROP[1] * night, 1 - TINT_DROP[2] * night],
  };
}

/** the number a frame later: it moves toward its goal by dt over the turn, and stops on it; with less motion it is the goal */
export function moveNight(night: number, goal: number, dt: number, still: boolean): number {
  if (still) return goal;
  const step = dt / TURN_SECONDS;
  return night < goal ? Math.min(goal, night + step) : Math.max(goal, night - step);
}
