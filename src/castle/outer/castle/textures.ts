import type { TextureSpec } from "../../types";
import { ch, mix, type Rgb } from "../../kit/color";
import * as P from "../palette";

/**
 * the painted textures of the castle seen from outside: the prototype's sixteen-by-sixteen textures (its `tex`, `px` and `edge`), each made of a colour and a few
 * strokes laid over it, with the relief that the strokes give (a seam lies low, a lit edge high). the relief is thin, and the edge of each block still reads
 * (11-EXTERIOR.md, section 5). the normal map is made from it by the kit's painter (kit/paint.ts). a name is painted once.
 */

/** a rectangle of a stroke: x, y, and the width and height when they are not one */
type Rect = readonly [number, number, number?, number?];
/** a stroke: the colour it is laid in, how thickly, the relief it leaves (a seam is 0), and the rectangles */
type Stroke = { color: number; alpha: number; relief?: number; rects: readonly Rect[] };

const SIZE = 16;
const EDGE_RELIEF = 0.3;
const FLAT_RELIEF = 1;
const OPAQUE = 1;

const covers = (r: Rect, x: number, y: number): boolean => x >= r[0] && x < r[0] + (r[2] ?? 1) && y >= r[1] && y < r[1] + (r[3] ?? 1);

/** one texture: a colour with noise `vary` on it, the strokes laid over it in order, and the dark edge of the given strength round it */
function layered(id: string, base: number, vary: number, strokes: readonly Stroke[], edge: number, o: { strength?: number; flat?: boolean } = {}): TextureSpec {
  const ground = ch(base);
  const edgeColour = ch(P.EDGE);
  return {
    id: `outer.${id}`,
    width: SIZE,
    height: SIZE,
    noise: vary,
    strength: o.strength ?? 1,
    ...(o.flat ? { flat: true } : {}),
    texel: (x, y) => {
      let colour: Rgb = ground;
      let relief = FLAT_RELIEF;
      for (const s of strokes) {
        if (s.rects.some((r) => covers(r, x, y))) {
          colour = mix(colour, ch(s.color), s.alpha);
          relief = s.relief ?? relief;
        }
      }
      if (edge > 0 && (x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1)) {
        colour = mix(colour, edgeColour, edge);
        relief = Math.min(relief, EDGE_RELIEF);
      }
      return [colour[0], colour[1], colour[2], relief];
    },
  };
}

/** the courses of a brick wall: the seams (low) and the lit tops of the blocks (the prototype's `brick`) */
const SEAMS: readonly Rect[] = [[0, 5, 16, 1], [0, 10, 16, 1], [7, 0, 1, 5], [3, 5, 1, 5], [11, 5, 1, 5], [7, 10, 1, 5]];
const LIT: readonly Rect[] = [[1, 1, 5], [9, 1, 5], [5, 6, 5], [13, 6, 2], [1, 11, 5], [9, 11, 5]];
/** the scatter of lit specks on a leaf */
const SPECKS: readonly Rect[] = [[2, 2, 2], [9, 3], [5, 7, 2], [12, 9], [3, 12], [10, 13, 2]];
const TILES: readonly Rect[] = [[0, 3, 16, 1], [0, 7, 16, 1], [0, 11, 16, 1], [4, 0, 1, 3], [12, 0, 1, 3], [0, 4, 1, 3], [8, 4, 1, 3], [4, 8, 1, 3], [12, 8, 1, 3], [8, 12, 1, 3]];
const TILE_LIT: readonly Rect[] = [[1, 1, 2], [6, 1, 4], [2, 5, 4], [10, 5, 4], [6, 9, 4], [1, 13, 5], [10, 13, 4]];

const brick = (id: string, c: { base: number; seam: number; high: number }, vary: number, seam: number, high: number): TextureSpec =>
  layered(id, c.base, vary, [{ color: c.seam, alpha: seam, relief: 0, rects: SEAMS }, { color: c.high, alpha: high, rects: LIT }], 0.22);

const tile = (id: string, base: number): TextureSpec =>
  layered(id, base, 8, [{ color: P.TILE_SEAM, alpha: 0.3, relief: 0, rects: TILES }, { color: P.TILE_HIGH, alpha: 0.2, rects: TILE_LIT }], 0.28);

const wood = (id: string, c: { base: number; line: number }, vary: number, lines: readonly Rect[], edge: number, extra: readonly Stroke[] = []): TextureSpec =>
  layered(id, c.base, vary, [{ color: c.line, alpha: 0.9, relief: 0, rects: lines }, ...extra], edge);

export const TEX = {
  wall: brick("wall", P.WALL, 4, 0.55, 0.7),
  base: brick("base", P.BASE, 8, 0.9, 0.8),
  trim: layered("trim", P.TRIM.base, 3, [{ color: P.TRIM.line, alpha: 0.8, relief: 0, rects: [[2, 7, 12, 1]] }], 0.3),
  pave: layered("pave", P.PAVE.base, 6, [{ color: P.PAVE.line, alpha: 0.6, relief: 0, rects: [[0, 8, 16, 1], [8, 0, 1, 8], [4, 8, 1, 8], [12, 8, 1, 8]] }], 0.2),
  roofBlue: tile("roofBlue", P.ROOF_BLUE),
  roofTeal: tile("roofTeal", P.ROOF_TEAL),
  wood: wood("wood", P.WOOD, 8, [[4, 0, 1, 16], [11, 0, 1, 16], [0, 7, 16, 1]], 0.7, [{ color: P.WOOD.knob, alpha: OPAQUE, rects: [[7, 6, 2, 3]] }]),
  plank: wood("plank", P.PLANK, 8, [[0, 5, 16, 1], [0, 10, 16, 1]], 0.5),
  log: wood("log", P.LOG, 14, [[3, 0, 1, 16], [7, 0, 1, 16], [11, 0, 1, 16]], 0.5),
  leaf: layered("leaf", P.LEAF.base, 16, [{ color: P.LEAF.high, alpha: 0.9, rects: SPECKS }], 0.35, { flat: true }),
  leafPink: layered("leafPink", P.LEAF_PINK.base, 14, [{ color: P.LEAF_PINK.high, alpha: 0.95, rects: SPECKS }], 0.3, { flat: true }),
  // the lawn has no edge round a block (a lawn is one ground, not tiles): darker tufts lie low, lighter blades stand up, three leaves of clover and one daisy
  lawn: layered(
    "lawn",
    P.LAWN_SHEET.base,
    20,
    [
      { color: P.LAWN_SHEET.tuft, alpha: 0.75, relief: 0.35, rects: [[1, 2, 1, 2], [4, 9, 1, 3], [7, 4, 2, 1], [10, 12, 1, 2], [13, 6, 1, 3], [14, 1, 1, 2], [6, 14, 2, 1], [2, 12, 1, 2], [11, 2, 1, 2]] },
      { color: P.LAWN_SHEET.blade, alpha: 0.8, relief: 1.6, rects: [[2, 5, 1, 2], [5, 1, 1, 3], [8, 8, 1, 3], [12, 9, 1, 2], [15, 12, 1, 3], [9, 14, 1, 2], [3, 15, 1, 1], [13, 3, 1, 2], [0, 9, 1, 2], [6, 11, 1, 2]] },
      { color: P.LAWN_SHEET.clover, alpha: 0.85, relief: 0.7, rects: [[10, 5, 2, 1], [10, 6, 1, 1], [3, 8, 1, 1]] },
      { color: P.LAWN_SHEET.daisy, alpha: 0.95, relief: 1.8, rects: [[7, 1, 1, 1]] },
    ],
    0,
    { strength: 1.6 },
  ),
  hedge: layered("hedge", P.HEDGE.base, 14, [{ color: P.HEDGE.high, alpha: 0.8, rects: [[2, 3, 2], [9, 5], [5, 10, 2], [12, 12]] }], 0, { flat: true }),
  glass: layered("glass", P.GLASS.base, 3, [{ color: P.GLASS.line, alpha: 0.95, relief: 0, rects: [[7, 0, 2, 16], [0, 7, 16, 2]] }], 0.85, { flat: true }),
  pane: layered("pane", P.PANE.base, 3, [{ color: P.PANE.line, alpha: 0.95, rects: [[0, 0, 16, 2], [0, 14, 16, 2], [0, 0, 2, 16], [14, 0, 2, 16], [7, 0, 2, 16]] }], 0, { flat: true }),
} as const;
