import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import { hs } from "../../kit/hash";
import type { Body, FlatShape } from "../../types";
import { TROUGH, makeBarrel, makeCrystal, makeFloor, makeGems, makeRoof, makeStraw, makeTrace, makeTrough, makeTrunk } from "./build-parts";
import { apart, type Slab } from "./build-apart";
import { makeDragon, makeHemisphereLight, makeSky, warmDragon, warmSky } from "./build-live";
import { RADIUS, RIM, TOWER, data } from "./data";
import * as C from "./palette";
import { MAT } from "./pictures";

/**
 * the nest, placed with the builder (the prototype's "гнездо дракона"): the open round floor on the top of the tower of large slabs, the parapet two blocks high with
 * a merlon at every other place and a gap in the east with the marks of fire and claws, the oval of logs in three layers with straw in it where the dragon lies, the
 * little tower with a stair in the north-west whose doorway is fogged, four braziers, two banners by the gap, the crystal on its pedestal, a handful of gleaming things
 * at the north edge of the nest, the wide stone trough on its slab before the place where the dragon lays its head with a wooden bucket by it, crates and barrels by
 * the little tower, bales of straw and a stock of logs. everything is there at once: the nest has no chest. the dragon, the sky and the light are made in build-live.ts.
 * the prototype's numbers are kept; the names of the things are new.
 */

const { w: GW, h: GH } = data.grid;
const MERLONS = 44;
const BODY_OFF = { body: false } as const;

/** the layers of logs of the rim: how many, how high they lie, where the ring begins, how large it is */
const RIM_LAYERS: readonly (readonly [number, number, number, number])[] = [
  [56, 0, 0, 1],
  [48, 0.5, 0.07, 0.94],
  [28, 1.0, 0.03, 0.89],
];
/** stones that fell at the gap; two stood in the trough (the prototype's were at 23.4, -2.6 and 20.9, -3.9) and are moved a block or two, and one stood in the bales (it was at -9, 19.4) */
const RUBBLE_INSIDE: readonly (readonly [number, number, number, number, number])[] = [
  [22.2, 3.1, 0.9, 0.7, 1.1],
  [24.4, -2.2, 1.2, 0.8, 0.9],
  [24.4, -4.2, 0.7, 0.5, 0.8],
];
const RUBBLE_OUTSIDE: readonly (readonly [number, number, number, number, number])[] = [
  [-21.6, -11.2, 1.5, 1, 1.3],
  [-9, 18, 1.2, 0.8, 1.5],
  [13.6, -13, 1.6, 1.1, 1.2],
  [16.8, 10, 1.1, 0.7, 1.3],
];
const BRAZIERS: readonly (readonly [number, number])[] = [
  [15, 16.5],
  [16, -15.5],
  [-17, 16.5],
  [-20, -12],
];
const CRATES: readonly (readonly [number, number, number, number])[] = [
  [-7.6, 0, -20.6, 1.7],
  [-5.6, 0, -21.2, 1.5],
  [-6.8, 1.7, -20.8, 1.3],
];
const BALES: readonly (readonly [number, number, number, number, number])[] = [
  [-10.4, 19.6, 2.2, 1.2, 1.4],
  [-8.2, 20.9, 1.4, 1.2, 2.2],
  [-9.6, 20.2, 2, 1, 1.3],
];
const LOG_STOCK: readonly (readonly [number, number, number, number])[] = [
  [5.4, 0, -21.6, 3.2],
  [5.5, 0, -22.5, 3],
  [5.3, 0.62, -22.05, 3.1],
  [9, 0, -20.6, 2.6],
  [9.1, 0, -21.45, 2.8],
];
const BARRELS: readonly (readonly [number, number])[] = [
  [-2.8, -21.8],
  [-1.1, -22.5],
];
const GLEAM = { x: 4, z: -11.8 };
const COINS: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [0.5, 0, 0.3],
  [-0.4, 0, 0.4],
  [0.2, 0, -0.5],
  [-0.5, 0, -0.3],
  [0.1, 0.12, 0.1],
  [0.5, 0.12, -0.2],
  [-0.2, 0.12, 0.35],
  [0.15, 0.24, 0],
];
const CRYSTAL = { x: 20.6, z: 11.6 };
/** the gap in the parapet: the guard that keeps one from falling lies along its line */
const GAP = { from: 26, to: 28, half: 5, high: 3 };

export function build(b: Builder): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const STONE = M.stone;
  const GOLD = M.goldPlain;
  const IRON = M.iron;

  /* ---------- the floor, the trunk of the tower and what is round it ---------- */
  b.into("always").as("floor");
  const floorFlat: FlatShape = { shape: "disc", at: [0, 0, 0], radius: RADIUS + 1.3, inner: 0, facing: [1] };
  b.custom(makeFloor, "none", { flats: [floorFlat] });
  b.as("trunk");
  b.custom(makeTrunk, "none");
  b.as("surround");
  b.custom(makeSky, "none", { warm: warmSky });
  b.custom(makeHemisphereLight, "none");

  /* ---------- the parapet: two blocks high, a merlon at every other place, in the east a gap with a low edge ---------- */
  b.as("parapet");
  for (let gx = 0; gx < GW; gx++)
    for (let gy = 0; gy < GH; gy++) {
      if (data.floor(gx, gy)) continue;
      let near = false;
      for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) if (data.floor(gx + da, gy + db)) near = true;
      if (!near) continue;
      const x = X(gx);
      const z = Z(gy);
      const an = Math.atan2(z, x);
      const gap = x > 0 && Math.abs(z) < 4.6;
      if (gap) {
        P(STONE, x, -0.2, z, 1, 0.62, 1, BODY_OFF);
        continue;
      }
      P(STONE, x, -0.2, z, 1, 2.2, 1);
      if (Math.floor(((an + Math.PI) / (Math.PI * 2)) * MERLONS) % 2 === 0) P(STONE, x, 2, z, 1, 1, 1);
    }
  // nobody falls through the gap: a body lies along the line of the parapet there, and is not seen
  b.as("gap-guard");
  const guard: Body = { shape: "box", min: [GAP.from, 0, -GAP.half], max: [GAP.to, GAP.high, GAP.half] };
  b.custom((three) => new three.Group(), [guard]);
  b.as("rubble");
  for (const q of RUBBLE_INSIDE) P(STONE, q[0], 0, q[1], q[2], q[3], q[4]);
  for (const q of RUBBLE_OUTSIDE) P(STONE, q[0], 0, q[1], q[2], q[3], q[4]);

  /* ---------- the rim of the nest: an oval of logs in three layers, low enough to step over ---------- */
  b.as("rim");
  const laid: Slab[] = [];
  RIM_LAYERS.forEach(([count, y, phase, size], li) => {
    for (let k = 0; k < count; k++) {
      const a = (k / count + phase) * Math.PI * 2;
      const h = hs(k, 300 + li);
      const h2 = hs(k, 320 + li);
      const sc = size + (h - 0.5) * 0.05;
      const tx = -Math.sin(a) * RIM.rx;
      const tz = Math.cos(a) * RIM.rz;
      const len = 2.2 + h2 * 1.3;
      const th = 0.62 + h * 0.3;
      const along = Math.abs(tx) > Math.abs(tz);
      const sx = along ? len : th;
      const sz = along ? th : len;
      const high = 0.5 + h * 0.34;
      const x = RIM.x + Math.cos(a) * RIM.rx * sc;
      const z = Math.sin(a) * RIM.rz * sc;
      const low = y + h2 * 0.12;
      const slab = apart(laid, { min: [x - sx / 2, low, z - sz / 2], max: [x + sx / 2, low + high, z + sz / 2] });
      laid.push(slab);
      P(k % 3 ? MAT.logA : MAT.logB, (slab.min[0] + slab.max[0]) / 2, slab.min[1], (slab.min[2] + slab.max[2]) / 2, sx, high, sz, BODY_OFF);
    }
  });
  b.as("straw");
  b.custom(makeStraw, "none");

  /* ---------- the little tower with the stair in the north-west ---------- */
  b.as("tower");
  const tx0 = TOWER.x;
  const tz0 = TOWER.z;
  B(STONE, tx0 - 1.75, 0, tz0, 1.5, 6, 4, 1.5, 6);
  B(STONE, tx0 + 1.75, 0, tz0, 1.5, 6, 4, 1.5, 6);
  B(STONE, tx0, 4.6, tz0, 2, 1.4, 4, 2, 1.4);
  B(STONE, tx0, 0, tz0 - 1.7, 2, 4.6, 0.6, 2, 4.6);
  P(GOLD, tx0, 4.52, tz0 + 2.03, 2, 0.08, 0.06);
  P(GOLD, tx0, 6, tz0, 5.2, 0.1, 4.2);
  b.custom(makeRoof, "none");
  // the doorway shows a light fog, as every open doorway of the castle does; it leads to the gallery of the vestibule
  b.as("open.gallery-nest");
  b.fog(tx0, 2.3, tz0 + 1.2, 2, 4.6, 0, C.DOOR_FOG);

  /* ---------- the marks of fire and claws at the gap ---------- */
  b.as("marks");
  b.custom(makeTrace, "none", { flats: [{ shape: "rect", axis: "y", facing: [1], at: 0.02, a: [17.5, 26.5], b: [-4.5, 4.5] }] });

  /* ---------- the dragon: the clock the room turns, the dragon with what brings it to the time ---------- */
  b.as("dragon");
  b.custom(makeDragon, "none", { warm: warmDragon });

  /* ---------- four braziers with a fire each ---------- */
  BRAZIERS.forEach(([x, z], n) => {
    b.as(`brazier-${n}`);
    P(IRON, x, 0, z, 1.3, 0.18, 1.3);
    P(IRON, x, 0.18, z, 0.8, 0.14, 0.8);
    P(IRON, x, 0.32, z, 0.28, 1.6, 0.28);
    P(IRON, x, 1.92, z, 1, 0.2, 1);
    P(IRON, x, 2.12, z, 1.6, 0.4, 1.6);
    P(GOLD, x, 2.52, z, 1.72, 0.1, 1.72);
    P(M.fire, x, 2.62, z, 1.16, 0.4, 1.16, BODY_OFF);
    P(M.fire2, x, 2.96, z, 0.8, 0.4, 0.8, BODY_OFF);
    P(M.fire2, x - 0.08, 3.3, z + 0.06, 0.5, 0.34, 0.5, BODY_OFF);
    P(M.fire3, x, 2.74, z, 0.54, 0.8, 0.54, BODY_OFF);
    P(M.fire3, x + 0.1, 3.5, z - 0.06, 0.26, 0.34, 0.26, BODY_OFF);
    b.halo(x, 3.3, z);
    b.halo(x, 3.3, z);
  });

  /* ---------- two banners by the gap ---------- */
  for (const e of [-1, 1]) {
    const x = 24.2;
    const z = e * 6.6;
    b.as(`banner-${e}`);
    P(STONE, x, 0, z, 0.9, 0.3, 0.9);
    P(IRON, x, 0.3, z, 0.22, 9.2, 0.22);
    P(GOLD, x, 9.5, z, 0.4, 0.4, 0.4);
    P(IRON, x, 8.7, z + e * 1, 0.12, 0.12, 2, BODY_OFF);
    P(MAT.cloth, x, 4.9, z + e * 1.1, 0.08, 3.8, 1.6, BODY_OFF);
    // the gold line hangs a hair lower than the cloth, so their undersides do not lie in one plane
    P(GOLD, x, 4.88, z + e * 1.1, 0.1, 0.16, 1.62, BODY_OFF);
    P(GOLD, x, 6.6, z + e * 1.1, 0.1, 0.5, 0.5, BODY_OFF);
  }

  /* ---------- the supplies by the little tower: crates, barrels, bales of straw, a stock of logs ---------- */
  b.as("crates");
  for (const c of CRATES) B(MAT.crate, c[0], c[1], c[2], c[3], c[3], c[3], 1, 1);
  BARRELS.forEach(([x, z], n) => {
    b.as(`barrel-${n}`);
    b.custom(() => makeBarrel(x, z), [{ shape: "round", at: [x, 0, z], radius: 0.84, height: 1.9 }], { flats: [{ shape: "disc", at: [x, 1.92, z], radius: 0.66, inner: 0, facing: [1] }] });
  });
  // the bales stand at the south edge: they go with the south wall when the camera of the fly-round is far to the south
  b.into("always", "s");
  BALES.forEach((h, i) => {
    b.as(`bale-${i}`);
    B(MAT.straw, h[0], i === 2 ? 1.2 : 0, h[1], h[2], h[3], h[4], 2, 1);
    if (i < 2) {
      P(MAT.logA, h[0], 0.3, h[1], h[2] + 0.04, 0.08, h[4] + 0.04);
      P(MAT.logA, h[0], 0.8, h[1], h[2] + 0.04, 0.08, h[4] + 0.04);
    }
  });
  b.into("always");
  b.as("logstock");
  LOG_STOCK.forEach((l, i) => P(i % 2 ? MAT.logA : MAT.logB, l[0], l[1], l[2], l[3], 0.6 + i * 0.012, 0.72 + i * 0.01));

  /* ---------- the trough: a wide stone bowl on a slab before the place where the dragon lays its head, a bucket by it ---------- */
  b.as("trough");
  const bucket: Body = { shape: "round", at: [TROUGH.x + 1.2, 0, TROUGH.z - 3.4], radius: 0.52, height: 0.8 };
  const bowl: Body = { shape: "round", at: [TROUGH.x, 0, TROUGH.z], radius: 2.9, height: 1.5 };
  b.custom(makeTrough, [bowl, bucket], {
    flats: [
      { shape: "disc", at: [TROUGH.x, 1.42, TROUGH.z], radius: 2.6, inner: 0, facing: [1] },
      { shape: "disc", at: [TROUGH.x, 1.48, TROUGH.z], radius: 2.4, inner: 0, facing: [1] },
    ],
  });

  /* ---------- the fire crystal on its pedestal at the gap ---------- */
  b.as("crystal");
  P(STONE, CRYSTAL.x, 0, CRYSTAL.z, 1.2, 0.26, 1.2);
  B(M.flute, CRYSTAL.x, 0.26, CRYSTAL.z, 0.8, 1, 0.8, 1, 1);
  B(M.gold, CRYSTAL.x, 1.26, CRYSTAL.z, 1, 0.14, 1, 2, 1);
  b.halo(CRYSTAL.x, 2.1, CRYSTAL.z);
  b.halo(CRYSTAL.x, 2.1, CRYSTAL.z);
  b.custom(makeCrystal, "none", { spin: 0.5 });

  /* ---------- a handful of gleaming things at the north edge of the nest: coins, a goblet, two shining stones ---------- */
  b.as("gleam");
  COINS.forEach((q, i) => P(i % 3 ? GOLD : M.gold, GLEAM.x + q[0] * 1.1, 0.05 + q[1], GLEAM.z + q[2] * 1.1, 0.5, 0.12, 0.5, BODY_OFF));
  P(GOLD, GLEAM.x + 1.3, 0.05, GLEAM.z + 0.2, 0.36, 0.08, 0.36, BODY_OFF);
  P(GOLD, GLEAM.x + 1.3, 0.13, GLEAM.z + 0.2, 0.1, 0.4, 0.1, BODY_OFF);
  P(GOLD, GLEAM.x + 1.3, 0.53, GLEAM.z + 0.2, 0.44, 0.4, 0.44, BODY_OFF);
  b.halo(GLEAM.x, 0.7, GLEAM.z);
  b.custom(makeGems, "none");

  /* ---------- the lights of the nest ---------- */
  b.as("lights");
  b.light(6, 5, 6, C.LIGHT_HALL, 30, 0.9);
  b.light(15, 4, 16.5, C.LIGHT_EMBER, 26, 0.9);
  b.light(-20, 4, -12, C.LIGHT_EMBER, 26, 0.8);
}
