import type { Builder } from "../../kit/builder";
import { OVER_DOOR, hangPicture, sconce } from "../../kit/furnish";
import { M } from "../../kit/materials";
import { archWindow } from "../../kit/window";
import type { Wall } from "../../types";
import { makeDome } from "./build-parts";
import { muralFlats, makeMural, sideOf } from "./build-walls";
import { data } from "./data";
import * as C from "./palette";
import { MAT, PICTURE_SIZE, paintOrbits, paintPhases } from "./pictures";

/**
 * the shell of the star tower, placed with the builder: the floor of planks laid on the cells of the octagon, the walls (a plain wood plinth, a walnut board
 * and its cap, the blue wall with the sky painted on it, a plain wood line under the top), the two windows with their view, the gold ribbons that stop at the
 * windows and the door, the candlesticks, the doorway in the west wall with its two open leaves and its fog, the two small pictures over the scroll rack, and
 * the dome. each wall hides with its side, as the prototype's four groups did.
 */

const { wallHeight: WH } = data.grid;
const inside = data.floor;

/** the plinth and the board, the cap of the board, the blue wall; the cells of the west wall that the doorway cuts are open to this height */
const BOARD_ROWS = 3;
const CAP_ROW = 3;
const DOOR_HEIGHT = 5;
const DOOR_CELL = 0;
const DOOR_ROWS: readonly number[] = [9, 10];

/** the start of the view of each window and which way the room lies from its wall, which the prototype wrote into each call */
const WINDOW_VIEW: Record<string, { shift: number; dir: 1 | -1 }> = {
  north: { shift: 0.4, dir: 1 },
  south: { shift: 0.7, dir: -1 },
};

/** the dome hides when the camera is above this height: just over the top of the wall, as the prototype has it */
const DOME_HIDES = 12.4;

/** the ribbons of gold at the foot of the painting and under the top line, the candlesticks of each wall */
const RIBBON = { foot: 4, head: 10, thick: 0.04, high: 0.06, off: 0.02 } as const;
const RIBBON_PIECES: readonly (readonly [number, number])[] = [[-2.85, 2.2], [2.85, 2.2]];
const RIBBON_LONG = 7.9;
const SCONCE_HEIGHT = 5;
const SCONCES_ACROSS: readonly number[] = [-3, 3];
const SCONCES_DOOR: readonly number[] = [-2.4, 2.4];

/** the doorway: the leaves, the lintel, the knobs */
const LINTEL = { y: 4.9, thick: 0.22, high: 0.5, wide: 3.2, off: 0.11 } as const;
const LEAF = { off: 0.45, z: 0.95, thick: 0.18, wide: 1, height: 4.9 } as const;
const KNOB = { off: 0.8, y: 2.4, z: 0.82, size: [0.2, 0.3, 0.1] } as const;
const DOOR_FOG = { off: 0.45, y: 2.5, width: 2, height: 5 } as const;

/** the two small pictures on the east wall, over the scroll rack: where along the wall, and the height of the middle of each */
const PICTURES = { east: [-2.1, 2.1], y: 6.35 } as const;

export function buildShell(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const GOLD = M.goldPlain;
  const zn = Z(0) + 0.5;
  const zs = Z(data.grid.h - 1) - 0.5;
  const xw = X(0) + 0.5;
  const xe = X(data.grid.w - 1) - 0.5;

  /* ---------- the floor: planks, an end plank at every third cell ---------- */
  b.into("always").as("floor");
  for (let gx = 0; gx < data.grid.w; gx++) for (let gy = 0; gy < data.grid.h; gy++) if (inside(gx, gy)) P((gx + gy * 2) % 3 === 0 ? MAT.plankEnd : MAT.plank, X(gx), -1, Z(gy));

  /* ---------- the wall blocks of each side ---------- */
  const block = (gx: number, gy: number, y: number) => {
    const mat = y === 0 ? MAT.smooth : y < BOARD_ROWS ? MAT.board : y === CAP_ROW ? MAT.boardCap : y === WH - 1 ? MAT.smooth : MAT.navy;
    P(mat, X(gx), y, Z(gy));
  };
  for (const side of ["n", "s", "w", "e"] as const) {
    b.into("always", side).as("wall");
    for (let gx = 0; gx < data.grid.w; gx++) {
      for (let gy = 0; gy < data.grid.h; gy++) {
        if (sideOf(gx, gy) !== side) continue;
        for (let y = 0; y < WH; y++) {
          // the doorway of the west wall is open to its height
          if (gx === DOOR_CELL && DOOR_ROWS.includes(gy) && y < DOOR_HEIGHT) continue;
          block(gx, gy, y);
        }
      }
    }
  }

  /* ---------- the sky painted on the blue wall, a part to each wall ---------- */
  for (const side of ["n", "s", "w", "e"] as const) {
    b.into("always", side).as("mural");
    b.custom((three) => makeMural(three, side), "none", { flats: muralFlats(side) });
  }

  /* ---------- the north wall: the window, the ribbons that stop at it, two candlesticks ---------- */
  const placeWindow = (w: Wall, spot: string, pos: number) => {
    const spec = data.windows.find((s) => s.id === spot);
    const view = WINDOW_VIEW[spot];
    if (!spec) return;
    b.into("always", w).as(`window.${spot}`);
    archWindow(b, { axis: "z", pos, dir: view.dir, centre: spec.centre, sill: spec.sill, width: spec.size[0], height: spec.size[1], spot, shift: view.shift });
  };
  const ribbons = (w: Wall, face: number, d: 1 | -1) => {
    b.into("always", w).as("wall");
    for (const [x, len] of RIBBON_PIECES) P(GOLD, x, RIBBON.foot, face + d * RIBBON.off, len, RIBBON.high, RIBBON.thick);
    P(GOLD, 0, RIBBON.head, face + d * RIBBON.off, RIBBON_LONG, RIBBON.high, RIBBON.thick);
    for (const x of SCONCES_ACROSS) sconce(b, x, SCONCE_HEIGHT, face, 0, d);
  };
  placeWindow("n", "north", zn);
  ribbons("n", zn, 1);
  placeWindow("s", "south", zs);
  ribbons("s", zs, -1);

  /* ---------- the west wall: the doorway with its lintel, its two open leaves and its fog, the ribbons that stop at it, two candlesticks ---------- */
  b.into("always", "w").as("wall");
  for (const z of SCONCES_DOOR) sconce(b, xw, SCONCE_HEIGHT, z, 1, 0);
  for (const [z, len] of [[-2.5, 2.9], [2.5, 2.9]] as const) P(GOLD, xw + RIBBON.off, RIBBON.foot, z, RIBBON.thick, RIBBON.high, len);
  P(GOLD, xw + RIBBON.off, RIBBON.head, 0, RIBBON.thick, RIBBON.high, RIBBON_LONG);
  b.as("door-lintel");
  P(MAT.smooth, xw + LINTEL.off, LINTEL.y, 0, LINTEL.thick, LINTEL.high, LINTEL.wide);
  b.as("door-leaves");
  for (const sg of [-1, 1]) {
    B(M.door, xw + LEAF.off, 0, sg * LEAF.z, LEAF.wide, LEAF.height, LEAF.thick, 1, 5);
    P(GOLD, xw + KNOB.off, KNOB.y, sg * KNOB.z, KNOB.size[0], KNOB.size[1], KNOB.size[2]);
  }
  b.as("fog");
  b.fog(X(0) - DOOR_FOG.off, DOOR_FOG.y, 0, DOOR_FOG.width, DOOR_FOG.height, Math.PI / 2, C.FOG_TINT);

  /* ---------- the east wall: the ribbon, and the two small pictures over the scroll rack ---------- */
  b.into("always", "e").as("wall");
  P(GOLD, xe - RIBBON.off, RIBBON.head, 0, RIBBON.thick, RIBBON.high, RIBBON_LONG);
  const hang = (id: string, zc: number, paint: typeof paintOrbits) => {
    b.as(`picture.${id}`);
    hangPicture(b, { id: `tower.${id}`, xi: xe, d: -1, zc, y: PICTURES.y, paint, canvas: PICTURE_SIZE, size: [2.9, 2], hanging: OVER_DOOR });
  };
  hang("orbits", PICTURES.east[0], paintOrbits);
  hang("phases", PICTURES.east[1], paintPhases);

  /* ---------- the dome: seen from inside, it hides when the camera is above its foot ---------- */
  b.into("always", undefined, DOME_HIDES).as("dome");
  b.custom((three) => makeDome(three), "none");
}
