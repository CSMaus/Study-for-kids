import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import {
  GLOBE_BODY,
  GLOBE_FLATS,
  ORRERY_BODY,
  ORRERY_FLATS,
  STAR_MAP_FLATS,
  TELESCOPE_BODIES,
  TELESCOPE_FLATS,
  makeGlobe,
  makeOrrery,
  makeScrolls,
  makeStarMap,
  makeTelescope,
} from "./build-parts";
import { MAT } from "./pictures";

/**
 * what is in the tower at once, placed with the builder (the prototype's group "есть сразу"): the platform of the telescope at the north window with its step
 * and the observer's stool, the rack of scrolls at the east wall and the table with the map of the sky and its chair, the armchair that faces the south window,
 * the model of the planets at the middle with the map of the stars on the floor under it, the telescope, the star globe that turns, the rolls on the table,
 * and the chest. the prototype's numbers are kept; the names of the things are new.
 */

/** the table: how far from the middle it stands along x, and the chair that goes with it */
const TABLE_X = 5.6;
const CHAIR_X = 4.3;
const CHAIR_Z = 0.2;
/** the armchair that faces the south window */
const ARMCHAIR = { x: 0, z: 6.7 } as const;
/** the place of the chest and the quarter turns that put its lock to the room: the prototype turned it by minus a quarter of a turn */
export const CHEST = { x: -7.7, z: 3.1, turn: 3 } as const;

export function buildAlways(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const AW = MAT.smooth;
  const GOLD = M.goldPlain;
  const xe = b.X(b.grid.w - 1) - 0.5;
  const climbed = { step: true };
  const flat = { body: false };
  b.into("always");

  /* ---------- the platform at the north window and its step (the platform is higher than a walker climbs, the step is the way up), the gold line along it ---------- */
  b.as("platform");
  B(AW, 0, 0, -7.3, 6, 0.6, 3.2, 3, 6, climbed);
  P(GOLD, 0, 0.6, -5.72, 6, 0.04, 0.04, flat);
  B(AW, 0, 0, -5.4, 3, 0.3, 0.6, 0.6, 3, climbed);

  /* ---------- the observer's stool on the platform ---------- */
  b.as("stool");
  for (const [dx, dz] of [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]] as const) P(AW, 1.5 + dx, 0.6, -6.3 + dz, 0.1, 0.6, 0.1);
  P(AW, 1.5, 1.2, -6.3, 0.7, 0.08, 0.7);
  B(M.velvet, 1.5, 1.28, -6.3, 0.6, 0.1, 0.6, 1, 1);

  /* ---------- the rack of scrolls at the east wall: a base, a back, two sides, a lattice, a top with a gold edge, three books on it ---------- */
  b.as("rack");
  const rx = xe - 0.42;
  B(AW, rx, 0, 0, 0.84, 0.4, 6, 6, 0.4);
  P(AW, rx + 0.34, 0.4, 0, 0.1, 3.95, 5.64);
  for (const z of [-2.91, 2.91]) P(AW, rx, 0.4, z, 0.84, 4, 0.18);
  B(MAT.rack, rx - 0.02, 0.4, 0, 0.6, 3.95, 5.6, 5.6, 4);
  P(AW, rx - 0.04, 4.4, 0, 0.94, 0.2, 6.2);
  P(GOLD, rx - 0.5, 4.36, 0, 0.04, 0.04, 6.2);
  (
    [
      [-2, 0.5],
      [-0.6, 0.36],
      [1.9, 0.44],
    ] as const
  ).forEach(([z, height], i) => {
    P(i % 2 ? MAT.blue : M.redDark, rx, 4.6, z, 0.5, height, 0.34);
    P(GOLD, rx - 0.255, 4.6 + height * 0.4, z, 0.01, 0.06, 0.34);
  });

  /* ---------- the table with the map of the sky: four legs, a top with a gold collar, a cream sheet with a blue map and five stars, an inkwell, a candle ---------- */
  b.as("table");
  const dx = TABLE_X;
  for (const [lx, lz] of [[-0.6, -1.5], [0.6, -1.5], [-0.6, 1.5], [0.6, 1.5]] as const) B(AW, dx + lx, 0, lz, 0.2, 1.25, 0.2, 1, 2);
  B(AW, dx, 1.25, 0, 1.7, 0.14, 3.5, 3.5, 1.7);
  P(GOLD, dx, 1.23, 0, 1.74, 0.03, 3.54);
  P(MAT.cream, dx, 1.39, 0.2, 1.3, 0.02, 1.9);
  P(MAT.blue, dx, 1.41, 0.2, 1.1, 0.012, 1.7);
  (
    [
      [0.3, -0.3],
      [-0.2, 0.5],
      [0.1, 0.9],
      [-0.35, -0.1],
      [0.4, 0.6],
    ] as const
  ).forEach(([sx, sz], i) => P(i % 2 ? MAT.starGlow : MAT.cream, dx + sx, 1.422, 0.2 + sz, 0.07, 0.01, 0.07));
  P(M.redDark, dx - 0.4, 1.39, -1.3, 0.5, 0.12, 0.4);
  P(MAT.blue, dx - 0.38, 1.51, -1.28, 0.46, 0.1, 0.36);
  P(GOLD, dx + 0.5, 1.39, -1.3, 0.18, 0.06, 0.18);
  P(M.white, dx + 0.5, 1.45, -1.3, 0.09, 0.3, 0.09);
  P(M.candle, dx + 0.5, 1.75, -1.3, 0.09, 0.14, 0.09);
  b.halo(dx + 0.5, 1.86, -1.3);
  b.as("scrolls");
  b.custom((three) => makeScrolls(three, dx), "none");

  /* ---------- the chair at the table: four legs, a seat with a cushion, two posts of the back with a panel between them and a gold rail ---------- */
  b.as("chair");
  const cx = CHAIR_X;
  for (const [lx, lz] of [[-0.34, -0.34], [0.34, -0.34], [-0.34, 0.34], [0.34, 0.34]] as const) P(AW, cx + lx, 0, CHAIR_Z + lz, 0.1, 0.8, 0.1);
  P(AW, cx, 0.8, CHAIR_Z, 0.84, 0.08, 0.84);
  B(M.velvet, cx, 0.88, CHAIR_Z, 0.72, 0.1, 0.72, 1, 1);
  for (const e of [-0.37, 0.37]) P(AW, cx - 0.37, 0.88, CHAIR_Z + e, 0.1, 1.3, 0.1);
  P(AW, cx - 0.37, 1.5, CHAIR_Z, 0.06, 0.5, 0.64);
  P(GOLD, cx - 0.37, 2.18, CHAIR_Z, 0.12, 0.04, 0.9);

  /* ---------- the armchair that faces the south window: gold feet, a base, a cushion, a tall back with velvet in it, two arms with gold, a pillow ---------- */
  b.as("armchair");
  const { x: kx, z: kz } = ARMCHAIR;
  for (const [lx, lz] of [[-0.55, 0.45], [0.55, 0.45], [-0.55, -0.4], [0.55, -0.4]] as const) P(GOLD, kx + lx, 0, kz + lz, 0.12, 0.3, 0.12);
  B(AW, kx, 0.3, kz, 1.4, 0.3, 1.2, 1.4, 0.3);
  B(M.velvet, kx, 0.6, kz + 0.1, 1.06, 0.2, 0.9, 1.3, 1);
  B(AW, kx, 0.6, kz - 0.48, 1.04, 1.5, 0.24, 1, 1.5);
  B(M.velvet, kx, 0.85, kz - 0.34, 0.9, 0.95, 0.05, 1.2, 1.2);
  P(GOLD, kx, 2.1, kz - 0.48, 1.08, 0.04, 0.28);
  for (const e of [-1, 1]) {
    B(AW, kx + e * 0.62, 0.6, kz, 0.2, 0.55, 1.2, 0.3, 0.6);
    P(GOLD, kx + e * 0.62, 1.15, kz, 0.24, 0.04, 1.24);
  }
  P(MAT.cream, kx, 0.82, kz - 0.14, 0.56, 0.46, 0.2);

  /* ---------- the chest, with its lock to the room ---------- */
  b.as("chest");
  b.chest(CHEST.x, CHEST.z, false, CHEST.turn);

  /* ---------- the model of the planets with the map of the stars under it, the telescope, the globe: round and tilted things of their own ---------- */
  b.as("star-map");
  b.custom((three) => makeStarMap(three), "none", { flats: STAR_MAP_FLATS });
  b.as("orrery");
  b.custom((three) => makeOrrery(three), [ORRERY_BODY], { flats: ORRERY_FLATS });
  b.halo(0, 2.95, 0);
  b.halo(0, 2.95, 0);
  b.as("telescope");
  b.custom((three) => makeTelescope(three), TELESCOPE_BODIES, { flats: TELESCOPE_FLATS });
  b.as("globe");
  b.custom((three) => makeGlobe(three), [GLOBE_BODY], { flats: GLOBE_FLATS });
}
