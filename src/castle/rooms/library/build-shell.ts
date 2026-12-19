import type { Builder } from "../../kit/builder";
import { OVER_DOOR, hangPicture, sconce } from "../../kit/furnish";
import { M } from "../../kit/materials";
import { archWindow } from "../../kit/window";
import type { Wall } from "../../types";
import { data } from "./data";
import * as C from "./palette";
import { MAT, paintIsles, paintTree } from "./pictures";

/**
 * the shell of the library, placed with the builder: the floor of long planks, the walls (a plank foot, boards, a cornice board, red cloth, a plank under the
 * ceiling), the two windows with their red curtains, the gold lines, the candlesticks, the west door with its two leaves opened into the room and its fog,
 * and the two pictures over the west wall. each wall hides with its side, as the prototype's four groups did.
 */

const { w: GW, h: GH, wallHeight: WH } = data.grid;
const inside = data.floor;

/** the side of the room a wall cell is on, from the floor cells round it (the prototype's `side`) */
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

/** the doorway: the cells of the west wall it opens, and how high it is */
const DOOR = { column: 0, rows: [8, 9], height: 5 } as const;
const PICTURE: readonly [number, number] = [64, 44];
const PICTURE_SIZE: readonly [number, number] = [2.9, 2];
const PICTURE_HEIGHT = 6.35;

export function buildShell(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const GOLD = M.goldPlain;
  const zb = Z(0) + 0.5;
  const zs = Z(GH - 1) - 0.5;
  const xw = X(0) + 0.5;
  const xe = X(GW - 1) - 0.5;

  /* ---------- the floor: long planks along the hall, the ends of two kinds ---------- */
  b.into("always").as("floor");
  for (let gx = 0; gx < GW; gx++) for (let gy = 0; gy < GH; gy++) if (inside(gx, gy)) P((gx + gy * 2) % 3 === 0 ? MAT.plankE : MAT.plankA, X(gx), -1, Z(gy));

  /* ---------- the wall blocks of a side ---------- */
  const block = (gx: number, gy: number, y: number) => P(y === 0 ? MAT.wood : y < 3 ? MAT.bois : y === 3 ? MAT.cap : y === WH - 1 ? MAT.wood : MAT.cloth, X(gx), y, Z(gy));
  for (const side of ["n", "s", "w", "e"] as const) {
    b.into("always", side).as("wall");
    for (let gx = 0; gx < GW; gx++) {
      for (let gy = 0; gy < GH; gy++) {
        if (sideOf(gx, gy) !== side) continue;
        for (let y = 0; y < WH; y++) {
          if (gx === DOOR.column && (gy === DOOR.rows[0] || gy === DOOR.rows[1]) && y < DOOR.height) continue;
          block(gx, gy, y);
        }
      }
    }
  }

  /* ---------- north: the big window of the bay, and a gold line under its curtains ---------- */
  b.into("always", "n").as("window.north");
  archWindow(b, { axis: "z", pos: zb, dir: 1, centre: 0, sill: 1.4, width: 3.2, height: 7.4, curtain: MAT.curtain, spot: "north", shift: 0.35 });
  b.as("wall");
  P(GOLD, 0, 9, zb + 0.02, 7.9, 0.06, 0.04);

  /* ---------- south: two gold lines, a window, three candlesticks ---------- */
  b.into("always", "s").as("wall");
  // the gold lines run across the window: 0.07 thick, not 0.04, so that their face is not in the plane of its glass
  P(GOLD, 0, 3.98, zs - 0.035, 21.9, 0.06, 0.07);
  P(GOLD, 0, 9, zs - 0.035, 21.9, 0.06, 0.07);
  b.as("window.south");
  archWindow(b, { axis: "z", pos: zs, dir: -1, centre: 3.5, sill: 1.4, width: 2.6, height: 7, curtain: MAT.curtain, spot: "south", shift: 0.7 });
  b.as("wall");
  for (const x of [-6.5, -1, 8]) sconce(b, x, 4.6, zs, 0, -1);

  /* ---------- west: gold lines, the door with a lintel and two leaves, candlesticks, fog in the doorway, the two pictures ---------- */
  b.into("always", "w").as("wall");
  for (const [z, len] of [[-3.75, 5.4], [4.5, 6.9]]) P(GOLD, xw + 0.02, 3.98, z, 0.04, 0.06, len);
  P(GOLD, xw + 0.02, 9, 1, 0.04, 0.06, 13.9);
  P(MAT.wood, xw + 0.11, 4.9, 0, 0.22, 0.5, 3.2);
  b.as("door-leaves");
  for (const z of [-0.95, 0.95]) B(M.door, xw + 0.45, 0, z, 1, 4.9, 0.18, 1, 5);
  for (const z of [-0.82, 0.82]) P(GOLD, xw + 0.8, 2.4, z, 0.2, 0.3, 0.1);
  b.as("wall");
  for (const z of [-1.9, 1.9]) sconce(b, xw, 4.6, z, 1, 0);
  b.as("fog");
  b.fog(X(0) - 0.45, 2.5, 0, 2, 5, Math.PI / 2, C.FOG_TINT);
  b.as("picture.tree");
  hangPicture(b, { id: "library.tree", xi: xw, d: 1, zc: 4.6, y: PICTURE_HEIGHT, paint: paintTree, canvas: PICTURE, size: PICTURE_SIZE, hanging: OVER_DOOR });
  b.as("picture.isles");
  hangPicture(b, { id: "library.isles", xi: xw, d: 1, zc: -3.6, y: PICTURE_HEIGHT, paint: paintIsles, canvas: PICTURE, size: PICTURE_SIZE, hanging: OVER_DOOR });

  /* ---------- east: one gold line ---------- */
  b.into("always", "e").as("wall");
  P(GOLD, xe - 0.02, 9, 1, 0.04, 0.06, 13.9);
}
