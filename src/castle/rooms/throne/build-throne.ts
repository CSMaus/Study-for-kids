import type { Builder } from "../../kit/builder";
import { RUGS } from "../../kit/furnish";
import { M } from "../../kit/materials";
import { makeGem } from "./gem";

/**
 * the north end of the throne room, placed with the builder: the dais of three stone steps with gold and red on their fronts, the throne on it with its tall
 * carved back, its velvet, its two posts and the blue jewel in the top, and the red carpet that runs from the dais down the nave. the steps are 0.5 high each:
 * one climbs them, so they are steps of the kit (solids that are climbed, whose tops are the height of the floor for the walk); the throne itself is a solid.
 */

/** the throne stands this much higher than the prototype's floor line, on the top step */
const DAIS = 0.5;
const CORNER_SHIFT = 0.12;
const JEWEL = { y: 6.38, back: 0.325, halo: 0.2, spark: 0.19, sparkAside: 0.05, sparkUp: 0.07 } as const;

export function buildThrone(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const flat = { body: false };

  /* ---------- the dais: three steps, the lowest 12 across, each step 2 narrower; gold on the front of each, a red band between the golds ---------- */
  b.into("always").as("dais");
  const climbed = { step: true };
  for (let gx = 14; gx <= 25; gx++) for (let gy = 1; gy <= 5; gy++) P(M.stone, X(gx), 0, Z(gy), 1, 0.5, 1, climbed);
  for (let gx = 15; gx <= 24; gx++) for (let gy = 1; gy <= 4; gy++) P(M.stone, X(gx), 0.5, Z(gy), 1, 0.5, 1, climbed);
  for (let gx = 16; gx <= 23; gx++) {
    for (let gy = 1; gy <= 3; gy++) {
      // the two back corners of the top step stand 0.12 off the north wall, so that their tops are not in the plane of the sill of the window beside them
      const corner = gy === 1 && (gx === 16 || gx === 23);
      P(M.stone, X(gx), 1, Z(gy) + (corner ? CORNER_SHIFT / 2 : 0), 1, 0.5, corner ? 1 - CORNER_SHIFT : 1, climbed);
    }
  }
  const fronts: readonly (readonly [number, number])[] = [[5, 0.3], [4, 0.8], [3, 1.3]];
  fronts.forEach(([row, y], n) => {
    const w = 6 - n - 2;
    for (const sg of [-1, 1]) B(M.gold, sg * (2 + w / 2), y, Z(row) + 0.53, w, 0.14, 0.06, w, 1, flat);
    P(M.redDark, 0, y - 0.3, Z(row) + 0.535, 4, 0.53, 0.05, flat);
  });

  /* ---------- the throne: a seat of ivory and gold with a cushion, a back that rises in five tiers with velvet in front of it, two posts, a jewel ---------- */
  b.into("always").as("throne");
  b.raise(DAIS);
  const tx = 0;
  const tz = Z(1);
  B(M.ivory, tx, 1.08, tz, 2.3, 0.46, 1.25, 3, 0.5);
  // the gold plate is 0.02 deeper than the prototype's, and the lowest tier of the back 0.04 narrower and 0.02 lower, so that their sides and undersides are not in the planes of the seat's
  P(M.goldPlain, tx, 1.54, tz, 2.34, 0.05, 1.31);
  B(M.cushion, tx, 1.59, tz + 0.14, 1.7, 0.2, 0.86, 2, 1);
  const tiers: readonly (readonly [number, number, number, number, number])[] = [[2.26, 1.06, 3.52, 3, 4], [1.9, 4.58, 0.6, 2, 0.6], [1.4, 5.18, 0.5, 2, 0.5], [0.9, 5.68, 0.45, 1, 0.5], [0.4, 6.13, 0.5, 0.5, 0.5]];
  for (const [width, y, height, ru, rv] of tiers) B(M.ivory, tx, y, tz - 0.5, width, height, 0.28, ru, rv);
  B(M.velvet, tx, 2, tz - 0.34, 1.6, 2.6, 0.06, 2, 3);
  B(M.velvet, tx, 4.6, tz - 0.34, 1.3, 0.58, 0.06, 1.6, 0.7);
  B(M.velvet, tx, 5.18, tz - 0.34, 0.8, 0.5, 0.06, 1, 0.6);
  for (const o of [-0.83, 0.83]) P(M.goldPlain, tx + o, 2, tz - 0.33, 0.05, 2.6, 0.06);
  P(M.goldPlain, tx, 1.95, tz - 0.33, 1.7, 0.05, 0.06);
  for (const [o, y, h] of [[-0.68, 4.6, 0.58], [0.68, 4.6, 0.58], [-0.43, 5.18, 0.5], [0.43, 5.18, 0.5]]) P(M.goldPlain, tx + o, y, tz - 0.33, 0.05, h, 0.06);
  P(M.goldPlain, tx, 5.68, tz - 0.33, 0.9, 0.05, 0.06);
  for (const sg of [-1, 1]) {
    B(M.ivory, tx + sg * 1.02, 1.59, tz + 0.14, 0.26, 0.66, 1, 1, 0.7);
    P(M.goldPlain, tx + sg * 1.02, 2.25, tz + 0.14, 0.3, 0.05, 1.04);
    B(M.ivoryFlute, tx + sg * 1.36, 1.08, tz - 0.5, 0.3, 3.9, 0.3, 1, 5);
    P(M.goldPlain, tx + sg * 1.36, 4.98, tz - 0.5, 0.36, 0.08, 0.36);
    P(M.ivoryPlain, tx + sg * 1.36, 5.06, tz - 0.5, 0.2, 0.3, 0.2);
    P(M.goldPlain, tx + sg * 1.36, 5.36, tz - 0.5, 0.08, 0.6, 0.08);
  }
  P(M.goldPlain, tx, 6.63, tz - 0.5, 0.1, 0.7, 0.1);
  P(M.goldPlain, tx, 6.12, tz - 0.345, 0.42, 0.52, 0.03);
  b.raise(0);
  // the jewel is no solid: it is a cut stone the size of a hand, set in front of the top of the back; it has its own light
  b.as("jewel");
  const jy = JEWEL.y + DAIS;
  b.custom((three) => makeGem(three, tx, jy, tz - JEWEL.back, tz - JEWEL.halo, [tx + JEWEL.sparkAside, jy + JEWEL.sparkUp, tz - JEWEL.spark]), "none");

  /* ---------- the red carpet: down the nave, then up the three steps ---------- */
  b.as("carpet");
  b.carpet(RUGS.carpet, 4, 20, 0, 0.03, Z(15.5), 0);
  b.carpet(RUGS.carpet, 4, 1, 0, 0.53, Z(5), 0);
  b.carpet(RUGS.carpet, 4, 1, 0, 1.03, Z(4), 0);
  b.carpet(RUGS.carpet, 4, 3, 0, 1.53, Z(2), 0.25);
}
