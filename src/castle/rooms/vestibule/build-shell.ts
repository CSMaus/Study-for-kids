import type { Builder } from "../../kit/builder";
import { BIG_PICTURE, OVER_DOOR, banner, chains, hangPicture, hangPictureAcross, sconce, sealedDoor } from "../../kit/furnish";
import { M } from "../../kit/materials";
import { TX } from "../../kit/textures";
import type { MaterialSpec, Wall } from "../../types";
import { MAT } from "../throne/pictures";
import { archWindow } from "../../kit/window";
import { EMBLEM, GALLERY, NEST_X, data } from "./data";
import * as C from "./palette";
import { EMBLEM_SIZE, KINGDOM_SIZE, NICHE_SIZE, paintBooks, paintEmblem, paintKingdom, paintShare } from "./pictures";

/**
 * the shell of the vestibule, placed with the builder: the floor of two colours of marble, the walls (stone at the foot, a white panelled wainscot, a gold
 * ribbon, plaster, a gold frieze, an ivory line under the ceiling), the six windows, the portal in the north wall with its fog, the entrance in the south wall
 * with its two leaves, the two doors of the gallery with their fog, the two sealed doors of the niches with their pictures, the door of the nest, the big picture of the
 * kingdom and the two banners. each wall hides with its side, as the prototype's four groups did.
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

/* ---------- the openings in the walls, as boxes of the wall: where the wall is cut through for a door ---------- */

type Range = readonly [number, number];
type Cell = { x: Range; y: Range; z: Range };
const EPS = 1e-6;
const span = (r: Range): number => r[1] - r[0];
const meet = (a: Range, h: Range): Range | null => {
  const lo = Math.max(a[0], h[0]);
  const hi = Math.min(a[1], h[1]);
  return hi - lo > EPS ? [lo, hi] : null;
};

/** a box of the wall cut by a hole: the pieces that stay, and the part of the hole that was in the box */
function carve(cell: Cell, hole: Cell): { kept: Cell[]; cut: Cell | null } {
  const ix = meet(cell.x, hole.x);
  const iy = meet(cell.y, hole.y);
  const iz = meet(cell.z, hole.z);
  if (!ix || !iy || !iz) return { kept: [cell], cut: null };
  const kept: Cell[] = [];
  const add = (c: Cell) => {
    if (span(c.x) > EPS && span(c.y) > EPS && span(c.z) > EPS) kept.push(c);
  };
  add({ x: [cell.x[0], ix[0]], y: cell.y, z: cell.z });
  add({ x: [ix[1], cell.x[1]], y: cell.y, z: cell.z });
  add({ x: ix, y: cell.y, z: [cell.z[0], iz[0]] });
  add({ x: ix, y: cell.y, z: [iz[1], cell.z[1]] });
  add({ x: ix, y: [cell.y[0], iy[0]], z: iz });
  add({ x: ix, y: [iy[1], cell.y[1]], z: iz });
  return { kept, cut: { x: ix, y: iy, z: iz } };
}

/** the walls are one block thick: the north and south ones lie at these z, the west and east ones at these x */
const NORTH_WALL: Range = [-12, -11];
const SOUTH_WALL: Range = [11, 12];
const WEST_WALL: Range = [-11, -10];
const EAST_WALL: Range = [10, 11];
const WEST_NICHE_WALL: Range = [-15, -14];
const EAST_NICHE_WALL: Range = [14, 15];
/** the gallery doors are 2.3 across and 4 high from the gallery floor; the niche doors 2 across, 4 high; the portal 2 across, 6 high; the entrance 2 across, 7 high */
const GALLERY_DOOR = { across: 2.3, height: 4, centre: -9.5 } as const;
const NICHE_DOOR = { across: 2, height: 4, centre: 2 } as const;
/** the nest door has the least room: between the candlestick at 7.2 and the frame of the east gallery door at 9.73 there are 2.4, so it is 1.8 across with a jamb of 0.25 each side */
const NEST_DOOR = { across: 1.8, height: 4, jamb: 0.25, stand: 0.14 } as const;
const centred = (centre: number, across: number): Range => [centre - across / 2, centre + across / 2];

const HOLES: Record<string, Cell> = {
  portal: { x: [-1, 1], y: [0, 6], z: NORTH_WALL },
  entry: { x: [-1, 1], y: [0, 7], z: SOUTH_WALL },
  "gallery-west": { x: WEST_WALL, y: [GALLERY, GALLERY + GALLERY_DOOR.height], z: centred(GALLERY_DOOR.centre, GALLERY_DOOR.across) },
  "gallery-east": { x: EAST_WALL, y: [GALLERY, GALLERY + GALLERY_DOOR.height], z: centred(GALLERY_DOOR.centre, GALLERY_DOOR.across) },
  "niche-west": { x: WEST_NICHE_WALL, y: [0, NICHE_DOOR.height], z: centred(NICHE_DOOR.centre, NICHE_DOOR.across) },
  "niche-east": { x: EAST_NICHE_WALL, y: [0, NICHE_DOOR.height], z: centred(NICHE_DOOR.centre, NICHE_DOOR.across) },
  "gallery-nest": { x: centred(NEST_X, NEST_DOOR.across), y: [GALLERY, GALLERY + NEST_DOOR.height], z: NORTH_WALL },
};
/** the hole of the nest door is shut by a plug of wall blocks until the door is there (the plug is the seal of that door) */
const PLUGGED = "gallery-nest";

/** the place and the start of the view of each window, which the prototype wrote into each call: the row of the wall they are in, and where the outside begins */
const WINDOW_PLACE: Record<string, { row: number; shift: number }> = {
  "entry-west": { row: 23, shift: 0.3 },
  "entry-east": { row: 23, shift: 0.6 },
  "hall-west": { row: 20, shift: 0.1 },
  "hall-east": { row: 20, shift: 0.8 },
  "niche-south-west": { row: 17, shift: 0 },
  "niche-south-east": { row: 17, shift: 0.9 },
};

/** the candlesticks of the north wall: low beside the portal, high over the gallery */
const SCONCES_NORTH_LOW = [-3.4, 3.4];
const SCONCES_NORTH_HIGH = [-3.4, 3.4, -7.2, 7.2];
const BANNERS_NORTH = [-5, 5];
const SCONCE_LOW = 3.4;
const SCONCE_HIGH = 8.4;

export function buildShell(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const zn = Z(0) + 0.5;
  const zs = Z(23) - 0.5;
  const zd = GALLERY_DOOR.centre;

  /* ---------- the floor: marble of two shades, laid as a chessboard over the cells of the hall, the niches and the bay ---------- */
  b.into("always").as("floor");
  for (let gx = 0; gx < GW; gx++) for (let gy = 0; gy < GH; gy++) if (inside(gx, gy)) P((gx + gy) % 2 ? M.floorA : M.floorB, X(gx), -1, Z(gy));

  /* ---------- the wall blocks of a side, with the doors cut through them ---------- */
  const plug: { mat: MaterialSpec; cell: Cell }[] = [];
  const materialOf = (y: number): MaterialSpec => (y === 0 ? M.stone : y <= 3 ? MAT.panel : y === 4 ? MAT.rail : y === WH - 2 ? M.gold : y === WH - 1 ? M.ivoryPlain : MAT.plaster);
  for (const side of ["n", "s", "w", "e"] as const) {
    b.into("always", side).as("wall");
    for (let gx = 0; gx < GW; gx++) {
      for (let gy = 0; gy < GH; gy++) {
        if (sideOf(gx, gy) !== side) continue;
        for (let y = 0; y < WH; y++) {
          const mat = materialOf(y);
          let pieces: Cell[] = [{ x: [X(gx) - 0.5, X(gx) + 0.5], y: [y, y + 1], z: [Z(gy) - 0.5, Z(gy) + 0.5] }];
          for (const [name, hole] of Object.entries(HOLES)) {
            const next: Cell[] = [];
            for (const piece of pieces) {
              const { kept, cut } = carve(piece, hole);
              next.push(...kept);
              if (cut && name === PLUGGED) plug.push({ mat, cell: cut });
            }
            pieces = next;
          }
          for (const c of pieces) P(mat, (c.x[0] + c.x[1]) / 2, c.y[0], (c.z[0] + c.z[1]) / 2, span(c.x), span(c.y), span(c.z));
        }
      }
    }
  }

  /* ---------- the windows: a frame, a lattice and glass with the view outside; no curtains ---------- */
  for (const w of data.windows) {
    const place = WINDOW_PLACE[w.id];
    b.into("always", w.wall).as(`window.${w.id}`);
    archWindow(b, { axis: "z", pos: Z(place.row) - 0.5, dir: -1, centre: w.centre, sill: w.sill, width: w.size[0], height: w.size[1], spot: w.id, shift: place.shift });
  }

  /* ---------- the north wall: the portal with its fog and its gold pilasters, the candlesticks, the two banners, the big picture of the kingdom ---------- */
  b.into("always", "n").as("wall");
  for (const sg of [-1, 1]) B(M.gold, sg * 1.15, 0, zn + 0.08, 0.3, 6, 0.2, 1, 7);
  for (const x of SCONCES_NORTH_LOW) sconce(b, x, SCONCE_LOW, zn, 0, 1);
  for (const x of SCONCES_NORTH_HIGH) sconce(b, x, SCONCE_HIGH, zn, 0, 1);
  b.as("fog");
  b.fog(0, 3, Z(0) - 0.45, 2, 6, 0, C.FOG_PORTAL);
  b.as("wall");
  for (const x of BANNERS_NORTH) banner(b, x, zn + 0.1, 0, TX.banner, 1.9, 4, 7.4);
  b.as("picture.kingdom");
  hangPictureAcross(b, { id: "vestibule.kingdom", zi: zn, d: 1, xc: 0, y: 9.4, paint: paintKingdom, canvas: KINGDOM_SIZE, size: [5.6, 3.5], hanging: BIG_PICTURE });

  /* ---------- the south wall: the entrance with its lintel and its two leaves opened into the room (what is seen through it is the sky, in build-fittings.ts) ---------- */
  b.into("always", "s").as("wall");
  // the lintel is a stone block over the doorway; it hangs 0.02 lower than the blocks above the doorway, so their undersides are not in one plane
  P(M.stone, 0, 7 - 0.02, zs + 0.2, 3.2, 0.5, 0.5);
  b.as("door-leaves");
  B(M.door, -0.95, 0, zs - 0.45, 0.18, 6.9, 1, 1, 7);
  B(M.door, 0.95, 0, zs - 0.45, 0.18, 6.9, 1, 1, 7);
  P(M.goldPlain, -0.82, 3, zs - 0.8, 0.1, 0.3, 0.2);
  P(M.goldPlain, 0.82, 3, zs - 0.8, 0.1, 0.3, 0.2);

  /* ---------- the west and east walls: the door of the gallery with its fog and its candlesticks, the candlesticks of the hall, the sealed door of the niche ---------- */
  for (const [side, d, door, niche, paint] of [
    ["w", 1, "gallery-west", "niche-west", paintShare],
    ["e", -1, "gallery-east", "niche-east", paintBooks],
  ] as const) {
    const xa = X(side === "w" ? 4 : 25) + d * 0.5;
    const xn = X(side === "w" ? 0 : 29) + d * 0.5;
    const zc = Z(13.5);
    b.into("always", side).as("wall");
    // the door of the gallery: a stone lintel and two jambs standing a little off the wall, a gold line under the lintel
    P(M.stone, xa + d * 0.12, 10.5, zd, 0.3, 0.5, 3);
    for (const sg of [-1, 1]) P(M.stone, xa + d * 0.12, GALLERY, zd + sg * 1.3, 0.3, 4, 0.3);
    P(M.goldPlain, xa + d * 0.2, 10.4, zd, 0.06, 0.06, 2.8);
    sconce(b, xa, 9, Z(4.4), d, 0);
    // the prototype has a third candlestick at row 18, which stands inside the block of the cut corner of the hall and is never seen: it is left out
    sconce(b, xa, SCONCE_LOW, Z(9.5), d, 0);
    b.as(`fog.${door}`);
    b.fog(xa + d * 0.06 - d * 0.5, 8.5, zd, 2.4, 4, (d * Math.PI) / 2, side === "w" ? C.FOG_WEST : C.FOG_EAST);
    // the sealed door of the niche: a leaf in a gold frame, the chains, the candlesticks; they go when the seal is taken off
    b.as(`seal.${niche}`);
    sealedDoor(b, xn, d, zc);
    chains(b, xn, d, zc);
    // when the seal is off: the same candlesticks a hair off the places the sealed door's stood at (no face of theirs is in a plane of the others'), and the fog in the doorway
    b.as(`open.${niche}`);
    const hand = 0.02;
    for (const o of [-2, 2]) sconce(b, xn + d * hand, 3.2 + hand, zc + o + hand, d, 0);
    b.fog(xn - d * 0.6, 2, zc, 2, NICHE_DOOR.height, (d * Math.PI) / 2, C.FOG_PORTAL);
    // the picture over the door stays when the seal is gone
    b.as(`picture.${niche}`);
    hangPicture(b, { id: `vestibule.${niche}`, xi: xn, d, zc, y: 6.35, paint, canvas: NICHE_SIZE, size: [2.9, 2], hanging: OVER_DOOR });
  }

  /* ---------- the door of the nest, in the north wall of the gallery: wall until it is built, then a doorway with a frame and fog ---------- */
  b.into("always", "n").as(`seal.${PLUGGED}`);
  for (const { mat, cell } of plug) P(mat, (cell.x[0] + cell.x[1]) / 2, cell.y[0], (cell.z[0] + cell.z[1]) / 2, span(cell.x), span(cell.y), span(cell.z));
  b.as(`open.${PLUGGED}`);
  // the frame is the gallery doors' frame turned to the north wall; it stands 0.01 into the wall, which is under the 0.02 the tests allow
  const frameZ = zn + NEST_DOOR.stand;
  P(M.stone, NEST_X, GALLERY + NEST_DOOR.height, frameZ, NEST_DOOR.across + 2 * NEST_DOOR.jamb, 0.5, 0.3);
  for (const sg of [-1, 1]) P(M.stone, NEST_X + sg * (NEST_DOOR.across + NEST_DOOR.jamb) / 2, GALLERY, frameZ, NEST_DOOR.jamb, NEST_DOOR.height, 0.3);
  P(M.goldPlain, NEST_X, GALLERY + NEST_DOOR.height - 0.1, zn + 0.2, NEST_DOOR.across + 0.4, 0.06, 0.06);
  b.fog(NEST_X, GALLERY + NEST_DOOR.height / 2, zn - 0.44, NEST_DOOR.across, NEST_DOOR.height, 0, C.FOG_PORTAL);
  // the emblem of the dragon, on the same wall west of the big picture: it is there with the door, and the one who touches it is taken to the nest (data.ts, `signs`)
  hangPictureAcross(b, { id: "vestibule.emblem", zi: zn, d: 1, xc: EMBLEM.x, y: EMBLEM.y, paint: paintEmblem, canvas: EMBLEM_SIZE, size: [EMBLEM.side, EMBLEM.side], hanging: OVER_DOOR });
}
