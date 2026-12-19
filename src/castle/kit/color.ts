import { channels, cssOf } from "@/world/palette";

/** three channels, 0..255 */
export type Rgb = readonly [number, number, number];

/** the three channels of a colour number (not named for the CSS function, which the look rules look for) */
export const ch = (hex: number): Rgb => channels(hex);

/** the colour a part of the way from a to b */
export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** the CSS text of a colour number, for what is drawn on a canvas */
export const css = cssOf;

const LEAST = 0;
const MOST = 255;
const byte = (v: number): number => Math.max(LEAST, Math.min(MOST, Math.round(v)));

/** the CSS text of three channels that are not whole or not in range, as a canvas takes them */
export function cssRgb(c: Rgb): string {
  return css(byte(c[0]) * 65536 + byte(c[1]) * 256 + byte(c[2]));
}
