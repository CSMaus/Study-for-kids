import type { MaterialSpec, Vec2 } from "../types";
import type { Builder } from "./builder";
import { M } from "./materials";

/**
 * the big pointed window of the prototype: an outline in ivory, a lattice, a gold sill, curtains, and the glass with the view outside that the room's
 * drawing puts in behind it. `archWindow` places the frame and the curtains with the builder and records the glass; it is the prototype's archWindow.
 */

const ARCH_STEPS = 10;
const STEP_LENGTH = 0.16;

/** the outline of the window from its left foot round the point to its right foot, in blocks from the middle of its sill */
export function archPts(w: number, h: number, n: number = ARCH_STEPS): Vec2[] {
  const ys = h - w * 0.8;
  const rise = (q: number) => ys + (h - ys) * Math.pow(Math.sin((q * Math.PI) / 2), 0.85);
  const pts: Vec2[] = [
    [-w / 2, 0],
    [-w / 2, ys],
  ];
  for (let k = 1; k < n; k++) pts.push([-(w / 2) * (1 - k / n), rise(k / n)]);
  pts.push([0, h]);
  for (let k = n - 1; k >= 1; k--) pts.push([(w / 2) * (1 - k / n), rise(k / n)]);
  pts.push([w / 2, ys], [w / 2, 0]);
  return pts;
}

export type ArchWindow = {
  /** the axis the wall runs along: z for a wall that lies across z (the north and south walls), x for the east and west ones */
  axis: "x" | "z";
  /** where the wall's inner face is, and which way the room lies from it (+1 or -1) */
  pos: number;
  dir: 1 | -1;
  /** the middle of the window along the wall, the height of its sill, its width and height */
  centre: number;
  sill: number;
  width: number;
  height: number;
  /** the curtains, or none */
  curtain?: MaterialSpec;
  /** the id of the window in the room's data, and where the view outside begins */
  spot: string;
  shift: number;
};

/** the frame, the lattice, the sill and the curtains of a window, and its glass recorded for the room's drawing (the prototype's archWindow) */
export function archWindow(b: Builder, o: ArchWindow): void {
  const { axis, pos, dir: d, centre: ctr, sill: y0, width: w, height: h, curtain: cm } = o;
  const pts = archPts(w, h);
  const ys = h - w * 0.8;
  /** a piece of the frame: u along the wall, v up it, su wide, sv high, off in front of the wall */
  const piece = (u: number, v: number, su: number, sv: number, m: MaterialSpec, off = 0.07) => {
    if (axis === "z") b.box(m, ctr + u, y0 + v, pos + d * off, su, sv, 0.12);
    else b.box(m, pos + d * off, y0 + v, ctr + u, 0.12, sv, su);
  };
  for (let k = 0; k < pts.length - 1; k++) {
    const a = pts[k];
    const c = pts[k + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / STEP_LENGTH));
    for (let j = 0; j <= n; j++) {
      const t = j / n;
      piece(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - 0.09, 0.18, 0.18, M.ivoryPlain);
    }
  }
  piece(0, 0, 0.1, h - 0.2, M.ivoryPlain);
  piece(0, ys, w, 0.1, M.ivoryPlain);
  piece(0, ys * 0.5, w, 0.08, M.ivoryPlain);
  piece(0, -0.2, w + 0.5, 0.2, M.goldPlain, 0.1);
  if (cm) {
    piece(0, h + 0.25, w + 1.7, 0.1, M.goldPlain, 0.2);
    for (const sg of [-1, 1]) {
      const u = sg * (w / 2 + 0.42);
      if (axis === "z") {
        b.boxRepeat(cm, ctr + u, y0 - 0.9, pos + d * 0.2, 0.6, h + 1.1, 0.1, 1, 3);
        b.box(M.goldPlain, ctr + u, y0 + 1.2, pos + d * 0.24, 0.66, 0.1, 0.14);
      } else {
        b.boxRepeat(cm, pos + d * 0.2, y0 - 0.9, ctr + u, 0.1, h + 1.1, 0.6, 1, 3);
        b.box(M.goldPlain, pos + d * 0.24, y0 + 1.2, ctr + u, 0.14, 0.1, 0.66);
      }
    }
  }
  b.windowGlass({ axis, pos, dir: d, centre: ctr, sill: y0, size: [w, h], shift: o.shift, spot: o.spot });
}
