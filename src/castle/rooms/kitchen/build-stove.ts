import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import type { Body, FlatShape } from "../../types";
import { CAULDRON, KETTLE, LID, PAN_LINE, PAN_Z, PANS, POT, SOUP, capsOf, roundBody } from "./layout";
import { MAT } from "./pictures";
import { makeCookware, makeFire, makePans } from "./parts";

/**
 * the stove niche, placed with the builder: two brick posts, an iron plate on them, a back of dark iron, a stone floor with two logs and the fire between the
 * posts (the fire breathes: it is a thing of its own, parts.ts), and over it the hood: four white plastered tiers with a raised relief, each with a thin copper
 * edge, and under it an iron rail with four copper ladles. on the plate: a cauldron with soup, a pot, a kettle. there at once.
 */

/** how far the pans hang from the middle of the pan's plane: half the thickness of the disc */
const PAN_HALF = 0.035;

export function buildStove(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);

  // the posts, the plate on them with a thin copper edge along its front, the dark back and the stone floor of the fire
  b.into("always").as("stove");
  for (const x of [-7.9, -4.1]) B(MAT.brick, x, 0, -7.25, 1.8, 1.3, 1.5, 2, 1.3);
  P(M.iron, -6, 1.3, -7.2, 5.7, 0.14, 1.6);
  P(MAT.copper, -6, 1.44, -6.42, 5.7, 0.04, 0.04);
  P(M.dark, -6, 0, -7.93, 1.98, 1.28, 0.1);
  P(M.stone, -6, 0, -7.1, 1.98, 0.1, 1.5);

  // two logs on the stone, side by side and apart (they do not enter one another), and the fire over them
  b.as("logs");
  for (const [x, z] of [[-6.4, -7.2], [-5.6, -7.25]]) P(M.wood, x, 0.1, z, 0.3, 0.24, 1);
  b.as("fire");
  b.custom(() => makeFire(), "none");
  // two halos on one place, as the prototype lays them: the fire's glow is the stronger for it
  b.halo(-6, 0.8, -6.6);
  b.halo(-6, 0.8, -6.6);

  // the hood: four tiers of white plaster, narrower going up and farther into the wall, each with a thin copper edge a hair wider than the tier
  b.as("hood");
  const tiers: readonly (readonly [number, number, number, number, number, number, number, number])[] = [
    [5.2, -7.4, 5.6, 0.5, 1.2, 5.14, 0.06, 5.64],
    [5.7, -7.5, 4.8, 0.8, 1, 5.7, 0.04, 4.84],
    [6.5, -7.6, 4, 0.8, 0.8, 6.5, 0.04, 4.04],
    [7.3, -7.7, 3.2, 1, 0.6, 7.3, 0.04, 3.24],
  ];
  for (const [y, z, width, height, depth, edgeY, edgeHigh, edgeWide] of tiers) {
    B(MAT.hood, -6, y, z, width, height, depth, width, height);
    P(MAT.copper, -6, edgeY, z, edgeWide, edgeHigh, depth + 0.04);
  }

  // under the hood: an iron rail on two posts, four copper ladles hanging from it
  b.as("rail");
  P(M.iron, -6, 4.6, -6.9, 4.4, 0.06, 0.06);
  for (const x of [-7.6, -4.4]) P(M.iron, x, 4.66, -6.9, 0.06, 0.46, 0.06);
  for (const [x, length] of [[-7.2, 0.7], [-6.6, 0.9], [-5.4, 0.8], [-4.8, 0.6]]) {
    P(MAT.copper, x, 4.6 - length, -6.9, 0.05, length, 0.05);
    P(MAT.copper, x, 4.6 - length - 0.16, -6.9, 0.2, 0.16, 0.14);
  }

  // on the plate: the cauldron with its soup, the pot, the kettle with its lid, a spoon in the cauldron and the spout of the kettle
  b.as("cookware");
  const bodies: Body[] = [
    roundBody(CAULDRON, SOUP.y + SOUP.h - CAULDRON.y - CAULDRON.h),
    roundBody(POT),
    roundBody(KETTLE, LID.y + LID.h - KETTLE.y - KETTLE.h),
  ];
  const flats: FlatShape[] = [...capsOf(CAULDRON), ...capsOf(SOUP), ...capsOf(POT), ...capsOf(KETTLE), ...capsOf(LID)];
  b.custom(() => makeCookware(), bodies, { flats });

  // the pans on the copper rail over the chopping table
  b.as("pans");
  const pans: Body[] = PANS.map(([x, r]) => ({ shape: "box", min: [x - r, PAN_LINE - 2 * r, PAN_Z - PAN_HALF], max: [x + r, PAN_LINE, PAN_Z + PAN_HALF] }));
  b.custom(() => makePans(), pans);
}
