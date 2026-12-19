import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import type { Body, FlatShape } from "../../types";
import { BENCH_Z, POOL } from "./data";
import type { Planting } from "./build-ground";
import { PADS, POOL_FLATS, POOL_SCALE, makeFountain, makeKettle } from "./parts";
import { MAT, type PlantKey } from "./pictures";

/**
 * what stands in the greenhouse at once besides the plants, placed with the builder: the pool with its two-bowl fountain on the island, two benches on the
 * ring path that face it, the work table in the east end with its pots, a kettle, a pot shelf and a bag, the pots on the floor, and the chest. the prototype's
 * numbers are kept; the names of the things are new.
 */

/** the work table: its middle, in the south-east corner */
const TABLE = { x: 11.1, z: 4.8 };
const KETTLE_RISE = 0.85;

/** the pots on the table: along the table, how large, and what grows in it */
const TABLE_POTS: readonly (readonly [number, number, PlantKey])[] = [
  [-0.9, 0.3, "seed"],
  [-0.4, 0.24, "seed"],
  [0.1, 0.3, "pinkFlowers"],
];
/** the pots on the floor by the table: x, z, how large, and what grows in it (none for the two empty ones) */
const FLOOR_POTS: readonly (readonly [number, number, number, PlantKey | null])[] = [
  [9.6, 6.3, 0.4, "seed"],
  [10.2, 6.4, 0.34, "fern"],
  [9.5, 5.6, 0.3, null],
  [9.9, 5.7, 0.3, null],
];

export function furniture(b: Builder, plants: Planting): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const WOOD = MAT.wood;
  const GOLD = M.goldPlain;
  /** a pot of clay with a rim, its foot at y; `sz` is its width. the rim is as high as the prototype's, or a little more where that would leave its top within 0.01 of the top of the pot (the smallest pot) */
  const pot = (x: number, y: number, z: number, sz: number) => {
    P(MAT.terra, x, y, z, sz, sz * 0.9, sz);
    P(MAT.terra, x, y + sz * 0.7, z, sz + 0.07, Math.max(sz * 0.24, sz * 0.2 + 0.012), sz + 0.07);
  };
  const grows = (key: PlantKey, x: number, y: number, z: number, width: number, height: number) => plants.always.sprites.push({ key, x, y, z, width, height });

  /* ---------- the pool: a basin at the middle of the island, the column and two bowls, the pads on the water ---------- */
  b.into("always").as("pool");
  const basin: Body = { shape: "round", at: [POOL.x, 0, POOL.z], radius: POOL_FLATS.rimRadius, height: POOL_FLATS.rimTop };
  // the water lies above the rim of the basin, not at its level: the rim's top and the water's top are two planes, 0.02 apart
  const discs: FlatShape[] = [
    { shape: "disc", at: [POOL.x, POOL_FLATS.rimTop, POOL.z], radius: POOL_FLATS.rimRadius, inner: 0, facing: [1] },
    { shape: "disc", at: [POOL.x, POOL_FLATS.waterTop, POOL.z], radius: POOL_FLATS.waterRadius, inner: 0, facing: [1] },
    { shape: "disc", at: [POOL.x, POOL_FLATS.bowlWaterTop, POOL.z], radius: POOL_FLATS.bowlWaterRadius, inner: 0, facing: [1] },
    { shape: "disc", at: [POOL.x, POOL_FLATS.topWaterTop, POOL.z], radius: POOL_FLATS.topWaterRadius, inner: 0, facing: [1] },
    ...PADS.map((p): FlatShape => ({ shape: "disc", at: [POOL.x + p[0] * POOL_SCALE, POOL_FLATS.padTop, POOL.z + p[1] * POOL_SCALE], radius: POOL_FLATS.padRadius, inner: 0, facing: [1] })),
  ];
  b.custom(() => makeFountain(POOL.x, POOL.z), [basin], { flats: discs });

  /* ---------- two benches on the ring path, north and south of the pool, their backs away from it ---------- */
  [[-BENCH_Z, -1], [BENCH_Z, 1]].forEach(([z, f], n) => {
    b.as(`bench.${n}`);
    for (const [lx, lz] of [[-1.3, -0.3], [1.3, -0.3], [-1.3, 0.3], [1.3, 0.3]]) P(WOOD, POOL.x + lx, 0, z + lz, 0.14, 0.6, 0.14);
    B(WOOD, POOL.x, 0.6, z, 3, 0.12, 0.9, 1, 3);
    for (const e of [-1.3, 1.3]) P(WOOD, POOL.x + e, 0.72, z + f * 0.38, 0.14, 1, 0.14);
    B(WOOD, POOL.x, 1, z + f * 0.38, 2.46, 0.6, 0.08, 3, 1);
    P(GOLD, POOL.x, 1.72, z + f * 0.38, 2.9, 0.05, 0.16);
  });

  /* ---------- the work corner: a table for seedlings with pots and a copper kettle, a shelf of pots under it, pots on the floor, a bag ---------- */
  const { x: tx, z: tz } = TABLE;
  b.as("work-table");
  for (const [lx, lz] of [[-0.3, -1.2], [0.3, -1.2], [-0.3, 1.2], [0.3, 1.2]]) P(WOOD, tx + lx, 0, tz + lz, 0.12, 1.1, 0.12);
  B(WOOD, tx, 1.1, tz, 0.9, 0.1, 2.8, 1, 3);
  P(WOOD, tx, 0.4, tz, 0.7, 0.06, 2.5);
  for (const [dz, sz, key] of TABLE_POTS) {
    pot(tx, 1.2, tz + dz, sz);
    grows(key, tx, 1.2 + sz * 0.94, tz + dz, 0.5, 0.5);
  }
  pot(tx, 0.46, tz - 0.6, 0.36);
  pot(tx, 0.46, tz + 0.5, 0.3);
  // the kettle stands on the table, and its spout is a thin bar; the kettle is round, so it names its body
  const kettle: Body = { shape: "round", at: [tx, 1.2, tz + KETTLE_RISE], radius: 0.2, height: 0.36 };
  b.custom(() => makeKettle(tx, 1.2, tz + KETTLE_RISE), [kettle]);
  b.bar(MAT.copper, [tx, 1.4, tz + 1], [tx, 1.7, tz + 1.3], 0.06);

  b.as("pots");
  for (const [x, z, sz, key] of FLOOR_POTS) {
    pot(x, 0, z, sz);
    if (key) grows(key, x, sz * 0.94, z, 0.7, 0.6);
  }
  b.as("sack");
  P(MAT.cream, 9.7, 0, 3.4, 0.7, 0.46, 0.5);
  P(WOOD, 9.7, 0.46, 3.4, 0.3, 0.08, 0.24);

  /* ---------- the chest: by the east wall on the paving, its lock turned to the room (a quarter turn), no seat before it ---------- */
  b.as("chest");
  b.chest(10.9, -3.9, false, 1);
}
