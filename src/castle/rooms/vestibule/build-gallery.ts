import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import { buildStair } from "./build-stairs";
import { GALLERY } from "./data";

/**
 * the gallery of the vestibule, placed with the builder: a balcony along the north wall at 6.5 on four fluted columns, an ivory floor with a gold band on its
 * front, a red runner with two gold lines, a balustrade in front of it, and the two stairs that come up to its ends. the gallery is a floor the walker climbs
 * onto by the stairs (its slabs are steps of the kit). over the portal the slabs are decks: a second floor over the floor of the portal, so the one who walks the
 * gallery goes on over it from one end to the other, and the one who comes through the portal walks under it (kit/reach.ts, `Cells.deck`).
 */

/** the cells of the gallery: the columns of the grid and its three rows; the two columns that lie over the portal */
const GALLERY_CELLS = { west: 5, east: 24, north: 1, south: 3 } as const;
const OVER_PORTAL: readonly number[] = [14, 15];
const SLAB = { y: 6.1, height: 0.4 } as const;
/**
 * the balustrade stands this far in front of the middle of the last row of the gallery, and runs from one end to the other, with a baluster at each block. the rails (the gold handrail and the
 * ivory one under it) run from the inner face of one newel to the inner face of the other (the newels stand at 7.2, 0.2 thick), so their ends touch the newels and lie in no plane of them
 */
const BALUSTRADE = { row: 3.5, back: 0.16, reach: 7, rail: 14.2 } as const;
const COLUMNS: readonly number[] = [-4.6, -2.2, 2.2, 4.6];
const COLUMN_BACK = 0.45;

export function buildGallery(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const flat = { body: false };
  const front = Z(BALUSTRADE.row);

  /* ---------- the floor: ivory slabs, which are steps the walker climbs onto (the two over the portal are not) ---------- */
  b.into("always").as("gallery");
  for (let gx = GALLERY_CELLS.west; gx <= GALLERY_CELLS.east; gx++) {
    for (let gy = GALLERY_CELLS.north; gy <= GALLERY_CELLS.south; gy++) P(M.ivoryPlain, X(gx), SLAB.y, Z(gy), 1, SLAB.height, 1, OVER_PORTAL.includes(gx) ? { deck: true } : { step: true });
  }
  // the gold band on the front of the slabs, the red runner and its two gold lines: they lie on the floor and are no solids
  b.as("gallery-trim");
  B(M.gold, 0, 6.12, front + 0.03, 20, 0.36, 0.06, 20, 1, flat);
  P(M.redDark, 0, GALLERY, Z(2), 19.6, 0.03, 1.4, flat);
  P(M.goldPlain, 0, GALLERY, Z(1.25), 19.6, 0.035, 0.06, flat);
  P(M.goldPlain, 0, GALLERY, Z(2.75), 19.6, 0.035, 0.06, flat);

  /* ---------- the balustrade: a baluster at each block, a gold handrail on them, an ivory rail under ---------- */
  b.as("balustrade");
  const z = front - BALUSTRADE.back;
  for (let x = -BALUSTRADE.reach; x <= BALUSTRADE.reach; x++) P(M.ivoryPlain, x, GALLERY, z, 0.16, 1.1, 0.16);
  P(M.goldPlain, 0, 7.6, z, BALUSTRADE.rail, 0.1, 0.14);
  P(M.ivoryPlain, 0, GALLERY, z, BALUSTRADE.rail, 0.12, 0.2);

  /* ---------- the four columns under the front of the gallery ---------- */
  COLUMNS.forEach((x, n) => {
    b.as(`gallery-column.${n}`);
    const zc = front - COLUMN_BACK;
    P(M.stone, x, 0, zc, 1.1, 0.3, 1.1);
    B(M.gold, x, 0.3, zc, 0.8, 0.16, 0.8, 2, 1);
    B(M.flute, x, 0.46, zc, 0.62, 5.3, 0.62, 1, 1.2);
    B(M.gold, x, 5.76, zc, 0.8, 0.16, 0.8, 2, 1);
    P(M.stone, x, 5.92, zc, 1, 0.18, 1);
  });

  /* ---------- the stairs: the west one from the south-west up to the west end, the east one the same on the east ---------- */
  buildStair(b, 1);
  buildStair(b, -1);
}
