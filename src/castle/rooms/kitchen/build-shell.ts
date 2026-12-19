import type { Builder } from "../../kit/builder";
import { OVER_DOOR, hangPicture, sconce } from "../../kit/furnish";
import { M } from "../../kit/materials";
import { archWindow } from "../../kit/window";
import type { MaterialSpec, Wall } from "../../types";
import { data } from "./data";
import * as C from "./palette";
import { MAT, PICTURE_SIZE, paintGarden, paintKettle } from "./pictures";

/**
 * the shell of the kitchen, placed with the builder: the floor of terracotta tiles in a chessboard, the walls (terracotta at the foot, cream tiles, a row of
 * tiles with a pattern, oiled plaster, a beam of wood under the ceiling), a copper line along the walls, the three windows with their curtains, the two shelves of
 * bottles and jars on the south wall, the candlesticks, the open door in the east wall with its two leaves and its fog, and the two small pictures beside it.
 * each wall hides with its side, as the prototype's four groups did.
 */

const { w: GW, h: GH, wallHeight: WH } = data.grid;
const inside = data.floor;

/** the side of the room a wall cell is on, from the floor cells round it (the prototype's `side`): n, s, w, e, or none for a cell that is no wall */
function sideOf(gx: number, gy: number): Wall | null {
  if (inside(gx, gy)) return null;
  if (inside(gx, gy + 1)) return "n";
  if (inside(gx, gy - 1)) return "s";
  if (inside(gx + 1, gy)) return "w";
  if (inside(gx - 1, gy)) return "e";
  if (inside(gx + 1, gy + 1) || inside(gx - 1, gy + 1)) return "n";
  if (inside(gx + 1, gy - 1) || inside(gx - 1, gy - 1)) return "s";
  return null;
}

/** the doorway in the east wall: the wall cell column, the two rows of cells it opens, and how high it is */
const DOOR = { column: 23, rowNorth: 8, rowSouth: 9, height: 5 } as const;
/** the rows of the wall: the terracotta foot, the tiles up to this row, the row with the pattern */
const TILES_TO = 3;
const PATTERN_ROW = 3;
const SCONCE_HEIGHT = 4.8;
/** the copper line along the walls: its height, its thickness */
const LINE = { y: 8, thick: 0.04, tall: 0.08 } as const;
/** the place of each window: the plane of its wall (from the middle of the wall cell, a half block in), and where the sky outside begins */
const WINDOW_SHIFT: Record<string, number> = { north: 0.35, south: 0.7, west: 0.1 };
/** the pictures on the east wall: the middle of each along the wall, and the height of their middles */
const PICTURE_AT = { garden: -3.9, kettle: 5.2, y: 6.35 } as const;
/** the lintel over the door: its height, its thickness along x, its depth, how long it is across the doorway */
const LINTEL = { y: 4.9, thick: 0.22, tall: 0.5, wide: 3.2, off: 0.11 } as const;
/** the leaves of the open door: their length into the room, their height, their thickness; how far from the middle of the doorway each stands */
const LEAF = { length: 1, tall: 4.9, thick: 0.18, off: 0.45, aside: 0.95 } as const;
const KNOB = { x: 0.8, y: 2.4, aside: 0.82, size: [0.2, 0.3, 0.1] } as const;
const FOG = { x: 0.45, y: 2.5, size: [2, 5] } as const;

/** a shelf of the south wall: where it is along x, how long, how high, and what stands on it: along the shelf, the shape, the material, and whether it shines */
type Shape = "bottle" | "tall" | "jar" | "teapot" | "cup";
type Piece = readonly [number, Shape, MaterialSpec | null, boolean];
const lit = true;
const dull = false;
const SHELVES: readonly { x: number; length: number; y: number; items: readonly Piece[] }[] = [
  {
    x: -4.25,
    length: 5.2,
    y: 4.5,
    items: [
      [-2.2, "bottle", MAT.ruby, lit],
      [-1.75, "tall", MAT.honey, lit],
      [-1.25, "jar", MAT.cream, dull],
      [-0.7, "bottle", MAT.blueberry, lit],
      [-0.2, "teapot", null, dull],
      [0.4, "jar", MAT.terra, dull],
      [0.95, "tall", MAT.jam, lit],
      [1.4, "bottle", MAT.sky, lit],
      [1.95, "jar", MAT.copper, dull],
      [2.3, "tall", MAT.ruby, dull],
    ],
  },
  {
    x: -4.25,
    length: 5.2,
    y: 5.9,
    items: [
      [-2.2, "teapot", null, dull],
      [-1.6, "jar", MAT.honey, lit],
      [-1.05, "cup", MAT.cream, dull],
      [-0.4, "bottle", MAT.jam, lit],
      [0.1, "bottle", MAT.honey, dull],
      [0.6, "jar", MAT.terra, dull],
      [1.2, "cup", MAT.copper, dull],
      [1.8, "tall", MAT.blueberry, lit],
      [2.25, "jar", MAT.cream, dull],
    ],
  },
  {
    x: 8.3,
    length: 3.6,
    y: 4.5,
    items: [
      [-1.4, "jar", MAT.terra, dull],
      [-0.9, "bottle", MAT.sky, lit],
      [-0.4, "tall", MAT.ruby, lit],
      [0.15, "teapot", null, dull],
      [0.75, "jar", MAT.honey, lit],
      [1.3, "bottle", MAT.blueberry, dull],
    ],
  },
  {
    x: 8.3,
    length: 3.6,
    y: 5.9,
    items: [
      [-1.4, "cup", MAT.cream, dull],
      [-0.8, "tall", MAT.jam, lit],
      [-0.3, "jar", MAT.copper, dull],
      [0.3, "bottle", MAT.ruby, dull],
      [0.85, "teapot", null, dull],
      [1.4, "tall", MAT.honey, lit],
    ],
  },
];
const SHELF = { depth: 0.56, thick: 0.1, off: 0.3, edge: 0.29, rest: 0.3, restTall: 0.4, restDeep: 0.2, restOff: 0.12 } as const;

export function buildShell(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const xw = X(0) + 0.5;
  const xe = X(GW - 1) - 0.5;
  const zn = Z(0) + 0.5;
  const zs = Z(GH - 1) - 0.5;

  /* ---------- the floor: terracotta tiles of two shades, laid as a chessboard over the cells of the hall and the two niches ---------- */
  b.into("always").as("floor");
  for (let gx = 0; gx < GW; gx++) for (let gy = 0; gy < GH; gy++) if (inside(gx, gy)) P((gx + gy) % 2 ? MAT.tileA : MAT.tileB, X(gx), -1, Z(gy));

  /* ---------- the wall blocks of a side ---------- */
  const block = (gx: number, gy: number, y: number) => P(y === 0 ? MAT.terra : y < TILES_TO ? MAT.wallTile : y === PATTERN_ROW ? MAT.wallMotif : y === WH - 1 ? MAT.wood : MAT.plaster, X(gx), y, Z(gy));
  const doorway = (gx: number, gy: number, y: number) => gx === DOOR.column && (gy === DOOR.rowNorth || gy === DOOR.rowSouth) && y < DOOR.height;
  for (const side of ["n", "s", "w", "e"] as const) {
    b.into("always", side).as("wall");
    for (let gx = 0; gx < GW; gx++) {
      for (let gy = 0; gy < GH; gy++) {
        if (sideOf(gx, gy) !== side) continue;
        for (let y = 0; y < WH; y++) if (!doorway(gx, gy, y)) block(gx, gy, y);
      }
    }
  }

  /* ---------- the windows: a frame, a lattice, curtains, and glass with the view outside ---------- */
  const place: Record<string, { axis: "x" | "z"; pos: number; dir: 1 | -1 }> = {
    north: { axis: "z", pos: zn, dir: 1 },
    south: { axis: "z", pos: zs, dir: -1 },
    west: { axis: "x", pos: xw, dir: 1 },
  };
  for (const w of data.windows) {
    const at = place[w.id];
    b.into("always", w.wall).as(`window.${w.id}`);
    archWindow(b, { ...at, centre: w.centre, sill: w.sill, width: w.size[0], height: w.size[1], curtain: MAT.curtain, spot: w.id, shift: WINDOW_SHIFT[w.id] });
  }

  /* ---------- the south wall: a copper line, two candlesticks, two shelves of bottles and jars ---------- */
  b.into("always", "s").as("wall");
  P(MAT.copper, 0, LINE.y, zs - 0.02, GW - 2.1, LINE.tall, LINE.thick);
  for (const x of [-7.4, -1.1]) sconce(b, x, SCONCE_HEIGHT, zs, 0, -1);
  b.as("bottles");
  for (const s of SHELVES) {
    const z = zs - SHELF.off;
    P(MAT.wood, s.x, s.y, z, s.length, SHELF.thick, SHELF.depth);
    P(MAT.copper, s.x, s.y + 0.02, z - SHELF.edge, s.length, 0.05, 0.02);
    for (const e of [-1, 1]) P(MAT.wood, s.x + e * (s.length / 2 - SHELF.rest), s.y - SHELF.restTall, zs - SHELF.restOff, SHELF.thick, SHELF.restTall, SHELF.restDeep);
    const by = s.y + SHELF.thick;
    for (const [dx, shape, mat, shines] of s.items) {
      const x = s.x + dx;
      const m = mat ?? MAT.cream;
      if (shape === "bottle") {
        P(m, x, by, z, 0.22, 0.42, 0.22);
        P(m, x, by + 0.42, z, 0.09, 0.18, 0.09);
        P(MAT.wood, x, by + 0.6, z, 0.11, 0.06, 0.11);
      } else if (shape === "tall") {
        P(m, x, by, z, 0.16, 0.62, 0.16);
        P(MAT.wood, x, by + 0.62, z, 0.1, 0.06, 0.1);
      } else if (shape === "jar") {
        P(m, x, by, z, 0.3, 0.36, 0.3);
        P(MAT.wood, x, by + 0.36, z, 0.34, 0.06, 0.34);
      } else if (shape === "teapot") {
        P(MAT.cream, x, by, z, 0.42, 0.34, 0.34);
        P(MAT.wood, x, by + 0.34, z, 0.2, 0.06, 0.16);
        P(MAT.cream, x, by + 0.4, z, 0.26, 0.1, 0.2);
      } else {
        P(m, x, by, z, 0.44, 0.16, 0.36);
        P(m, x, by + 0.16, z, 0.52, 0.05, 0.44);
      }
      if (shines) b.halo(x, by + 0.3, z - 0.2);
    }
  }

  /* ---------- the west wall: a copper line, a candlestick ---------- */
  b.into("always", "w").as("wall");
  P(MAT.copper, xw + 0.02, LINE.y, 1, LINE.thick, LINE.tall, GH - 4.1);
  sconce(b, xw, SCONCE_HEIGHT, 4.4, 1, 0);

  /* ---------- the east wall: a copper line, a lintel of wood, the leaves of the open door, two candlesticks, the fog of the doorway, two small pictures ---------- */
  b.into("always", "e").as("wall");
  P(MAT.copper, xe - 0.02, LINE.y, 1, LINE.thick, LINE.tall, GH - 4.1);
  P(MAT.wood, xe - LINTEL.off, LINTEL.y, 0, LINTEL.thick, LINTEL.tall, LINTEL.wide);
  b.as("door-leaves");
  for (const sg of [-1, 1]) {
    B(M.door, xe - LEAF.off, 0, sg * LEAF.aside, LEAF.length, LEAF.tall, LEAF.thick, 1, 5);
    P(M.goldPlain, xe - KNOB.x, KNOB.y, sg * KNOB.aside, KNOB.size[0], KNOB.size[1], KNOB.size[2]);
  }
  b.as("wall");
  for (const z of [-1.9, 1.9]) sconce(b, xe, SCONCE_HEIGHT, z, -1, 0);
  b.as("fog");
  b.fog(X(GW - 1) + FOG.x, FOG.y, 0, FOG.size[0], FOG.size[1], -Math.PI / 2, C.FOG_TINT);
  b.as("picture.garden");
  hangPicture(b, { id: "kitchen.garden", xi: xe, d: -1, zc: PICTURE_AT.garden, y: PICTURE_AT.y, paint: paintGarden, canvas: PICTURE_SIZE, size: [2.9, 2], hanging: OVER_DOOR });
  b.as("picture.kettle");
  hangPicture(b, { id: "kitchen.kettle", xi: xe, d: -1, zc: PICTURE_AT.kettle, y: PICTURE_AT.y, paint: paintKettle, canvas: PICTURE_SIZE, size: [2.9, 2], hanging: OVER_DOOR });
}
