import { describe, expect, it } from "vitest";
import { castleOf } from "@/castle/outer/castle/assemble";
import { createOuterCastle } from "@/castle/outer/castle/castle";
import { PART_IDS } from "@/castle/outer/castle/data";
import { sitePlan } from "@/castle/outer/site/scatter";
import { createSite } from "@/castle/outer/site/site";
import { emptyProgress } from "@/lessons/engine";
import { PLATFORM_LAWN, bareOf, grassMask, growsAt, type GrassGround } from "@/world/grass";
import { describe as describePicture, type PlotWord } from "@/world/vocabulary";
import { walkVillage } from "./sandboxYard";
import { BUILD_PLOTS, VILLAGE_HOUSES, roadTiles, squareTiles } from "./villageMap";

/**
 * the blades of grass in the village of the walk (the owner, 23.12.2026: "where is the grass between the houses and on the way to the sandbox?"): the site of the castle lays the lawn of
 * the grass over the whole walk (castle/outer/site/data.ts, GRASS_LAWN), and the village's picture keeps it off its roads, its square, its houses and its plots of sand
 */

const ground = (guest: { grass?(): GrassGround }): GrassGround => {
  const said = guest.grass?.();
  if (!said) throw new Error("the guest says nothing of its grass");
  return said;
};

describe("The grass of the village", () => {
  const site = createSite(sitePlan());
  const castle = createOuterCastle(castleOf());
  castle.setBuilt(PART_IDS);
  site.setBuilt(PART_IDS);
  const picture = walkVillage(emptyProgress(), false);
  const bare = bareOf(describePicture(picture).items, picture.filter((w): w is PlotWord => w.word === "plot"));
  const mask = grassMask([PLATFORM_LAWN, ...ground(site).lawns, ...ground(castle).lawns], [...bare, ...ground(site).bare, ...ground(castle).bare]);
  /** the points of a stretch of ground where grass grows */
  const grassIn = (x0: number, x1: number, z0: number, z1: number): number => {
    let n = 0;
    for (let x = x0; x <= x1; x += 0.5) for (let z = z0; z <= z1; z += 0.5) if (growsAt(mask, x, z)) n++;
    return n;
  };

  it("does not grow on the roads, the square, the houses or the plots of sand", () => {
    for (const [x, z] of roadTiles()) expect(growsAt(mask, x, z), `road ${x},${z}`).toBe(false);
    for (const [x, z] of squareTiles()) expect(growsAt(mask, x, z), `square ${x},${z}`).toBe(false);
    for (const p of BUILD_PLOTS) expect(growsAt(mask, (p.x[0] + p.x[1]) / 2, (p.z[0] + p.z[1]) / 2), `sand ${p.id}`).toBe(false);
    for (const h of VILLAGE_HOUSES) expect(growsAt(mask, h.at[0], h.at[1]), `house ${h.id}`).toBe(false);
  });

  it("grows between the houses and by the road to the sandbox, beyond the platform", () => {
    // west of the square: between the villager's house, the house of multiplication and the road of the west
    expect(grassIn(-32, -14, 20, 32)).toBeGreaterThan(100);
    // beside the road of the south, from the square to the lane in front of the sand
    expect(grassIn(2, 6, 21, 33)).toBeGreaterThan(40);
    expect(grassIn(-6, -2, 21, 33)).toBeGreaterThan(40);
  });
});
