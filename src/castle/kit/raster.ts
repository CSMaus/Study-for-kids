import { ch } from "./color";

/**
 * a picture as bytes: rectangles of a colour, drawn one over another as a canvas draws them, with no canvas and no three.js, so a test paints a
 * picture too. the rows run from the top; a colour is a number (0xRRGGBB), and what is drawn with less than all its opacity is mixed with what is under it.
 */

const OPAQUE = 255;

export class Raster {
  readonly data: Uint8ClampedArray;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.data = new Uint8ClampedArray(width * height * 4);
  }

  /** a rectangle of a colour; the part outside the picture is not drawn */
  rect(x: number, y: number, w: number, h: number, color: number, alpha = 1): void {
    const [r, g, b] = ch(color);
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.width, Math.floor(x) + Math.floor(w));
    const y1 = Math.min(this.height, Math.floor(y) + Math.floor(h));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) this.blend((py * this.width + px) * 4, r, g, b, alpha);
    }
  }

  /** a single point */
  dot(x: number, y: number, color: number, alpha = 1): void {
    this.rect(x, y, 1, 1, color, alpha);
  }

  /** a point of three channels that are not a colour number yet (a value worked out for each point) */
  mixed(x: number, y: number, r: number, g: number, b: number): void {
    this.mixedAlpha(x, y, r, g, b, 1);
  }

  /** the same with an opacity */
  mixedAlpha(x: number, y: number, r: number, g: number, b: number, alpha: number): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.blend((Math.floor(y) * this.width + Math.floor(x)) * 4, r, g, b, alpha);
  }

  /** a line one point wide between two points, as the prototype's pixel lines */
  line(x0: number, y0: number, x1: number, y1: number, color: number): void {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let k = 0; k <= n; k++) this.dot(Math.round(x0 + ((x1 - x0) * k) / n), Math.round(y0 + ((y1 - y0) * k) / n), color);
  }

  /** the outline of a rectangle, one point wide */
  frame(x: number, y: number, w: number, h: number, color: number): void {
    this.rect(x, y, w, 1, color);
    this.rect(x, y + h - 1, w, 1, color);
    this.rect(x, y, 1, h, color);
    this.rect(x + w - 1, y, 1, h, color);
  }

  private blend(i: number, r: number, g: number, b: number, alpha: number): void {
    const d = this.data;
    const da = d[i + 3] / OPAQUE;
    const out = alpha + da * (1 - alpha);
    if (out <= 0) return;
    d[i] = (r * alpha + d[i] * da * (1 - alpha)) / out;
    d[i + 1] = (g * alpha + d[i + 1] * da * (1 - alpha)) / out;
    d[i + 2] = (b * alpha + d[i + 2] * da * (1 - alpha)) / out;
    d[i + 3] = out * OPAQUE;
  }
}

/** the packed colour number of three channels, each cut to 0..255 */
export function pack(r: number, g: number, b: number): number {
  const cut = (v: number) => Math.max(0, Math.min(OPAQUE, Math.round(v)));
  return cut(r) * 65536 + cut(g) * 256 + cut(b);
}
