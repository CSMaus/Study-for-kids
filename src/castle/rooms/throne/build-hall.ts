import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";

/**
 * the nave of the throne room, placed with the builder: the eight fluted columns in two rows, the wooden beams that join them and run the length of the
 * nave, the two braziers that burn before the dais, and the chest. everything here is there from the start.
 */

/** the rows of the grid the columns stand at, and the two columns of the grid they stand in (west and east of the carpet) */
const COLUMN_ROWS = [5.5, 8.8, 19.2, 23.5];
const COLUMN_COLUMNS = [15, 24];
const BRAZIERS: readonly (readonly [number, number])[] = [[17, 6.5], [22, 6.5]];
const BEAM = { height: 11.95, thick: 0.45, across: 14, along: 21, row: 14, crossing: 0.02 } as const;

export function buildHall(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);

  /* ---------- the columns: a stone foot, gold rings, a fluted shaft 10 high, a stone head ---------- */
  b.into("always");
  let number = 0;
  for (const gy of COLUMN_ROWS) {
    for (const gx of COLUMN_COLUMNS) {
      b.as(`column.${number++}`);
      const x = X(gx);
      const z = Z(gy);
      P(M.stone, x, 0, z, 1.5, 0.3, 1.5);
      P(M.stone, x, 0.3, z, 1.2, 0.3, 1.2);
      B(M.gold, x, 0.6, z, 1, 0.2, 1, 2, 1);
      B(M.flute, x, 0.8, z, 0.82, 10.2, 0.82, 1, 1.6);
      B(M.gold, x, 11, z, 1, 0.2, 1, 2, 1);
      P(M.stone, x, 11.2, z, 1.2, 0.3, 1.2);
      P(M.stone, x, 11.5, z, 1.5, 0.4, 1.5);
    }
  }

  /* ---------- the beams: one across the nave over each pair of columns, and one along each row of columns, with a gold line under each ---------- */
  b.as("beams");
  for (const gy of COLUMN_ROWS) {
    B(M.wood, 0, BEAM.height, Z(gy), BEAM.across, BEAM.thick, BEAM.thick, 7, 1);
    P(M.goldPlain, 0, 11.91, Z(gy), BEAM.across, 0.04, 0.2);
  }
  for (const gx of COLUMN_COLUMNS) {
    // the beams along the nave are 0.02 lower and 0.02 higher than the prototype's, so that where they cross the beams across, their tops and undersides are not in one plane
    B(M.wood, X(gx), BEAM.height - BEAM.crossing, Z(BEAM.row), BEAM.thick, BEAM.thick + 2 * BEAM.crossing, BEAM.along, 1, 10);
    P(M.goldPlain, X(gx), 11.91, Z(BEAM.row), 0.2, 0.04, BEAM.along);
  }

  /* ---------- the braziers: an iron stand with a gold bowl, three tongues of fire, a halo ---------- */
  BRAZIERS.forEach(([gx, gy], n) => {
    b.as(`brazier.${n}`);
    const x = X(gx);
    const z = Z(gy);
    P(M.iron, x, 0, z, 0.8, 0.12, 0.8);
    P(M.iron, x, 0.12, z, 0.5, 0.1, 0.5);
    P(M.iron, x, 0.22, z, 0.18, 1, 0.18);
    P(M.iron, x, 1.22, z, 0.6, 0.14, 0.6);
    P(M.iron, x, 1.36, z, 1, 0.26, 1);
    P(M.goldPlain, x, 1.62, z, 1.08, 0.08, 1.08);
    P(M.fire, x, 1.62, z, 0.72, 0.26, 0.72);
    P(M.fire2, x, 1.84, z, 0.5, 0.26, 0.5);
    P(M.fire2, x - 0.05, 2.06, z + 0.04, 0.32, 0.22, 0.32);
    P(M.fire3, x, 1.7, z, 0.34, 0.5, 0.34);
    P(M.fire3, x + 0.06, 2.2, z - 0.04, 0.16, 0.22, 0.16);
    b.halo(x, 2.1, z);
    b.halo(x, 2.1, z);
  });

  /* ---------- the chest: in the cross hall, at its north wall, with its lock turned to the room ---------- */
  b.as("chest");
  b.chest(X(29), Z(9.9), false, 2);
}
