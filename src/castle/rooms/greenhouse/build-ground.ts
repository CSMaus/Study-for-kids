import type { Builder } from "../../kit/builder";
import { hs } from "../../kit/hash";
import { M } from "../../kit/materials";
import type { PlantKey } from "./pictures";
import { MAT } from "./pictures";
import { GRID_H, GRID_W, SOIL_TOP, groundOf, onIsland, pathDistance } from "./layout";
import type { Crown, Sprite } from "./parts";

/**
 * the ground of the greenhouse, placed with the builder (the prototype's floor and the planting): paving of two shades in a chequer on the paths, gravel under
 * the beds, a bed of soil with a low stone edge on every side that meets a path, and the plants: low ones by the path, bushes and ferns further, tall leaves by
 * the glass, a tree here and there along the north and south walls, and six palms. the plants are sprites, handed to the one drawing that stands them on
 * crossed squares; a tree's trunk and a palm's trunk are boxes.
 *
 * the soil and the edge are steps of the kit: low enough to walk over, so the beds are no walls and no pockets, and the walker is lifted on them.
 */

/** what grows, by layer: the plants of the beds, the trees' crowns and the pots are there at once; the hanging baskets come with the set */
export type Planting = Record<"always" | "set", { sprites: Sprite[]; crowns: Crown[] }>;

const STEP = { step: true } as const;
/** the edge of a bed: 0.14 thick, 0.36 high, its middle 0.46 from the middle of the cell; its ends reach 0.53 along the side where an edge goes on, 0.5 where not */
const EDGE_THICK = 0.14;
const EDGE_HIGH = 0.36;
const EDGE_SET = 0.46;
const EDGE_LONG = 0.53;
const EDGE_SHORT = 0.5;
const EDGES: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** the palms: where, and how high */
const PALMS: readonly (readonly [number, number, number])[] = [
  [-5.6, 0, 3.6],
  [1.2, -5.2, 3.4],
  [-10.6, -3.4, 2.8],
  [-10.6, 3.4, 3],
  [7.4, -5.4, 3.4],
  [7.2, 5.2, 3],
];

export function ground(b: Builder, plants: Planting): void {
  const X = (gx: number) => b.X(gx);
  const Z = (gy: number) => b.Z(gy);
  const P = b.box.bind(b);
  const sprite = (key: PlantKey, x: number, y: number, z: number, width: number, height: number) => plants.always.sprites.push({ key, x, y, z, width, height });

  b.into("always").as("floor");
  for (let gx = 0; gx < GRID_W; gx++) {
    for (let gy = 0; gy < GRID_H; gy++) {
      const kind = groundOf(gx, gy);
      if (kind) P(kind === "path" ? ((gx + gy) & 1 ? MAT.slabA : MAT.slabB) : MAT.gravel, X(gx), -1, Z(gy));
    }
  }

  b.as("bed");
  for (let gx = 0; gx < GRID_W; gx++) {
    for (let gy = 0; gy < GRID_H; gy++) {
      if (groundOf(gx, gy) !== "bed") continue;
      P(MAT.soil, X(gx), 0, Z(gy), 1, 0.25, 1, STEP);
      for (const [dx, dz] of EDGES) {
        if (groundOf(gx + dx, gy + dz) !== "path") continue;
        // the edge runs along the side of the cell; each end reaches 0.03 into the next cell only where an edge goes on there (so no gap shows between two),
        // and stops at the side of the cell where it does not: two edges meeting at a corner, or an edge ending at a wall, never share the plane of an end
        const [ax, az] = dx ? [0, 1] : [1, 0];
        const goes = (s: number) => groundOf(gx + ax * s, gy + az * s) === "bed" && groundOf(gx + ax * s + dx, gy + az * s + dz) === "path";
        const lo = goes(-1) ? EDGE_LONG : EDGE_SHORT;
        const hi = goes(1) ? EDGE_LONG : EDGE_SHORT;
        const mid = (hi - lo) / 2;
        P(M.stone, X(gx) + dx * EDGE_SET + ax * mid, 0, Z(gy) + dz * EDGE_SET + az * mid, dx ? EDGE_THICK : lo + hi, EDGE_HIGH, dz ? EDGE_THICK : lo + hi, STEP);
      }
    }
  }

  // the planting: what grows in a cell depends on how far the path is, and a hash of the cell moves it a little
  b.as("tree");
  for (let gx = 0; gx < GRID_W; gx++) {
    for (let gy = 0; gy < GRID_H; gy++) {
      if (groundOf(gx, gy) !== "bed") continue;
      const x = X(gx);
      const z = Z(gy);
      const near = pathDistance(gx, gy);
      const r = hs(gx * 3 + 1, gy * 5 + 2);
      const r2 = hs(gx + 17, gy + 31);
      const jx = (r - 0.5) * 0.5;
      const jz = (r2 - 0.5) * 0.5;
      if (onIsland(gx, gy)) {
        sprite(r > 0.5 ? "fern" : "bush", x + jx, SOIL_TOP, z + jz, 1.1, 0.9 + r2 * 0.3);
        if (r2 > 0.6) sprite("grass", x - jx, SOIL_TOP, z - jz, 0.7, 0.6);
      } else if (near === 1) {
        sprite(r < 0.4 ? "fern" : r < 0.7 ? "grass" : r < 0.86 ? "pinkFlowers" : "whiteFlowers", x + jx, SOIL_TOP, z + jz, 0.8, 0.6 + r2 * 0.2);
        sprite(r2 < 0.5 ? "grass" : "seed", x - jx * 1.2, SOIL_TOP, z - jz * 1.3, 0.6, 0.5);
      } else if (near === 2) {
        sprite(r < 0.45 ? "bush" : r < 0.8 ? "fern" : "big", x + jx, SOIL_TOP, z + jz, 1.3 + r2 * 0.3, 1.1 + r * 0.5);
        if (r2 > 0.5) sprite("fern", x - jx, SOIL_TOP, z - jz, 0.9, 0.8);
      } else if ((gy === 1 || gy === GRID_H - 2) && gx % 4 === 2) {
        // a tree: a thin trunk and two crowns of leaves, one over the other
        P(MAT.wood, x, SOIL_TOP, z, 0.2, 1.9, 0.2);
        plants.always.crowns.push({ x, y: 2.1, z, size: 1.5, repeat: 2 }, { x: x + 0.05, y: 3.2, z: z - 0.04, size: 1, repeat: 1.4 });
      } else {
        sprite("big", x + jx, SOIL_TOP, z + jz, 1.9 + r * 0.5, 2 + r2 * 0.8);
        if (r > 0.55) sprite("bush", x - jx, SOIL_TOP, z - jz * 0.5, 1.3, 1.2);
      }
    }
  }

  // the palms: a trunk of five boxes that narrow and lean a little each way, and two crossed squares of fronds on the top
  b.as("palm");
  for (const [x, z, h] of PALMS) {
    for (let k = 0; k < 5; k++) P(MAT.wood, x + (k % 2 ? 0.03 : -0.03), SOIL_TOP + (k * h) / 5, z, 0.24 - k * 0.02, h / 5, 0.24 - k * 0.02);
    sprite("palm", x, SOIL_TOP + h - 0.5, z, 3.4, 1.8);
    sprite("palm", x + 0.02, SOIL_TOP + h - 0.2, z + 0.02, 2.6, 1.4);
  }
}
