import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import { CREAM_CAT, WHITE_CAT, roundAnimals } from "../../kit/roundAnimals";
import type { Body, FlatShape } from "../../types";
import { lookMode } from "@/look/mode";
import { CARROTS, CHAIR_ROWS, CHAIR_STEPS, FISHES, TABLE } from "./data";
import { BARREL, BARREL_TOP, BARRELS, CATS } from "./layout";
import { makeBarrels, makeCats } from "./parts";
import { MAT } from "./pictures";

/**
 * what stands in the room at once, apart from the stove: the chopping table between the niches with bread, apples and cream, the shelf of jars over it (honey and
 * jam shine), the sink in the north niche with two pots of flowers, the shelves of dishes by it, the big table with its six chairs, the chest, two barrels
 * with a cat on one, two more cats. the prototype's numbers are kept; the names of the things are new.
 */

/** the jars on the shelf over the chopping table: along the shelf, the material, the width, the height */
const JARS = [
  [-2.2, MAT.honey, 0.34, 0.5],
  [-1.5, MAT.cream, 0.3, 0.4],
  [-0.8, MAT.jam, 0.34, 0.46],
  [-0.1, MAT.terra, 0.36, 0.36],
  [0.6, MAT.honey, 0.3, 0.4],
  [1.3, MAT.jam, 0.3, 0.5],
] as const;
/** the plates on the shelves of dishes: the height of each row and the places along it */
const PLATES: readonly (readonly [number, readonly number[]])[] = [
  [1.3, [-0.6, 0, 0.6]],
  [2.48, [-0.6, 0, 0.6]],
  [3.58, [-0.5, 0.3]],
];
const DISHES_X = 9.3;

export function buildFurniture(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);

  /* ---------- the chopping table between the niches: a cupboard with a top, a board with two loaves, a jar of cream with three apples on its lid ---------- */
  b.into("always").as("chopping-table");
  B(MAT.panel, -0.5, 0, -5.55, 4.8, 1.15, 0.9, 5, 1.2);
  P(MAT.top, -0.5, 1.15, -5.5, 4.9, 0.12, 1);
  P(MAT.wood, -1.4, 1.27, -5.45, 1, 0.06, 0.6);
  P(MAT.bread, -1.5, 1.33, -5.45, 0.6, 0.26, 0.34);
  P(MAT.bread, -1.5, 1.59, -5.45, 0.46, 0.1, 0.26);
  P(MAT.cream, 0.9, 1.27, -5.5, 0.6, 0.2, 0.6);
  P(MAT.cream, 0.9, 1.47, -5.5, 0.7, 0.06, 0.7);
  for (const [x, z] of [[0.78, -5.6], [1.02, -5.44], [0.86, -5.36]]) P(MAT.apple, x, 1.53, z, 0.18, 0.18, 0.18);

  /* ---------- the shelf of jars over it: honey and jam shine; a copper rail under the shelf ---------- */
  b.as("jar-shelf");
  P(MAT.wood, -0.5, 4.5, -5.74, 4.6, 0.1, 0.5);
  for (const x of [-2.4, 1.4]) P(MAT.wood, x, 4.1, -5.9, 0.1, 0.4, 0.18);
  for (const [x, mat, width, height] of JARS) {
    P(mat, x, 4.6, -5.74, width, height, width);
    P(MAT.wood, x, 4.6 + height, -5.74, width + 0.04, 0.06, width + 0.04);
  }
  for (const x of [-2.2, -0.8, 0.6, 1.3]) b.halo(x, 4.9, -5.6);
  P(MAT.copper, -0.5, 3.9, -5.9, 4.2, 0.06, 0.06);
  for (const x of [-2.5, 1.5]) P(MAT.copper, x, 3.9, -5.96, 0.06, 0.06, 0.08);

  /* ---------- the sink in the north niche: a cupboard, a stone top, a basin with dark water, a copper tap, two pots of flowers ---------- */
  b.as("sink");
  B(MAT.panel, 5, 0, -7.5, 5.8, 1.15, 0.9, 6, 1.2);
  P(M.stone, 5, 1.15, -7.45, 5.9, 0.14, 1);
  P(M.stone, 5, 1.29, -7.45, 2.2, 0.3, 0.8);
  P(M.dark, 5, 1.59, -7.45, 1.9, 0.02, 0.6);
  P(MAT.copper, 5, 1.29, -7.9, 0.1, 1, 0.1);
  P(MAT.copper, 5, 2.29, -7.75, 0.1, 0.1, 0.4);
  P(MAT.copper, 5, 2.09, -7.6, 0.1, 0.2, 0.1);
  b.as("sink-plants");
  // the pots stand 0.015 nearer the room than the prototype's, so that their leaves are not 0.03 into the curtain of the window behind them
  const nearer = 0.015;
  for (const x of [3, 7]) {
    P(MAT.terra, x, 1.29, -7.5 + nearer, 0.4, 0.34, 0.4);
    P(M.leaf, x, 1.63, -7.5 + nearer, 0.56, 0.4, 0.56);
    P(M.pink, x + 0.1, 2.03, -7.45 + nearer, 0.16, 0.16, 0.16);
  }

  /* ---------- the shelves of dishes right of the niche: a cupboard, a back and two sides, two boards, plates with a mark each, two cups, a top board with a copper edge ---------- */
  b.as("dish-shelves");
  const dx = DISHES_X;
  B(MAT.panel, dx, 0, -5.55, 2.2, 1.2, 0.9, 2, 1.2);
  P(MAT.top, dx, 1.2, -5.5, 2.3, 0.1, 1);
  P(MAT.wood, dx, 1.3, -5.93, 2.2, 3.5, 0.1);
  for (const e of [-1.04, 1.04]) P(MAT.wood, dx + e, 1.3, -5.68, 0.12, 3.5, 0.4);
  P(MAT.wood, dx, 4.8, -5.72, 2.4, 0.14, 0.56);
  P(MAT.copper, dx, 4.76, -5.45, 2.4, 0.04, 0.03);
  for (const y of [2.4, 3.5]) P(MAT.wood, dx, y, -5.68, 1.96, 0.08, 0.4);
  for (const [y, places] of PLATES) {
    places.forEach((o, i) => {
      P(MAT.cream, dx + o, y, -5.78, 0.44, 0.5, 0.06);
      P(i % 2 ? MAT.terra : MAT.copper, dx + o, y + 0.19, -5.745, 0.14, 0.12, 0.02);
    });
  }
  for (const [o, y] of [[-0.75, 3.58], [0.78, 3.58]]) P(MAT.cream, dx + o, y, -5.6, 0.2, 0.22, 0.2);

  /* ---------- the big table and its six chairs: three along each long side, each with a back, wicker on its seat, a copper top ---------- */
  b.as("table");
  for (const [lx, lz] of [[-3.2, -0.95], [3.2, -0.95], [-3.2, 0.95], [3.2, 0.95]]) B(MAT.wood, TABLE.x + lx, 0, TABLE.z + lz, 0.3, 1.25, 0.3, 1, 2);
  B(MAT.top, TABLE.x, 1.25, TABLE.z, 7.2, 0.16, 2.7, 2, 7);
  // the bunch of carrots the hero takes one from: a small board on the bare strip of the table beside the cloth, three carrots on it and a fourth across them, each with its leaves
  b.as("carrots");
  const { x: cx, z: cz, top: cy } = CARROTS;
  P(MAT.wood, cx, cy, cz, 0.96, 0.04, 0.6);
  for (const o of [-0.17, 0, 0.17]) {
    P(MAT.carrot, cx + 0.07, cy + 0.04, cz + o, 0.5, 0.13, 0.13);
    P(M.leaf, cx - 0.26, cy + 0.04, cz + o, 0.16, 0.11, 0.11);
  }
  P(MAT.carrot, cx + 0.07, cy + 0.17, cz - 0.085, 0.46, 0.12, 0.12);
  P(M.leaf, cx - 0.24, cy + 0.17, cz - 0.085, 0.16, 0.1, 0.1);
  // the plate of small fish for the cats: three side by side, each with a lighter belly in front of it and a tail
  b.as("fishes");
  const { x: fx, z: fz, top: fy } = FISHES;
  P(MAT.cream, fx, fy, fz, 0.9, 0.05, 0.6);
  for (const o of [-0.18, 0, 0.18]) {
    P(MAT.fish, fx + 0.06, fy + 0.05, fz + o, 0.42, 0.11, 0.1);
    P(MAT.fishSide, fx + 0.04, fy + 0.05, fz + o, 0.3, 0.06, 0.12);
    P(MAT.fishFin, fx - 0.2, fy + 0.05, fz + o, 0.1, 0.14, 0.06);
  }
  let chair = 0;
  for (const [dz, back] of CHAIR_ROWS) {
    for (const dxs of CHAIR_STEPS) {
      b.as(`chair.${chair++}`);
      const x = TABLE.x + dxs;
      const z = TABLE.z + dz;
      for (const [lx, lz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) P(MAT.wood, x + lx, 0, z + lz, 0.1, 0.8, 0.1);
      P(MAT.wood, x, 0.8, z, 0.9, 0.08, 0.9);
      B(MAT.weave, x, 0.88, z, 0.74, 0.04, 0.74, 2, 2);
      for (const e of [-0.4, 0.4]) P(MAT.wood, x + e, 0.88, z + back * 0.4, 0.1, 1.3, 0.1);
      for (const y of [1.4, 1.85]) P(MAT.wood, x, y, z + back * 0.4, 0.7, 0.18, 0.06);
      P(MAT.copper, x, 2.18, z + back * 0.4, 0.9, 0.04, 0.12);
    }
  }

  /* ---------- the chest by the east wall, its lock to the room ---------- */
  b.as("chest");
  b.chest(9.6, 5.2, false, 1);

  /* ---------- the two barrels in the south-west corner: wood, iron hoops, a lid; a cat sits on the first ---------- */
  b.as("barrels");
  const barrels: Body[] = BARRELS.map(([x, z]) => ({ shape: "round", at: [x, 0, z], radius: BARREL.hoopWide, height: BARREL_TOP }));
  const flats: FlatShape[] = BARRELS.flatMap(([x, z]) => {
    const disc = (y: number, radius: number, facing: 1 | -1): FlatShape => ({ shape: "disc", at: [x, y, z], radius, inner: 0, facing: [facing] });
    const half = BARREL.half;
    return [
      disc(half, BARREL.lowerTop, 1),
      disc(half, BARREL.upperR, -1),
      disc(half * 2, BARREL.upperTop, 1),
      ...BARREL.hoopHeights.flatMap((y) => {
        const r = y === half ? BARREL.hoopWide : BARREL.hoop;
        return [disc(y - BARREL.hoopLower + BARREL.hoopTall, r, 1), disc(y - BARREL.hoopLower, r, -1)];
      }),
      disc(BARREL.lidAt + BARREL.lidTall, BARREL.lid, 1),
      disc(BARREL.lidAt, BARREL.lid, -1),
    ];
  });
  b.custom(() => makeBarrels(), barrels, { flats });

  /* ---------- the three cats: one lies in a loaf by the stove, one sits on a barrel, one sits by the east wall ---------- */
  b.as("cats");
  // the cats are no solids: the hero walks through an animal and does not push it (the owner's word of 22.12.2026)
  // (each looks along x before its turn, the round ones along z)
  if (lookMode() === "new")
    b.custom(() => roundAnimals(CATS.map((c) => ({ ...(c.coat === "cream" ? CREAM_CAT : WHITE_CAT), pose: c.sits ? "sit" : "lie", at: [c.x, c.y, c.z], turn: Math.PI / 2 + c.turn, scale: CAT_SIZE }))), "none");
  else b.custom(() => makeCats(), "none");
}

/** how large the round cats of the kitchen are against those outside */
const CAT_SIZE = 0.8;
