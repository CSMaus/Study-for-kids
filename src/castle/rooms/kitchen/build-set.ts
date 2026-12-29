import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import { WHITE_RABBIT, roundAnimals } from "../../kit/roundAnimals";
import type { FlatShape } from "../../types";
import { lookMode } from "@/look/mode";
import { TABLE, BENCH } from "./data";
import { CLOTH_SIZE, CLOTH_Y, RING } from "./layout";
import { makeCloth, makeRing } from "./parts";
import { MAT, TEXTURES } from "./pictures";

/**
 * the set of the chest, "Трапезная" (the set of the dining hall): a rug under the big table and a cloth on it, a candlestick with three candles, a bowl of carrots, a
 * board with bread, a forged chandelier over the table, a buffet by the west wall, three bundles of herbs on the copper rail, a bench under the south window, a
 * basket of vegetables with a white rabbit by it. the prototype's numbers are kept; the names of the things are new.
 */

export function buildSet(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const { x: tx, z: tz } = TABLE;
  const xw = b.X(0) + 0.5;

  /* ---------- the rug under the table, and the cloth along it ---------- */
  b.into("set").as("rug");
  b.carpet(TEXTURES.rug, 9, 5, tx, 0.02, tz, 0);
  b.as("cloth");
  const flats: FlatShape[] = [{ shape: "rect", axis: "y", facing: [1], at: CLOTH_Y, a: [tx - CLOTH_SIZE[0] / 2, tx + CLOTH_SIZE[0] / 2], b: [tz - CLOTH_SIZE[1] / 2, tz + CLOTH_SIZE[1] / 2] }];
  b.custom(() => makeCloth(), "none", { flats });

  /* ---------- on the table: a candlestick with three candles, a bowl of carrots, a board with a loaf ---------- */
  b.as("candlestick");
  P(M.goldPlain, tx, 1.45, tz, 0.4, 0.06, 0.4);
  P(M.goldPlain, tx, 1.51, tz, 0.08, 0.5, 0.08);
  P(M.goldPlain, tx, 2.01, tz, 0.9, 0.06, 0.08);
  for (const o of [-0.4, 0, 0.4]) {
    P(M.white, tx + o, 2.07, tz, 0.1, 0.3, 0.1);
    P(M.candle, tx + o, 2.37, tz, 0.1, 0.14, 0.1);
    b.halo(tx + o, 2.5, tz);
  }
  b.as("bowl");
  P(MAT.cream, tx - 2, 1.45, tz, 0.8, 0.18, 0.6);
  for (const [x, z] of [[-2.05, -0.2], [-1.95, 0], [-2.05, 0.2]]) {
    P(MAT.carrot, tx + x, 1.63, tz + z, 0.5, 0.14, 0.14);
    P(M.leaf, tx + x - 0.32, 1.63, tz + z, 0.14, 0.14, 0.14);
  }
  b.as("loaf");
  P(MAT.wood, tx + 2, 1.45, tz, 0.9, 0.05, 0.6);
  P(MAT.bread, tx + 2, 1.5, tz, 0.66, 0.28, 0.4);

  /* ---------- the buffet by the west wall: a cupboard with a top, an upper cupboard, a board under the ceiling, copper handles, three jars ---------- */
  b.as("buffet");
  const bx = xw + 0.5;
  const bz = -3.4;
  // the top of the lower cupboard and the board under the ceiling stand 0.015 off the wall, so that they are not 0.03 into it, as the prototype has them
  const off = 0.015;
  B(MAT.panel, bx, 0, bz, 0.96, 3.2, 3, 3, 3.2);
  P(MAT.top, bx + off, 3.2, bz, 1.06, 0.1, 3.1);
  B(MAT.panel, bx - 0.1, 3.3, bz, 0.76, 2.6, 2.8, 3, 2.6);
  P(MAT.wood, bx - 0.05 + off, 5.9, bz, 0.96, 0.16, 3.1);
  P(MAT.copper, bx + 0.4, 5.86, bz, 0.04, 0.04, 3.1);
  for (const o of [-0.7, 0.7]) {
    P(MAT.copper, bx + 0.5, 1.6, bz + o * 0.2, 0.04, 0.3, 0.06);
    P(MAT.copper, bx + 0.3, 4.5, bz + o * 0.2, 0.04, 0.3, 0.06);
  }
  for (const [o, mat] of [[-1, MAT.honey], [0, MAT.cream], [1, MAT.copper]] as const) P(mat, bx, 3.3, bz + o, 0.3, 0.36, 0.3);
  b.halo(bx + 0.2, 3.6, bz - 1);

  /* ---------- three bundles of herbs on the copper rail over the chopping table ---------- */
  b.as("herbs");
  // the middle bundle hangs at 0.12 and not at -1.9, where the prototype hangs it through the first pan (0.07 into it); 0.12 is the gap between the third pan and the fourth
  [-2.9, 0.12, 1.9].forEach((x, i) => {
    P(MAT.wood, x, 3.4, -5.86, 0.04, 0.5, 0.04);
    P(M.leaf, x, 2.9, -5.84, 0.3, 0.5, 0.22);
    P(i % 2 ? M.pink : M.leaf, x, 2.75, -5.82, 0.22, 0.2, 0.16);
  });

  /* ---------- the bench under the south window: four legs, a board, a wicker seat ---------- */
  b.as("bench");
  for (const [x, z] of [[2.6, 6.85], [5.4, 6.85], [2.6, 7.5], [5.4, 7.5]]) P(MAT.wood, x, 0, z, 0.14, 0.6, 0.14);
  B(MAT.top, BENCH.x, 0.6, BENCH.z, 3.2, 0.12, 0.9, 1, 3);
  B(MAT.weave, BENCH.x, 0.72, BENCH.z, 3, 0.1, 0.76, 6, 2);

  /* ---------- a basket of vegetables and a white rabbit beside it ---------- */
  b.as("basket");
  const vx = -7.3;
  const vz = 5.2;
  B(MAT.weave, vx, 0, vz, 1, 0.5, 0.8, 3, 2);
  P(MAT.wood, vx, 0.5, vz, 1.06, 0.06, 0.86);
  [[-0.3, -0.1], [0, 0.12], [0.3, -0.12]].forEach(([x, z], i) => {
    P(i === 1 ? M.leaf : MAT.carrot, vx + x, 0.56, vz + z, 0.22, i === 1 ? 0.3 : 0.36, 0.22);
    if (i !== 1) P(M.leaf, vx + x, 0.92, vz + z, 0.14, 0.16, 0.14);
  });
  // the rabbit is no solid: the hero walks through an animal and does not push it (the owner's word of 22.12.2026)
  b.as("rabbit");
  const R = (mat: Parameters<typeof P>[0], x: number, y: number, z: number, sx: number, sy: number, sz: number) => P(mat, x, y, z, sx, sy, sz, { body: false });
  const rx = -5.9;
  const rz = 5.4;
  if (lookMode() === "new") b.custom(() => roundAnimals([{ ...WHITE_RABBIT, at: [rx, 0, rz], turn: Math.PI, scale: 0.85 }]), "none");
  else {
    R(M.white, rx, 0, rz, 0.5, 0.4, 0.7);
    R(M.white, rx, 0.4, rz - 0.25, 0.4, 0.36, 0.36);
    for (const e of [-0.1, 0.1]) {
      R(M.white, rx + e, 0.76, rz - 0.2, 0.08, 0.34, 0.08);
      R(M.pink, rx + e, 0.8, rz - 0.245, 0.04, 0.24, 0.01);
      R(M.dark, rx + e * 1.6, 0.56, rz - 0.435, 0.06, 0.06, 0.01);
    }
    R(M.pink, rx, 0.48, rz - 0.435, 0.08, 0.06, 0.01);
    R(M.white, rx, 0.14, rz + 0.4, 0.18, 0.18, 0.1);
  }

  /* ---------- the forged chandelier over the table: a chain of links, a cross, an iron ring, eight candles round it, four of them with a halo ---------- */
  b.as("chandelier");
  for (let i = 0; i < 10; i++) P(M.iron, tx, 6.9 + i * 0.24, tz, i % 2 ? 0.08 : 0.14, 0.2, i % 2 ? 0.14 : 0.08);
  P(M.iron, tx, 6.7, tz, 3, 0.1, 0.12);
  // the second arm of the cross lies 0.006 higher than the first, so their tops are not in one plane
  P(M.iron, tx, 6.706, tz, 0.12, 0.1, 3);
  for (let a = 0; a < 8; a++) {
    const an = (a / 8) * 6.283 + 0.39;
    const px = tx + Math.cos(an) * RING.r;
    const pz = tz + Math.sin(an) * RING.r;
    P(M.iron, px, 6.7, pz, 0.24, 0.1, 0.24);
    P(M.white, px, 6.8, pz, 0.12, 0.3, 0.12);
    P(M.candle, px, 7.1, pz, 0.12, 0.16, 0.12);
    if (a % 2 === 0) b.halo(px, 7.2, pz);
  }
  // the ring hangs far over every head: it is no body, and its upper and lower faces are named for the check of faces
  const ring: FlatShape[] = [
    { shape: "disc", at: [tx, RING.y + RING.tube, tz], radius: RING.r + RING.tube, inner: RING.r - RING.tube, facing: [1] },
    { shape: "disc", at: [tx, RING.y - RING.tube, tz], radius: RING.r + RING.tube, inner: RING.r - RING.tube, facing: [-1] },
  ];
  b.custom(() => makeRing(), "none", { flats: ring });
}
