import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import type { MaterialSpec } from "../../types";
import { makeGlobe } from "./globe";
import { MAT } from "./pictures";

/**
 * what is there at once in the library, placed with the builder: three tall shelves of books (some spines shine), the ladder, the seat in the bay window, the
 * reading table with its open book and its stack, four chairs, the stand of the globe and the globe that turns, and the chest. the prototype's numbers are kept.
 */

const NORTH_WALL = -6;
const EAST_WALL = 11;
const SHELF_DEPTH = 0.9;
const SHELF_HEIGHT = 7.2;

/** a shelf of the prototype's `shelf`: along z at the north wall (`axis` z, looking south) or along x at the east wall (looking west); gives the place of a shining book */
function shelf(b: Builder, id: string, axis: "z" | "x", centre: number, len: number, pos: number): (u: number, row: number, mat: MaterialSpec) => void {
  const H = SHELF_HEIGHT;
  const rows = Math.floor((H - 0.75) / 1.25);
  const dir = axis === "z" ? 1 : -1;
  const GOLD = M.goldPlain;
  const part = (u: number, y: number, off: number, su: number, sy: number, sd: number, mat: MaterialSpec, repeat?: readonly [number, number]): void => {
    const x = axis === "z" ? centre + u : pos + off;
    const z = axis === "z" ? pos + off : centre + u;
    const sx = axis === "z" ? su : sd;
    const sz = axis === "z" ? sd : su;
    if (repeat) b.boxRepeat(mat, x, y, z, sx, sy, sz, repeat[0], repeat[1]);
    else b.box(mat, x, y, z, sx, sy, sz);
  };
  b.into("always").as(id);
  part(0, 0, dir * 0.45, len, 0.4, SHELF_DEPTH, MAT.wood);
  // the back stands 0.01 off the wall and is 0.1 thick, so that no face of it lies in a plane of the wall or of the uprights
  part(0, 0.4, dir * 0.06, len - 0.36, H - 0.45, 0.1, MAT.back);
  for (const e of [-1, 1]) part(e * (len / 2 - 0.09), 0.4, dir * 0.45, 0.18, H - 0.4, SHELF_DEPTH, MAT.wood);
  part(0, H, dir * 0.5, len + 0.2, 0.3, SHELF_DEPTH + 0.1, MAT.wood);
  part(0, H - 0.04, dir * 0.96, len + 0.2, 0.05, 0.04, GOLD);
  part(0, 0.36, dir * 0.9, len, 0.05, 0.04, GOLD);
  for (let i = 0; i < rows; i++) {
    const y = 0.4 + i * 1.25;
    part(0, y + 1.13, dir * 0.45, len - 0.36, 0.12, SHELF_DEPTH - 0.04, MAT.wood);
    part(0, y, dir * 0.4, len - 0.4, 1.04, 0.5, i % 2 ? MAT.booksA : MAT.booksB, [(len - 0.4) / 2.6, 1]);
  }
  return (u, row, mat) => part(u, 0.4 + row * 1.25, dir * 0.68, 0.2, 0.86, 0.08, mat);
}

export function buildFurniture(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const GOLD = M.goldPlain;

  /* ---------- the three shelves; a few books of each shine, gold or pink ---------- */
  const gA = shelf(b, "shelf.0", "z", -7.2, 5.4, NORTH_WALL);
  const gB = shelf(b, "shelf.1", "z", 7.2, 5.4, NORTH_WALL);
  const gC = shelf(b, "shelf.2", "x", 1.3, 12.4, EAST_WALL);
  gA(-1.6, 3, M.pinkGlow);
  gA(1.1, 1, MAT.bookGlow);
  gB(0.4, 2, MAT.bookGlow);
  gB(-1.9, 4, M.pinkGlow);
  gC(-3.2, 3, MAT.bookGlow);
  gC(2.4, 1, M.pinkGlow);
  gC(4.6, 4, MAT.bookGlow);

  /* ---------- the seat in the bay window: a long wooden box with a gold edge, velvet, three cushions ---------- */
  b.as("window-seat");
  B(MAT.wood, 0, 0, -7.2, 7.2, 0.55, 1.4, 7, 0.5);
  P(GOLD, 0, 0.55, -7.2, 7.24, 0.04, 1.44);
  B(M.velvet, 0, 0.59, -7.2, 6.9, 0.18, 1.2, 5, 1);
  for (const [x, mat] of [[-2.9, MAT.curtain], [2.9, MAT.curtain], [-2.1, MAT.cream]] as const) P(mat, x, 0.77, -7.55, 0.6, 0.5, 0.24);

  /* ---------- the reading table: a top with a red runner, carved legs with gold feet, the open book, a stack of three ---------- */
  b.as("table");
  const tz = 0.6;
  for (const [x, z] of [[-2.2, -0.85], [2.2, -0.85], [-2.2, 0.85], [2.2, 0.85]]) {
    B(MAT.smooth, x, 0, tz + z, 0.3, 1.3, 0.3, 1, 2);
    P(GOLD, x, 0, tz + z, 0.36, 0.08, 0.36);
  }
  B(MAT.smooth, 0, 1.3, tz, 5.2, 0.18, 2.3, 2, 5);
  P(GOLD, 0, 1.28, tz, 5.24, 0.03, 2.34);
  B(M.velvet, 0, 1.48, tz, 5.3, 0.02, 0.8, 5, 1);
  P(GOLD, 0, 1.48, tz - 0.42, 5.3, 0.022, 0.04);
  P(GOLD, 0, 1.48, tz + 0.42, 5.3, 0.022, 0.04);
  P(M.redDark, -1.2, 1.5, tz, 0.9, 0.05, 0.64);
  P(MAT.cream, -1.42, 1.55, tz, 0.42, 0.05, 0.58);
  P(MAT.cream, -0.98, 1.55, tz, 0.42, 0.05, 0.58);
  P(GOLD, -1.2, 1.56, tz, 0.03, 0.05, 0.58);
  [M.redDark, MAT.back, GOLD].forEach((mat, i) => P(mat, [1.6, 1.62, 1.56][i], 1.5 + i * 0.12, tz + 0.1, 0.7 - i * 0.06, 0.12, 0.5 - i * 0.04));

  /* ---------- four chairs: two each side of the table, backs away from it ---------- */
  [[-1.3, -1.25, 1], [1.3, -1.25, 1], [-1.3, 2.45, -1], [1.3, 2.45, -1]].forEach(([x, z, f], n) => {
    b.as(`chair.${n}`);
    for (const [lx, lz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) P(MAT.wood, x + lx, 0, z + lz, 0.12, 0.8, 0.12);
    P(MAT.wood, x, 0.8, z, 0.9, 0.1, 0.9);
    P(M.velvet, x, 0.9, z, 0.8, 0.12, 0.8);
    B(M.carved, x, 0.9, z - f * 0.4, 0.9, 1.4, 0.12, 1, 1.5);
    P(GOLD, x, 2.3, z - f * 0.4, 0.94, 0.05, 0.16);
    P(M.velvet, x, 1.15, z - f * 0.33, 0.66, 0.9, 0.03);
  });

  /* ---------- the chest by the west wall, its lock to the room ---------- */
  b.as("chest");
  b.chest(-9.6, -3.6, false, 3);

  /* ---------- the stand of the globe, and the globe that turns ---------- */
  b.as("globe-stand");
  const gx = 6.8;
  const gz = 3.4;
  P(MAT.wood, gx, 0, gz, 1, 0.14, 1);
  P(GOLD, gx, 0.14, gz, 0.7, 0.06, 0.7);
  B(M.carved, gx, 0.2, gz, 0.28, 0.9, 0.28, 1, 2);
  P(GOLD, gx, 1.1, gz, 0.5, 0.08, 0.5);
  b.as("globe");
  // the sphere is a round solid of radius 0.78 on the stand; its rings stay inside the same footprint, so they are not named apart
  b.custom((three) => makeGlobe(three, gx, 2.05, gz), [{ shape: "round", at: [gx, 1.18, gz], radius: 0.78, height: 1.8 }]);
}
