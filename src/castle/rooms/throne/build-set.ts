import type { Builder } from "../../kit/builder";
import { banner } from "../../kit/furnish";
import { M } from "../../kit/materials";
import { TX } from "../../kit/textures";

/**
 * the set of the chest, "Парадный зал", placed with the builder: six benches along the walls, two armchairs by the dais, two chandeliers over the carpet,
 * six plants in pots, and two tapestries on the south wall. what the prototype's group "из сундука" held, with the numbers it has.
 */

/** the benches: the column of the grid they stand in, the first and the last row of the grid they run over, and the side the back is on (-1 west, 1 east) */
const BENCHES: readonly (readonly [number, number, number, number])[] = [
  [9, 21, 24, -1],
  [30, 21, 24, 1],
  [2, 10, 11, -1],
  [2, 17, 18, -1],
  [37, 10, 11, 1],
  [37, 17, 18, 1],
];
const ARMCHAIRS = [15, 24];
const CHANDELIERS = [14, 22.5];
const PLANTS: readonly (readonly [number, number])[] = [[17, 24.6], [22, 24.6], [3, 12.4], [3, 15.6], [36, 12.4], [36, 15.6]];
const BLOOMS: readonly (readonly [number, number, number])[] = [[0.34, 1.55, 0.28], [-0.34, 1.6, -0.22], [0.05, 1.95, 0.05], [-0.28, 1.5, 0.34], [0.3, 1.75, -0.3]];
const TAPESTRIES = [15.2, 23.8];
/** the chandeliers hang this much higher than the prototype's numbers say: they are drawn from the ceiling down */
const HANG = 2.4;

export function buildSet(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const GOLD = M.goldPlain;

  b.into("set");

  /* ---------- the benches: a carved seat with a cushion, a carved back with a gold rail and gold points, a post and a foot at each end ---------- */
  BENCHES.forEach(([gx, first, last, s], n) => {
    b.as(`bench.${n}`);
    const x = X(gx);
    const z0 = Z(first);
    const z1 = Z(last);
    const z = (z0 + z1) / 2;
    const len = last - first + 1;
    B(M.carved, x, 0.4, z, 0.95, 0.16, len, 1, len);
    P(GOLD, x - s * 0.48, 0.44, z, 0.04, 0.08, len);
    B(M.cushion, x - s * 0.04, 0.56, z, 0.8, 0.2, len - 0.3, 1, len);
    // the back is 0.04 shorter than the prototype's, so that its ends are not in the planes of the posts' faces
    B(M.carved, x + s * 0.42, 0.56, z, 0.12, 1.05, len - 0.04, len, 1);
    B(M.gold, x + s * 0.42, 1.61, z, 0.2, 0.14, len + 0.1, len * 2, 1);
    for (let i = 0; i <= len; i++) P(GOLD, x + s * 0.42, 1.75, z0 - 0.5 + i, 0.2, 0.16 + (i % 2 ? 0 : 0.12), 0.2);
    [z0 - 0.5, z1 + 0.5].forEach((end, k) => {
      const e = end + (k ? -0.09 : 0.09);
      P(M.wood, x + s * 0.42, 0, e, 0.18, 2, 0.18);
      P(GOLD, x + s * 0.42, 2, e, 0.26, 0.2, 0.26);
      P(M.pinkGlow, x + s * 0.42, 2.2, e, 0.14, 0.14, 0.14);
      P(M.wood, x - s * 0.38, 0, e, 0.16, 0.4, 0.16);
      P(M.wood, x, 0.56, e, 0.9, 0.34, 0.16);
      P(M.wood, x - s * 0.3, 0.9, e, 0.36, 0.14, 0.16);
      P(GOLD, x - s * 0.44, 0.56, e, 0.1, 0.5, 0.2);
    });
  });

  /* ---------- the armchairs by the dais: ivory with a rose cushion, a tall back with velvet in it, a gold point ---------- */
  ARMCHAIRS.forEach((gx, n) => {
    b.as(`armchair.${n}`);
    const x = X(gx);
    const z = Z(2);
    P(M.ivoryPlain, x, 1.08, z, 0.9, 0.36, 0.9);
    P(GOLD, x, 1.44, z, 0.94, 0.04, 0.94);
    B(M.cushion, x, 1.48, z + 0.05, 0.7, 0.16, 0.7, 1, 1);
    // the back is 0.04 narrower, 0.02 higher at its foot and 0.02 farther back than the prototype's, so that its sides, its underside and its back face are not in the planes of the seat's
    B(M.ivory, x, 1.1, z - 0.4, 0.86, 1.88, 0.16, 1, 2);
    B(M.ivory, x, 2.98, z - 0.4, 0.6, 0.3, 0.16, 0.7, 0.3);
    B(M.ivory, x, 3.28, z - 0.4, 0.3, 0.26, 0.16, 0.3, 0.3);
    B(M.velvet, x, 1.7, z - 0.29, 0.6, 1.1, 0.04, 1, 1.4);
    P(GOLD, x, 3.54, z - 0.38, 0.07, 0.4, 0.07);
  });

  /* ---------- the chandeliers: a chain, a gold bowl, a cross of gold, twelve candles in two rings, a pink glow below ---------- */
  b.raise(HANG);
  CHANDELIERS.forEach((gy, n) => {
    b.as(`chandelier.${n}`);
    const x = 0;
    const z = Z(gy);
    for (let i = 0; i < 10; i++) P(i % 2 ? GOLD : M.iron, x, 7.1 + i * 0.24, z, i % 2 ? 0.1 : 0.16, 0.2, i % 2 ? 0.16 : 0.1);
    B(M.gold, x, 6.86, z, 0.6, 0.26, 0.6, 1, 1);
    for (const along of [true, false]) B(M.gold, x, 6.7, z, along ? 2.9 : 0.16, 0.14, along ? 0.16 : 2.9, 5, 1);
    for (let a = 0; a < 12; a++) {
      const an = (a / 12) * 6.283;
      const r = a % 2 ? 1.4 : 1.05;
      const px = x + Math.cos(an) * r;
      const pz = z + Math.sin(an) * r;
      P(GOLD, px, 6.7, pz, 0.22, 0.12, 0.22);
      P(M.white, px, 6.82, pz, 0.12, 0.3, 0.12);
      P(M.candle, px, 7.12, pz, 0.12, 0.16, 0.12);
      if (a % 3 === 0) b.halo(px, 7.2, pz);
    }
    P(GOLD, x, 6.3, z, 0.24, 0.4, 0.24);
    P(M.pinkGlow, x, 6.06, z, 0.2, 0.24, 0.2);
  });
  b.raise(0);

  /* ---------- the plants: a gold foot, a white pot with a gold rim, two tiers of leaves, five blooms ---------- */
  PLANTS.forEach(([gx, gy], n) => {
    b.as(`plant.${n}`);
    const x = X(gx);
    const z = Z(gy);
    P(GOLD, x, 0, z, 0.5, 0.1, 0.5);
    P(M.ceramic, x, 0.1, z, 0.44, 0.2, 0.44);
    P(M.ceramic, x, 0.3, z, 0.76, 0.6, 0.76);
    P(M.ceramic, x, 0.9, z, 0.5, 0.2, 0.5);
    P(GOLD, x, 1.1, z, 0.6, 0.08, 0.6);
    P(M.leaf, x, 1.18, z, 0.9, 0.45, 0.9);
    P(M.leaf, x + 0.1, 1.6, z, 0.55, 0.35, 0.55);
    BLOOMS.forEach(([dx, y, dz], i) => {
      P(i % 2 ? M.pink : M.white, x + dx, y, z + dz, 0.24, 0.24, 0.24);
      P(GOLD, x + dx, y + 0.24, z + dz, 0.08, 0.06, 0.08);
    });
  });

  /* ---------- the tapestries on the south wall: they hide with it ---------- */
  TAPESTRIES.forEach((gx, n) => {
    b.into("set", "s").as(`tapestry.${n}`);
    banner(b, X(gx), Z(26) - 0.6, Math.PI, TX.tapestry, 1.5, 3.6, 2.4);
  });
}
