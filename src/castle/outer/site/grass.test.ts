import { describe, expect, it } from "vitest";
import { GRASS, PLATFORM_LAWN, grassMask, growsAt, type GrassGround } from "@/world/grass";
import { castleOf } from "../castle/assemble";
import { createOuterCastle } from "../castle/castle";
import { MOAT_WATER, PART_IDS } from "../castle/data";
import { CASTLE_AT } from "../place";
import { BRIDGES, GRASS_LAWN, LAWN, LIFTED_BY, RIVER } from "./data";
import { sitePlan } from "./scatter";
import { createSite } from "./site";

/**
 * the blades of grass of the world round the castle (world/grass.ts): they grow on the site's lawn, and not on the river, the path, the bridges, the benches, the moat, or the stones the
 * castle lays on the ground. the site and the castle tell the world so (`grass` of a guest); the world makes its picture of the grass from what they say.
 */

const ground = (guest: { grass?(): GrassGround }): GrassGround => {
  const said = guest.grass?.();
  if (!said) throw new Error("the guest says nothing of its grass");
  return said;
};
const maskOf = (...said: GrassGround[]) => grassMask([PLATFORM_LAWN, ...said.flatMap((s) => s.lawns)], said.flatMap((s) => s.bare));
const middle = (r: { x0: number; x1: number; z0: number; z1: number }): [number, number] => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];

describe("The grass round the castle", () => {
  const plan = sitePlan();
  const site = createSite(plan);
  const castle = createOuterCastle(castleOf());
  const now = () => maskOf(ground(site), ground(castle));

  it("grows on the site's lawn, away from what stands on it", () => {
    const mask = now();
    // the wood west of the path, and the lawn east of the camp: open lawn
    for (const [x, z] of [[-30, -15], [35, -60]]) expect(growsAt(mask, x, z), `${x},${z}`).toBe(true);
  });

  it("does not grow in the river, on the path of tiles, on a bridge or under a bench", () => {
    const mask = now();
    for (const r of RIVER) expect(growsAt(mask, ...middle(r)), `river ${JSON.stringify(r)}`).toBe(false);
    for (const [x, z] of plan.cells) expect(growsAt(mask, x, z), `path ${x},${z}`).toBe(false);
    for (const b of BRIDGES) expect(growsAt(mask, (b.x[0] + b.x[1]) / 2, (b.z[0] + b.z[1]) / 2), `bridge ${b.name}`).toBe(false);
    for (const b of plan.benches) expect(growsAt(mask, b.seat.at[0], b.seat.at[2]), "bench").toBe(false);
  });

  it("keeps its margin: no blade stands within the margin of a tile of the path", () => {
    const mask = now();
    for (const [x, z] of plan.cells) expect(growsAt(mask, x + 0.5 + GRASS.margin - 0.05, z), `by the path at ${x},${z}`).toBe(false);
  });

  it("does not grow on the castle's stones or in its moat once they are built, and grows there before", () => {
    castle.setBuilt([]);
    site.setBuilt([]);
    expect(growsAt(now(), CASTLE_AT.x, CASTLE_AT.z)).toBe(true);
    castle.setBuilt(PART_IDS);
    site.setBuilt(PART_IDS);
    expect(PART_IDS).toContain(LIFTED_BY);
    const after = now();
    // the middle of the court stands on the terrace; the moat's water lies all round it
    expect(growsAt(after, CASTLE_AT.x, CASTLE_AT.z)).toBe(false);
    for (const r of MOAT_WATER) {
      const [x, z] = middle(r);
      expect(growsAt(after, CASTLE_AT.x + x, CASTLE_AT.z + z), `moat ${JSON.stringify(r)}`).toBe(false);
    }
    // the ground well off the castle is lawn still
    expect(growsAt(after, -30, -15)).toBe(true);
  });

  it("lays its lawn of grass over the whole walk and past it, the village's ground with it (the village keeps it off its paths: src/lib/villageGrass.test.ts)", () => {
    const lawn = ground(site).lawns[0];
    expect(ground(site).lawns).toEqual([GRASS_LAWN]);
    for (const r of LAWN) expect(lawn.x0 <= r.x0 && lawn.x1 >= r.x1 && lawn.z0 <= r.z0 && lawn.z1 >= r.z1, JSON.stringify(r)).toBe(true);
    // the village south of the platform, to the plots of sand and past them
    expect(growsAt(now(), -24, 30)).toBe(true);
    expect(growsAt(now(), 20, 55)).toBe(true);
  });

  it("gives the world the same ground while nothing changes, so the picture of the grass is not made again", () => {
    castle.setBuilt(PART_IDS);
    const was = ground(castle);
    expect(ground(castle)).toBe(was);
    expect(ground(site)).toBe(ground(site));
    castle.setBuilt(PART_IDS);
    expect(ground(castle)).toBe(was);
    castle.setBuilt([]);
    expect(ground(castle)).not.toBe(was);
    expect(ground(castle).bare).toEqual([]);
  });
});
