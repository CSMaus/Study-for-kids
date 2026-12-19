import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";

/**
 * the finds of the music room, placed with the builder: the music box on a stone in the east, and the shelf of three bells on the west wall, whose bells
 * shine from within.
 */

const BOX = { x: 7, z: -4.3 };
const SHELF = { z: -4.2, wall: -9 };
/** the bells: where each hangs along the shelf, and how wide it is */
const BELLS: readonly (readonly [number, number])[] = [[-0.48, 0.3], [0, 0.38], [0.48, 0.26]];

export function buildFinds(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);
  const GOLD = M.goldPlain;
  b.into("finds");

  /* ---------- the music box: a stone, a casket of flute pattern with a gold band and an ivory lid, a pink glass key, a halo ---------- */
  b.as("music-box");
  const { x, z } = BOX;
  P(M.stone, x, 0, z, 0.9, 0.2, 0.9);
  B(M.flute, x, 0.2, z, 0.6, 0.8, 0.6, 1, 1);
  B(M.gold, x, 1, z, 0.8, 0.12, 0.8, 2, 1);
  B(M.ivory, x, 1.12, z, 0.6, 0.3, 0.5, 1, 0.5);
  P(GOLD, x, 1.42, z, 0.64, 0.04, 0.54);
  P(M.pinkGlow, x, 1.46, z, 0.16, 0.2, 0.16);
  P(GOLD, x + 0.36, 1.2, z, 0.1, 0.06, 0.06);
  b.halo(x, 1.6, z);

  /* ---------- the shelf of three bells on the west wall: a board with a gold edge, two brackets, three gold bells that shine pink from within ---------- */
  b.as("bells");
  const w = SHELF.wall;
  const vz = SHELF.z;
  P(M.wood, w + 0.24, 2.6, vz, 0.4, 0.08, 1.5);
  P(GOLD, w + 0.45, 2.6, vz, 0.04, 0.1, 1.54);
  P(GOLD, w + 0.1, 2.3, vz - 0.5, 0.12, 0.3, 0.08);
  P(GOLD, w + 0.1, 2.3, vz + 0.5, 0.12, 0.3, 0.08);
  for (const [along, width] of BELLS) {
    const bz = vz + along;
    P(GOLD, w + 0.26, 2.68, bz, width, width * 0.9, width);
    P(GOLD, w + 0.26, 2.68 + width * 0.9, bz, width * 0.5, 0.08, width * 0.5);
    P(GOLD, w + 0.26, 2.76 + width * 0.9, bz, 0.06, 0.1, 0.06);
    P(M.pinkGlow, w + 0.26 + width / 2 + 0.005, 2.72, bz, 0.02, width * 0.4, width * 0.5);
    b.halo(w + 0.4, 2.85, bz);
  }
}
