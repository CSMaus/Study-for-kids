import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import { MAT } from "./pictures";
import { LID_BODY, makeLid } from "./build-parts";

/**
 * what the music room has at once, placed with the builder: the grand piano (black lacquer, thin gold, its body narrowing to the tail, its lid propped open)
 * with its bench, the harp with its stool, the sofa by the south wall and the chest. the piano's lid is tilted and so is a thing of its own (build-parts.ts);
 * the harp's slanted pieces and strings are bars, which are no solids: they stand over the harp's base, which is.
 */

/** the middle of the piano's keyboard along x */
const PX = -4.5;
/** the harp's foot and the sofa's middle */
const HARP = { x: 5.8, z: -2.6 };
const SOFA = { x: -4.3, z: 5.85 };

export function buildAlways(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const GOLD = M.goldPlain;
  b.into("always");

  /* ---------- the piano: three legs on gold feet, a body of five rows that narrows to the tail, a keyboard, a music desk ---------- */
  b.as("piano");
  for (const [x, z] of [[-5.85, -2.35], [-3.15, -2.35], [-3.5, -5.9]]) {
    P(MAT.lacq, x, 0, z, 0.22, 1.3, 0.22);
    P(GOLD, x, 0, z, 0.28, 0.08, 0.28);
  }
  // each row: its z, how deep it is, and the x of its west and east ends
  for (const [z, depth, x0, x1] of [[-2.8, 1.2, -6, -3], [-3.9, 1, -6, -3], [-4.8, 0.8, -5.4, -3], [-5.55, 0.7, -4.8, -3], [-6.15, 0.5, -4.2, -3]]) {
    P(MAT.lacq, (x0 + x1) / 2, 1.3, z, x1 - x0, 0.55, depth);
    // the gold edge of a row stands 0.02 higher than the prototype's and 0.01 less deep than its row (0.02 wider), so that its underside is not in the plane of the
    // row's, and the edges of two neighbouring rows do not share an area in one plane
    P(GOLD, (x0 + x1) / 2, 1.32, z, x1 - x0 + 0.02, 0.04, depth + 0.01);
  }
  // the sounding board, a thin plate of gold on the top of each of the first four rows
  for (const [z, depth, x0, x1] of [[-3.95, 0.9, -5.8, -3.2], [-4.8, 0.8, -5.2, -3.2], [-5.55, 0.7, -4.6, -3.2], [-6.08, 0.36, -4, -3.2]]) {
    B(M.gold, (x0 + x1) / 2, 1.852, z, x1 - x0, 0.02, depth, x1 - x0, depth);
  }
  P(MAT.lacq, PX, 1.3, -1.95, 3, 0.16, 0.5);
  P(M.white, PX, 1.46, -1.9, 2.6, 0.06, 0.36);
  for (let i = 0; i < 20; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) P(MAT.lacq, PX - 1.3 + (i + 1) * 0.1238, 1.52, -1.98, 0.07, 0.05, 0.2);
  for (const sg of [-1, 1]) P(MAT.lacq, PX + sg * 1.42, 1.46, -1.95, 0.16, 0.14, 0.5);
  P(MAT.lacq, PX, 1.85, -2.32, 2.7, 0.5, 0.06);
  P(MAT.cream, PX, 1.95, -2.27, 1.1, 0.36, 0.02);
  P(GOLD, PX, 1.87, -2.28, 2.4, 0.03, 0.03);
  // the lid, tilted on its hinge, and the gold stick that props it; it is above a walker's head, so it is a solid only in the box it fills
  b.custom(() => makeLid(), [LID_BODY]);
  b.bar(GOLD, [-4.3, 1.86, -3.95], [-4.4, 2.62, -3.95], 0.05);

  /* ---------- the bench of the piano ---------- */
  b.as("piano-bench");
  for (const [x, z] of [[-5.2, -0.95], [-3.8, -0.95], [-5.2, -0.35], [-3.8, -0.35]]) P(MAT.lacq, x, 0, z, 0.12, 0.6, 0.12);
  P(MAT.lacq, PX, 0.6, -0.65, 1.7, 0.1, 0.8);
  P(GOLD, PX, 0.7, -0.65, 1.72, 0.03, 0.82);
  B(M.velvet, PX, 0.73, -0.65, 1.6, 0.16, 0.7, 2, 1);

  /* ---------- the harp: a base, a pillar with a gold capital, a curved neck and a slanted sounding box (bars), ten strings ---------- */
  b.as("harp");
  const { x: hx, z: hz } = HARP;
  P(M.wood, hx - 0.1, 0, hz, 1.7, 0.3, 0.6);
  P(GOLD, hx - 0.1, 0.3, hz, 1.74, 0.04, 0.64);
  P(GOLD, hx + 0.55, 0.3, hz, 0.16, 3.6, 0.16);
  P(GOLD, hx + 0.55, 3.9, hz, 0.34, 0.3, 0.34);
  P(M.pinkGlow, hx + 0.55, 4.2, hz, 0.14, 0.14, 0.14);
  b.bar(M.wood, [hx + 0.3, 0.34, hz], [hx - 1, 3.3, hz], 0.3);
  b.bar(GOLD, [hx - 1.05, 3.25, hz], [hx - 0.3, 3.74, hz], 0.16);
  b.bar(GOLD, [hx - 0.34, 3.72, hz], [hx + 0.55, 3.96, hz], 0.16);
  for (let k = 0; k < 10; k++) {
    const xs = hx - 0.86 + k * 0.125;
    const yb = 0.34 + ((hx + 0.3 - xs) / 1.3) * 2.96 + 0.12;
    const yt = xs < hx - 0.3 ? 3.25 + ((xs - (hx - 1.05)) / 0.75) * 0.49 : 3.72 + ((xs - (hx - 0.34)) / 0.89) * 0.24;
    b.bar(k % 3 ? M.white : GOLD, [xs, yb, hz], [xs, yt - 0.06, hz], 0.028);
  }
  b.as("harp-stool");
  B(M.velvet, 4.6, 0.62, -1.3, 0.8, 0.14, 0.8, 1, 1);
  P(M.wood, 4.6, 0.5, -1.3, 0.84, 0.12, 0.84);
  for (const [x, z] of [[4.28, -1.62], [4.92, -1.62], [4.28, -0.98], [4.92, -0.98]]) P(M.wood, x, 0, z, 0.1, 0.5, 0.1);

  /* ---------- the sofa by the south wall: gold feet, an ivory frame with a gold edge, a seat of fabric, a back with tufting, two arms, three cushions ---------- */
  b.as("sofa");
  const { x: sx, z: sz } = SOFA;
  for (const [x, z] of [[-1.7, -0.45], [1.7, -0.45], [-1.7, 0.35], [1.7, 0.35]]) P(GOLD, sx + x, 0, sz + z, 0.12, 0.3, 0.12);
  B(M.ivory, sx, 0.3, sz - 0.05, 3.8, 0.3, 1.2, 4, 0.3);
  P(GOLD, sx, 0.6, sz - 0.05, 3.84, 0.03, 1.24);
  B(MAT.fabric, sx, 0.63, sz - 0.15, 3.4, 0.2, 0.9, 4, 1);
  B(M.ivory, sx, 0.6, sz + 0.43, 3.32, 1.25, 0.24, 3.4, 1.2);
  B(MAT.tuft, sx, 0.85, sz + 0.29, 3.2, 0.8, 0.05, 4, 1);
  P(GOLD, sx, 1.85, sz + 0.43, 3.36, 0.04, 0.28);
  P(GOLD, sx, 1.89, sz + 0.43, 0.5, 0.16, 0.2);
  for (const e of [-1, 1]) {
    B(M.ivory, sx + e * 1.78, 0.6, sz - 0.05, 0.24, 0.6, 1.2, 0.3, 0.6);
    P(GOLD, sx + e * 1.78, 1.2, sz - 0.05, 0.28, 0.04, 1.24);
  }
  for (const [x, mat] of [[-1.2, MAT.pillow], [1.2, MAT.pillow], [0, M.velvet]] as const) B(mat, sx + x, 0.83, sz + 0.12, 0.6, 0.5, 0.22, 1, 1);

  /* ---------- the chest: turned so that its lock looks into the room, and not in front of a seat ---------- */
  b.as("chest");
  b.chest(-0.4, -5.7, false, 2);
}
