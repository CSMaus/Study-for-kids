import { f, rng } from "./core";

/**
 * the pictures of the illustrated map (the coordinator's word of 24.12.2026, "the map as an illustration in the pixel manner, with ink"): trees of many kinds and sizes, houses with roofs and
 * chimneys, the towers and the keep of the castle, a tent, each a sprite of letters with an outline of ink and a hatched shade on the side away from the light (the light comes from the
 * upper left). they are made once, by rules, so every tree of a kind is a little different; the same letters are drawn on a canvas (land.ts) and as paths (sprite in core.ts).
 *
 * letters: o the ink of the outline, a the body, b its light, d its shade (the hatching is d in lines), t a trunk, w a white trunk (a birch), r and R a roof and its shaded side, s and S a wall
 * and its shaded side, n a door, y a window, c a chimney, f a flag, p a pole
 */

export type Sprite = { map: readonly string[]; fir: boolean; kind: TreeKind };
export type TreeKind = "oak" | "broad" | "fir" | "poplar" | "birch" | "bush";

/* ---------------------------------------------------------------- the colours */

const hex = (h: string): [number, number, number] => {
  const n = parseInt(h.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const two = (v: number) => Math.round(Math.max(0, Math.min(255, v)))
  .toString(16)
  .padStart(2, "0");
/** a paint between two paints of the palette (t = 0 the first, 1 the second) */
export function mix(a: string, b: string, t: number): string {
  const p = hex(a),
    q = hex(b);
  return `#${two(p[0] + (q[0] - p[0]) * t)}${two(p[1] + (q[1] - p[1]) * t)}${two(p[2] + (q[2] - p[2]) * t)}`;
}
/** a paint as the four bytes of a pixel (little endian: red first), for the canvas */
export function px32(h: string, a = 255): number {
  const [r, g, b] = hex(h);
  return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

/* ---------------------------------------------------------------- a grid of letters */

type Grid = string[][];
const grid = (w: number, h: number): Grid => Array.from({ length: h }, () => Array.from({ length: w }, () => "."));
const done = (g: Grid): string[] => g.map((r) => r.join(""));

/** the outline: every empty cell beside a filled one (by its four sides) becomes ink, so the outline lies round the shape */
function outline(g: Grid): Grid {
  const h = g.length,
    w = g[0].length;
  const out = g.map((r) => r.slice());
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      if (g[j][i] !== ".") continue;
      const near = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && g[y][x] !== "." && g[y][x] !== "o";
      if (near(i - 1, j) || near(i + 1, j) || near(i, j - 1) || near(i, j + 1)) out[j][i] = "o";
    }
  return out;
}

/** a crown: the cells of `inside` (dx, dy from its middle, in cells; rx, ry its half sizes) lit from the upper left and hatched on the lower right */
function crown(g: Grid, cx: number, cy: number, rx: number, ry: number, inside: (dx: number, dy: number) => boolean, seed: number): void {
  const r = rng(seed);
  for (let j = 0; j < g.length; j++)
    for (let i = 0; i < g[0].length; i++) {
      const dx = i + 0.5 - cx,
        dy = j + 0.5 - cy;
      if (!inside(dx, dy)) continue;
      const u = dx / rx + dy / ry;
      let c = "a";
      if (u < -0.95) c = "b";
      else if (u < -0.35) c = (i + j) % 2 === 0 || r() < 0.3 ? "b" : "a";
      else if (u > 0.95) c = "d";
      // the hatching of the shade: lines going down to the right, as an engraver draws them
      else if (u > 0.3) c = (i - j + 99) % 3 === 0 ? "d" : "a";
      g[j][i] = c;
    }
}

const trunk = (g: Grid, x: number, y0: number, y1: number, c = "t") => {
  for (let y = y0; y <= y1; y++) if (g[y]) g[y][x] = c;
};

/* ---------------------------------------------------------------- the trees */

/** a round crown, a little lumpy (one lump always on its top, so no crown has two bumps there) */
function oak(size: number, seed: number): Sprite {
  const r = size,
    w = 2 * r + 5,
    h = 2 * r + 6;
  const g = grid(w, h);
  const cx = w / 2,
    cy = r + 2.2;
  const k = 4 + (seed % 3),
    amp = 0.09 + (seed % 5) * 0.012;
  const ph = Math.PI / 2 + (k * Math.PI) / 2;
  trunk(g, Math.floor(cx), Math.floor(cy + r * 0.5), h - 2);
  crown(g, cx, cy, r, r, (dx, dy) => Math.hypot(dx, dy) < r * (1 + amp * Math.sin(k * Math.atan2(dy, dx) + ph)), seed);
  return { map: done(outline(g)), fir: false, kind: "oak" };
}

/** a broad crown of three heaps, the middle one highest */
function broad(size: number, seed: number): Sprite {
  const r = size,
    w = Math.round(r * 2.9) + 3,
    h = 2 * r + 4;
  const g = grid(w, h);
  const cx = w / 2,
    cy = r + 1.8;
  const heaps: [number, number, number][] = [
    [-r * 0.72, r * 0.18, r * 0.72],
    [r * 0.72, r * 0.22, r * 0.7],
    [0, -r * 0.22, r * 0.86],
  ];
  trunk(g, Math.floor(cx), Math.floor(cy + r * 0.6), h - 2);
  crown(g, cx, cy, r * 1.4, r, (dx, dy) => heaps.some(([x, y, q]) => Math.hypot(dx - x, dy - y) < q), seed);
  return { map: done(outline(g)), fir: false, kind: "broad" };
}

/** a fir: tiers of boughs, each wider than the one above it */
function fir(size: number, seed: number): Sprite {
  const tiers = size,
    w = 2 * tiers + 5,
    h = tiers * 3 + 4;
  const g = grid(w, h);
  const cx = Math.floor(w / 2);
  let y = 1;
  for (let t = 0; t < tiers; t++) {
    const rows = 3 + (t > 0 ? 1 : 0);
    for (let k = 0; k < rows; k++, y++) {
      const half = Math.round(((k + 1) / rows) * (1.2 + t * 0.95));
      for (let x = cx - half; x <= cx + half; x++) {
        const u = (x - cx) / Math.max(1, half);
        g[y][x] = u < -0.45 && k < rows - 1 ? "b" : u > 0.25 ? ((x + y + seed) % 3 === 0 ? "d" : u > 0.7 ? "d" : "a") : "a";
      }
    }
    y--;
  }
  trunk(g, cx, y + 1, h - 2);
  return { map: done(outline(g)), fir: true, kind: "fir" };
}

/** a poplar: tall and narrow */
function poplar(size: number, seed: number): Sprite {
  const ry = size,
    rx = Math.max(1.6, size * 0.42),
    w = Math.ceil(rx * 2) + 3,
    h = Math.ceil(ry * 2) + 4;
  const g = grid(w, h);
  const cx = w / 2,
    cy = ry + 1.2;
  trunk(g, Math.floor(cx), Math.floor(cy + ry * 0.7), h - 2);
  crown(g, cx, cy, rx, ry, (dx, dy) => (dx / rx) ** 2 + (dy / ry) ** 2 < 1 - 0.05 * Math.sin(dy * 1.7), seed);
  return { map: done(outline(g)), fir: false, kind: "poplar" };
}

/** a birch: a light crown on a white trunk */
function birch(size: number, seed: number): Sprite {
  const r = size,
    w = 2 * r + 3,
    h = 2 * r + 6;
  const g = grid(w, h);
  const cx = w / 2,
    cy = r + 1.2;
  const x = Math.floor(cx);
  trunk(g, x, Math.floor(cy), h - 2, "w");
  crown(g, cx, cy, r, r * 0.9, (dx, dy) => (dx / r) ** 2 + (dy / (r * 0.9)) ** 2 < 1 && !(dy > r * 0.3 && Math.abs(dx) < 0.8), seed);
  // the dark marks of its bark
  for (let y = Math.floor(cy + r * 0.6); y < h - 2; y += 2) if (g[y][x] === "w") g[y][x] = "t";
  return { map: done(outline(g)), fir: false, kind: "birch" };
}

/** a bush: low and round, no trunk */
function bush(size: number, seed: number): Sprite {
  const rx = size + 0.6,
    ry = size * 0.7 + 0.4,
    w = Math.ceil(rx * 2) + 2,
    h = Math.ceil(ry * 2) + 2;
  const g = grid(w, h);
  crown(g, w / 2, h / 2, rx, ry, (dx, dy) => (dx / rx) ** 2 + (dy / ry) ** 2 < 1, seed);
  return { map: done(outline(g)), fir: false, kind: "bush" };
}

/** the trees of the map, each kind in a few sizes and shapes (made once) */
export const FOREST: { big: Sprite[]; small: Sprite[]; edge: Sprite[] } = (() => {
  const big = [oak(4, 1), oak(5, 2), oak(4, 7), broad(4, 3), broad(3, 5), fir(4, 1), fir(3, 2), fir(4, 4), poplar(5, 1), poplar(6, 3), birch(3, 2)];
  const small = [oak(3, 4), oak(3, 9), broad(3, 8), fir(3, 5), fir(2, 3), poplar(4, 2), birch(3, 6), birch(2, 1)];
  const edge = [bush(2, 1), bush(3, 2), bush(2, 4), oak(2, 6), fir(2, 7), bush(1, 3)];
  return { big, small, edge };
})();

/** a tree for a place: deep in a wood a big one, at its edge a small one or a bush (the edge of a grove); u, v numbers in [0, 1) */
export function treeFor(depth: number, u: number, v: number): Sprite {
  const set = depth > 0.62 ? FOREST.big : depth > 0.3 ? (v < 0.6 ? FOREST.small : FOREST.big) : v < 0.55 ? FOREST.edge : FOREST.small;
  return set[Math.floor(u * set.length) % set.length];
}

/* ---------------------------------------------------------------- the houses and the castle, drawn in elevation as old maps draw them */

/** a house: a gabled roof (its right half in shade) with a chimney, walls with a door and windows; `w` its width in cells */
export function house(w: number, seed: number, chimney = true): string[] {
  const roof = Math.ceil(w / 2),
    wall = Math.max(3, Math.round(w * 0.5)),
    W = w + 2,
    H = roof + wall + 3;
  const g = grid(W, H);
  const x0 = 1,
    x1 = w,
    mid = (x0 + x1) / 2;
  const top = 2;
  for (let k = 0; k < roof; k++) {
    const y = top + k;
    for (let x = x0; x <= x1; x++) {
      if (Math.abs(x - mid) > k + 0.6) continue;
      g[y][x] = x > mid ? "R" : (x + y) % 4 === 0 ? "b" : "r";
    }
  }
  const wy = top + roof;
  for (let y = wy; y < wy + wall; y++) for (let x = x0 + 1; x <= x1 - 1; x++) g[y][x] = x >= x1 - 1 ? "S" : "s";
  // the eaves: a line of ink under the roof
  for (let x = x0; x <= x1; x++) g[wy][x] = "o";
  const door = Math.round(mid);
  g[wy + wall - 1][door] = "n";
  if (wall > 3) g[wy + wall - 2][door] = "n";
  if (w >= 7) {
    g[wy + 1][x0 + 2] = "y";
    g[wy + 1][x1 - 2] = "y";
  } else g[wy + 1][x0 + 1 + (seed % 2)] = "y";
  if (chimney) {
    const cx = Math.round(mid + roof * 0.5);
    for (let y = top - 1; y < top + Math.ceil(roof / 2); y++) if (g[y]) g[y][cx] = "c";
  }
  return done(outline(g));
}

/** a round tower with a pointed roof and a flag: `w` its width in cells, `tall` the height of its wall */
export function tower(w: number, tall: number, flag = true): string[] {
  const roof = Math.ceil(w * 0.9),
    W = w + 6,
    H = roof + tall + (flag ? 4 : 1) + 2;
  const g = grid(W, H);
  const x0 = 3,
    x1 = x0 + w - 1,
    mid = (x0 + x1) / 2;
  const top = flag ? 4 : 1;
  if (flag) {
    const px = Math.round(mid);
    for (let y = 1; y < top; y++) g[y][px] = "p";
    g[1][px + 1] = "f";
    g[1][px + 2] = "f";
    g[2][px + 1] = "f";
  }
  for (let k = 0; k < roof; k++) {
    const y = top + k,
      half = ((k + 1) / roof) * (w / 2 + 0.6);
    for (let x = x0 - 1; x <= x1 + 1; x++) if (Math.abs(x - mid) <= half) g[y][x] = x > mid ? "R" : "r";
  }
  const wy = top + roof;
  for (let y = wy; y < wy + tall; y++) for (let x = x0; x <= x1; x++) g[y][x] = x > mid + w * 0.15 ? "S" : (y - wy) % 3 === 2 && (x + y) % 2 === 0 ? "S" : "s";
  // a window slit
  g[wy + 1][Math.round(mid)] = "n";
  return done(outline(g));
}

/** the keep of the castle: a block with battlements between two towers, a big door, flags */
export function keep(): string[] {
  const W = 21,
    H = 17;
  const g = grid(W, H);
  // the towers at the sides
  for (const [x0, x1] of [
    [2, 5],
    [15, 18],
  ]) {
    const mid = (x0 + x1) / 2;
    for (let k = 0; k < 4; k++) for (let x = x0 - 1; x <= x1 + 1; x++) if (Math.abs(x - mid) <= ((k + 1) / 4) * 2.6) g[3 + k][x] = x > mid ? "R" : "r";
    for (let y = 7; y < 15; y++) for (let x = x0; x <= x1; x++) g[y][x] = x === x1 ? "S" : "s";
    g[9][Math.round(mid)] = "n";
    const p = Math.round(mid);
    g[1][p] = "p";
    g[2][p] = "p";
    g[0][p] = "p";
    g[0][p + 1] = "f";
    g[0][p + 2] = "f";
    g[1][p + 1] = "f";
  }
  // the block with its battlements
  for (let y = 8; y < 15; y++) for (let x = 6; x <= 14; x++) g[y][x] = x >= 13 ? "S" : "s";
  for (let x = 6; x <= 14; x += 2) g[7][x] = "s";
  for (let y = 11; y < 15; y++) for (let x = 9; x <= 11; x++) g[y][x] = "n";
  g[10][10] = "n";
  g[9][7] = "y";
  g[9][13] = "y";
  return done(outline(g));
}

/** a striped tent of the camp */
export function tent(): string[] {
  const W = 13,
    H = 10;
  const g = grid(W, H);
  const mid = 6;
  g[0][mid] = "p";
  g[0][mid + 1] = "f";
  for (let k = 0; k < 7; k++) {
    const y = 1 + k;
    for (let x = 1; x < W - 1; x++) if (Math.abs(x - mid) <= k * 0.8 + 0.4) g[y][x] = Math.abs(x - mid) < 0.6 && k > 3 ? "n" : (x + (x > mid ? 1 : 0)) % 2 === 0 ? "r" : x > mid ? "S" : "s";
  }
  return done(outline(g));
}

/** a sprite as paths of the svg: its middle at (cx, cy), `px` the size of a cell; the letters without a paint are not drawn */
export function spriteSvg(map: readonly string[], cx: number, cy: number, px: number, paints: Record<string, string>, attrs = ""): string {
  const h = map.length,
    w = map[0].length,
    x0 = cx - (w / 2) * px,
    y0 = cy - (h / 2) * px;
  const d: Record<string, string> = {};
  // runs of one letter in a row are one rectangle: fewer, longer paths
  map.forEach((row, j) => {
    let i = 0;
    while (i < w) {
      const c = row[i];
      let n = 1;
      while (i + n < w && row[i + n] === c) n++;
      if (paints[c]) d[c] = (d[c] || "") + `M${f(x0 + i * px)} ${f(y0 + j * px)}h${f(n * px)}v${f(px)}h${f(-n * px)}z`;
      i += n;
    }
  });
  return Object.entries(d)
    .map(([c, p]) => `<path d="${p}" fill="${paints[c]}"${attrs}/>`)
    .join("");
}

/** the size of a sprite in cells */
export const sizeOf = (map: readonly string[]): [number, number] => [map[0].length, map.length];
