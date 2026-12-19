import type { Builder } from "../../kit/builder";
import { M } from "../../kit/materials";
import type { Body, FlatShape } from "../../types";
import { PIE, PIE_CAKE, PIE_HONEY, capsOf, roundBody } from "./layout";
import { makePie } from "./parts";
import { MAT } from "./pictures";

/**
 * the finds of the kitchen: a pair of golden scales on a pedestal of stone and fluted ivory, with a pan of jam and a pan of honey hanging from the beam, and a pie
 * with stars on a small table of wood, which shines (a halo over it). the prototype's numbers are kept; the names of the things are new.
 */

/** the scales: where the pedestal stands, and the beam, the pans and their chains, as the prototype hung them */
const SCALES = { x: 8.4, z: -2.2 } as const;
const BEAM = { from: [-0.62, 2.1], to: [0.62, 2.26], thick: 0.06 } as const;
const CHAINS: readonly (readonly [number, number, number])[] = [
  [-0.6, 2.1, 1.6],
  [0.6, 2.25, 1.76],
];
const CHAIN_THICK = 0.025;

export function buildFinds(b: Builder): void {
  const P = b.box.bind(b);
  const B = b.boxRepeat.bind(b);

  b.into("finds").as("scales");
  const { x, z } = SCALES;
  P(M.stone, x, 0, z, 0.9, 0.2, 0.9);
  B(M.flute, x, 0.2, z, 0.6, 0.9, 0.6, 1, 1);
  B(M.gold, x, 1.1, z, 0.8, 0.12, 0.8, 2, 1);
  P(M.goldPlain, x, 1.22, z, 0.3, 0.06, 0.3);
  P(M.goldPlain, x, 1.28, z, 0.08, 1, 0.08);
  P(M.pinkGlow, x, 2.28, z, 0.14, 0.14, 0.14);
  [-0.6, 0.6].forEach((o, i) => {
    const lift = i ? 0.1 : -0.06;
    P(M.goldPlain, x + o, 1.62 + lift, z, 0.44, 0.05, 0.44);
    P(i ? MAT.honey : MAT.jam, x + o, 1.67 + lift, z, 0.2, 0.16, 0.2);
  });
  b.bar(M.goldPlain, [x + BEAM.from[0], BEAM.from[1], z], [x + BEAM.to[0], BEAM.to[1], z], BEAM.thick);
  for (const [o, top, bottom] of CHAINS) b.bar(M.goldPlain, [x + o, top, z], [x + o, bottom, z], CHAIN_THICK);

  b.as("pie");
  P(MAT.wood, PIE.x, 0, PIE.z, 0.9, 0.1, 0.9);
  B(MAT.wood, PIE.x, 0.1, PIE.z, 0.2, 0.9, 0.2, 1, 2);
  P(MAT.top, PIE.x, 1, PIE.z, 1, 0.08, 1);
  b.halo(PIE.x, 1.6, PIE.z);
  // the pie, its honey and its four stars: round, so it names its body and the faces of its two discs
  const bodies: Body[] = [roundBody(PIE_CAKE, PIE_HONEY.y + PIE_HONEY.h - PIE_CAKE.y - PIE_CAKE.h)];
  const flats: FlatShape[] = [...capsOf(PIE_CAKE), ...capsOf(PIE_HONEY)];
  b.custom(() => makePie(), bodies, { flats });
}
