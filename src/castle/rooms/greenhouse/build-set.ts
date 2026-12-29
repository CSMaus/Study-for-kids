import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import { WHITE_RABBIT, roundAnimals } from "../../kit/roundAnimals";
import type { Body, FlatShape } from "../../types";
import { lookMode } from "@/look/mode";
import { TEA_X, TEA_Z } from "./data";
import { SOIL_TOP } from "./layout";
import type { Planting } from "./build-ground";
import { makeBell, makeGarden, makeSundial, makeTeaTable, makeVines, type Plane } from "./parts";
import { MAT } from "./pictures";

/**
 * the set of the chest, "Зимний сад", and the finds, placed with the builder. the set: a round tea table with two wicker chairs in the west nook, a white
 * arch over the aisle to the door with a vine on it, four lanterns hanging over the ring path, three hanging baskets, and two white rabbits on the paving.
 * the finds: a glowing flower under a glass bell on a pedestal, and a sundial on another.
 */

const ARCH_X = 8.2;
const ARCH_Z = 1.5;
/** the lanterns: where each hangs, over the ring path */
const LANTERNS: readonly (readonly [number, number])[] = [
  [-7, -3],
  [4, 3],
  [-7, 3],
  [4, -3],
];
/** the hanging baskets: where each hangs, over the beds */
const BASKETS: readonly (readonly [number, number])[] = [
  [-3, -5.6],
  [1, 5.6],
  [7.6, -4.6],
];
/** the rabbits: where each sits, and which way it looks along x */
const RABBITS: readonly (readonly [number, number, number])[] = [
  [4.9, 2.9, 1],
  [6.6, 0.2, -1],
];
/** the pedestal of the flower, and the pedestal of the sundial */
const FLOWER = { x: 4.9, z: -3.2 };
const SUNDIAL = { x: -7.9, z: 3.2 };

export function set(b: Builder, plants: Planting): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const IVORY = M.ivoryPlain;
  const GOLD = M.goldPlain;

  b.into("set");

  /* ---------- the tea table and its two chairs, in the west nook ---------- */
  b.as("tea-table");
  const post: Body = { shape: "round", at: [TEA_X, 0, 0], radius: 0.14, height: 0.9 };
  const top: Body = { shape: "round", at: [TEA_X, 0.9, 0], radius: 0.8, height: 0.08 };
  const topDisc: FlatShape = { shape: "disc", at: [TEA_X, 0.98, 0], radius: 0.8, inner: 0, facing: [1] };
  b.custom(() => makeTeaTable(TEA_X), [post, top], { flats: [topDisc] });
  [-TEA_Z, TEA_Z].forEach((o, n) => {
    const f = o > 0 ? 1 : -1;
    b.as(`chair.${n}`);
    B(MAT.wicker, TEA_X, 0, o, 0.9, 0.6, 0.9, 2, 1.4);
    B(MAT.wicker, TEA_X, 0.6, o + f * 0.37, 0.9, 1, 0.16, 2, 2);
    for (const e of [-0.39, 0.39]) B(MAT.wicker, TEA_X + e, 0.6, o - f * 0.08, 0.12, 0.4, 0.74, 0.4, 1);
    P(MAT.rose, TEA_X, 0.6, o - f * 0.06, 0.62, 0.1, 0.6);
  });

  /* ---------- the arch: two white posts and a bar over the aisle to the door, a vine on each side of each post ---------- */
  b.as("arch");
  for (const z of [-ARCH_Z, ARCH_Z]) P(IVORY, ARCH_X, SOIL_TOP, z, 0.2, 4, 0.2);
  P(IVORY, ARCH_X, 4.25, 0, 0.2, 0.2, 3.2);
  const vines: Plane[] = [-ARCH_Z, ARCH_Z].flatMap((z) => [
    { key: "vine" as const, x: ARCH_X + 0.11, y: 2.1, z, width: 1.3, height: 3.4, turn: Math.PI / 2 },
    { key: "vine" as const, x: ARCH_X - 0.11, y: 2.1, z, width: 1.3, height: 3.4, turn: -Math.PI / 2 },
  ]);
  const vineFlats: FlatShape[] = vines.map((p) => ({ shape: "rect", axis: "x", facing: [1, -1], at: p.x, a: [p.y - p.height / 2, p.y + p.height / 2], b: [p.z - p.width / 2, p.z + p.width / 2] }));
  b.custom(() => makeVines(vines), "none", { flats: vineFlats });

  /* ---------- four lanterns: a chain of iron and gold links, a gold cap, a shade that shines, a gold foot ---------- */
  LANTERNS.forEach(([lx, lz], n) => {
    b.as(`lantern.${n}`);
    for (let i = 0; i < 8; i++) P(i % 2 ? GOLD : M.iron, lx, 6.6 + i * 0.3, lz, i % 2 ? 0.06 : 0.1, 0.26, i % 2 ? 0.1 : 0.06);
    P(GOLD, lx, 6.5, lz, 0.5, 0.1, 0.5);
    P(MAT.shade, lx, 5.9, lz, 0.4, 0.6, 0.4);
    P(GOLD, lx, 5.8, lz, 0.5, 0.1, 0.5);
    b.halo(lx, 6.2, lz);
  });

  /* ---------- three hanging baskets: an iron chain, a wicker basket, a bush and a trailing plant in it ---------- */
  BASKETS.forEach(([bx, bz], n) => {
    b.as(`basket.${n}`);
    for (let k = 0; k < 6; k++) P(M.iron, bx, 7 + k * 0.3, bz, 0.05, 0.26, 0.05);
    B(MAT.wicker, bx, 6.4, bz, 0.8, 0.5, 0.8, 2, 1);
    plants.set.sprites.push({ key: "bush", x: bx, y: 6.86, z: bz, width: 1.1, height: 0.8 }, { key: "trail", x: bx, y: 4.9, z: bz, width: 1, height: 1.5 });
  });
  b.as("basket-plants");
  b.custom(() => makeGarden(plants.set.sprites, plants.set.crowns), "none");

  /* ---------- two white rabbits on the paving ---------- */
  // the rabbits are no solids: the hero walks through an animal and does not push it (the owner's word of 22.12.2026)
  const R = (mat: Parameters<typeof P>[0], x: number, y: number, z: number, sx: number, sy: number, sz: number) => P(mat, x, y, z, sx, sy, sz, { body: false });
  RABBITS.forEach(([x, z, f], n) => {
    b.as(`rabbit.${n}`);
    if (lookMode() === "new") {
      b.custom(() => roundAnimals([{ ...WHITE_RABBIT, at: [x, 0, z], turn: (f * Math.PI) / 2, scale: 0.85 }]), "none");
      return;
    }
    R(M.white, x, 0, z, 0.7, 0.4, 0.5);
    R(M.white, x + f * 0.3, 0.4, z, 0.36, 0.36, 0.4);
    for (const e of [-0.1, 0.1]) {
      R(M.white, x + f * 0.3, 0.76, z + e, 0.08, 0.34, 0.08);
      R(M.pink, x + f * 0.345, 0.8, z + e, 0.01, 0.24, 0.04);
      R(M.dark, x + f * 0.485, 0.56, z + e * 1.4, 0.01, 0.06, 0.06);
    }
    R(M.pink, x + f * 0.485, 0.48, z, 0.01, 0.06, 0.08);
    R(M.white, x - f * 0.4, 0.14, z, 0.1, 0.18, 0.18);
  });

  /* ---------- the finds ---------- */
  b.into("finds");
  {
    const { x, z } = FLOWER;
    b.as("flower");
    P(M.stone, x, 0, z, 0.9, 0.2, 0.9);
    B(M.flute, x, 0.2, z, 0.6, 0.8, 0.6, 1, 1);
    B(M.gold, x, 1, z, 0.8, 0.12, 0.8, 2, 1);
    P(MAT.pad, x, 1.12, z, 0.06, 0.5, 0.06);
    P(MAT.flowerGlow, x, 1.62, z, 0.24, 0.24, 0.24);
    P(MAT.pad, x + 0.1, 1.3, z, 0.16, 0.06, 0.08);
    b.halo(x, 1.8, z);
    b.halo(x, 1.8, z);
    // the glass bell and its knob stand inside the pedestal's footprint, over the flower: glass, no body
    b.custom(() => makeBell(x, 1.12, z), "none");
  }
  {
    const { x, z } = SUNDIAL;
    b.as("sundial");
    P(M.stone, x, 0, z, 0.9, 0.2, 0.9);
    B(M.flute, x, 0.2, z, 0.5, 0.8, 0.5, 1, 1);
    // the plate is round and wider than the column: it names its body, and its two flat tops (the stone and the gold on it) are named for the checks of faces
    const plate: Body = { shape: "round", at: [x, 1, z], radius: 0.6, height: 0.1 };
    const plateTop: FlatShape = { shape: "disc", at: [x, 1.1, z], radius: 0.6, inner: 0, facing: [1] };
    const goldTop: FlatShape = { shape: "disc", at: [x, 1.123, z], radius: 0.5, inner: 0, facing: [1] };
    b.custom(() => makeSundial(x, 1, z), [plate], { flats: [plateTop, goldTop] });
    b.bar(M.goldPlain, [x, 1.12, z + 0.3], [x, 1.6, z - 0.1], 0.05);
  }
}
