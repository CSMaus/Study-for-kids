import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import { CLOTH, DRUM, makeDrum, makeRest, makeTapestry, restBody } from "./build-parts";
import { MAT, TEXTURES } from "./pictures";

/**
 * the set of the chest, "Музыкальный салон", placed with the builder: two music stands, a drum with its sticks, an armchair, two flowers in pots, the
 * chandelier, the rug, and the tapestry of the lyre on the west wall (it hides with that wall, and it hangs still).
 */

const STANDS: readonly (readonly [number, number])[] = [[0.2, -0.9], [1.9, 0.3]];
const DRUM_AT = { x: 6.3, z: 3.3 };
const ARMCHAIR = { x: -0.9, z: 5.7 };
const CHANDELIER = { x: 0.6, z: 0.8 };
/** the tapestry hangs from a rod 0.12 from the west wall's face, at this z */
const TAPESTRY_Z = 3.9;
const WEST_WALL = -9;
/** the rug lies 0.03 above the floor, so that the patch of daylight under the south window (0.012 high) is not in its plane */
const RUG_HEIGHT = 0.03;

export function buildSet(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const GOLD = M.goldPlain;
  b.into("set");

  /* ---------- two music stands: a gold cross of feet, a pole, a cap, and the slanted rest ---------- */
  STANDS.forEach(([x, z], n) => {
    b.as(`stand.${n}`);
    P(GOLD, x, 0.02, z, 0.56, 0.05, 0.1);
    P(GOLD, x, 0.02, z, 0.1, 0.05, 0.56);
    P(GOLD, x, 0.07, z, 0.07, 2.1, 0.07);
    P(GOLD, x, 2.17, z, 0.14, 0.08, 0.14);
    b.custom(() => makeRest(x, z), [restBody(x, z)]);
  });

  /* ---------- the drum with its two sticks: round for a walker ---------- */
  b.as("drum");
  const { x: dx, z: dz } = DRUM_AT;
  b.custom(() => makeDrum(dx, dz), [{ shape: "round", at: [dx, 0, dz], radius: DRUM.radius, height: DRUM.height }]);
  b.bar(M.wood, [dx - 0.4, 1.16, dz - 0.2], [dx + 0.35, 1.16, dz + 0.1], 0.05);
  b.bar(M.wood, [dx - 0.3, 1.16, dz + 0.3], [dx + 0.4, 1.16, dz - 0.25], 0.05);

  /* ---------- the armchair: gold feet, an ivory frame, a seat, a high tufted back, two arms, a cushion ---------- */
  b.as("armchair");
  const { x: ax, z: az } = ARMCHAIR;
  for (const [x, z] of [[-0.55, -0.45], [0.55, -0.45], [-0.55, 0.4], [0.55, 0.4]]) P(GOLD, ax + x, 0, az + z, 0.12, 0.3, 0.12);
  B(M.ivory, ax, 0.3, az, 1.4, 0.3, 1.2, 1.4, 0.3);
  B(MAT.fabric, ax, 0.6, az - 0.1, 1.06, 0.2, 0.9, 1.3, 1);
  B(M.ivory, ax, 0.6, az + 0.48, 1.04, 1.5, 0.24, 1, 1.5);
  B(MAT.tuft, ax, 0.85, az + 0.34, 0.9, 0.95, 0.05, 1.2, 1.2);
  P(GOLD, ax, 2.1, az + 0.48, 1.08, 0.04, 0.28);
  for (const e of [-1, 1]) {
    B(M.ivory, ax + e * 0.62, 0.6, az, 0.2, 0.55, 1.2, 0.3, 0.6);
    P(GOLD, ax + e * 0.62, 1.15, az, 0.24, 0.04, 1.24);
  }
  B(MAT.pillow, ax, 0.82, az + 0.14, 0.56, 0.46, 0.2, 1, 1);

  /* ---------- two flowers in pots: a gold plate, a white pot with a gold rim, leaves, five blooms with gold hearts ---------- */
  const blooms: readonly (readonly [number, number, number])[] = [[0.34, 1.55, 0.28], [-0.34, 1.6, -0.22], [0.05, 1.95, 0.05], [-0.28, 1.5, 0.34], [0.3, 1.75, -0.3]];
  [[-7.8, -5.8], [-7.9, 5.9]].forEach(([x, z], n) => {
    b.as(`flower.${n}`);
    P(GOLD, x, 0, z, 0.5, 0.1, 0.5);
    P(M.ceramic, x, 0.1, z, 0.44, 0.2, 0.44);
    P(M.ceramic, x, 0.3, z, 0.76, 0.6, 0.76);
    P(M.ceramic, x, 0.9, z, 0.5, 0.2, 0.5);
    P(GOLD, x, 1.1, z, 0.6, 0.08, 0.6);
    P(M.leaf, x, 1.18, z, 0.9, 0.45, 0.9);
    P(M.leaf, x + 0.1, 1.6, z, 0.55, 0.35, 0.55);
    blooms.forEach(([ox, oy, oz], i) => {
      P(i % 2 ? M.pink : M.white, x + ox, oy, z + oz, 0.24, 0.24, 0.24);
      P(GOLD, x + ox, oy + 0.24, z + oz, 0.08, 0.06, 0.08);
    });
  });

  /* ---------- the chandelier: a chain of ten links, a gold boss, a cross of gold, twelve candles in two rings, a pink glass at the foot ---------- */
  b.as("chandelier");
  const { x: cx, z: cz } = CHANDELIER;
  for (let i = 0; i < 10; i++) P(i % 2 ? GOLD : M.iron, cx, 7.1 + i * 0.24, cz, i % 2 ? 0.1 : 0.16, 0.2, i % 2 ? 0.16 : 0.1);
  B(M.gold, cx, 6.86, cz, 0.6, 0.26, 0.6, 1, 1);
  for (const along of [true, false]) B(M.gold, cx, 6.7 + (along ? 0 : 0.006), cz, along ? 2.9 : 0.16, 0.14, along ? 0.16 : 2.9, 5, 1);
  for (let a = 0; a < 12; a++) {
    const an = (a / 12) * 6.283;
    const r = a % 2 ? 1.4 : 1.05;
    const px = cx + Math.cos(an) * r;
    const pz = cz + Math.sin(an) * r;
    P(GOLD, px, 6.7, pz, 0.22, 0.12, 0.22);
    P(M.white, px, 6.82, pz, 0.12, 0.3, 0.12);
    P(M.candle, px, 7.12, pz, 0.12, 0.16, 0.12);
    if (a % 3 === 0) b.halo(px, 7.2, pz);
  }
  P(GOLD, cx, 6.3, cz, 0.24, 0.4, 0.24);
  P(M.pinkGlow, cx, 6.06, cz, 0.2, 0.24, 0.2);

  /* ---------- the rug of 256 points, 7 by 7 ---------- */
  b.as("rug");
  b.carpet(TEXTURES.rug, 7, 7, 0.6, RUG_HEIGHT, 0.8, 0);

  /* ---------- the tapestry: a gold rod with a knob at each end, and the cloth of the lyre, which hangs still; it hides with the west wall ---------- */
  b.into("set", "w").as("tapestry");
  const tx = WEST_WALL + 0.12;
  const rodLength = CLOTH.width + 0.5;
  const top = CLOTH.foot + CLOTH.height + 0.05;
  P(GOLD, tx, top - 0.07, TAPESTRY_Z, 0.14, 0.14, rodLength);
  for (const s of [-1, 1]) P(GOLD, tx, top - 0.15, TAPESTRY_Z + (s * rodLength) / 2, 0.3, 0.3, 0.3);
  b.custom(() => makeTapestry(tx, TAPESTRY_Z), "none", {
    flats: [{ shape: "rect", axis: "x", facing: [1, -1], at: tx, a: [CLOTH.foot, CLOTH.foot + CLOTH.height], b: [TAPESTRY_Z - CLOTH.width / 2, TAPESTRY_Z + CLOTH.width / 2] }],
  });
}
