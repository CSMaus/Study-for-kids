import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import { makeHearthFire } from "./hearth";
import { MAT, TEXTURES } from "./pictures";

/**
 * the set of the chest, "Читальня", placed with the builder: the fireplace with its fire and candles, a sofa facing it, an armchair, a lamp on
 * the table, a perch with a white owl, and the red rug. what the prototype's group "из сундука" held, with the numbers it has.
 */

export function buildSet(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const GOLD = M.goldPlain;
  b.into("set");

  /* ---------- the fireplace by the west wall: two jambs, a mantel, a hearth with logs and a fire, two candles, a clock ---------- */
  b.as("fireplace");
  const fx = -11;
  const fz = 4.6;
  for (const o of [-1.45, 1.45]) {
    B(M.ivoryFlute, fx + 0.4, 0, fz + o, 0.8, 3, 0.5, 1, 3);
    P(GOLD, fx + 0.4, 3, fz + o, 0.86, 0.06, 0.56);
  }
  B(M.ivory, fx + 0.45, 3.06, fz, 0.9, 0.5, 3.9, 1, 4);
  P(GOLD, fx + 0.47, 3.56, fz, 0.98, 0.05, 4);
  P(M.ivoryPlain, fx + 0.5, 3.61, fz, 1.05, 0.12, 4.1);
  P(M.dark, fx + 0.12, 0, fz, 0.2, 3, 2.4);
  P(M.stone, fx + 0.5, 0, fz, 1.1, 0.12, 2.5);
  // the wood: two iron fire-dogs, a bed of embers, two logs along the hearth and one across them, each log with the light wood of its cut ends
  for (const o of [-0.7, 0.7]) P(M.dark, fx + 0.55, 0.12, fz + o, 0.5, 0.16, 0.08);
  P(M.fire3, fx + 0.5, 0.12, fz, 0.7, 0.05, 1.3);
  for (const o of [-0.2, 0.2]) {
    P(M.wood, fx + 0.5 + o, 0.17, fz, 0.2, 0.2, 1.3);
    for (const end of [-0.66, 0.66]) P(M.carved, fx + 0.5 + o, 0.17, fz + end, 0.16, 0.16, 0.02);
  }
  P(M.wood, fx + 0.52, 0.37, fz, 0.9, 0.2, 0.2);
  for (const end of [-0.46, 0.46]) P(M.carved, fx + 0.52 + end, 0.37, fz, 0.02, 0.16, 0.16);
  // the fire itself: the dragon's flame, small, rising from the logs (hearth.ts)
  b.custom((three) => makeHearthFire(three, fx + 0.52, 0.36, fz), "none");
  b.halo(fx + 0.7, 1.1, fz);
  b.halo(fx + 0.7, 1.1, fz);
  for (const o of [-1.5, 1.5]) {
    P(GOLD, fx + 0.5, 3.73, fz + o, 0.22, 0.06, 0.22);
    P(GOLD, fx + 0.5, 3.79, fz + o, 0.08, 0.4, 0.08);
    P(M.white, fx + 0.5, 4.19, fz + o, 0.1, 0.3, 0.1);
    P(M.candle, fx + 0.5, 4.49, fz + o, 0.1, 0.14, 0.1);
    b.halo(fx + 0.55, 4.6, fz + o);
  }
  P(GOLD, fx + 0.5, 3.73, fz, 0.3, 0.5, 0.5);
  P(MAT.cream, fx + 0.66, 3.9, fz, 0.02, 0.26, 0.26);

  /* ---------- the sofa facing the fireplace: gold feet, a panelled seat, a high panelled back with velvet, two arms with gold, three cushions ---------- */
  b.as("sofa");
  const sx = -5.6;
  const sz = 4.6;
  for (const [x, z] of [[-0.45, -1.6], [-0.45, 1.6], [0.35, -1.6], [0.35, 1.6]]) P(GOLD, sx + x, 0, sz + z, 0.12, 0.3, 0.12);
  B(MAT.panel, sx - 0.05, 0.3, sz, 1.2, 0.3, 3.6, 1, 3.6);
  P(GOLD, sx - 0.05, 0.6, sz, 1.24, 0.03, 3.64);
  B(M.velvet, sx - 0.15, 0.63, sz, 0.9, 0.2, 3.2, 1, 4);
  B(MAT.panel, sx + 0.43, 0.6, sz, 0.24, 1.25, 3.12, 3.12, 1.2);
  B(M.velvet, sx + 0.29, 0.85, sz, 0.05, 0.8, 3.1, 4, 1);
  P(GOLD, sx + 0.43, 1.85, sz, 0.28, 0.04, 3.16);
  P(GOLD, sx + 0.43, 1.89, sz, 0.2, 0.16, 0.5);
  for (const e of [-1, 1]) {
    B(MAT.panel, sx - 0.05, 0.6, sz + e * 1.68, 1.2, 0.6, 0.24, 0.6, 0.3);
    P(GOLD, sx - 0.05, 1.2, sz + e * 1.68, 1.24, 0.04, 0.28);
  }
  for (const [o, mat] of [[-1.1, MAT.cream], [1.1, MAT.cream], [0, MAT.curtain]] as const) P(mat, sx + 0.12, 0.83, sz + o, 0.22, 0.5, 0.6);

  /* ---------- the armchair ---------- */
  b.as("armchair");
  const ax = -8.2;
  const az = 7;
  for (const [x, z] of [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.4], [0.55, 0.4]]) P(GOLD, ax + x, 0, az + z, 0.12, 0.3, 0.12);
  B(MAT.panel, ax, 0.3, az, 1.4, 0.3, 1.2, 1.4, 0.3);
  B(M.velvet, ax, 0.6, az - 0.1, 1.06, 0.2, 0.9, 1.3, 1);
  B(MAT.panel, ax, 0.6, az + 0.48, 1.04, 1.5, 0.24, 1, 1.5);
  B(M.velvet, ax, 0.85, az + 0.34, 0.9, 0.95, 0.05, 1.2, 1.2);
  P(GOLD, ax, 2.1, az + 0.48, 1.08, 0.04, 0.28);
  for (const e of [-1, 1]) {
    B(MAT.panel, ax + e * 0.62, 0.6, az, 0.2, 0.55, 1.2, 0.3, 0.6);
    P(GOLD, ax + e * 0.62, 1.15, az, 0.24, 0.04, 1.24);
  }
  P(MAT.cream, ax, 0.82, az + 0.14, 0.56, 0.46, 0.2);

  /* ---------- the lamp on the reading table ---------- */
  b.as("table-lamp");
  P(GOLD, 0, 1.5, 0.6, 0.36, 0.06, 0.36);
  P(GOLD, 0, 1.56, 0.6, 0.08, 0.6, 0.08);
  P(MAT.shade, 0, 2.16, 0.6, 0.6, 0.46, 0.6);
  P(GOLD, 0, 2.62, 0.6, 0.64, 0.04, 0.64);
  b.halo(0, 2.4, 0.6);

  /* ---------- the perch with a white owl: eyes that shine ---------- */
  b.as("owl");
  const ox = 7;
  const oz = -2.6;
  P(MAT.wood, ox, 0, oz, 0.8, 0.12, 0.8);
  P(GOLD, ox, 0.12, oz, 0.12, 2.9, 0.12);
  P(MAT.wood, ox, 3.02, oz, 1.3, 0.1, 0.14);
  for (const e of [-1, 1]) P(GOLD, ox + e * 0.62, 3, oz, 0.1, 0.16, 0.2);
  P(M.white, ox, 3.12, oz, 0.5, 0.56, 0.42);
  for (const e of [-1, 1]) P(MAT.cream, ox + e * 0.27, 3.14, oz, 0.08, 0.46, 0.36);
  P(M.white, ox, 3.68, oz, 0.54, 0.4, 0.44);
  for (const e of [-1, 1]) P(M.white, ox + e * 0.2, 4.08, oz, 0.12, 0.1, 0.2);
  for (const e of [-0.13, 0.13]) {
    P(MAT.bookGlow, ox + e, 3.82, oz + 0.22, 0.14, 0.14, 0.02);
    P(M.dark, ox + e, 3.85, oz + 0.235, 0.06, 0.08, 0.02);
  }
  P(GOLD, ox, 3.74, oz + 0.24, 0.08, 0.08, 0.06);
  P(MAT.cream, ox, 3.2, oz + 0.215, 0.3, 0.3, 0.02);
  for (const e of [-0.12, 0.12]) P(GOLD, ox + e, 3.06, oz + 0.14, 0.1, 0.06, 0.14);

  /* ---------- the red rug under the table ---------- */
  b.as("rug");
  // 0.03 above the floor, not the prototype's 0.02, so that it is not in the plane of the patch of light of the south window (0.01 above the floor)
  b.carpet(TEXTURES.rug, 8, 8, 0, 0.03, 0.6, 0);
}
