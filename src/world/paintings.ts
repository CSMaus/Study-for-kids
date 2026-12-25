import { BANDS, currentBand, forBand, type Band, type ByBand } from "./band";
import { PAINT, channels, type PaintKey } from "./palette";

/**
 * the pictures on the walls of the houses of the village (the owner's word of 22.12.2026: "the pictures are to be interesting, with the laws of mathematics shown, not a cross of bricks"):
 * pixel pictures, a point of a picture is a block's tenth or less, drawn here in code so the sums in them can be counted and checked (paintings.test.ts). each house of a training has a
 * board of chalk on the wall across from its door with the law of its training, two pictures of the same way of counting on its side walls, and a sign over its door; each house of a
 * villager has three pictures of its own, pleasant ones with a little mathematics in them (symmetry, a tangram, Pythagoras' squares, a fractal).
 *
 * a picture is a grid of letters of the paints (palette.ts, `PAINT`), "." for its ground. all of them are laid side by side in one picture of the world (`atlas`), so every picture of the
 * village is one call to the screen (view.ts).
 *
 * the pictures follow the band of classes the player plays at (band.ts, the owner's word of 23.12.2026): a place on a wall keeps its name, and has a picture for the younger classes,
 * one for the middle ones (about the 3rd and 4th: place value, area and perimeter, fractions of a shape, division with a remainder) and one for the older ones (about the 5th to the
 * 7th: negative numbers, equivalent fractions, percentages, the area of a triangle, the angles of a triangle, Pythagoras, a coordinate grid). a house of a training keeps to its own
 * way of counting at every band. a pleasant picture with no counting in it (the sea, the flower, the rainbow, the rabbit, the honeycomb, Sierpinski) is the same at every band.
 * the pictures of the middle and older bands have twice the points, or three times for Pythagoras, so their cells can be counted; on the one picture of them all each place is as big as
 * its biggest variant, and a smaller variant is drawn on it with each point a square of points, so a change of band draws that one picture again and nothing else.
 */

export type Art = { readonly w: number; readonly h: number; readonly back: PaintKey; readonly cells: readonly PaintKey[] };

/** a grid of letters to draw on: its ground, and points that are put on it */
class Grid {
  readonly cells: PaintKey[];
  constructor(
    readonly w: number,
    readonly h: number,
    readonly back: PaintKey,
  ) {
    this.cells = Array.from({ length: w * h }, () => back);
  }
  put(x: number, y: number, k: PaintKey): void {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.cells[y * this.w + x] = k;
  }
  get(x: number, y: number): PaintKey {
    return this.cells[y * this.w + x];
  }
  fill(x: number, y: number, w: number, h: number, k: PaintKey): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, k);
  }
  /** a counter of two points by two */
  dot(x: number, y: number, k: PaintKey): void {
    this.fill(x, y, 2, 2, k);
  }
  /** rows of letters put from a point; "." leaves what is there */
  lines(x: number, y: number, rows: readonly string[]): void {
    rows.forEach((row, j) => [...row].forEach((ch, i) => ch !== "." && this.put(x + i, y + j, ch as PaintKey)));
  }
  /** a line of the small letters of numbers and signs, three points wide and five high with a point between, each in its colour; `size` points for each point of a letter */
  text(x: number, y: number, s: string, ks: PaintKey | readonly PaintKey[], size = 1): void {
    [...s].forEach((ch, n) => {
      const glyph = GLYPHS[ch];
      if (!glyph) throw new Error(`no letter ${ch}`);
      const k = typeof ks === "string" ? ks : ks[n];
      glyph.forEach((row, j) => [...row].forEach((on, i) => on === "#" && this.fill(x + (n * GLYPH_STEP + i) * size, y + j * size, size, size, k)));
    });
  }
  /** a jump over the number line, from one point of it to another: a bow of points over the line, and the head of an arrow where it lands */
  jump(from: number, to: number, line: number, high: number, k: PaintKey): void {
    const [a, b] = [Math.min(from, to), Math.max(from, to)];
    const mid = (a + b) / 2;
    const half = (b - a) / 2;
    let last = line - 1;
    for (let x = a; x <= b; x++) {
      const y = line - 1 - Math.round(high * (1 - ((x - mid) / half) ** 2));
      // the bow is unbroken: where it climbs more than a point at a step, the points between are filled
      for (let s = Math.min(y, last); s <= Math.max(y, last); s++) this.put(x, s, k);
      this.put(x, y, k);
      last = y;
    }
    this.put(to - 1, line - 2, k);
    this.put(to + 1, line - 2, k);
  }
  art(): Art {
    return { w: this.w, h: this.h, back: this.back, cells: this.cells };
  }
}

const GLYPH_STEP = 4;
const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["###", "..#", "###", "#..", "###"],
  "3": ["###", "..#", ".##", "..#", "###"],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "###", "..#", "###"],
  "6": ["###", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", "..#", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "###"],
  "+": ["...", ".#.", "###", ".#.", "..."],
  "-": ["...", "...", "###", "...", "..."],
  x: ["...", "#.#", ".#.", "#.#", "..."],
  ":": ["...", ".#.", "...", ".#.", "..."],
  "=": ["...", "###", "...", "###", "..."],
  "/": ["..#", "..#", ".#.", "#..", "#.."],
  "%": ["#.#", "..#", ".#.", "#..", "#.#"],
};

/** the sizes of the pictures, in points: the board of a training, a picture of a side wall, the picture over a bed, the sign over a door */
export const BOARD: readonly [number, number] = [24, 17];
export const SIDE: readonly [number, number] = [24, 16];
export const HOME: readonly [number, number] = [16, 16];
export const SIGN: readonly [number, number] = [16, 10];
/** the same places with twice the points (the pictures of the middle and older bands), and four times for Pythagoras' squares */
const BIG_BOARD: readonly [number, number] = [BOARD[0] * 2, BOARD[1] * 2];
const BIG_SIDE: readonly [number, number] = [SIDE[0] * 2, SIDE[1] * 2];
const BIG_HOME: readonly [number, number] = [HOME[0] * 2, HOME[1] * 2];
const HUGE_HOME: readonly [number, number] = [HOME[0] * 4, HOME[1] * 4];

/** a row of counters two points by two, `step` apart, from a point */
function counters(g: Grid, x: number, y: number, n: number, k: PaintKey, step = 3): void {
  for (let i = 0; i < n; i++) g.dot(x + i * step, y, k);
}

/** the counters of an array: rows by columns, `step` apart both ways */
function array(g: Grid, x: number, y: number, rows: number, cols: number, k: PaintKey, step = 3): void {
  for (let r = 0; r < rows; r++) counters(g, x, y + r * step, cols, k, step);
}

/** a number line: the line, a tick at each step, and longer ticks at every fifth */
function numberLine(g: Grid, y: number, from: number, step: number, count: number, k: PaintKey): void {
  g.fill(from - 1, y, step * count + 3, 1, k);
  for (let n = 0; n <= count; n++) {
    g.put(from + n * step, y + 1, k);
    if (n % 5 === 0) g.put(from + n * step, y + 2, k);
  }
}

/** bars of units side by side, each two points wide with a point between, from a point: the colour of each unit */
function units(g: Grid, x: number, y: number, high: number, ks: readonly PaintKey[]): void {
  ks.forEach((k, i) => g.fill(x + i * 3, y, 2, high, k));
}

const repeat = (k: PaintKey, n: number): PaintKey[] => Array.from({ length: n }, () => k);

/** a grid of cells, each `cell` points wide and high inside with a line of `line` round it; `paint` gives a cell's colour, or null where there is no cell */
function cells(g: Grid, x: number, y: number, cols: number, rows: number, cell: readonly [number, number], line: PaintKey, paint: (c: number, r: number) => PaintKey | null): void {
  const [cw, ch] = cell;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const k = paint(c, r);
      if (k === null) continue;
      const [cx, cy] = [x + c * (cw + 1), y + r * (ch + 1)];
      g.fill(cx, cy, cw + 2, ch + 2, line);
      g.fill(cx + 1, cy + 1, cw, ch, k);
    }
  }
}

/** the rim of a box, one point wide */
function outline(g: Grid, x: number, y: number, w: number, h: number, k: PaintKey): void {
  g.fill(x, y, w, 1, k);
  g.fill(x, y + h - 1, w, 1, k);
  g.fill(x, y, 1, h, k);
  g.fill(x + w - 1, y, 1, h, k);
}

/** a ten of the blocks of place value: a rod of ten points, one over another, in two shades by turns so each unit shows */
const TEN = 10;
function rod(g: Grid, x: number, y: number, shades: readonly [PaintKey, PaintKey]): void {
  for (let j = 0; j < TEN; j++) g.put(x, y + j, shades[j % 2]);
}

/** a hundred of the blocks of place value: a square of ten by ten points, in two shades like a chessboard */
function hundred(g: Grid, x: number, y: number): void {
  for (let j = 0; j < TEN; j++) for (let i = 0; i < TEN; i++) g.put(x + i, y + j, (i + j) % 2 === 0 ? "Y" : "O");
}

/* ---------------------------------------------------------------- addition */

/** addition is putting two groups together: three counters and two counters are five counters, 3 + 2 = 5 */
function addBoard(): Art {
  const g = new Grid(...BOARD, "A");
  counters(g, 2, 2, 3, "P");
  g.text(10, 1, "+", "W");
  counters(g, 15, 2, 2, "Y");
  // the two groups are brought together: a line under both, and an arrow down to the group of all of them
  g.fill(2, 5, 19, 1, "W");
  g.fill(10, 6, 3, 1, "W");
  g.put(11, 7, "W");
  counters(g, 5, 8, 3, "P");
  counters(g, 14, 8, 2, "Y");
  g.text(2, 11, "3+2=5", ["P", "W", "Y", "W", "W"]);
  return g.art();
}

/** addition on the number line: a jump of three from nought, then a jump of four, lands on seven, 3 + 4 = 7 */
function addLine(): Art {
  const g = new Grid(...SIDE, "S");
  g.text(2, 1, "3+4=7", ["M", "K", "B", "K", "R"]);
  numberLine(g, 13, 1, 2, 10, "K");
  g.jump(1, 7, 13, 3, "M");
  g.jump(7, 15, 13, 4, "B");
  g.fill(15, 13, 1, 3, "R");
  return g.art();
}

/** the order of the sum does not matter: three and four make a bar as long as four and three, 3 + 4 = 4 + 3 */
function addSwap(): Art {
  const g = new Grid(...SIDE, "S");
  units(g, 2, 3, 3, [...repeat("M", 3), ...repeat("B", 4)]);
  units(g, 2, 10, 3, [...repeat("B", 4), ...repeat("M", 3)]);
  g.text(10, 4, "=", "K");
  // the two ends of both bars on one line: they are as long as each other
  for (let y = 1; y <= 14; y += 2) {
    g.put(0, y, "K");
    g.put(22, y, "K");
  }
  return g.art();
}

/* ---------------------------------------------------------------- subtraction */

/** subtraction is taking away: of seven counters three are crossed out and four are left, 7 - 3 = 4 */
function subBoard(): Art {
  const g = new Grid(...BOARD, "A");
  counters(g, 2, 4, 4, "b");
  counters(g, 14, 4, 3, "M");
  // each counter taken away is crossed out with chalk
  for (const x of [14, 17, 20]) for (let s = 0; s < 4; s++) g.put(x - 1 + s, 6 - s, "W");
  // and the three are taken away together: a brace over them
  g.fill(13, 1, 9, 1, "Y");
  g.put(17, 0, "Y");
  g.text(2, 10, "7-3=4", ["W", "W", "M", "W", "b"]);
  return g.art();
}

/** subtraction on the number line: from nine a jump of four back lands on five, 9 - 4 = 5 */
function subLine(): Art {
  const g = new Grid(...SIDE, "S");
  g.text(2, 1, "9-4=5", ["K", "K", "B", "K", "M"]);
  numberLine(g, 13, 1, 2, 10, "K");
  g.fill(19, 13, 1, 3, "R");
  g.jump(19, 11, 13, 4, "B");
  g.fill(11, 13, 1, 3, "M");
  return g.art();
}

/** subtraction as the difference: a bar of seven and a bar of four, and the three units the shorter one lacks, 7 - 4 = 3 */
function subCompare(): Art {
  const g = new Grid(...SIDE, "S");
  g.text(2, 1, "7-4=3", ["M", "K", "B", "K", "O"]);
  units(g, 2, 7, 2, repeat("M", 7));
  units(g, 2, 11, 2, [...repeat("B", 4), ...repeat("D", 3)]);
  g.fill(14, 14, 8, 1, "O");
  g.put(17, 15, "O");
  g.put(18, 15, "O");
  return g.art();
}

/* ---------------------------------------------------------------- multiplication */

/** the order of the factors does not matter: three rows of four are as many as four rows of three, 3 × 4 = 4 × 3 */
function mulBoard(): Art {
  const g = new Grid(...BOARD, "A");
  array(g, 0, 1, 3, 4, "P");
  g.text(12, 2, "=", "W");
  array(g, 16, 0, 4, 3, "Y");
  g.text(0, 12, "3x4", ["P", "W", "P"]);
  g.text(13, 12, "4x3", ["Y", "W", "Y"]);
  return g.art();
}

/** the product is an area: a rectangle four squares wide and three high has twelve squares, 4 × 3 = 12 */
function mulArea(): Art {
  const g = new Grid(...SIDE, "S");
  const [cols, rows, cell] = [4, 3, 2];
  const [x0, y0] = [7, 6];
  g.fill(x0, y0, cols * (cell + 1) + 1, rows * (cell + 1) + 1, "K");
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) g.fill(x0 + 1 + c * (cell + 1), y0 + 1 + r * (cell + 1), cell, cell, (r + c) % 2 === 0 ? "P" : "M");
  g.text(x0 + 5, 0, "4", "B");
  g.text(2, y0 + 3, "3", "B");
  return g.art();
}

/** multiplication as equal jumps: four jumps of three land on twelve, 4 × 3 = 12 */
function mulJumps(): Art {
  const g = new Grid(...SIDE, "S");
  g.text(0, 1, "4x3=12", ["B", "K", "M", "K", "K", "K"]);
  // the line from nought to twelve, a tick at each three
  g.fill(1, 13, 23, 1, "K");
  for (let n = 0; n <= 4; n++) g.fill(2 + n * 5, 14, 1, n === 0 || n === 4 ? 2 : 1, "K");
  for (let n = 0; n < 4; n++) g.jump(2 + n * 5, 7 + n * 5, 13, 3, n % 2 === 0 ? "M" : "B");
  return g.art();
}

/* ---------------------------------------------------------------- division */

/** division is sharing into equal groups: twelve counters on three plates, four on each, 12 : 3 = 4 */
function divBoard(): Art {
  const g = new Grid(...BOARD, "A");
  for (const px of [1, 9, 17]) {
    // a plate: a round of chalk, the corners left out
    g.fill(px + 1, 1, 5, 1, "W");
    g.fill(px + 1, 7, 5, 1, "W");
    g.fill(px, 2, 1, 5, "W");
    g.fill(px + 6, 2, 1, 5, "W");
    for (const [dx, dy] of [
      [1, 2],
      [4, 2],
      [1, 5],
      [4, 5],
    ])
      g.dot(px + dx, dy, "Y");
  }
  g.text(1, 10, "12:3=4", ["Y", "Y", "W", "W", "W", "Y"]);
  return g.art();
}

/** a pie cut in four equal pieces, one of them taken: a quarter, 1/4 */
function divPie(): Art {
  const g = new Grid(...SIDE, "S");
  const [cx, cy, r] = [6, 8, 6];
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < 13; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > r + 0.5) continue;
      if (d > r - 0.6) g.put(x, y, "T");
      else g.put(x, y, x > cx && y < cy ? "P" : "Y");
    }
  }
  g.fill(cx, cy - r, 1, 2 * r + 1, "T");
  g.fill(cx - r, cy, 2 * r + 1, 1, "T");
  // the fraction as it is written in a book: one piece over a bar, the four pieces of the whole under it
  g.text(17, 1, "1", ["M"]);
  g.fill(15, 7, 7, 1, "K");
  g.text(17, 9, "4", ["K"]);
  return g.art();
}

/** the wall of fractions: one whole, two halves, three thirds and four quarters of the same length, each row as long as the whole */
function divWall(): Art {
  const g = new Grid(...SIDE, "S");
  const rows: readonly [number, PaintKey][] = [
    [1, "M"],
    [2, "O"],
    [3, "B"],
    [4, "G"],
  ];
  const width = 24;
  rows.forEach(([parts, k], row) => {
    const piece = width / parts;
    for (let p = 0; p < parts; p++) g.fill(p * piece, row * 4, piece - 1, 3, k);
  });
  return g.art();
}

/* ---------------------------------------------------------------- the signs over the doors */

/** a sign over a door: a board in the colour of the roof of its house, and the sign of its training on it, big */
function sign(edge: PaintKey, symbol: readonly string[]): Art {
  const g = new Grid(...SIGN, "S");
  g.fill(0, 0, SIGN[0], 1, edge);
  g.fill(0, SIGN[1] - 1, SIGN[0], 1, edge);
  g.fill(0, 0, 1, SIGN[1], edge);
  g.fill(SIGN[0] - 1, 0, 1, SIGN[1], edge);
  g.lines(0, 0, symbol);
  return g.art();
}

const SIGN_PLUS = ["", "", ".......RR", ".......RR", ".....RRRRRR", ".....RRRRRR", ".......RR", ".......RR"];
const SIGN_MINUS = ["", "", "", "", ".....BBBBBB", ".....BBBBBB"];
const SIGN_TIMES = ["", "", ".....MM..MM", "......MMMM", ".......MM", "......MMMM", ".....MM..MM"];
const SIGN_SHARE = ["", "", ".......VV", ".......VV", "", "", ".......VV", ".......VV"];

/* ---------------------------------------------------------------- the pictures of the villagers */

/** a butterfly, the same on both sides of its body: symmetry */
function butterfly(): Art {
  const g = new Grid(...HOME, "C");
  const left = [
    "........",
    "........",
    ".....K..",
    "......K.",
    ".MMM...K",
    "MPPPM..K",
    "MPYYPM.K",
    "MPYYPMMK",
    "MPPPPMMK",
    ".MMMMM.K",
    "..MOOO.K",
    ".OYYYO.K",
    ".OYOOO.K",
    "..OOO..K",
    "..P.....",
    "GGGGGGGG",
  ];
  left.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === ".") return;
      g.put(x, y, ch as PaintKey);
      g.put(HOME[0] - 1 - x, y, ch as PaintKey);
    }),
  );
  return g.art();
}

/** the triangle of Sierpinski: the odd numbers of Pascal's triangle, a triangle made of triangles made of triangles */
function sierpinski(): Art {
  const g = new Grid(...SIDE, "S");
  const tones: readonly PaintKey[] = ["M", "P", "V", "B"];
  for (let y = 0; y < SIDE[1]; y++) for (let x = 0; x <= y; x++) if ((x & (y - x)) === 0) g.put(4 + x, y, tones[Math.floor(y / 4)]);
  return g.art();
}

/** the sea at sunset with a sailing boat: the sails are triangles */
function sea(): Art {
  const g = new Grid(...SIDE, "C");
  g.fill(0, 9, SIDE[0], 7, "B");
  for (const [x, y] of [
    [2, 11],
    [9, 14],
    [15, 12],
    [20, 14],
    [21, 10],
  ])
    g.fill(x, y, 2, 1, "b");
  for (let y = 0; y < 9; y++) for (let x = 14; x < 21; x++) if (Math.hypot(x - 17, y - 4) <= 2.6) g.put(x, y, "Y");
  g.fill(19, 8, 5, 1, "G");
  g.fill(20, 7, 3, 1, "G");
  g.lines(3, 2, ["K.K", ".K."]);
  g.lines(8, 1, ["K.K", ".K."]);
  // the boat: a mast, a big sail and a small one, the hull
  g.fill(8, 3, 1, 7, "T");
  for (let y = 3; y <= 9; y++) g.fill(9, y, Math.floor((y - 2) * 0.7), 1, "W");
  for (let y = 5; y <= 9; y++) g.fill(8 - Math.floor((y - 4) * 0.6), y, Math.floor((y - 4) * 0.6), 1, "P");
  g.fill(4, 10, 9, 1, "T");
  g.fill(5, 11, 7, 1, "T");
  return g.art();
}

/** the tangram: a square cut into seven pieces (two big triangles, a middle one, two small ones, a square and a parallelogram) that make any figure */
function tangram(): Art {
  const g = new Grid(...HOME, "S");
  type Pt = readonly [number, number];
  const pieces: readonly { k: PaintKey; at: readonly Pt[] }[] = [
    { k: "R", at: [[0, 0], [4, 0], [2, 2]] },
    { k: "B", at: [[0, 0], [2, 2], [0, 4]] },
    { k: "G", at: [[4, 0], [4, 2], [3, 3], [3, 1]] },
    { k: "O", at: [[3, 1], [3, 3], [2, 2]] },
    { k: "V", at: [[2, 2], [3, 3], [2, 4], [1, 3]] },
    { k: "P", at: [[1, 3], [2, 4], [0, 4]] },
    { k: "Y", at: [[4, 2], [4, 4], [2, 4]] },
  ];
  const inside = (p: Pt, poly: readonly Pt[]): boolean => {
    let sign = 0;
    for (let i = 0; i < poly.length; i++) {
      const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
      const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      if (Math.abs(cross) < 1e-9) continue;
      if (sign === 0) sign = Math.sign(cross);
      else if (Math.sign(cross) !== sign) return false;
    }
    return true;
  };
  const scale = HOME[0] / 4;
  for (let y = 0; y < HOME[1]; y++) {
    for (let x = 0; x < HOME[0]; x++) {
      const p: Pt = [(x + 0.5) / scale, (y + 0.5) / scale];
      const piece = pieces.find((one) => inside(p, one.at));
      if (piece) g.put(x, y, piece.k);
    }
  }
  return g.art();
}

/** a honeycomb: the bees fill the plane with hexagons, with no gap and no overlap */
function honeycomb(): Art {
  const g = new Grid(...SIDE, "O");
  const centres: [number, number][] = [];
  for (let row = -1; row < 4; row++) for (let col = -1; col < 5; col++) centres.push([col * 7 + (row % 2 === 0 ? 0 : 3.5), row * 6]);
  const full = new Set(["1,1", "3,1", "2,2", "0,2"]);
  for (let y = 0; y < SIDE[1]; y++) {
    for (let x = 0; x < SIDE[0]; x++) {
      const by = centres.map(([cx, cy], i) => ({ i, d: Math.hypot((x + 0.5 - cx) / 1.15, y + 0.5 - cy) })).sort((a, b) => a.d - b.d);
      const [near, next] = by;
      if (next.d - near.d < 0.9) g.put(x, y, "T");
      else {
        const [cx, cy] = centres[near.i];
        g.put(x, y, full.has(`${Math.round((cx - (Math.round(cy / 6) % 2 === 0 ? 0 : 3.5)) / 7)},${Math.round(cy / 6)}`) ? "O" : "Y");
      }
    }
  }
  // a bee
  g.lines(15, 5, [".WW.", "KYKY", "KYKY"]);
  return g.art();
}

/** a flower in a pot on the sill */
function flowerPot(): Art {
  const g = new Grid(...SIDE, "C");
  g.lines(0, 0, [
    "...........PP...........",
    "..........PYYP..........",
    ".........PPYYPP.........",
    "..........PPPP..........",
    "...........gg...........",
    "........GG.gg...........",
    ".........GGgg.GG........",
    "...........ggGG.........",
    "...........gg...........",
    "...........gg...........",
    ".......RRRRRRRRRR.......",
    "........RRRRRRRR........",
    "........RRRRRRRR........",
    ".........RRRRRR.........",
    "TTTTTTTTTTTTTTTTTTTTTTTT",
    "tttttttttttttttttttttttt",
  ]);
  return g.art();
}

/** Pythagoras' squares: on the sides of a right triangle of three and four stand squares of nine and sixteen, and on its long side one of twenty-five, 9 + 16 = 25 */
function pythagoras(): Art {
  const g = new Grid(...HOME, "S");
  type Pt = readonly [number, number];
  const shapes: readonly { k: [PaintKey, PaintKey]; at: readonly Pt[] }[] = [
    // the triangle (y up), its square on the side of three, on the side of four, on the long side of five
    { k: ["L", "L"], at: [[0, 0], [4, 0], [0, 3]] },
    { k: ["P", "M"], at: [[-3, 0], [0, 0], [0, 3], [-3, 3]] },
    { k: ["b", "B"], at: [[0, -4], [4, -4], [4, 0], [0, 0]] },
    { k: ["Y", "O"], at: [[4, 0], [7, 4], [3, 7], [0, 3]] },
  ];
  const inside = (p: Pt, poly: readonly Pt[]): boolean => {
    let sign = 0;
    for (let i = 0; i < poly.length; i++) {
      const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
      const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      if (sign === 0) sign = Math.sign(cross);
      else if (Math.sign(cross) !== sign) return false;
    }
    return true;
  };
  // how near a point lies to the sides of a shape: the long square, turned, shows no squares of its own, so its rim is drawn darker than its inside
  const nearSide = (p: Pt, poly: readonly Pt[]): number =>
    Math.min(
      ...poly.map((a, n) => {
        const b = poly[(n + 1) % poly.length];
        return Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]);
      }),
    );
  const turned = shapes[3];
  for (let j = -4; j < 7; j++) {
    for (let i = -3; i < 7; i++) {
      const p: Pt = [i + 0.5, j + 0.5];
      const shape = shapes.find((s) => inside(p, s.at));
      if (!shape) continue;
      const k = shape === turned ? shape.k[nearSide(p, shape.at) < 0.75 ? 1 : 0] : shape.k[(((i + j) % 2) + 2) % 2];
      g.put(i + 6, 10 - j, k);
    }
  }
  return g.art();
}

/** a rainbow over green hills */
function rainbow(): Art {
  const g = new Grid(...SIDE, "C");
  const bands: readonly PaintKey[] = ["R", "O", "Y", "G", "B", "V"];
  for (let y = 0; y < SIDE[1]; y++) {
    for (let x = 0; x < SIDE[0]; x++) {
      const d = Math.hypot(x + 0.5 - 12, y + 0.5 - 16);
      const band = Math.floor(12 - d);
      if (band >= 0 && band < bands.length) g.put(x, y, bands[band]);
    }
  }
  g.lines(0, 10, ["WWW", "WWWW", "WWW"]);
  g.lines(20, 10, [".WWW", "WWWW", ".WWW"]);
  for (let x = 0; x < SIDE[0]; x++) {
    const top = 13 + Math.round(Math.sin(x / 3) * 1.2);
    for (let y = top; y < SIDE[1]; y++) g.put(x, y, y === top ? "G" : "g");
  }
  return g.art();
}

/** a rabbit of the village, the head and the long ears */
function bunny(): Art {
  const g = new Grid(...SIDE, "b");
  g.lines(0, 0, [
    "........WW....WW........",
    ".......WPW....WPW.......",
    ".......WPW....WPW.......",
    ".......WPW....WPW.......",
    ".......WWW....WWW.......",
    "......WWWWWWWWWWWW......",
    ".....WWWWWWWWWWWWWW.....",
    ".....WWKWWWWWWWWKWW.....",
    ".....WWKWWWWWWWWKWW.....",
    ".....WPWWWWMMWWWWPW.....",
    "......WWWWWLLWWWWW......",
    ".......WWWWWWWWWW.......",
    "......WWWWWWWWWWWW......",
    ".....WWWWWWWWWWWWWW.....",
    "....WWWWWWWWWWWWWWWW....",
    "....WWWWWWWWWWWWWWWW....",
  ]);
  return g.art();
}

/* ================================================================ the middle band (about the 3rd and 4th classes) */

/** place value: two hundreds, three tens and five ones are 235, 235 = 200 + 30 + 5 */
function placeValue(): Art {
  const g = new Grid(...BIG_BOARD, "A");
  g.text(0, 1, "235=200+30+5", ["Y", "P", "b", "W", "Y", "Y", "Y", "W", "P", "P", "W", "b"]);
  hundred(g, 2, 10);
  hundred(g, 13, 10);
  for (const x of [25, 27, 29]) rod(g, x, 10, ["M", "P"]);
  for (let n = 0; n < 5; n++) g.put(33 + n * 2, 19, "b");
  // under each kind of block, how many of it there are
  g.text(11, 26, "2", "Y");
  g.text(26, 26, "3", "P");
  g.text(36, 26, "5", "b");
  return g.art();
}

/** adding with a carry: 47 + 38, the seven ones and three of the eight ones make a new ten, 85 */
function carryAdd(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  const pink = ["M", "P"] as const;
  const blue = ["B", "b"] as const;
  g.text(0, 1, "47+38=85", ["M", "M", "K", "B", "B", "K", "K", "K"]);
  for (const x of [1, 3, 5, 7]) rod(g, x, 8, pink);
  for (let n = 0; n < 7; n++) g.put(10 + n * 2, 17, "M");
  for (const x of [1, 3, 5]) rod(g, x, 21, blue);
  for (let n = 0; n < 8; n++) g.put(8 + n * 2, 30, "B");
  g.text(25, 16, "=", "K");
  for (const x of [31, 33, 35, 37]) rod(g, x, 8, pink);
  for (const x of [39, 41, 43]) rod(g, x, 8, blue);
  // the new ten: the seven ones of 47 and three ones of 38
  for (let j = 0; j < TEN; j++) g.put(45, 8 + j, j < 7 ? "M" : "B");
  for (let n = 0; n < 5; n++) g.put(31 + n * 2, 21, "B");
  return g.art();
}

/** fractions of a shape: a half and a quarter of a square are three quarters of it, 1/2 + 1/4 = 3/4 */
function halfAndQuarter(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  g.text(2, 1, "1/2+1/4=3/4", ["P", "P", "P", "K", "B", "B", "B", "K", "K", "K", "K"]);
  cells(g, 14, 9, 2, 2, [9, 9], "K", (c, r) => (c === 0 ? "P" : r === 0 ? "B" : "D"));
  return g.art();
}

/** the area of a shape with a corner cut away: a rectangle of six by four, four squares taken, twenty left, 6 × 4 - 4 = 20 */
function areaCut(): Art {
  const g = new Grid(...BIG_BOARD, "A");
  g.text(8, 1, "6x4-4=20", ["Y", "W", "Y", "W", "b", "W", "W", "W"]);
  cells(g, 8, 10, 6, 4, [4, 4], "a", (c, r) => (c >= 4 && r < 2 ? "b" : "Y"));
  return g.art();
}

/** subtraction on the line from 60 to 100: from a hundred three jumps of ten and one of five back land on 65, 100 - 35 = 65 */
function hundredLine(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  const at = (v: number) => 3 + (v - 60);
  const line = 22;
  g.text(2, 1, "100-35=65", ["K", "K", "K", "K", "B", "B", "K", "M", "M"]);
  g.fill(at(60) - 1, line, at(100) - at(60) + 3, 1, "K");
  for (let v = 60; v <= 100; v += 5) {
    g.put(at(v), line + 1, "K");
    if (v % 10 === 0) g.put(at(v), line + 2, "K");
  }
  for (const v of [100, 90, 80]) g.jump(at(v), at(v - 10), line, 4, "B");
  g.jump(at(70), at(65), line, 2, "M");
  g.fill(at(100), line + 1, 1, 3, "R");
  g.fill(at(65), line + 1, 1, 3, "M");
  g.text(at(100) - 6, line + 5, "100", "R");
  g.text(at(65) - 3, line + 5, "65", "M");
  return g.art();
}

/** subtraction on a grid of fifty: thirty-two squares taken, eighteen left, 50 - 32 = 18 */
function restGrid(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  g.text(8, 1, "50-32=18", ["K", "K", "K", "B", "B", "K", "O", "O"]);
  cells(g, 3, 9, 10, 5, [3, 3], "L", (c, r) => (r * 10 + c < 32 ? "B" : "O"));
  return g.art();
}

/** a pattern of the table of three: on the square of the numbers from 1 to 100 the threes lie on slanting lines */
function tablePattern(): Art {
  const g = new Grid(...BIG_BOARD, "A");
  cells(g, 1, 1, 10, 10, [2, 2], "A", (c, r) => ((r * 10 + c + 1) % 3 === 0 ? "Y" : "a"));
  g.text(36, 3, "x3", ["W", "Y"]);
  g.text(36, 12, "3", "Y");
  g.text(36, 19, "6", "Y");
  g.text(36, 26, "9", "Y");
  return g.art();
}

/** the area and the perimeter of a rectangle of five by three: fifteen squares inside, sixteen sides of a square round it */
function perimeter(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  const [x0, y0, cols, rows] = [8, 8, 5, 3];
  g.text(12, 0, "5x3=15", ["P", "K", "M", "K", "K", "K"]);
  cells(g, x0, y0, cols, rows, [4, 4], "L", (c, r) => ((r + c) % 2 === 0 ? "P" : "M"));
  // a red dash along each side of a square on the rim
  for (let c = 0; c < cols; c++) {
    g.fill(x0 + 1 + c * 5, y0 - 2, 4, 1, "R");
    g.fill(x0 + 1 + c * 5, y0 + rows * 5 + 2, 4, 1, "R");
  }
  for (let r = 0; r < rows; r++) {
    g.fill(x0 - 2, y0 + 1 + r * 5, 1, 4, "R");
    g.fill(x0 + cols * 5 + 2, y0 + 1 + r * 5, 1, 4, "R");
  }
  g.text(4, 27, "5+3+5+3=16", "R");
  return g.art();
}

/** a product taken apart: seven rows of six are five rows of six and two rows of six, 7 × 6 = 30 + 12 = 42 */
function splitProduct(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  g.text(10, 1, "7x6=42", "K");
  cells(g, 2, 8, 6, 7, [2, 2], "L", (_, r) => (r < 5 ? "B" : "O"));
  g.text(24, 10, "5x6=30", "B");
  g.text(24, 23, "2x6=12", "O");
  return g.art();
}

/** division with a remainder: fourteen counters on four plates, three on each and two left over, 14 = 4 × 3 + 2 */
function remainderPlates(): Art {
  const g = new Grid(...BIG_BOARD, "A");
  for (const px of [1, 12, 23, 34]) {
    outline(g, px, 3, 10, 6, "W");
    for (const dx of [1, 4, 7]) g.dot(px + dx, 5, "Y");
  }
  g.dot(45, 3, "O");
  g.dot(45, 7, "O");
  // "14:4=3" alone would be false: the quotient goes with its remainder, written below as 14 = 4 x 3 + 2
  g.text(16, 14, "14:4", "W");
  g.text(8, 23, "14=4x3+2", ["W", "W", "W", "W", "W", "Y", "W", "O"]);
  return g.art();
}

/** a third of a number: twelve counters in three equal boxes, a third of them is four, 12 : 3 = 4 */
function thirdOf(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  g.text(13, 1, "12:3=4", ["K", "K", "K", "K", "K", "M"]);
  [6, 19, 32].forEach((bx, n) => {
    outline(g, bx, 9, 11, 11, "K");
    for (const [dx, dy] of [
      [2, 2],
      [7, 2],
      [2, 7],
      [7, 7],
    ])
      g.dot(bx + dx, 9 + dy, n === 0 ? "M" : "b");
  });
  g.text(6, 22, "1/3", "M");
  return g.art();
}

/** division with a remainder on the number line: three jumps of five land on fifteen, two are left to seventeen, 17 = 5 × 3 + 2 */
function remainderLine(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  const at = (n: number) => 4 + n * 2;
  const line = 22;
  g.text(8, 1, "17=5x3+2", ["K", "K", "K", "B", "K", "M", "K", "O"]);
  g.fill(at(0) - 1, line, at(20) - at(0) + 3, 1, "K");
  for (let n = 0; n <= 20; n++) {
    g.put(at(n), line + 1, "K");
    if (n % 5 === 0) g.put(at(n), line + 2, "K");
  }
  for (let n = 0; n < 3; n++) g.jump(at(n * 5), at(n * 5 + 5), line, 4, n % 2 === 0 ? "B" : "M");
  g.fill(at(15), line - 1, at(17) - at(15) + 1, 1, "O");
  g.fill(at(17), line + 1, 1, 3, "R");
  g.text(at(0) - 1, line + 5, "0", "K");
  g.text(at(17) - 3, line + 5, "17", "R");
  return g.art();
}

/** a snowflake: the same on both sides of four lines through its middle, symmetry */
function snowflake(): Art {
  const g = new Grid(...BIG_HOME, "C");
  const mid = (BIG_HOME[0] - 1) / 2;
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const a = Math.abs(x - mid) - 0.5;
      const b = Math.abs(y - mid) - 0.5;
      const [p, q] = [Math.max(a, b), Math.min(a, b)];
      let k: PaintKey | null = null;
      if ((q === 0 && p <= 13) || (p === q && p <= 8)) k = "N";
      if ((q === p - 9 && q >= 1 && q <= 3) || (q === p - 5 && q >= 1 && q <= 2)) k = "B";
      if (p <= 1 || (q === 0 && p === 13)) k = "W";
      if (k) g.put(x, y, k);
    }
  }
  return g.art();
}

/** a square halved again and again: a half, a quarter, an eighth, a sixteenth, a thirty-second and two sixty-fourths fill it, with nothing left over */
function halving(): Art {
  const g = new Grid(...BIG_HOME, "S");
  const parts: readonly [number, number, number, number, PaintKey][] = [
    [0, 0, 16, 32, "R"],
    [16, 0, 16, 16, "O"],
    [16, 16, 8, 16, "Y"],
    [24, 16, 8, 8, "G"],
    [24, 24, 4, 8, "B"],
    [28, 24, 4, 4, "V"],
    [28, 28, 4, 4, "P"],
  ];
  for (const [x, y, w, h, k] of parts) g.fill(x, y, w, h, k);
  return g.art();
}

/* ================================================================ the older band (about the 5th to the 7th classes) */

/** the number line from -5 to 5 on a board, four points to a unit: a jump from one number to another, the start and the end marked and named, nought named */
function signedJump(title: string, colours: readonly PaintKey[], from: number, to: number): Art {
  const g = new Grid(...BIG_BOARD, "A");
  const at = (n: number) => 24 + n * 4;
  const line = 24;
  g.text(12, 2, title, colours);
  g.fill(at(-5) - 1, line, at(5) - at(-5) + 3, 1, "W");
  for (let n = -5; n <= 5; n++) g.put(at(n), line + 1, "W");
  g.put(at(0), line + 2, "W");
  g.jump(at(from), at(to), line, 8, "Y");
  g.fill(at(from), line + 1, 1, 3, "P");
  g.fill(at(to), line + 1, 1, 3, "O");
  const name = (n: number, k: PaintKey) => g.text(at(n) - (n < 0 ? 3 : 1), line + 5, String(n), k);
  name(from, "P");
  name(to, "O");
  name(0, "W");
  return g.art();
}

/** fractions with other parts: a third is two sixths, and with a sixth they are three sixths, a half, 1/3 + 1/6 = 1/2 */
function thirdAndSixth(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  g.text(2, 1, "1/3+1/6=1/2", ["B", "B", "B", "K", "O", "O", "O", "K", "M", "M", "M"]);
  cells(g, 2, 9, 2, 1, [20, 8], "K", (c) => (c === 0 ? "M" : "D"));
  cells(g, 2, 20, 6, 1, [6, 8], "K", (c) => (c < 2 ? "B" : c === 2 ? "O" : "D"));
  return g.art();
}

/** the angles of a triangle, 60°, 50° and 70°, put side by side make a straight angle, 60 + 50 + 70 = 180 */
const ANGLES = { a: 60, b: 50, c: 70 } as const;
function angleSum(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  const rad = Math.PI / 180;
  g.text(0, 1, "60+50+70=180", ["P", "P", "K", "B", "B", "K", "O", "O", "K", "K", "K", "K"]);
  // the triangle: its corners A and B on the ground, C where the sides at the angles of A and B meet
  type Pt = readonly [number, number];
  const A: Pt = [1, 29];
  const B: Pt = [22, 29];
  const side = ((B[0] - A[0]) * Math.sin(ANGLES.b * rad)) / Math.sin(ANGLES.c * rad);
  const C: Pt = [A[0] + side * Math.cos(ANGLES.a * rad), A[1] - side * Math.sin(ANGLES.a * rad)];
  const corners: readonly [Pt, PaintKey][] = [
    [A, "P"],
    [B, "B"],
    [C, "O"],
  ];
  const cross = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const edges: readonly [Pt, Pt][] = [
    [A, B],
    [B, C],
    [C, A],
  ];
  const [NEAR, RIM] = [6.5, 0.8];
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < B[0] + 1; x++) {
      const p: Pt = [x + 0.5, y + 0.5];
      const s = edges.map(([q, r]) => cross(q, r, p));
      if (!(s.every((v) => v <= 0) || s.every((v) => v >= 0))) continue;
      const rim = Math.min(...edges.map(([q, r], n) => Math.abs(s[n]) / Math.hypot(r[0] - q[0], r[1] - q[1])));
      const corner = corners.find(([q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < NEAR);
      g.put(x, y, rim < RIM ? "K" : corner ? corner[1] : "D");
    }
  }
  // the three angles side by side on a straight line: a half of a round, cut at 60° and at 60° + 70°
  const [cx, cy, r] = [35.5, 29.5, 11.5];
  for (let y = 0; y < g.h; y++) {
    for (let x = 24; x < g.w; x++) {
      const [dx, dy] = [x + 0.5 - cx, cy - (y + 0.5)];
      if (dy < 0 || Math.hypot(dx, dy) > r) continue;
      const turn = Math.atan2(dy, dx) / rad;
      g.put(x, y, turn > 180 - ANGLES.a ? "P" : turn > ANGLES.b ? "O" : "B");
    }
  }
  g.fill(23, 30, 25, 1, "K");
  return g.art();
}

/** taking away fractions: three quarters less a half, the half is two quarters, one quarter is left, 3/4 - 1/2 = 1/4 */
function quarterLeft(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  g.text(2, 1, "3/4-1/2=1/4", ["K", "K", "K", "K", "M", "M", "M", "K", "O", "O", "O"]);
  cells(g, 1, 9, 4, 1, [10, 8], "K", (c) => (c < 2 ? "B" : c === 2 ? "O" : "D"));
  cells(g, 1, 20, 2, 1, [21, 8], "K", (c) => (c === 0 ? "M" : "D"));
  return g.art();
}

/** negative numbers on a thermometer: from three degrees it gets seven colder, to four below nought, 3 - 7 = -4 */
function thermometer(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  const at = (t: number) => 17 - t * 2;
  g.text(24, 1, "3-7=-4", ["B", "K", "B", "K", "R", "R"]);
  outline(g, 8, at(5) - 2, 5, at(-5) - at(5) + 4, "K");
  g.fill(8, at(-5) + 2, 5, 3, "R");
  g.fill(9, at(-4), 3, at(-5) + 2 - at(-4), "R");
  for (let t = -5; t <= 5; t++) g.fill(t === 0 ? 4 : 6, at(t), t === 0 ? 4 : 2, 1, "K");
  // seven degrees colder: an arrow down from three to four below nought
  g.fill(14, at(3), 3, 1, "B");
  g.fill(15, at(3), 1, at(-4) - at(3) + 1, "B");
  g.put(14, at(-4) - 1, "B");
  g.put(16, at(-4) - 1, "B");
  g.text(19, at(3) - 2, "3", "B");
  g.text(19, at(0) - 2, "0", "K");
  g.text(19, at(-4) - 2, "-4", "R");
  return g.art();
}

/** a coordinate grid: the points of the table of two, (1, 2), (2, 4) … (5, 10), lie on one straight line */
function doublePoints(): Art {
  const g = new Grid(...BIG_BOARD, "A");
  const [ox, oy, u, top] = [4, 32, 3, 5];
  for (let i = 0; i <= top; i++) g.fill(ox + i * u, oy - top * 2 * u, 1, top * 2 * u + 1, "a");
  for (let j = 0; j <= top * 2; j++) g.fill(ox, oy - j * u, top * u + 1, 1, "a");
  g.fill(ox, 1, 1, oy, "W");
  g.fill(ox, oy, top * u + 3, 1, "W");
  for (let n = 1; n <= top; n++) {
    g.fill(ox + n * u - 1, oy - n * 2 * u - 1, 3, 3, "Y");
    const answer = String(n * 2);
    g.text(23, 2 + (n - 1) * 6, `${n}x2=${answer}`, [...repeat("W", 4), ...repeat("Y", answer.length)]);
  }
  return g.art();
}

/** equal fractions: one half, two quarters and four eighths are as long as each other, 1/2 = 2/4 = 4/8 */
function equalFractions(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  g.text(2, 1, "1/2=2/4=4/8", ["M", "M", "M", "K", "M", "M", "M", "K", "M", "M", "M"]);
  const rows: readonly [number, number][] = [
    [2, 19],
    [4, 9],
    [8, 4],
  ];
  rows.forEach(([parts, w], row) => cells(g, 3, 8 + row * 8, parts, 1, [w, 5], "K", (c) => (c < parts / 2 ? "M" : "D")));
  return g.art();
}

/** square numbers: squares of one, two, three and four, each the one before with an odd number more round it, 1 + 3 + 5 + 7 = 16 */
function squareNumbers(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  const rings: readonly PaintKey[] = ["R", "O", "G", "B"];
  g.text(4, 1, "1+3+5+7=16", ["R", "K", "O", "K", "G", "K", "B", "K", "K", "K"]);
  let x = 2;
  for (let n = 1; n <= rings.length; n++) {
    const side = n * 3 + 1;
    cells(g, x, 23 - side, n, n, [2, 2], "L", (c, r) => rings[Math.max(c, r)]);
    const label = String(n * n);
    g.text(x + Math.floor((side - (label.length * GLYPH_STEP - 1)) / 2), 25, label, "K");
    x += side + 3;
  }
  return g.art();
}

/** percent: a quarter of the square of a hundred is twenty-five squares, 25 % = 1/4 */
function percentGrid(): Art {
  const g = new Grid(...BIG_BOARD, "A");
  cells(g, 1, 1, 10, 10, [2, 2], "A", (c, r) => (c < 5 && r < 5 ? "Y" : "a"));
  g.text(35, 6, "25%", ["Y", "Y", "W"]);
  g.text(39, 14, "=", "W");
  g.text(35, 22, "1/4", ["Y", "W", "W"]);
  return g.art();
}

/** the area of a triangle: the slanting line cuts a rectangle of six by four into two equal triangles, each 6 × 4 : 2 = 12 */
function triangleHalf(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  const [x0, y0, cols, rows, step] = [8, 9, 6, 4, 5];
  g.text(8, 1, "6x4:2=12", ["K", "K", "K", "K", "K", "K", "Y", "Y"]);
  cells(g, x0, y0, cols, rows, [step - 1, step - 1], "L", () => "D");
  // the line from the corner below on the left to the corner above on the right; a point and its twin turned half round the middle lie on its two sides, so the halves are equal
  const [ax, ay, bx, by] = [x0 + 0.5, y0 + rows * step + 0.5, x0 + cols * step + 0.5, y0 + 0.5];
  const long = Math.hypot(bx - ax, by - ay);
  for (let y = y0; y <= y0 + rows * step; y++) {
    for (let x = x0; x <= x0 + cols * step; x++) {
      const off = ((bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax)) / long;
      if (Math.abs(off) < 0.6) g.put(x, y, "K");
      else if (g.get(x, y) === "D") g.put(x, y, off > 0 ? "Y" : "B");
    }
  }
  return g.art();
}

/** simplifying a fraction: six eighths are as much as three quarters, 6/8 = 3/4 */
function simplify(): Art {
  const g = new Grid(...BIG_SIDE, "S");
  g.text(10, 1, "6/8=3/4", ["M", "M", "M", "K", "B", "B", "B"]);
  cells(g, 3, 9, 8, 1, [4, 7], "K", (c) => (c < 6 ? "M" : "D"));
  cells(g, 3, 20, 4, 1, [9, 7], "K", (c) => (c < 3 ? "B" : "D"));
  return g.art();
}

/** a pinwheel: turned a quarter round it is the same, the symmetry of turning */
function pinwheel(): Art {
  const g = new Grid(...BIG_HOME, "C");
  const blades: readonly PaintKey[] = ["R", "Y", "B", "G"];
  const half = BIG_HOME[0] / 2;
  const reach = half - 3;
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      let [u, v] = [x + 0.5 - half, y + 0.5 - half];
      let turns = 0;
      while (!(u > 0 && v > 0)) {
        [u, v] = [-v, u];
        turns++;
      }
      if (v <= u && u <= reach) g.put(x, y, blades[turns]);
    }
  }
  g.fill(half - 1, half - 1, 2, 2, "W");
  return g.art();
}

/** a little house on a coordinate grid: its corners at (1, 1), (5, 1), (5, 4), (3, 6) and (1, 4); its walls are twelve squares, its roof four */
export const GRID_HOUSE: readonly (readonly [number, number])[] = [
  [1, 1],
  [5, 1],
  [5, 4],
  [3, 6],
  [1, 4],
];
function gridHouse(): Art {
  const g = new Grid(...BIG_HOME, "S");
  const [ox, oy, u, top] = [3, 28, 4, 6];
  for (let i = 0; i <= top; i++) {
    g.fill(ox + i * u, oy - top * u, 1, top * u + 1, "L");
    g.fill(ox, oy - i * u, top * u + 1, 1, "L");
  }
  // the house is filled in the squares only, so its squares can be counted
  const inside = (px: number, py: number): boolean => {
    const [X, Y] = [(px + 0.5 - ox) / u, (oy - py - 0.5) / u];
    return GRID_HOUSE.every((a, n) => {
      const b = GRID_HOUSE[(n + 1) % GRID_HOUSE.length];
      return (b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0]) >= 0;
    });
  };
  const wallTop = 4;
  for (let py = 0; py < g.h; py++) {
    for (let px = 0; px < g.w; px++) {
      if ((px - ox) % u === 0 || (oy - py) % u === 0 || !inside(px, py)) continue;
      g.put(px, py, (oy - py) / u > wallTop ? "R" : "O");
    }
  }
  g.fill(ox, 1, 1, oy, "K");
  g.fill(ox, oy, top * u + 2, 1, "K");
  for (const [x, y] of GRID_HOUSE) g.fill(ox + x * u - 1, oy - y * u - 1, 3, 3, "N");
  return g.art();
}

/** Pythagoras' squares big enough to count: on the legs of three and four squares of nine and sixteen cells, on the long side one of twenty-five, turned, 9 + 16 = 25 */
function pythagorasCounted(): Art {
  const g = new Grid(...HUGE_HOME, "S");
  type Pt = readonly [number, number];
  // a unit of the drawing (x to the right, y up, a unit for a side of a cell) is five points of the picture; the drawing's corner (-3, 7) is at the picture's (10, 4)
  const [ox, oy, u, left, high] = [10, 4, 5, 3, 7];
  const squares: readonly { at: Pt; a: Pt; b: Pt; n: number; cell: PaintKey; line: PaintKey }[] = [
    { at: [-3, 0], a: [1, 0], b: [0, 1], n: 3, cell: "P", line: "M" },
    { at: [0, -4], a: [1, 0], b: [0, 1], n: 4, cell: "b", line: "B" },
    { at: [4, 0], a: [3 / 5, 4 / 5], b: [-4 / 5, 3 / 5], n: 5, cell: "Y", line: "O" },
  ];
  const LINE = 0.6;
  for (let py = 0; py < g.h; py++) {
    for (let px = 0; px < g.w; px++) {
      const [X, Y] = [(px - ox) / u - left, high - (py - oy) / u];
      let k: PaintKey | null = null;
      for (const s of squares) {
        const [dx, dy] = [X - s.at[0], Y - s.at[1]];
        const [i, j] = [dx * s.a[0] + dy * s.a[1], dx * s.b[0] + dy * s.b[1]];
        if (i < 0 || j < 0 || i > s.n || j > s.n) continue;
        const near = Math.min(Math.abs(i - Math.round(i)), Math.abs(j - Math.round(j))) * u;
        k = near < LINE ? s.line : s.cell;
        break;
      }
      // the triangle with its right angle at nought, its legs of four along x and of three along y
      if (!k && X > 0 && Y > 0 && X / 4 + Y / 3 < 1) k = "G";
      if (k) g.put(px, py, k);
    }
  }
  g.text(0, 2, "9+16", ["M", "K", "B", "B"], 2);
  g.text(0, 14, "=25", ["K", "O", "O"], 2);
  return g.art();
}

const PYTHAGORAS_COUNTED = pythagorasCounted();

/** every place for a picture in the village by its name, with its picture for each band: the younger one always, the others where the picture differs */
export const PAINTINGS = {
  "add.board": { younger: addBoard(), middle: placeValue(), older: signedJump("-3+5=2", ["P", "P", "W", "Y", "W", "O"], -3, 2) },
  "add.line": { younger: addLine(), middle: carryAdd(), older: thirdAndSixth() },
  "add.swap": { younger: addSwap(), middle: halfAndQuarter(), older: angleSum() },
  "add.sign": { younger: sign("P", SIGN_PLUS) },
  "sub.board": { younger: subBoard(), middle: areaCut(), older: signedJump("2-5=-3", ["P", "W", "Y", "W", "O", "O"], 2, -3) },
  "sub.line": { younger: subLine(), middle: hundredLine(), older: quarterLeft() },
  "sub.compare": { younger: subCompare(), middle: restGrid(), older: thermometer() },
  "sub.sign": { younger: sign("b", SIGN_MINUS) },
  "mul.board": { younger: mulBoard(), middle: tablePattern(), older: doublePoints() },
  "mul.area": { younger: mulArea(), middle: perimeter(), older: equalFractions() },
  "mul.jumps": { younger: mulJumps(), middle: splitProduct(), older: squareNumbers() },
  "mul.sign": { younger: sign("P", SIGN_TIMES) },
  "div.board": { younger: divBoard(), middle: remainderPlates(), older: percentGrid() },
  "div.pie": { younger: divPie(), middle: thirdOf(), older: triangleHalf() },
  "div.wall": { younger: divWall(), middle: remainderLine(), older: simplify() },
  "div.sign": { younger: sign("b", SIGN_SHARE) },
  "home.butterfly": { younger: butterfly(), middle: snowflake(), older: pinwheel() },
  "home.sierpinski": { younger: sierpinski() },
  "home.sea": { younger: sea() },
  "home.tangram": { younger: tangram(), middle: halving(), older: gridHouse() },
  "home.honeycomb": { younger: honeycomb() },
  "home.flowerpot": { younger: flowerPot() },
  "home.pythagoras": { younger: pythagoras(), middle: PYTHAGORAS_COUNTED, older: PYTHAGORAS_COUNTED },
  "home.rainbow": { younger: rainbow() },
  "home.bunny": { younger: bunny() },
} as const satisfies Record<string, ByBand<Art>>;
export type PaintingId = keyof typeof PAINTINGS;
export const PAINTING_IDS = Object.keys(PAINTINGS) as PaintingId[];

/** the picture of a place for a band */
export function artOf(id: PaintingId, band: Band = currentBand()): Art {
  return forBand<Art>(PAINTINGS[id], band);
}

/* ---------------------------------------------------------------- one picture of all of them */

/**
 * the places of the pictures on the picture of all: laid in rows from the top left, a row as wide as `SHEET_WIDTH`, a point round each picture that repeats its edge (so the smoothing
 * far off takes no colour of a neighbour). a place is as big as the biggest picture it has at any band, so the places are the same at every band and the faces on the walls keep them
 */
const SHEET_WIDTH = 256;
const PAD = 1;
const BYTES = 4;
const OPAQUE = 255;

type Rect = readonly [number, number, number, number];
export type Atlas = {
  width: number;
  height: number;
  /** the points, four numbers each, row 0 on top */
  pixels: Uint8Array;
  /** where each picture lies on it, as shares of its width and height from the top left: u0, v0 (top), u1, v1 (bottom); the same at every band */
  rects: Readonly<Record<PaintingId, Rect>>;
};

/** the size of a place: the biggest of its pictures; each picture of it is that size or a whole part of it, the same shape */
export function placeSize(id: PaintingId): readonly [number, number] {
  const arts = BANDS.map((b) => artOf(id, b));
  return [Math.max(...arts.map((a) => a.w)), Math.max(...arts.map((a) => a.h))];
}

type Layout = { width: number; height: number; corners: Readonly<Record<PaintingId, readonly [number, number]>>; rects: Readonly<Record<PaintingId, Rect>> };
let laid: Layout | null = null;
function layout(): Layout {
  if (laid) return laid;
  const corners = {} as Record<PaintingId, readonly [number, number]>;
  let [x, y, rowHigh] = [0, 0, 0];
  for (const id of PAINTING_IDS) {
    const [w, h] = placeSize(id);
    if (x + w + 2 * PAD > SHEET_WIDTH) [x, y, rowHigh] = [0, y + rowHigh, 0];
    corners[id] = [x + PAD, y + PAD];
    x += w + 2 * PAD;
    rowHigh = Math.max(rowHigh, h + 2 * PAD);
  }
  const height = y + rowHigh;
  const rects = {} as Record<PaintingId, Rect>;
  for (const id of PAINTING_IDS) {
    const [ox, oy] = corners[id];
    const [w, h] = placeSize(id);
    rects[id] = [ox / SHEET_WIDTH, oy / height, (ox + w) / SHEET_WIDTH, (oy + h) / height];
  }
  laid = { width: SHEET_WIDTH, height, corners, rects };
  return laid;
}

let drawn: { band: Band; atlas: Atlas } | null = null;

/** all the pictures of a band laid on one picture, made again only when another band is asked for */
export function atlas(band: Band = currentBand()): Atlas {
  if (drawn?.band === band) return drawn.atlas;
  const { width, height, corners, rects } = layout();
  const pixels = new Uint8Array(width * height * BYTES);
  for (const id of PAINTING_IDS) {
    const art = artOf(id, band);
    const [w, h] = placeSize(id);
    const scale = w / art.w;
    if (!Number.isInteger(scale) || art.h * scale !== h) throw new Error(`the picture ${id} of the ${band} band is not a whole part of its place`);
    const [ox, oy] = corners[id];
    for (let y = -PAD; y < h + PAD; y++) {
      for (let x = -PAD; x < w + PAD; x++) {
        const k = art.cells[Math.min(art.h - 1, Math.max(0, Math.floor(y / scale))) * art.w + Math.min(art.w - 1, Math.max(0, Math.floor(x / scale)))];
        const [r, gr, b] = channels(PAINT[k]);
        pixels.set([r, gr, b, OPAQUE], ((oy + y) * width + ox + x) * BYTES);
      }
    }
  }
  drawn = { band, atlas: { width, height, pixels, rects } };
  return drawn.atlas;
}
