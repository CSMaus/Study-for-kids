import { rng } from "./core";
import type { AtlasFog, AtlasFogPaint } from "./types";

/**
 * the fog over what is not explored yet (the owner's word of 23.12.2026, .local/game-design.md "Атлас-книга"): on the page of the whole map everything outside the explored parts lies
 * under fog drawn as on an old map (the coordinator's word of 24.12.2026): a thin veil the colour of the paper, by night blue-violet, thicker the farther from what is explored, and over
 * it heaps of cloud with an ink outline and curls, a bank of them along the edge of what is explored. it is drawn in cells (shown pixelated, like the land under it, land.ts), so the
 * mountains and the sea are still seen through the veil. the fog is data (the explored boxes of the world, AtlasWorld.explored), drawn once into small pictures and laid over the page:
 * the still body, and a light band of puffs that drifts slowly through it (on the compositor, by CSS). the pictures are kept by their paints and boxes.
 */

/** how many pixels of the picture of the drift for a point of the page (it is soft, so the browser's smoothing is its blur) */
const SCALE = 0.4;

export type FogPictures = { body: string; drift: string };
const MADE = new Map<string, FogPictures | null>();

const keyOf = (paint: AtlasFogPaint, fog: AtlasFog, W: number, H: number): string => JSON.stringify([paint, fog, W, H]);

/** the pictures of the fog if they are made already, else undefined (they are then made a moment later, not in the frame that opens the book) */
export function fogMade(paint: AtlasFogPaint, fog: AtlasFog, W: number, H: number): FogPictures | null | undefined {
  return MADE.get(keyOf(paint, fog, W, H));
}

/** the pictures of a page's fog: drawn now if they are not yet (a few milliseconds), null where nothing can be drawn (no canvas) */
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

/**
 * the fog drawn as an old map draws the unknown (the coordinator's word of 24.12.2026: "curls of cloud in ink, not a blurred patch"): a thin veil of the paper's paint over the land, thicker
 * the farther from what is explored, dithered in cells; along the edge of the explored land a bank of round clouds, each heap with an outline of ink and curls in it; more clouds strewn
 * through the unknown. the land shows faintly through the veil between the clouds. the picture is of cells (scaled with no smoothing), as the land is
 */
const CELL = 0.5;
function drawFog(paint: AtlasFogPaint, fog: AtlasFog): FogPictures | null {
  const bw = fog.box.x1 - fog.box.x0,
    bh = fog.box.y1 - fog.box.y0;
  const made = canvasOf(bw * CELL, bh * CELL);
  const drift = canvasOf(bw * SCALE, bh * SCALE);
  if (!made || !drift) return null;
  const [c, g] = made;
  const r = rng(41);
  const Wc = c.width,
    Hc = c.height;
  const open = fog.open.map((o) => ({ x0: (o.x0 - fog.box.x0) * CELL, x1: (o.x1 - fog.box.x0) * CELL, y0: (o.y0 - fog.box.y0) * CELL, y1: (o.y1 - fog.box.y0) * CELL }));
  const away = (x: number, y: number) => {
    let d = Infinity;
    for (const o of open) {
      const dx = Math.max(o.x0 - x, 0, x - o.x1),
        dy = Math.max(o.y0 - y, 0, y - o.y1);
      const e = dx > 0 && dy > 0 ? Math.sqrt(dx * dx + dy * dy) : dx + dy;
      if (e < d) d = e;
    }
    return d;
  };
  // the veil, by cells: none in the explored land, thin at its edge, thicker away from it, dithered
  const img = g.createImageData(Wc, Hc);
  const n = parseInt(paint.body.slice(1), 16);
  const [br, bg, bb] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < Hc; y++)
    for (let x = 0; x < Wc; x++) {
      const d = away(x + 0.5, y + 0.5);
      if (d <= 0) continue;
      const a = Math.min(0.8, 0.34 + d * 0.006) + (bayer[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.12;
      const i = (y * Wc + x) * 4;
      img.data[i] = br;
      img.data[i + 1] = bg;
      img.data[i + 2] = bb;
      img.data[i + 3] = Math.round(Math.max(0, Math.min(1, a)) * 255);
    }
  g.putImageData(img, 0, 0);
  if (paint.stars)
    for (let i = 0; i < (Wc * Hc) / 300; i++) {
      const x = Math.floor(r() * Wc),
        y = Math.floor(r() * Hc);
      if (away(x, y) <= 2) continue;
      g.fillStyle = rgba(paint.star, 0.4 + r() * 0.5);
      g.fillRect(x, y, 1, 1);
    }
  // a heap of cloud: round puffs on a flat foot, the outline of their union in ink (all are stroked thick, then all filled over), curls of ink in the biggest
  const heap = (puffs: [number, number, number][]) => {
    g.lineWidth = 2.2;
    g.strokeStyle = paint.ink;
    for (const [x, y, q] of puffs) {
      g.beginPath();
      g.arc(x, y, q, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = paint.light;
    for (const [x, y, q] of puffs) {
      g.beginPath();
      g.arc(x, y, q, 0, Math.PI * 2);
      g.fill();
    }
    // the shade of the heap: its lower part a little darker
    g.fillStyle = rgba(paint.body, 0.85);
    for (const [x, y, q] of puffs) {
      g.beginPath();
      g.arc(x + q * 0.12, y + q * 0.28, q * 0.82, 0, Math.PI);
      g.fill();
    }
    g.lineWidth = 1;
    g.strokeStyle = rgba(paint.ink, 0.85);
    for (const [x, y, q] of puffs) {
      if (q < 6) continue;
      // a curl: a spiral of ink turning in from the puff's upper side
      g.beginPath();
      const cx = x - q * 0.1,
        cy = y - q * 0.05;
      for (let t = 0; t <= 1; t += 0.04) {
        const ang = Math.PI * 1.1 + t * Math.PI * 2.4,
          rad = q * 0.62 * (1 - t * 0.75);
        const px = cx + Math.cos(ang) * rad,
          py = cy + Math.sin(ang) * rad;
        if (t === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.stroke();
    }
  };
  // the bank along the edges of the explored land that lie inside the picture (not where another explored part goes on past the edge)
  const goesOn = (x: number, y: number) => away(x, y) <= 0;
  for (const o of open) {
    for (const side of [o.x0, o.x1]) {
      if (side <= 1 || side >= Wc - 1) continue;
      const out = side === o.x0 ? -1 : 1;
      for (let y = o.y0 - 6; y < o.y1 + 6; ) {
        const q = 7 + r() * 7;
        if (!goesOn(side + out * 3, y))
          heap([
            [side + out * (q * 0.55 + 2), y, q],
            [side + out * (q * 1.3 + 2), y + q * 0.5, q * 0.8],
          ]);
        y += q * (1.2 + r() * 0.5);
      }
    }
    for (const side of [o.y0, o.y1]) {
      if (side <= 1 || side >= Hc - 1) continue;
      const out = side === o.y0 ? -1 : 1;
      for (let x = o.x0 - 6; x < o.x1 + 6; ) {
        const q = 7 + r() * 6;
        if (!goesOn(x, side + out * 3)) heap([[x, side + out * (q * 0.5 + 2), q]]);
        x += q * (1.3 + r() * 0.5);
      }
    }
  }
  // clouds strewn through the unknown, each a row of puffs, the middle ones higher
  for (let i = 0; i < 60; i++) {
    const x = r() * Wc,
      y = r() * Hc;
    if (away(x, y) < 26) continue;
    const q = 5 + r() * 7,
      m = 3 + Math.floor(r() * 3);
    const puffs: [number, number, number][] = [];
    for (let k = 0; k < m; k++) {
      const u = k / (m - 1) - 0.5;
      puffs.push([x + u * q * m * 1.1, y - (0.5 - Math.abs(u)) * q * 0.9, q * (1 - Math.abs(u) * 0.7)]);
    }
    heap(puffs);
  }
  // cells, not soft edges: every pixel is wholly there or not, as the land's are
  const cells = g.getImageData(0, 0, Wc, Hc);
  for (let i = 3; i < cells.data.length; i += 4) {
    const a = cells.data[i];
    if (a > 0 && a < 60) cells.data[i] = 0;
    else if (a > 200) cells.data[i] = 255;
  }
  g.putImageData(cells, 0, 0);
  // the drift: a band of light puffs that goes on round (its two ends meet), moved through the veil slowly
  const [dc, dg] = drift;
  const big = Math.max(dc.width, dc.height);
  for (let i = 0; i < 18; i++) {
    const x = r() * dc.width,
      y = r() * dc.height,
      rad = big * (0.05 + r() * 0.08),
      a = 0.14 + r() * 0.14,
      col = paint.light;
    for (const dx of [-dc.width, 0, dc.width]) puff(dg, x + dx, y, rad, col, a);
  }
  return { body: c.toDataURL("image/png"), drift: dc.toDataURL("image/png") };
}

