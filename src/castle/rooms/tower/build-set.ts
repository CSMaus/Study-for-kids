import type { Builder } from "../../kit/builder";
import type { Body, Vec3 } from "../../types";
import { LANTERN, LANTERNS, MOON_MODEL, SEXTANT, lanternTop, makeLanterns, makeMoonPhases, makeSextantArc, moonHeight } from "./build-extras";
import { MOON_BALLS, MAT, TEXTURES } from "./pictures";

/**
 * the set of the chest, "Обсерватория", placed with the builder (the prototype's group "из сундука"): the sextant on its tripod on the platform of the telescope,
 * a ladder against the scroll rack, the model of the phases of the moon over the door (seven balls on a brass arch), four star lanterns that hang from the dome,
 * and a rug with stars between the door and the model of the planets. what the prototype's group held, with the numbers it has.
 */

/** the legs of the tripod: how far each foot stands from the top, along x and z */
const TRIPOD: readonly (readonly [number, number])[] = [[-0.3, -0.3], [0.3, -0.3], [0, 0.36]];
const PLATFORM_TOP = 0.6;
/** the ladder: where its foot and its top are, how far apart its two rails, and the rungs between */
const LADDER = { foot: [7.3, 0, 3.6] as Vec3, top: [8.2, 4.3] as const, rail: 0.36, rungs: 6, spacing: 7.2 };
/** the box the tripod and its sextant fill, and the box the leaning ladder fills */
const SEXTANT_BODY: Body = { shape: "box", min: [SEXTANT.x - 0.36, PLATFORM_TOP, SEXTANT.z - 0.36], max: [SEXTANT.x + 0.36, 2.4, SEXTANT.z + 0.4] };
const LADDER_BODY: Body = { shape: "box", min: [7.25, 0, 3.2], max: [8.3, 4.35, 4] };

export function buildSet(b: Builder): void {
  const P = b.box.bind(b);
  const xw = b.X(0) + 0.5;
  b.into("set");

  /* ---------- the sextant on the platform: a tripod, an arc, two brass arms and a sight ---------- */
  b.as("sextant");
  const { x: sx, z: sz, top } = SEXTANT;
  P(MAT.brass, sx, top, sz, 0.1, 0.1, 0.1);
  for (const [dx, dz] of TRIPOD) b.bar(MAT.smooth, [sx, top, sz], [sx + dx, PLATFORM_TOP, sz + dz], 0.06);
  b.bar(MAT.brass, [sx, 2.05, sz], [sx - 0.26, 1.62, sz], 0.03);
  b.bar(MAT.brass, [sx, 2.05, sz], [sx + 0.26, 1.62, sz], 0.03);
  b.bar(MAT.brass, [sx - 0.2, 2.2, sz], [sx + 0.36, 2.34, sz], 0.05);
  b.custom((three) => makeSextantArc(three), [SEXTANT_BODY]);

  /* ---------- the ladder against the scroll rack: two rails of wood, six brass rungs ---------- */
  b.as("ladder");
  const [fx, , fz] = LADDER.foot;
  for (const o of [-LADDER.rail, LADDER.rail]) b.bar(MAT.smooth, [fx, 0, fz + o], [LADDER.top[0], LADDER.top[1], fz + o], 0.1);
  for (let i = 1; i <= LADDER.rungs; i++) {
    const t = i / LADDER.spacing;
    const along = fx + (LADDER.top[0] - fx) * t;
    b.bar(MAT.brass, [along, LADDER.top[1] * t, fz - LADDER.rail], [along, LADDER.top[1] * t, fz + LADDER.rail], 0.06);
  }
  b.custom((three) => new three.Group(), [LADDER_BODY]);

  /* ---------- the model of the phases of the moon over the door: seven balls on an arch of brass ---------- */
  b.as("moon-model");
  for (let k = 0; k < MOON_BALLS; k++) {
    const z = MOON_MODEL.first + k;
    const y = moonHeight(k);
    b.bar(MAT.brass, [xw + 0.06, y, z], [xw + 0.42, y, z], 0.04);
    if (k < MOON_BALLS - 1) b.bar(MAT.brass, [xw + 0.1, y, z], [xw + 0.1, moonHeight(k + 1), z + 1], 0.05);
  }
  b.custom((three) => makeMoonPhases(three), "none");

  /* ---------- the star lanterns: a chain from the dome, a star that turns, a halo ---------- */
  b.as("lanterns");
  LANTERNS.forEach(([x, z], i) => {
    const y = lanternTop(i);
    b.bar(MAT.brassDark, [x, y, z], [x, LANTERN.ceiling, z], 0.03);
    b.halo(x, y - 0.3, z);
  });
  b.custom((three) => makeLanterns(three), "none");

  /* ---------- the rug with stars, between the door and the model of the planets ---------- */
  b.as("rug");
  b.carpet(TEXTURES.rug, 3, 3, -5.9, 0.03, 0, 0);
}
