import { rng } from "./core";
import type { AtlasFog, AtlasFogPaint } from "./types";

/**
 * the fog over what is not explored yet (the owner's word of 23.12.2026, .local/game-design.md "Атлас-книга"): on the page of the whole map everything outside the explored parts lies
 * under soft clouds of fog, by day milky like the paper, by night blue-violet with a haze of stars. the fog is data (the explored boxes of the world, AtlasWorld.explored), drawn once
 * into small pictures and laid over the page: a still body with the explored parts cut out softly, and a wide band of puffs that drifts slowly through it (on the compositor, by CSS).
 * the pictures are small (the fog is soft, so the browser's smoothing is its blur) and drawn in a few milliseconds; they are kept by their paints and boxes.
 */

/** how many pixels of the picture for a point of the page; how soft the edge of an explored part is, in points of the page */
const SCALE = 0.4;
const EDGE = 46;

export type FogPictures = { body: string; drift: string };
const MADE = new Map<string, FogPictures | null>();

const keyOf = (paint: AtlasFogPaint, fog: AtlasFog, W: number, H: number): string => JSON.stringify([paint, fog, W, H]);

/** the pictures of a page's fog: drawn now if they are not yet (a few milliseconds), null where nothing can be drawn (no canvas) */
/** the pictures of the fog if they are made already, else undefined (they are then made a moment later, not in the frame that opens the book) */
export function fogMade(paint: AtlasFogPaint, fog: AtlasFog, W: number, H: number): FogPictures | null | undefined {
  return MADE.get(keyOf(paint, fog, W, H));
}

export function fogPictures(paint: AtlasFogPaint, fog: AtlasFog, W: number, H: number): FogPictures | null {
  const key = keyOf(paint, fog, W, H);
  const hit = MADE.get(key);
  if (hit !== undefined) return hit;
  let made: FogPictures | null;
  try {
    made = drawFog(paint, fog);
  } catch {
    made = null;
  }
  MADE.set(key, made);
  if (MADE.size > 8) MADE.delete(MADE.keys().next().value as string);
  return made;
}

function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = Math.max(2, Math.round(w));
  c.height = Math.max(2, Math.round(h));
  const g = typeof c.getContext === "function" ? c.getContext("2d") : null;
  if (!g || typeof c.toDataURL !== "function") return null;
  return [c, g];
}

const rgba = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
};

/** a soft round puff of a colour, solid in the middle and gone at its rim */
function puff(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, a: number): void {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, rgba(color, a));
  grad.addColorStop(0.55, rgba(color, a * 0.55));
  grad.addColorStop(1, rgba(color, 0));
  g.fillStyle = grad;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

function drawFog(paint: AtlasFogPaint, fog: AtlasFog): FogPictures | null {
  const bw = fog.box.x1 - fog.box.x0,
    bh = fog.box.y1 - fog.box.y0;
  const W = bw * SCALE,
    H = bh * SCALE;
  const made = canvasOf(W, H);
  const drift = canvasOf(W, H);
  if (!made || !drift) return null;
  const [c, g] = made;
  const r = rng(41);
  // the body: the paint of the fog, cloudy with lighter and darker puffs
  g.fillStyle = paint.body;
  g.fillRect(0, 0, c.width, c.height);
  const big = Math.max(c.width, c.height);
  // clouds: each a heap of round puffs, light on top, with a soft shade under it
  for (let i = 0; i < 46; i++) {
    const cx = r() * c.width,
      cy = r() * c.height,
      size = big * (0.035 + r() * 0.05);
    puff(g, cx + size * 0.25, cy + size * 0.45, size * 1.5, paint.dark, 0.22 + r() * 0.16);
    for (let k = 0; k < 6; k++) puff(g, cx + (r() - 0.5) * size * 2.2, cy + (r() - 0.6) * size * 0.9, size * (0.55 + r() * 0.6), paint.light, 0.32 + r() * 0.3);
  }
  // by night a haze of stars in it
  if (paint.stars) for (let i = 0; i < (c.width * c.height) / 260; i++) puff(g, r() * c.width, r() * c.height, 0.8 + r() * 1.6, paint.star, 0.35 + r() * 0.5);
  // the explored parts are cut out softly: each a box a little larger than itself, its shadow blurred (the box itself is drawn far off the picture, only its shadow falls on it)
  const edge = EDGE * SCALE;
  g.globalCompositeOperation = "destination-out";
  g.fillStyle = "#000";
  g.shadowColor = "#000";
  g.shadowBlur = edge;
  const away = c.width * 4;
  g.shadowOffsetX = away;
  for (const o of fog.open) {
    // a little beyond the explored part, so the names at its edge stand clear
    const x0 = (o.x0 - fog.box.x0) * SCALE - edge * 1.1,
      y0 = (o.y0 - fog.box.y0) * SCALE - edge * 1.1,
      x1 = (o.x1 - fog.box.x0) * SCALE + edge * 1.1,
      y1 = (o.y1 - fog.box.y0) * SCALE + edge * 1.1;
    // twice, so the inside is wholly clear and only the rim is soft
    g.fillRect(x0 - away, y0, x1 - x0, y1 - y0);
    g.fillRect(x0 - away + edge * 0.5, y0 + edge * 0.5, x1 - x0 - edge, y1 - y0 - edge);
  }
  g.shadowColor = "transparent";
  g.shadowBlur = 0;
  g.shadowOffsetX = 0;
  // the rim of the fog is not a straight line: tongues of cloud creep in a little at its edges
  g.globalCompositeOperation = "source-over";
  for (const o of fog.open) {
    const x0 = (o.x0 - fog.box.x0) * SCALE,
      x1 = (o.x1 - fog.box.x0) * SCALE,
      y0 = (o.y0 - fog.box.y0) * SCALE,
      y1 = (o.y1 - fog.box.y0) * SCALE;
    const side = (n: number, at: (u: number) => [number, number]) => {
      for (let i = 0; i < n; i++) {
        const [x, y] = at(r());
        puff(g, x, y, edge * (0.5 + r() * 0.6), r() < 0.6 ? paint.body : paint.light, 0.22 + r() * 0.2);
      }
    };
    const n = Math.max(3, Math.round((y1 - y0) / (edge * 0.9)));
    if (x0 > 1) side(n, (u) => [x0 - edge * 1.4, y0 + u * (y1 - y0)]);
    if (x1 < c.width - 1) side(n, (u) => [x1 + edge * 1.4, y0 + u * (y1 - y0)]);
  }
  // the drift: a band of light puffs that goes on round (its two ends meet), moved through the body slowly
  const [dc, dg] = drift;
  for (let i = 0; i < 26; i++) {
    const x = r() * dc.width,
      y = r() * dc.height,
      rad = big * (0.06 + r() * 0.1),
      a = 0.24 + r() * 0.22,
      col = r() < 0.7 ? paint.light : paint.body;
    for (const dx of [-dc.width, 0, dc.width]) puff(dg, x + dx, y, rad, col, a);
  }
  return { body: c.toDataURL("image/png"), drift: dc.toDataURL("image/png") };
}
