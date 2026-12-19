import type { Builder } from "../../kit/builder";
import { BIG_PICTURE, OVER_DOOR, hangPicture, hangPictureAcross, sconce } from "../../kit/furnish";
import { M } from "../../kit/materials";
import { archWindow } from "../../kit/window";
import type { Wall } from "../../types";
import { MAT as THRONE } from "../throne/pictures";
import { data } from "./data";
import * as C from "./palette";
import { MAT, NOTES_SIZE, SPIRAL_SIZE, paintNotes, paintSpiral } from "./pictures";

/**
 * the shell of the music room, placed with the builder: the parquet floor (tiles of 2 by 2 blocks, the planks of neighbouring tiles laid across one another),
 * the walls (an ivory foot, bilberry panels, a trim, plaster, an ivory line under the ceiling), the thin gold line over the panels and the narrow bilberry
 * ribbon with gold over the windows, the three windows, the doorway in the west wall with its two leaves opened into the room and its fog, the candlesticks,
 * and the two pictures on the walls (the spiral over the piano, the night melody on the west wall). each wall hides with its side, as the prototype's groups did.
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

/** the doorway: the two wall cells of the west wall it takes across, and how high it is */
const DOORWAY = { west: 0, rows: [7, 8], height: 5 } as const;
/** where the view outside begins, for each of the three windows */
const WINDOW_SHIFT: Record<string, number> = { north: 0.25, south: 0.7, east: 0.5 };
/** the heights of the lines on the walls: the gold line over the panels, the bilberry ribbon and the gold line on it */
const LINE = { panels: 3.96, ribbon: 8, ribbonGold: 7.96 } as const;
/** the pictures: over the doorway's side of the west wall, and over the piano */
const NOTES_AT = { z: -4.2, y: 6.35, size: [2.9, 2] as const };
const SPIRAL_AT = { x: -4.5, y: 5.655, size: [5.2, 3.25] as const };

export function buildShell(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const GOLD = M.goldPlain;
  const north = Z(0) + 0.5;
  const south = Z(GH - 1) - 0.5;
  const west = X(0) + 0.5;
  const east = X(GW - 1) - 0.5;

  /* ---------- the floor: tiles of 2 by 2 blocks, in each tile two wide planks to the block; neighbouring tiles are laid across one another ---------- */
  b.into("always").as("floor");
  for (let gx = 0; gx < GW; gx++) {
    for (let gy = 0; gy < GH; gy++) {
      if (!inside(gx, gy)) continue;
      const horizontal = ((gx >> 1) + (gy >> 1)) & 1;
      P(MAT.parquet[horizontal ? gx & 1 : 2 + (gy & 1)], X(gx), -1, Z(gy));
    }
  }

  /* ---------- the wall blocks of a side ---------- */
  const block = (gx: number, gy: number, y: number) => P(y === 0 ? M.ivoryPlain : y < 3 ? MAT.bois : y === 3 ? M.trim16 : y === WH - 1 ? M.ivoryPlain : THRONE.plaster, X(gx), y, Z(gy));
  for (const side of ["n", "s", "w", "e"] as const) {
    b.into("always", side).as("wall");
    for (let gx = 0; gx < GW; gx++) {
      for (let gy = 0; gy < GH; gy++) {
        if (sideOf(gx, gy) !== side) continue;
        for (let y = 0; y < WH; y++) {
          if (gx === DOORWAY.west && (gy === DOORWAY.rows[0] || gy === DOORWAY.rows[1]) && y < DOORWAY.height) continue;
          block(gx, gy, y);
        }
      }
    }
  }

  /* ---------- the north and south walls: the lines, a window with curtains, candlesticks ---------- */
  for (const [side, pos, d] of [["n", north, 1], ["s", south, -1]] as const) {
    const spot = side === "n" ? "north" : "south";
    b.into("always", side).as("wall");
    // the line over the panels is 0.07 thick, not 0.04, so that its face is not in the plane of the glass of the window it runs across
    P(GOLD, X(8), LINE.panels, pos + d * 0.035, 15.9, 0.05, 0.07);
    P(MAT.tealV, X(8), LINE.ribbon, pos + d * 0.02, 15.9, 0.3, 0.04);
    P(GOLD, X(8), LINE.ribbonGold, pos + d * 0.025, 15.9, 0.04, 0.04);
    sconce(b, X(9.2), 3.4, pos, 0, d);
    if (side === "s") sconce(b, X(1.6), 3.4, pos, 0, d);
    const w = data.windows.find((s) => s.id === spot);
    if (!w) continue;
    b.as(`window.${spot}`);
    archWindow(b, { axis: "z", pos, dir: d, centre: w.centre, sill: w.sill, width: w.size[0], height: w.size[1], curtain: MAT.curtain, spot, shift: WINDOW_SHIFT[spot] });
  }

  /* ---------- the west wall: the line broken at the doorway, the ribbon, the lintel, the two leaves opened into the room, candlesticks, the fog ---------- */
  b.into("always", "w").as("wall");
  for (const [z, length] of [[-4, 6], [4, 6]]) P(GOLD, west + 0.02, LINE.panels, z, 0.04, 0.05, length);
  P(MAT.tealV, west + 0.02, LINE.ribbon, 0, 0.04, 0.3, 14);
  P(GOLD, west + 0.025, LINE.ribbonGold, 0, 0.04, 0.04, 14);
  P(M.stone, west + 0.11, 4.9, 0, 0.22, 0.5, 3.2);
  b.as("door-leaves");
  for (const z of [-0.95, 0.95]) B(M.door, west + 0.45, 0, z, 1, 4.9, 0.18, 1, 5);
  for (const z of [-0.82, 0.82]) P(GOLD, west + 0.8, 2.4, z, 0.2, 0.3, 0.1);
  b.as("wall");
  for (const z of [-2.2, 2.2]) sconce(b, west, 3.4, z, 1, 0);
  b.as("fog");
  b.fog(X(0) - 0.45, 2.5, 0, 2, 5, Math.PI / 2, C.FOG_TINT);
  b.as("picture.notes");
  hangPicture(b, { id: "music.notes", xi: west, d: 1, zc: NOTES_AT.z, y: NOTES_AT.y, paint: paintNotes, canvas: NOTES_SIZE, size: NOTES_AT.size, hanging: OVER_DOOR });

  /* ---------- the east wall: the lines, the window, candlesticks ---------- */
  b.into("always", "e").as("wall");
  // 0.07 thick, as on the north and south walls, so that its face is not in the plane of the glass of the east window
  P(GOLD, east - 0.035, LINE.panels, 0, 0.07, 0.05, 7.9);
  P(MAT.tealV, east - 0.02, LINE.ribbon, 0, 0.04, 0.3, 7.9);
  P(GOLD, east - 0.025, LINE.ribbonGold, 0, 0.04, 0.04, 7.9);
  for (const z of [-2.9, 2.9]) sconce(b, east, 3.4, z, -1, 0);
  const bay = data.windows.find((s) => s.id === "east");
  if (bay) {
    b.as("window.east");
    archWindow(b, { axis: "x", pos: east, dir: -1, centre: bay.centre, sill: bay.sill, width: bay.size[0], height: bay.size[1], curtain: MAT.curtain, spot: "east", shift: WINDOW_SHIFT.east });
  }

  /* ---------- the spiral over the piano, on the north wall ---------- */
  b.into("always", "n").as("picture.spiral");
  hangPictureAcross(b, { id: "music.spiral", zi: north, d: 1, xc: SPIRAL_AT.x, y: SPIRAL_AT.y, paint: paintSpiral, canvas: SPIRAL_SIZE, size: SPIRAL_AT.size, hanging: BIG_PICTURE });
}
