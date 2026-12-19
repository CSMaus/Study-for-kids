import { FRAME_LINE } from "../palette";
import type { MaterialSpec, TextureSpec } from "../types";
import type { Builder } from "./builder";
import { M } from "./materials";
import type { Raster } from "./raster";
import { TX } from "./textures";

/**
 * the small things every room hangs, with the builder: the wall candlestick, the banner, the picture on the wall, the sealed door with its chains.
 * each is the prototype's function, made to place with the builder and to name what it is.
 */

/** a candlestick on a wall at (x, y, z), its back to the wall that looks along (nx, nz): a plate, an arm, a cup, a candle, and a halo (the prototype's sconce) */
export function sconce(b: Builder, x: number, y: number, z: number, nx: number, nz: number): void {
  const a = nz !== 0;
  b.box(M.goldPlain, x + nx * 0.04, y - 0.3, z + nz * 0.04, a ? 0.3 : 0.08, 0.7, a ? 0.08 : 0.3);
  b.box(M.goldPlain, x + nx * 0.2, y, z + nz * 0.2, a ? 0.08 : 0.34, 0.08, a ? 0.34 : 0.08);
  b.box(M.goldPlain, x + nx * 0.38, y, z + nz * 0.38, 0.26, 0.1, 0.26);
  b.box(M.white, x + nx * 0.38, y + 0.1, z + nz * 0.38, 0.12, 0.34, 0.12);
  b.box(M.candle, x + nx * 0.38, y + 0.44, z + nz * 0.38, 0.1, 0.16, 0.1);
  b.halo(x + nx * 0.4, y + 0.52, z + nz * 0.4);
}

const ROD_THICK = 0.14;
const KNOB = 0.3;
const ROD_EXTRA = 0.5;
const ROD_RISE = 0.05;

/** a banner hung from a gold rod at (x, z), turned `rotY` about the vertical, its foot `y` above the floor: it sways (the prototype's banner) */
export function banner(b: Builder, x: number, z: number, rotY: number, tex: TextureSpec, w: number, h: number, y: number): void {
  const rodL = w + ROD_EXTRA;
  const across = rotY !== 0;
  const top = y + h + ROD_RISE;
  b.box(M.goldPlain, x, top - ROD_THICK / 2, z, across ? ROD_THICK : rodL, ROD_THICK, across ? rodL : ROD_THICK);
  for (const s of [-1, 1]) b.box(M.goldPlain, x + (across ? 0 : (s * rodL) / 2), top - KNOB / 2, z + (across ? (s * rodL) / 2 : 0), KNOB, KNOB, KNOB);
  const cloth: MaterialSpec = { id: `kit.cloth.${tex.id}`, kind: "phong", texture: tex, shininess: 14, double: true, alphaTest: 0.5 };
  b.cloth(cloth, w, h, x, y + h, z, rotY);
}

const FRAME_MARGIN = 0.3;

/** how a picture hangs: the thickness of its gold frame, how far the frame and the face stand in front of the wall, and how the pattern of the frame repeats */
export type Hanging = { thick: number; frameOff: number; faceOff: number; repeat: readonly [number, number]; margin?: number; glow?: number };
/** the small picture over a sealed door, as the prototype's riddlePic hangs it: no glow of its own */
export const OVER_DOOR: Hanging = { thick: 0.12, frameOff: 0.07, faceOff: 0.14, repeat: [4, 3] };
/** the large picture on a wall, as the prototype's bigPic hangs it: a frame 0.44 wider than the picture, and a picture that shines by itself with 0.18 of its colours */
export const BIG_PICTURE: Hanging = { thick: 0.12, frameOff: 0.07, faceOff: 0.14, repeat: [6, 4], margin: 0.44, glow: 0.18 };

/** a picture hung on a wall that runs along z: a gold frame (a box of the pattern repeated) and the painted face in front of it. `d` is which way the face looks along x (+1 or -1); `y` is the middle of the picture */
export function hangPicture(b: Builder, o: { id: string; xi: number; d: 1 | -1; zc: number; y: number; paint: (g: Raster) => void; canvas: readonly [number, number]; size: readonly [number, number]; hanging?: Hanging }): void {
  const [w, h] = o.size;
  const k = o.hanging ?? OVER_DOOR;
  const m = k.margin ?? FRAME_MARGIN;
  b.boxRepeat(M.gold, o.xi + o.d * k.frameOff, o.y - (h + m) / 2, o.zc, k.thick, h + m, w + m, k.repeat[0], k.repeat[1], { body: false });
  b.picture({ id: o.id, canvas: o.canvas, size: o.size, paint: o.paint, at: [o.xi + o.d * k.faceOff, o.y, o.zc], turn: (o.d * Math.PI) / 2, ...(k.glow ? { glow: k.glow } : {}) });
}

/** a picture hung on a wall that runs along x (a north or south wall): the same frame and face as `hangPicture`, the face looking along z (+1 or -1) from the wall at `zi`, the middle of the picture at `xc`, `y` */
export function hangPictureAcross(b: Builder, o: { id: string; zi: number; d: 1 | -1; xc: number; y: number; paint: (g: Raster) => void; canvas: readonly [number, number]; size: readonly [number, number]; hanging?: Hanging }): void {
  const [w, h] = o.size;
  const k = o.hanging ?? OVER_DOOR;
  const m = k.margin ?? FRAME_MARGIN;
  b.boxRepeat(M.gold, o.xc, o.y - (h + m) / 2, o.zi + o.d * k.frameOff, w + m, h + m, k.thick, k.repeat[0], k.repeat[1], { body: false });
  b.picture({ id: o.id, canvas: o.canvas, size: o.size, paint: o.paint, at: [o.xc, o.y, o.zi + o.d * k.faceOff], turn: o.d > 0 ? 0 : Math.PI, ...(k.glow ? { glow: k.glow } : {}) });
}

/** the outline of a picture's own edge, one point wide, in the gold the frame has */
export function edgeOf(g: Raster, w: number, h: number): void {
  g.frame(1, 1, w - 2, h - 2, FRAME_LINE);
}

/** a sealed door in a wall that looks along x (+1 or -1) at the place `xi`, `zc` across: a carved leaf in a gold frame, a pink glow at its foot, a candlestick each side (the prototype's sealed) */
export function sealedDoor(b: Builder, xi: number, d: 1 | -1, zc: number): void {
  b.boxRepeat(M.door, xi + d * 0.06, 0, zc, 0.12, 4.2, 2, 2, 4);
  b.boxRepeat(M.gold, xi + d * 0.08, 4.2, zc, 0.2, 0.4, 2.5, 3, 1);
  b.boxRepeat(M.gold, xi + d * 0.08, 0, zc - 1.15, 0.2, 4.2, 0.3, 1, 5);
  b.boxRepeat(M.gold, xi + d * 0.08, 0, zc + 1.15, 0.2, 4.2, 0.3, 1, 5);
  b.box(M.goldPlain, xi + d * 0.14, 0.9, zc, 0.06, 0.14, 2);
  b.box(M.goldPlain, xi + d * 0.14, 3.3, zc, 0.06, 0.14, 2);
  b.box(M.pinkGlow, xi + d * 0.2, 0, zc, 0.5, 0.05, 1.9);
  sconce(b, xi, 3.2, zc - 2, d, 0);
  sconce(b, xi, 3.2, zc + 2, d, 0);
}

/** the chains across a sealed door with their lock (the prototype's chains) */
export function chains(b: Builder, xi: number, d: 1 | -1, zc: number): void {
  const cx = xi + d * 0.2;
  b.bar(M.iron, [cx, 0.5, zc - 0.9], [cx, 3.9, zc + 0.9], 0.14);
  b.bar(M.iron, [cx, 0.5, zc + 0.9], [cx, 3.9, zc - 0.9], 0.14);
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    for (const [a, c] of [[zc - 0.9, zc + 0.9], [zc + 0.9, zc - 0.9]]) b.box(M.dark, cx, 0.5 + 3.4 * t - 0.1, a + (c - a) * t, 0.2, 0.2, 0.2, { body: false });
  }
  b.boxRepeat(M.gold, cx + d * 0.06, 2.2 - 0.35, zc, 0.3, 0.7, 0.6, 1, 1, { body: false });
  b.box(M.goldPlain, cx + d * 0.06, 2.72 - 0.2, zc, 0.14, 0.4, 0.34, { body: false });
  b.box(M.dark, cx + d * 0.22, 2.15 - 0.13, zc, 0.06, 0.26, 0.14, { body: false });
}

/** the carpet texture of the kit a room asks for by name */
export const RUGS = { carpet: TX.carpet, tapestry: TX.tapestry } as const;
