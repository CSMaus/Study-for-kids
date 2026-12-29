import * as W from "@/world/palette";
import { makeRng } from "@/world/rng";

/**
 * the bark of the roots of the hall, as a painted sheet in the manner of the trunks of the trees of the world (world/materials.ts, `logSide`: the warm brown of a log, dark
 * furrows along it, short light strokes): 16 points to a block, shown with no smoothing. the sheet is `blocks` blocks a side and wraps; its furrows run along its first way
 * (the `u` of a shape is its place along a root). so that no block of it is another: a furrow wanders and breaks, the plates between two furrows are of unlike widths, short
 * cracks go across from a furrow to the next, and a few knots lie in it. nothing here draws: life.ts makes the picture of these bytes.
 */

/**
 * the sheet: `blocks` a side, `px` points to a block; the grain of its body (a share of its tone); a furrow every `gap` points (least and most), wandering by `wander` points in
 * `turns` turns over the sheet at the most, and `breaks` of it are left out, each `broken` points long (least and most); how much of the dark and of the light is laid on;
 * a light stroke lies by a furrow over `strokeShare` of its length, `stroke` points long; `cracks` cracks across; `knots` knots, each `knot` points across (half, along and across)
 */
export const BARK_SHEET = { blocks: 4, px: 16, grain: 0.16, gap: [3, 5], wander: 1.4, turns: 3, breaks: 3, broken: [2, 5], dark: 0.72, light: 0.6, strokeShare: 0.28, stroke: [3, 6], cracks: 22, knots: 4, knot: [3, 2], seed: 4177 } as const;

type Rgb = readonly [number, number, number];
const bytesOf = (hex: number): Rgb => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

/** the bytes of the sheet of bark (four to a point), and its side in points */
export function barkPixels(): { bytes: Uint8Array; side: number } {
  const B = BARK_SHEET;
  const side = B.blocks * B.px;
  const rng = makeRng(B.seed);
  const [body, dark, light] = [bytesOf(W.LOG), bytesOf(W.LOG_DARK), bytesOf(W.LOG_LIGHT)];
  const bytes = new Uint8Array(side * side * 4);
  const wrap = (k: number): number => ((Math.round(k) % side) + side) % side;
  const put = (x: number, y: number, c: Rgb, share: number): void => {
    const at = (wrap(y) * side + wrap(x)) * 4;
    for (let k = 0; k < 3; k++) bytes[at + k] = Math.round(bytes[at + k] * (1 - share) + c[k] * share);
  };
  const between = (r: readonly [number, number]): number => r[0] + Math.floor(rng() * (r[1] - r[0] + 1));
  // the body: the brown of a log, each point with its own tone
  for (let i = 0; i < side * side; i++) {
    const tone = 1 + (rng() - 0.5) * B.grain;
    for (let k = 0; k < 3; k++) bytes[i * 4 + k] = Math.min(255, Math.round(body[k] * tone));
    bytes[i * 4 + 3] = 255;
  }
  // the furrows: each a dark line along the sheet that wanders and breaks, a light stroke here and there on the edge of the plate over it
  const rows: number[] = [];
  for (let y = 1; y < side - B.gap[0]; y += between(B.gap)) rows.push(y);
  const lines = rows.map((y) => {
    const [high, turns, phase] = [rng() * B.wander, 1 + Math.floor(rng() * B.turns), rng() * Math.PI * 2];
    return (x: number): number => y + Math.round(high * Math.sin((x / side) * Math.PI * 2 * turns + phase));
  });
  for (const line of lines) {
    const gone = new Set<number>();
    for (let k = 0; k < B.breaks; k++) {
      const [from, long] = [Math.floor(rng() * side), between(B.broken)];
      for (let x = from; x < from + long; x++) gone.add(wrap(x));
    }
    for (let x = 0; x < side; x++) if (!gone.has(x)) put(x, line(x), dark, B.dark);
    for (let x = 0; x < side; ) {
      const long = between(B.stroke);
      if (rng() < B.strokeShare) for (let k = x; k < Math.min(side, x + long); k++) if (!gone.has(k)) put(k, line(k) + 1, light, B.light);
      x += long;
    }
  }
  // the cracks across: from a furrow to the next, so the bark is of plates
  for (let k = 0; k < B.cracks; k++) {
    const [n, x] = [Math.floor(rng() * lines.length), Math.floor(rng() * side)];
    const [from, to] = [lines[n](x), n + 1 < lines.length ? lines[n + 1](x) : lines[0](x) + side];
    for (let y = from + 1; y < to; y++) put(x, y, dark, B.dark * B.light);
  }
  // the knots: a dark ring, lighter wood in it and a dark eye
  for (let k = 0; k < B.knots; k++) {
    const [cx, cy] = [Math.floor(rng() * side), Math.floor(rng() * side)];
    for (let dy = -B.knot[1] - 1; dy <= B.knot[1] + 1; dy++) {
      for (let dx = -B.knot[0] - 1; dx <= B.knot[0] + 1; dx++) {
        const far = Math.hypot(dx / (B.knot[0] + 0.5), dy / (B.knot[1] + 0.5));
        if (far > 1) continue;
        put(cx + dx, cy + dy, far > B.light ? dark : light, far > B.light ? B.dark : B.light);
      }
    }
    put(cx, cy, dark, B.dark);
  }
  return { bytes, side };
}
