import { hs } from "../../kit/hash";
import * as P from "./palette";
import { PX } from "./sheets";
import { BOARD, BOARDS, CELL } from "./things";

/**
 * the painted wood of the five boards of the bridge, one picture for all of them: a row to a board, 16 pixels to a block as everything in the hall is, and under the rows a strip for
 * the sides and the ends of every board. each board is light honey wood with its grain along it, its own knot, darker worn ends (one of them chipped), and a nick cut in each long edge
 * at the middle of every cell of its length, dark inside, so its length is counted by eye; the second 2 has a narrow strip of moss. the same pixels every time; nothing here draws.
 */

const ROW = BOARD.wide * PX;
const SIDE_ROWS = 8;
export const BOARD_SHEET = { width: 4 * CELL * PX, height: BOARDS.length * ROW + SIDE_ROWS, row: ROW, side: SIDE_ROWS } as const;

const fade = (t: number): number => t * t * (3 - 2 * t);
function noise(x: number, y: number, seed: number): number {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [fade(x - ix), fade(y - iy)];
  const [a, b, c, d] = [hs(ix + seed, iy), hs(ix + 1 + seed, iy), hs(ix + seed, iy + 1), hs(ix + 1 + seed, iy + 1)];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** the picture of the boards, its first row the top: red, green, blue and a full fourth to each pixel */
export function boardPixels(): Uint8ClampedArray {
  const { width, height } = BOARD_SHEET;
  const bytes = new Uint8ClampedArray(width * height * 4).fill(255);
  const put = (x: number, y: number, hex: number, shade = 1): void => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (Math.round(y) * width + Math.round(x)) * 4;
    bytes[i] = ((hex >> 16) & 255) * shade;
    bytes[i + 1] = ((hex >> 8) & 255) * shade;
    bytes[i + 2] = (hex & 255) * shade;
  };
  BOARDS.forEach((board, k) => {
    const [y0, long, seed] = [k * ROW, board.n * CELL * PX, 101 + k * 37];
    const [kx, ky] = [Math.round(board.knot[0] * long), Math.round(board.knot[1] * ROW)];
    for (let y = 0; y < ROW; y++) {
      for (let x = 0; x < width; x++) {
        // the grain runs along the board and goes round its knot
        const round = Math.exp(-((x - kx) ** 2 / 60 + (y - ky) ** 2 / 14));
        const n = noise(x / 15, (y + round * 3 * Math.sign(y - ky + 0.5)) / 1.6, seed);
        const line = hs(seed, Math.round(y + round * 2.5 * Math.sign(y - ky + 0.5) + Math.sin(x / 19 + k) * 0.8));
        let tone: number = n < 0.34 ? P.BOARD.grain : n < 0.62 ? P.BOARD.body : P.BOARD.light;
        if (line < 0.14) tone = P.BOARD.grain;
        // the ends are darker and worn
        const toEnd = Math.min(x, long - 1 - x);
        if (toEnd < 2 + hs(seed + 5, y) * 3) tone = hs(x + seed, y * 3) < 0.3 ? P.BOARD.light : P.BOARD.end;
        put(x, y0 + y, tone, 0.94 + 0.06 * hs(x * 7 + seed, y * 3));
      }
    }
    // the knot: dark, with a lighter ring
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.hypot(dx / 4, dy / 3);
        if (d <= 1 && ky + dy >= 0 && ky + dy < ROW) put(kx + dx, y0 + ky + dy, d < 0.55 ? P.BOARD.knot : d < 0.8 ? P.BOARD.grain : P.BOARD.end);
      }
    }
    // a chip off a corner of one end
    const chipAt = board.chipEast ? long - 1 : 0;
    for (let d = 0; d < 5; d++) for (let e = 0; e < 5 - d; e++) put(board.chipEast ? chipAt - d : chipAt + d, y0 + ROW - 1 - e, P.BOARD.cut);
    // a nick in each long edge at the middle of every cell: dark inside, worn light beside it
    for (let c = 0; c < board.n; c++) {
      const x = Math.round((c + 0.5) * CELL * PX);
      for (const edge of [0, 1]) {
        for (let d = 0; d < 7; d++) {
          const y = edge ? ROW - 1 - d : d;
          const wide = d < 3 ? 2 : d < 5 ? 1 : 0;
          for (let dx = -wide; dx <= wide; dx++) put(x + dx, y0 + y, P.BOARD.cut);
          if (d < 5) put(x + wide + 1, y0 + y, P.BOARD.light);
          if (d < 5) put(x - wide - 1, y0 + y, P.BOARD.end);
        }
      }
    }
    // the strip of moss of the second 2, along its south edge
    if (board.moss) {
      for (let x = Math.round(long * 0.42); x < long * 0.92; x++) {
        const thick = 2 + Math.round(noise(x / 5, 0.5, seed) * 3);
        for (let d = 0; d < thick; d++) {
          if ((x + 2) % (CELL * PX) > 12 && (x + 2) % (CELL * PX) < 22 && d < 1) continue;
          const g = hs(x * 3, d + seed);
          put(x, y0 + ROW - 7 - d, g < 0.25 ? P.MOSS.tip : g < 0.6 ? P.MOSS.light : P.MOSS.body);
        }
      }
    }
  });
  // the sides and the ends: darker wood, its layers along it
  for (let y = 0; y < SIDE_ROWS; y++) {
    const yy = BOARDS.length * ROW + y;
    for (let x = 0; x < width; x++) put(x, yy, hs(3, y) < 0.4 || hs(x >> 3, y + 9) < 0.2 ? P.BOARD.end : P.BOARD.side, 0.92 + 0.08 * hs(x, y));
  }
  return bytes;
}
