import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import { ASTROLABE, ASTROLABE_BODY, FALLEN, makeAstrolabe, makeFallenStar } from "./build-extras";
import { MAT } from "./pictures";

/**
 * the finds of the tower, placed with the builder (the prototype's group "находки"): a fallen star on a pedestal (a dark rock with a pink core that turns, in a
 * halo), and a golden astrolabe on a pedestal (a brass disc on a short stem, with three rings, a hand and a ring to hang it by).
 */

export function buildFinds(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  b.into("finds");

  /* ---------- the fallen star: a stone foot, a fluted column, a gold plate, the rock and its core ---------- */
  b.as("fallen-star");
  const { x, z } = FALLEN;
  P(M.stone, x, 0, z, 0.9, 0.2, 0.9);
  B(M.flute, x, 0.2, z, 0.6, 0.8, 0.6, 1, 1);
  B(M.gold, x, 1, z, 0.8, 0.12, 0.8, 2, 1);
  b.halo(x, 1.6, z);
  b.halo(x, 1.6, z);
  b.custom((three) => makeFallenStar(three), "none");

  /* ---------- the astrolabe: a stone foot, a fluted column, a brass plate with a stem, the disc and its rings ---------- */
  b.as("astrolabe");
  const { x: ax, z: az } = ASTROLABE;
  P(M.stone, ax, 0, az, 0.9, 0.2, 0.9);
  B(M.flute, ax, 0.2, az, 0.5, 0.8, 0.5, 1, 1);
  P(MAT.brass, ax, 1, az, 0.3, 0.06, 0.3);
  P(MAT.brass, ax, 1.06, az, 0.06, 0.4, 0.06);
  b.custom((three) => makeAstrolabe(three), [ASTROLABE_BODY]);
}
