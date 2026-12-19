import type { Builder } from "../../kit/builder";
import { OVER_DOOR, banner, chains, hangPicture, sconce, sealedDoor } from "../../kit/furnish";
import { M } from "../../kit/materials";
import { TX } from "../../kit/textures";
import { archWindow } from "../../kit/window";
import type { Wall } from "../../types";
import { data } from "./data";
import * as C from "./palette";
import { MAT, paintDusk, paintStars } from "./pictures";

/**
 * the shell of the throne room, placed with the builder: the floor of two colours of marble, the walls (stone at the foot, a white panelled wainscot, a gold
 * ribbon, plaster, a gold frieze, an ivory line under the ceiling), the windows, the banners, the candlesticks, the portal with its leaves and its fog, and the
 * two sealed doors of the side halls with their pictures. each wall hides with its side, as the prototype's four groups did.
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

/** the portal: the two cells of the south wall it opens, and how high it is */
const PORTAL = { row: 26, west: 19, east: 20, height: 7 } as const;
/** the sealed doors: the wall cell column of each, the cell row of the middle of the door, and the rows beside it that are cut half through; 4 high */
const SIDE_DOOR = { west: 1, east: 38, row: 14, height: 4, jamb: 0.25 } as const;
const SEALED_PICTURE: readonly [number, number] = [64, 44];
const SEALED_SIZE: readonly [number, number] = [2.9, 2];
const SEALED_HEIGHT = 6.35;

/** the place and the start of the view of each window, which the prototype wrote into each call: the plane of the wall and where the outside begins */
const WINDOW_PLACE: Record<string, { pos: number; shift: number }> = {
  "back-west": { pos: -18, shift: 0.2 },
  "back-east": { pos: -18, shift: 0.65 },
  "transept-north-west": { pos: -10, shift: 0.1 },
  "transept-north-east": { pos: -10, shift: 0.7 },
  "hall-south-west": { pos: 1, shift: 0.15 },
  "hall-south-east": { pos: 1, shift: 0.9 },
  "nave-west": { pos: -7, shift: 0.08 },
  "nave-east": { pos: 7, shift: 0.15 },
};

/** the candlesticks of each wall: along the wall, and the plane they stand off */
const SCONCES_NORTH = [3.4, 10.6, 28.4, 35.6];
const SCONCES_SOUTH_HALLS = [2.6, 7.4, 31.6, 36.4];
const SCONCES_PORTAL = [17.2, 21.8];
const BANNERS_NORTH = [17.1, 21.9];
const SCONCE_HEIGHT = 3.4;

export function buildShell(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);

  /* ---------- the floor: marble of two shades, laid as a chessboard over the cells of the three blocks ---------- */
  b.into("always").as("floor");
  for (let gx = 0; gx < GW; gx++) for (let gy = 0; gy < GH; gy++) if (inside(gx, gy)) P((gx + gy) % 2 ? M.floorA : M.floorB, X(gx), -1, Z(gy));

  /* ---------- the wall blocks of a side ---------- */
  const block = (gx: number, gy: number, y: number, hole: boolean) => {
    const mat = y === 0 ? M.stone : y <= 3 ? MAT.panel : y === 4 ? MAT.rail : y === WH - 2 ? M.gold : y === WH - 1 ? M.ivoryPlain : MAT.plaster;
    if (!hole) return P(mat, X(gx), y, Z(gy));
    // beside a door cut through the wall: the cells of the door's jambs are cut half through, so that the doorway is 2 across
    const z = Z(gy) + (gy < SIDE_DOOR.row ? -SIDE_DOOR.jamb : SIDE_DOOR.jamb);
    return P(mat, X(gx), y, z, 1, 1, 0.5);
  };
  const cut = (gx: number, gy: number, y: number): "none" | "hole" | "jamb" => {
    if (gy === PORTAL.row && (gx === PORTAL.west || gx === PORTAL.east) && y < PORTAL.height) return "hole";
    if ((gx === SIDE_DOOR.west || gx === SIDE_DOOR.east) && y < SIDE_DOOR.height) {
      if (gy === SIDE_DOOR.row) return "hole";
      if (gy === SIDE_DOOR.row - 1 || gy === SIDE_DOOR.row + 1) return "jamb";
    }
    return "none";
  };
  for (const side of ["n", "s", "w", "e"] as const) {
    b.into("always", side).as("wall");
    for (let gx = 0; gx < GW; gx++) {
      for (let gy = 0; gy < GH; gy++) {
        if (sideOf(gx, gy) !== side) continue;
        for (let y = 0; y < WH; y++) {
          const how = cut(gx, gy, y);
          if (how === "hole") continue;
          block(gx, gy, y, how === "jamb");
        }
      }
    }
  }

  /* ---------- the windows: a frame, a lattice and glass with the view outside; no curtains ---------- */
  for (const w of data.windows) {
    const place = WINDOW_PLACE[w.id];
    const dir = w.wall === "n" || w.wall === "w" ? 1 : -1;
    b.into("always", w.wall).as(`window.${w.id}`);
    archWindow(b, { axis: w.wall === "n" || w.wall === "s" ? "z" : "x", pos: place.pos, dir, centre: w.centre, sill: w.sill, width: w.size[0], height: w.size[1], spot: w.id, shift: place.shift });
  }

  /* ---------- the north wall: candlesticks along the cross hall, two banners by the throne ---------- */
  b.into("always", "n").as("wall");
  for (const gx of SCONCES_NORTH) sconce(b, X(gx), SCONCE_HEIGHT, Z(8) + 0.5, 0, 1);
  for (const gx of BANNERS_NORTH) banner(b, X(gx), Z(0) + 0.6, 0, TX.banner, 1.9, 4.4, 4);

  /* ---------- the south wall: the portal with its lintel, its two leaves opened into the room, candlesticks, and the fog of the open doorway ---------- */
  b.into("always", "s").as("wall");
  const doorZ = Z(PORTAL.row);
  // the lintel is a stone block over the doorway; it hangs 0.02 lower than the blocks above the doorway, so their undersides are not in one plane
  P(M.stone, 0, PORTAL.height - 0.02, doorZ - 0.3, 3.2, 0.5, 0.5);
  b.as("door-leaves");
  B(M.door, X(18.55), 0, doorZ - 0.95, 0.18, 6.9, 1, 1, 7);
  B(M.door, X(20.45), 0, doorZ - 0.95, 0.18, 6.9, 1, 1, 7);
  P(M.goldPlain, X(18.68), 3, doorZ - 1.3, 0.1, 0.3, 0.2);
  P(M.goldPlain, X(20.32), 3, doorZ - 1.3, 0.1, 0.3, 0.2);
  b.as("wall");
  for (const gx of SCONCES_PORTAL) sconce(b, X(gx), SCONCE_HEIGHT, doorZ - 0.5, 0, -1);
  for (const gx of SCONCES_SOUTH_HALLS) sconce(b, X(gx), SCONCE_HEIGHT, Z(20) - 0.5, 0, -1);
  b.as("fog");
  b.fog(0, 3.5, doorZ + 0.45, 2, PORTAL.height, Math.PI, C.FOG_TINT);

  /* ---------- the west and east walls: candlesticks in the narrow part and in the south of the cross hall, the sealed door ---------- */
  for (const [side, d, narrow, back, hall] of [["w", 1, 12, SIDE_DOOR.west, 8], ["e", -1, 27, SIDE_DOOR.east, 31]] as const) {
    const xn = X(narrow) + d * 0.5;
    const xe = X(hall) + d * 0.5;
    const xb = X(back) + d * 0.5;
    const zc = Z(SIDE_DOOR.row);
    const door = side === "w" ? "hall-west" : "hall-east";
    b.into("always", side).as("wall");
    for (const gy of [2, 7]) sconce(b, xn, SCONCE_HEIGHT, Z(gy), d, 0);
    for (const gy of [20.2, 24.8]) sconce(b, xe, SCONCE_HEIGHT, Z(gy), d, 0);
    // the sealed door: a leaf in a gold frame, the chains, the candlesticks; they go when the seal is taken off
    b.into("always", side).as(`seal.${door}`);
    sealedDoor(b, xb, d, zc);
    chains(b, xb, d, zc);
    // when the seal is off: the same candlesticks a hair off the places the sealed door's stood at (no face of theirs is in a plane of the others'), and the fog in the doorway
    b.into("always", side).as(`open.${door}`);
    const hand = 0.02;
    for (const o of [-2, 2]) sconce(b, xb + d * hand, 3.2 + hand, zc + o + hand, d, 0);
    b.fog(X(back) - d * 0.1, 2, zc, 2, SIDE_DOOR.height, (d * Math.PI) / 2, C.FOG_TINT);
    // the picture over the door stays when the seal is gone
    b.into("always", side).as(`picture.${door}`);
    hangPicture(b, { id: `throne.${door}`, xi: xb, d, zc, y: SEALED_HEIGHT, paint: side === "w" ? paintDusk : paintStars, canvas: SEALED_PICTURE, size: SEALED_SIZE, hanging: OVER_DOOR });
  }

  /* ---------- a threshold of gold and white tiles in the portal, flat on the floor ---------- */
  b.into("always", "s").as("threshold");
  for (let i = 0; i < 16; i++) P(i % 2 ? M.goldPlain : M.white, -1.88 + i * 0.25, 0, Z(25.56), 0.16, 0.03, 0.18, { body: false });
}
