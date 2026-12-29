import type { Builder } from "../../kit/builder";
import { archWindow } from "../../kit/window";
import { hangPicture, sconce, type Hanging } from "../../kit/furnish";
import { M } from "../../kit/materials";
import { WHITE_CAT, WHITE_RABBIT, roundAnimals } from "../../kit/roundAnimals";
import type { Layer, MaterialSpec } from "../../types";
import { lookMode } from "@/look/mode";
import { data } from "./data";
import * as C from "./palette";
import { MAT, TEXTURES, paintMap } from "./pictures";

/**
 * the bedroom, placed with the builder (the prototype's "спальня"). walls of deep blue wainscot under ivory plaster with a gold line; the bed under a canopy;
 * the wardrobe, the desk and its chair; the set of the chest ("Уютная спальня": a window seat, an armchair, a night table, a shelf of toys, a flower, a cat's
 * bed, and the map of the tree on the east wall); the finds (a golden harp, a lantern). the prototype's numbers are kept; the names of the things are new.
 */

const { w: GW, h: GH, wallHeight: WH } = data.grid;

/** the map of the tree hangs on the east wall as a picture in a thin frame, a little nearer the wall than a picture over a door */
const MAP_HANGING: Hanging = { thick: 0.1, frameOff: 0.05, faceOff: 0.11, repeat: [3, 4] };
const MAP_PIXELS: readonly [number, number] = [64, 80];
const MAP_SIZE: readonly [number, number] = [2.2, 2.8];

/** the row of books on the toy shelf: the colour and the height of each */
const BOOKS: readonly (readonly [MaterialSpec, number])[] = [
  [MAT.blueV, 0.7],
  [MAT.pinkS, 0.62],
  [MAT.yellow, 0.76],
  [MAT.sky, 0.66],
  [MAT.blueV, 0.72],
];

export function build(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const IVORY = M.ivoryPlain;
  const GOLD = M.goldPlain;

  /* ---------- the floor: planks, an end-joined plank here and there ---------- */
  b.into("always").as("floor");
  for (let gx = 1; gx <= GW - 2; gx++) for (let gy = 1; gy <= GH - 2; gy++) P((gx + gy * 2) % 4 === 0 ? MAT.plankE : MAT.plankA, X(gx), -1, Z(gy));

  /* ---------- the walls: wainscot below, a cornice, plaster above, a gold line between and a blue band under the ceiling ---------- */
  const wall = (gx: number, gy: number, y: number) => P(y === 0 ? IVORY : y < 3 ? MAT.boisBlue : y === 3 ? M.trim16 : y === WH - 1 ? IVORY : MAT.plaster, X(gx), y, Z(gy));

  // north: a window with curtains, a candlestick, the lines
  b.into("always", "n").as("wall");
  for (let gx = 0; gx < GW; gx++) for (let y = 0; y < WH; y++) wall(gx, 0, y);
  b.as("window.north");
  archWindow(b, { axis: "z", pos: Z(0) + 0.5, dir: 1, centre: X(9.5), sill: 1.5, width: 2.6, height: 5, curtain: MAT.curtain, spot: "north", shift: 0.3 });
  b.as("wall");
  sconce(b, X(5), 3.3, Z(0) + 0.5, 0, 1);
  // the gold line runs across the window: it is 0.07 thick, not 0.04, so its face is not in the plane of the glass and does not shimmer on it
  P(GOLD, 0, 3.96, Z(0) + 0.535, GW - 2, 0.05, 0.07);
  P(MAT.blueV, 0, 6.64, Z(0) + 0.52, GW - 2, 0.32, 0.04);
  P(GOLD, 0, 6.6, Z(0) + 0.525, GW - 2, 0.04, 0.04);

  // south: the doorway with its two leaves opened into the room, a stone lintel, two candlesticks, the lines; fog in the doorway
  b.into("always", "s").as("wall");
  for (let gx = 0; gx < GW; gx++) {
    for (let y = 0; y < WH; y++) {
      if ((gx === 7 || gx === 8) && y < 4) continue;
      wall(gx, GH - 1, y);
    }
  }
  // the lintel hangs 0.02 lower than the blocks above the doorway, so their undersides do not lie in one plane
  P(M.stone, X(7.5), 3.98, Z(GH - 1) - 0.3, 3.2, 0.42, 0.5);
  b.as("door-leaves");
  B(M.door, X(6.55), 0, Z(GH - 1) - 0.95, 0.18, 3.9, 1, 1, 4);
  B(M.door, X(8.45), 0, Z(GH - 1) - 0.95, 0.18, 3.9, 1, 1, 4);
  P(GOLD, X(6.68), 1.9, Z(GH - 1) - 1.3, 0.1, 0.3, 0.2);
  P(GOLD, X(8.32), 1.9, Z(GH - 1) - 1.3, 0.1, 0.3, 0.2);
  b.as("wall");
  for (const gx of [5.4, 9.6]) sconce(b, X(gx), 3.3, Z(GH - 1) - 0.5, 0, -1);
  P(GOLD, X(3), 3.96, Z(GH - 1) - 0.52, 5.9, 0.05, 0.04);
  P(GOLD, X(12), 3.96, Z(GH - 1) - 0.52, 5.9, 0.05, 0.04);
  P(MAT.blueV, 0, 6.64, Z(GH - 1) - 0.52, GW - 2, 0.32, 0.04);
  P(GOLD, 0, 6.6, Z(GH - 1) - 0.525, GW - 2, 0.04, 0.04);
  // the open doorway shows a light fog, not a picture of the next room (the doorway is 2 across and 4 high, in the middle of the south wall)
  b.as("fog");
  b.fog(X(7.5), 2, Z(GH - 1) + 0.1, 2, 4, Math.PI, C.FOG_TINT);

  // west and east: the same wainscot, candlesticks, the lines; a window in the west wall
  for (const [side, gx, d] of [["w", 0, 1], ["e", GW - 1, -1]] as const) {
    const xi = X(gx) + d * 0.5;
    b.into("always", side).as("wall");
    for (let gy = 1; gy < GH - 1; gy++) for (let y = 0; y < WH; y++) wall(gx, gy, y);
    sconce(b, xi, 3.3, Z(side === "w" ? 10.3 : 2.1), d, 0);
    if (side === "e") sconce(b, xi, 3.3, Z(6.3), d, 0);
    // 0.07 thick (0.04 where there is no window), so that on the west wall it is not in the plane of the glass
    P(GOLD, xi + d * (side === "w" ? 0.035 : 0.02), 3.96, 0, side === "w" ? 0.07 : 0.04, 0.05, GH - 2);
    P(MAT.blueV, xi + d * 0.02, 6.64, 0, 0.04, 0.32, GH - 2);
    P(GOLD, xi + d * 0.025, 6.6, 0, 0.04, 0.04, GH - 2);
    if (side === "w") {
      b.as("window.west");
      archWindow(b, { axis: "x", pos: xi, dir: d, centre: Z(7.3), sill: 1.5, width: 2.6, height: 5, curtain: MAT.curtain, spot: "west", shift: 0.62 });
    }
  }

  /* ---------- there at once: the bed, the wardrobe, the desk and its chair, the beams, the chandelier, the rug, the chest ---------- */
  b.into("always");
  // the bed: a stone step, a stepped headboard, canopy posts of fluted ivory with gold caps, curtains
  b.as("bed");
  P(IVORY, X(2.3), 0, Z(2.9), 3.9, 0.3, 5);
  P(GOLD, X(2.3), 0.24, Z(5.42), 3.9, 0.05, 0.04);
  P(GOLD, X(4.27), 0.24, Z(2.9), 0.04, 0.05, 5);
  P(IVORY, X(2.3), 0, Z(5.65), 2, 0.15, 0.5);
  b.raise(0.3);
  const bx = X(2);
  const bz = Z(2.5);
  // the frame is 3.98 long, so its foot end is not in the plane of the foot board's face; the head and the foot boards are 3.06 wide, so their sides are not in the plane of the frame's
  B(M.ivory, bx, 0, bz - 0.01, 3, 0.5, 3.98, 3, 0.5);
  P(M.white, bx, 0.5, bz, 2.8, 0.3, 3.8);
  B(MAT.rose, bx, 0.8, Z(3.05), 2.86, 0.12, 2.7, 3, 3);
  P(M.white, bx, 0.8, Z(1.56), 2.86, 0.14, 0.3);
  P(M.white, X(1.35), 0.8, Z(0.98), 1.1, 0.24, 0.6);
  P(M.white, X(2.65), 0.8, Z(0.98), 1.1, 0.24, 0.6);
  P(MAT.pinkS, X(2), 0.86, Z(1.3), 0.7, 0.2, 0.36);
  for (const [w, y, h, ru, rv] of [[3.06, 0, 2.6, 3, 2.6], [2.2, 2.6, 0.5, 2, 0.5], [1.4, 3.1, 0.4, 1.4, 0.4], [0.6, 3.5, 0.35, 0.6, 0.35]]) B(M.ivory, bx, y, Z(0.64), w, h, 0.2, ru, rv);
  B(MAT.rose, bx, 1.15, Z(0.755), 2.2, 1.25, 0.04, 3, 2);
  P(GOLD, bx, 1.1, Z(0.76), 2.3, 0.05, 0.05);
  P(GOLD, bx, 2.4, Z(0.76), 2.3, 0.05, 0.05);
  P(GOLD, bx, 3.85, Z(0.64), 0.08, 0.5, 0.08);
  B(M.ivory, bx, 0, Z(4.42), 3.06, 1.1, 0.16, 3, 1);
  P(GOLD, bx, 1.1, Z(4.42), 3.04, 0.05, 0.2);
  // the head posts stand 0.01 nearer the wall than the prototype's, so their faces are not in the plane of the head board's
  for (const [gx, gy] of [[0.6, 0.61], [3.4, 0.61], [0.6, 4.42], [3.4, 4.42]]) {
    B(M.ivoryFlute, X(gx), 0, Z(gy), 0.22, 5, 0.22, 1, 6);
    P(GOLD, X(gx), 5, Z(gy), 0.3, 0.08, 0.3);
    P(GOLD, X(gx), 5.08, Z(gy), 0.08, 0.4, 0.08);
  }
  P(IVORY, bx, 4.8, Z(0.62), 2.8, 0.14, 0.14);
  P(IVORY, bx, 4.8, Z(4.42), 2.8, 0.14, 0.14);
  P(IVORY, X(0.6), 4.8, Z(2.52), 0.14, 0.14, 3.8);
  P(IVORY, X(3.4), 4.8, Z(2.52), 0.14, 0.14, 3.8);
  B(MAT.curtain, bx + 0.08, 3.85, Z(4.42) + 0.17, 3.16, 0.95, 0.05, 5, 1);
  B(MAT.curtain, X(3.4) + 0.17, 3.85, Z(2.52) + 0.08, 0.05, 0.95, 4.16, 7, 1);
  for (const [x, z] of [[X(3.4) + 0.3, Z(4.42) + 0.3], [X(0.6) + 0.1, Z(4.42) + 0.3]]) {
    B(MAT.curtain, x, 0.5, z, 0.26, 3.35, 0.26, 1, 3);
    P(GOLD, x, 2, z, 0.32, 0.12, 0.32);
  }
  b.raise(0);

  // the wardrobe, where one changes one's look
  b.as("wardrobe");
  const wxx = X(13);
  const wz = Z(1) - 0.05;
  P(M.wood, wxx, 0, wz, 3.1, 0.2, 1);
  B(M.door, wxx, 0.2, wz, 3, 4, 0.9, 3, 4);
  B(M.gold, wxx, 4.2, wz, 3.2, 0.16, 1, 6, 1);
  P(IVORY, wxx, 4.36, wz, 2.6, 0.3, 0.7);
  P(M.dark, wxx, 0.2, wz + 0.46, 0.04, 4, 0.02);
  P(GOLD, wxx - 0.14, 2.1, wz + 0.48, 0.08, 0.4, 0.06);
  P(GOLD, wxx + 0.14, 2.1, wz + 0.48, 0.08, 0.4, 0.06);

  // the desk with the diary, a pen, a candle; and its chair
  b.as("desk");
  const dx = X(7);
  const dz = Z(1);
  B(M.wood, dx, 1, dz, 3, 0.12, 0.9, 3, 1);
  P(GOLD, dx, 0.96, dz + 0.44, 3, 0.04, 0.04);
  for (const o of [-1.15, 1.15]) {
    B(M.door, dx + o, 0, dz, 0.6, 1, 0.8, 1, 1);
    P(GOLD, dx + o, 0.6, dz + 0.42, 0.14, 0.08, 0.06);
  }
  P(MAT.pinkS, dx, 1.12, dz + 0.05, 0.62, 0.05, 0.46);
  P(M.white, dx, 1.17, dz + 0.05, 0.56, 0.07, 0.42);
  P(MAT.pinkS, dx, 1.24, dz + 0.05, 0.62, 0.04, 0.46);
  P(GOLD, dx, 1.16, dz + 0.29, 0.12, 0.1, 0.04);
  P(GOLD, dx, 1.28, dz + 0.05, 0.2, 0.02, 0.2);
  P(M.dark, dx + 0.7, 1.12, dz, 0.16, 0.14, 0.16);
  P(M.white, dx + 0.72, 1.26, dz, 0.04, 0.5, 0.04);
  P(MAT.pinkS, dx + 0.72, 1.6, dz, 0.1, 0.2, 0.04);
  P(GOLD, dx - 0.9, 1.12, dz, 0.2, 0.06, 0.2);
  P(M.white, dx - 0.9, 1.18, dz, 0.1, 0.3, 0.1);
  P(M.candle, dx - 0.9, 1.48, dz, 0.08, 0.14, 0.08);
  b.halo(dx - 0.9, 1.56, dz);
  b.as("desk-chair");
  const cx = X(7);
  const cz = Z(2.1);
  B(MAT.rose, cx, 0.55, cz, 0.72, 0.12, 0.72, 1, 1);
  P(M.wood, cx, 0.45, cz, 0.76, 0.1, 0.76);
  for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) P(M.wood, cx + x, 0, cz + z, 0.1, 0.45, 0.1);
  B(M.carved, cx, 0.55, cz + 0.33, 0.76, 1.1, 0.1, 1, 1);
  P(GOLD, cx, 1.65, cz + 0.33, 0.8, 0.06, 0.12);

  b.as("chest");
  b.chest(X(1.5), Z(9.3), false);

  // two beams of the ceiling, across the room
  b.as("beams");
  for (const gy of [3.5, 8]) B(MAT.shelf, 0, WH - 0.75, Z(gy), GW - 2, 0.4, 0.4, 7, 1);

  // the chandelier: a rod, a gold ring, a cross of gold, six candles
  b.as("chandelier");
  {
    const x = X(7.5);
    const z = Z(6);
    const y = 5.9;
    for (let k = 0; k < 6; k++) P(k % 2 ? GOLD : M.iron, x, y + 0.35 + k * 0.2, z, k % 2 ? 0.1 : 0.14, 0.2, k % 2 ? 0.14 : 0.1);
    B(M.gold, x, y + 0.1, z, 0.4, 0.26, 0.4, 1, 1);
    for (const [dxa] of [[1, 0], [0, 1]]) B(M.gold, x, y, z, dxa ? 1.7 : 0.14, 0.12, dxa ? 0.14 : 1.7, 3, 1);
    for (let a = 0; a < 6; a++) {
      const an = (a / 6) * 6.283;
      const px = x + Math.cos(an) * 0.8;
      const pz = z + Math.sin(an) * 0.8;
      P(GOLD, px, y, pz, 0.2, 0.1, 0.2);
      P(M.white, px, y + 0.1, pz, 0.1, 0.28, 0.1);
      P(M.candle, px, y + 0.38, pz, 0.1, 0.14, 0.1);
      if (a % 2 === 0) b.halo(px, y + 0.45, pz);
    }
    P(M.gem, x, y - 0.3, z, 0.16, 0.3, 0.16);
  }
  b.as("rug");
  b.carpet(TEXTURES.rug, 5, 5, X(7.5), 0.03, Z(6), 0);

  /* ---------- the set of the chest: "Уютная спальня" ---------- */
  b.into("set");
  // a seat in the window
  b.as("window-seat");
  {
    const sx = X(9.5);
    const sz = Z(1);
    B(M.ivory, sx, 0, sz, 2, 0.55, 0.9, 2, 0.5);
    B(MAT.rose, sx, 0.55, sz, 1.9, 0.16, 0.8, 2, 1);
    P(MAT.pinkS, sx - 0.6, 0.71, sz - 0.2, 0.5, 0.3, 0.2);
  }
  // an armchair with a high back on the east side, gold on its arms
  b.as("armchair");
  {
    const ax = X(13.5);
    const az = Z(4.2);
    P(M.wood, ax, 0, az, 1.7, 0.3, 1.7);
    B(MAT.rose, ax - 0.1, 0.3, az, 1.4, 0.32, 1.4, 2, 2);
    B(MAT.rose, ax + 0.66, 0.3, az, 0.38, 1.5, 1.7, 2, 2);
    for (const o of [-0.68, 0.68]) {
      // the arms are 1.43 long and 0.30 thick: their ends and their outer sides are not in the planes of the seat's end and of the back's sides
      B(MAT.rose, ax - 0.1, 0.3, az + o, 1.43, 0.7, 0.3, 2, 1);
      P(GOLD, ax - 0.82, 0.3, az + o, 0.06, 0.7, 0.34);
    }
    P(GOLD, ax + 0.66, 1.8, az, 0.42, 0.06, 1.74);
    B(MAT.rose, ax + 0.66, 1.86, az, 0.38, 0.4, 1.2, 1, 1);
    P(GOLD, ax + 0.66, 2.26, az, 0.42, 0.06, 1.24);
    for (const o of [-0.68, 0.68]) P(GOLD, ax - 0.1, 1, az + o, 1.44, 0.06, 0.36);
    P(MAT.blueV, ax + 0.3, 0.62, az + 0.2, 0.3, 0.5, 0.7);
    for (const [x, z] of [[-0.7, -0.7], [-0.7, 0.7], [0.7, -0.7], [0.7, 0.7]]) P(GOLD, ax + x, 0, az + z, 0.16, 0.12, 0.16);
  }
  // a night table with a lamp under a warm shade
  b.as("night-table");
  {
    const nx = X(4.75);
    const nz = Z(1);
    B(M.door, nx, 0, nz, 0.8, 0.9, 0.8, 1, 1);
    P(GOLD, nx, 0.5, nz + 0.42, 0.12, 0.08, 0.06);
    P(GOLD, nx, 0.9, nz, 0.3, 0.06, 0.3);
    P(GOLD, nx, 0.96, nz, 0.08, 0.4, 0.08);
    P(MAT.shade, nx, 1.36, nz, 0.5, 0.4, 0.5);
    b.halo(nx, 1.56, nz);
  }
  // a shelf of toys: three shelves, big plain things you know at a glance
  b.as("toy-shelf");
  {
    const px = X(14);
    const pz = Z(8.7);
    const SH = [0.95, 2.0, 3.05];
    // the back is 0.02 higher and 0.06 shorter than the prototype's, so its top and its ends are not in the planes of the boards' and the rails'
    P(MAT.shelf, px + 0.42, 0, pz, 0.1, 4.12, 3.14);
    P(MAT.shelf, px, 0, pz - 1.55, 0.94, 4.1, 0.1);
    P(MAT.shelf, px, 0, pz + 1.55, 0.94, 4.1, 0.1);
    P(MAT.shelf, px, 0, pz, 0.94, 0.12, 3.1);
    for (const y of [...SH, 4.0]) P(MAT.shelf, px, y, pz, 0.94, 0.1, 3.1);
    P(GOLD, px - 0.46, 4.1, pz, 0.04, 0.04, 3.3);
    const fx0 = px - 0.05;
    // the lowest: a castle of blocks and a ball
    {
      const y = 0.12;
      const z = pz - 0.75;
      P(IVORY, fx0, y, z, 0.6, 0.5, 1.1);
      P(IVORY, fx0, y + 0.5, z - 0.4, 0.34, 0.4, 0.3);
      P(IVORY, fx0, y + 0.5, z + 0.4, 0.34, 0.4, 0.3);
      P(MAT.blueV, fx0, y + 0.9, z - 0.4, 0.4, 0.14, 0.36);
      P(MAT.blueV, fx0, y + 1.04, z - 0.4, 0.24, 0.14, 0.2);
      P(MAT.blueV, fx0, y + 0.9, z + 0.4, 0.4, 0.14, 0.36);
      P(MAT.blueV, fx0, y + 1.04, z + 0.4, 0.24, 0.14, 0.2);
      P(M.dark, fx0 - 0.3, y, z, 0.02, 0.3, 0.2);
      P(MAT.pinkS, fx0, y + 0.5, z, 0.1, 0.3, 0.06);
      P(MAT.pinkS, fx0, y, pz + 0.55, 0.5, 0.5, 0.5);
      P(M.white, fx0, y + 0.18, pz + 0.55, 0.54, 0.14, 0.54);
      P(MAT.yellow, fx0, y, pz + 1.15, 0.36, 0.36, 0.36);
      P(MAT.sky, fx0, y + 0.36, pz + 1.15, 0.3, 0.3, 0.3);
    }
    // the second: a hare and a bear, a row of books
    {
      const y = SH[0] + 0.1;
      let z = pz - 0.85;
      // (the place is written down now: the thing is made when the room is drawn, and `z` is the bear's by then)
      const hare = { ...WHITE_RABBIT, trim: { sort: "bow", colour: C.HARE_BOW, knot: C.HARE_KNOT }, at: [fx0 + 0.02, y, z], turn: -Math.PI / 2, scale: 0.68 } as const;
      if (lookMode() === "new") b.custom(() => roundAnimals([hare]), "none");
      else {
        P(M.white, fx0, y, z, 0.5, 0.5, 0.46);
        P(M.white, fx0 - 0.02, y + 0.5, z, 0.42, 0.38, 0.4);
        P(M.white, fx0, y + 0.88, z - 0.12, 0.1, 0.42, 0.1);
        P(M.white, fx0, y + 0.88, z + 0.12, 0.1, 0.42, 0.1);
        P(MAT.pinkS, fx0 - 0.05, y + 0.94, z - 0.12, 0.03, 0.3, 0.06);
        P(MAT.pinkS, fx0 - 0.05, y + 0.94, z + 0.12, 0.03, 0.3, 0.06);
        P(M.dark, fx0 - 0.24, y + 0.72, z - 0.1, 0.03, 0.07, 0.07);
        P(M.dark, fx0 - 0.24, y + 0.72, z + 0.1, 0.03, 0.07, 0.07);
        P(MAT.pinkS, fx0 - 0.24, y + 0.6, z, 0.03, 0.07, 0.09);
        P(MAT.blueV, fx0 - 0.08, y + 0.44, z, 0.46, 0.08, 0.42);
      }
      z = pz + 0.1;
      P(MAT.brown, fx0, y, z, 0.5, 0.5, 0.46);
      P(MAT.brown, fx0 - 0.02, y + 0.5, z, 0.42, 0.38, 0.4);
      P(MAT.brown, fx0, y + 0.84, z - 0.17, 0.14, 0.14, 0.14);
      P(MAT.brown, fx0, y + 0.84, z + 0.17, 0.14, 0.14, 0.14);
      P(MAT.cream, fx0 - 0.24, y + 0.54, z, 0.05, 0.16, 0.18);
      P(M.dark, fx0 - 0.24, y + 0.72, z - 0.1, 0.03, 0.06, 0.06);
      P(M.dark, fx0 - 0.24, y + 0.72, z + 0.1, 0.03, 0.06, 0.06);
      P(M.dark, fx0 - 0.27, y + 0.62, z, 0.03, 0.05, 0.07);
      P(MAT.pinkS, fx0 - 0.1, y + 0.44, z, 0.46, 0.08, 0.2);
      BOOKS.forEach(([mat, h], n) => {
        P(mat, fx0, y, pz + 0.7 + n * 0.16, 0.5, h, 0.13);
        P(GOLD, fx0 - 0.25, y + h * 0.6, pz + 0.7 + n * 0.16, 0.02, 0.06, 0.09);
      });
    }
    // the third: a little red dragon, a box, a crystal
    {
      const y = SH[1] + 0.1;
      const z = pz - 0.8;
      P(M.redDark, fx0, y, z, 0.4, 0.34, 0.7);
      P(MAT.redT, fx0, y + 0.08, z, 0.44, 0.2, 0.5);
      P(MAT.redT, fx0 - 0.02, y + 0.34, z - 0.3, 0.34, 0.3, 0.3);
      P(GOLD, fx0 - 0.02, y + 0.64, z - 0.38, 0.06, 0.14, 0.06);
      P(GOLD, fx0 - 0.02, y + 0.64, z - 0.22, 0.06, 0.14, 0.06);
      P(MAT.yellow, fx0 - 0.2, y + 0.5, z - 0.36, 0.03, 0.05, 0.05);
      P(MAT.yellow, fx0 - 0.2, y + 0.5, z - 0.24, 0.03, 0.05, 0.05);
      P(M.redDark, fx0, y + 0.3, z + 0.1, 0.06, 0.34, 0.4);
      P(MAT.redT, fx0, y + 0.1, z + 0.45, 0.14, 0.12, 0.3);
      P(GOLD, fx0, y + 0.12, z + 0.62, 0.1, 0.1, 0.1);
      P(GOLD, fx0, y, pz + 0.1, 0.44, 0.3, 0.44);
      P(MAT.pinkS, fx0, y + 0.3, pz + 0.1, 0.46, 0.08, 0.46);
      P(GOLD, fx0 - 0.23, y + 0.14, pz + 0.1, 0.03, 0.1, 0.1);
      P(M.crystal, fx0, y, pz + 0.85, 0.26, 0.6, 0.26);
      P(M.crystal, fx0, y, pz + 1.12, 0.18, 0.36, 0.18);
      b.halo(fx0, y + 0.3, pz + 0.9);
    }
    // the top: a crown, a globe, a little lamp
    {
      const y = SH[2] + 0.1;
      P(GOLD, fx0, y, pz - 0.9, 0.44, 0.16, 0.44);
      for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17], [0, 0]]) P(GOLD, fx0 + x, y + 0.16, pz - 0.9 + z, 0.1, 0.2, 0.1);
      P(MAT.pinkS, fx0 - 0.22, y + 0.05, pz - 0.9, 0.03, 0.08, 0.08);
      P(GOLD, fx0, y, pz, 0.3, 0.08, 0.3);
      P(GOLD, fx0, y + 0.08, pz, 0.06, 0.14, 0.06);
      P(MAT.sky, fx0, y + 0.22, pz, 0.44, 0.44, 0.44);
      P(M.leaf, fx0 - 0.2, y + 0.3, pz - 0.06, 0.06, 0.2, 0.2);
      P(M.leaf, fx0 - 0.1, y + 0.5, pz + 0.1, 0.26, 0.18, 0.16);
      P(MAT.shade, fx0, y, pz + 0.9, 0.3, 0.44, 0.3);
      P(GOLD, fx0, y + 0.44, pz + 0.9, 0.36, 0.06, 0.36);
      b.halo(fx0, y + 0.25, pz + 0.9);
    }
  }
  // a flower in a pot, and a bed for the cat with the cat in it
  b.as("flower");
  {
    const qx = X(12.3);
    const qz = Z(10.2);
    P(GOLD, qx, 0, qz, 0.5, 0.08, 0.5);
    P(M.ceramic, qx, 0.08, qz, 0.7, 0.6, 0.7);
    P(M.leaf, qx, 0.68, qz, 0.9, 0.5, 0.9);
    P(M.leaf, qx + 0.1, 1.18, qz - 0.05, 0.6, 0.5, 0.6);
    P(M.leaf, qx - 0.1, 1.68, qz + 0.05, 0.36, 0.4, 0.36);
    for (const [x, y, z] of [[0.3, 1.2, 0.3], [-0.3, 1.0, -0.2], [0.05, 2.05, 0.05]]) P(MAT.pinkS, qx + x, y, qz + z, 0.22, 0.22, 0.22);
  }
  b.as("cat-bed");
  {
    const kx = X(4.5);
    const kz = Z(9);
    P(MAT.pinkS, kx, 0, kz, 1.7, 0.22, 1);
    P(MAT.cream, kx, 0.22, kz, 1.4, 0.1, 0.7);
    P(MAT.pinkS, kx, 0.22, kz - 0.44, 1.7, 0.2, 0.12);
    P(MAT.pinkS, kx, 0.22, kz + 0.44, 1.7, 0.2, 0.12);
    P(MAT.pinkS, kx - 0.79, 0.22, kz, 0.12, 0.2, 1);
    P(MAT.pinkS, kx + 0.79, 0.22, kz, 0.12, 0.2, 1);
    // the cat in it is no solid: the hero walks through an animal and does not push it (the owner's word of 22.12.2026); its bed stays furniture
    const cat = { body: false } as const;
    if (lookMode() === "new") b.custom(() => roundAnimals([{ ...WHITE_CAT, pose: "lie", at: [kx + 0.1, 0.32, kz], turn: -Math.PI / 2, scale: 0.85 }]), "none");
    else {
      P(M.white, kx + 0.12, 0.32, kz, 0.9, 0.38, 0.56, cat);
      P(M.white, kx - 0.46, 0.32, kz + 0.06, 0.42, 0.4, 0.42, cat);
      P(MAT.pinkS, kx - 0.58, 0.72, kz - 0.06, 0.1, 0.14, 0.1, cat);
      P(MAT.pinkS, kx - 0.36, 0.72, kz + 0.2, 0.1, 0.14, 0.1, cat);
      P(M.dark, kx - 0.68, 0.5, kz - 0.02, 0.03, 0.03, 0.1, cat);
      P(M.dark, kx - 0.68, 0.5, kz + 0.16, 0.03, 0.03, 0.1, cat);
      P(MAT.pinkS, kx - 0.68, 0.42, kz + 0.07, 0.03, 0.05, 0.06, cat);
      P(M.white, kx + 0.4, 0.32, kz + 0.32, 0.5, 0.18, 0.14, cat);
      P(M.white, kx + 0.1, 0.32, kz + 0.34, 0.16, 0.16, 0.12, cat);
    }
  }
  // the map of the fractal tree in a thin gold frame on the east wall: it hides with the wall
  b.into("set", "e").as("tree-map");
  hangPicture(b, { id: "bedroom.map", xi: X(GW - 1) - 0.5, d: -1, zc: Z(4.2), y: 4, paint: paintMap, canvas: MAP_PIXELS, size: MAP_SIZE, hanging: MAP_HANGING });

  /* ---------- the finds ---------- */
  b.into("finds");
  b.as("harp");
  {
    const hx = X(10.5);
    const hz = Z(9.5);
    P(GOLD, hx, 0, hz, 1.2, 0.14, 0.5);
    P(GOLD, hx - 0.5, 0.14, hz, 0.14, 2.2, 0.2);
    P(GOLD, hx - 0.3, 2.2, hz, 0.5, 0.14, 0.2);
    P(GOLD, hx + 0.05, 2.05, hz, 0.4, 0.14, 0.2);
    P(GOLD, hx + 0.35, 1.85, hz, 0.3, 0.14, 0.2);
    P(GOLD, hx + 0.5, 1.3, hz, 0.12, 0.6, 0.2);
    P(M.gem, hx - 0.5, 2.34, hz, 0.2, 0.2, 0.2);
    for (let i = 0; i < 6; i++) P(M.white, hx - 0.34 + i * 0.15, 0.14, hz, 0.03, 2.06 - i * 0.14, 0.03);
  }
  b.as("lantern");
  {
    const lx = X(1.1);
    const lz = Z(10.3);
    P(M.iron, lx, 0, lz, 0.5, 0.08, 0.5);
    P(M.iron, lx, 0.08, lz, 0.42, 0.06, 0.42);
    for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) P(M.iron, lx + x, 0.14, lz + z, 0.05, 0.7, 0.05);
    P(M.crystal, lx, 0.2, lz, 0.26, 0.5, 0.26);
    P(M.iron, lx, 0.84, lz, 0.46, 0.08, 0.46);
    P(M.iron, lx, 0.92, lz, 0.16, 0.14, 0.16);
    b.halo(lx, 0.5, lz);
  }

  /* ---------- the lights of the room: the chandelier's, and two candle-warm ones that come with the set ---------- */
  const lamp = (layer: Layer, x: number, y: number, z: number, color: number, reach: number, weight: number) => {
    b.into(layer).as("lights");
    b.light(x, y, z, color, reach, weight);
  };
  lamp("always", X(7.5), 5.2, Z(6), C.LAMP_CHANDELIER, 18, 0.6);
  lamp("set", X(4.3), 2, Z(1.4), C.LAMP_WARM, 10, 0.7);
  lamp("set", X(13.6), 3.4, Z(8.7), C.LAMP_WARM, 10, 0.35);
}
