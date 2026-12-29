import { describe, expect, it } from "vitest";
import { ANNEX_IDS } from "@/castle/ids";
import { TY } from "@/castle/outer/castle/data";
import { RIVER } from "@/castle/outer/site/data";
import { stateAt } from "@/castle/walk/access";
import { PET_SPOTS, petGround, petYards } from "@/castle/walk/pets";
import { worldPlace } from "@/castle/walk/world";
import { emptyProgress } from "@/lessons/engine";
import { insideRects } from "@/world/guest";
import { spawnPets, stepPet } from "@/world/pets";
import { makeRng } from "@/world/rng";
import { BUILD_PLOTS } from "./build/ground";
import { walkVillage } from "./sandboxYard";
import { villageGates } from "./villageMap";

/** the cats and rabbits that are stroked, in the village as the child walks it: every one finds a home, and none goes into the water, a yard, a plot or the way to a door */

const STAGES_ALL = 20;
const SECONDS = 90;
const DT = 1 / 30;

describe("The animals of the village that are stroked", () => {
  const progress = emptyProgress();
  const picture = walkVillage(progress, false, false);
  const place = worldPlace({ picture, state: stateAt(STAGES_ALL, ANNEX_IDS, true), gates: villageGates(progress) });
  const free = petGround(() => place, () => picture);
  const pets = spawnPets(PET_SPOTS, makeRng(1), free);

  it("all find a home: eight rabbits and five cats in the village, two rabbits by the river, two cats in the court of the castle that is built", () => {
    expect(pets.filter((p) => !p.placed)).toEqual([]);
    expect(pets.filter((p) => p.floor === TY).map((p) => p.kind)).toEqual(["cat", "cat"]);
  });

  it("have no home in the court of a castle that is not built, and stand nowhere", () => {
    const bare = worldPlace({ picture, state: stateAt(0, [], false) });
    const none = spawnPets(PET_SPOTS, makeRng(1), petGround(() => bare, () => picture));
    expect(none.filter((p) => p.floor === TY).some((p) => p.placed)).toBe(false);
    expect(none.filter((p) => p.floor === 0).every((p) => p.placed)).toBe(true);
  });

  it("roam for a minute and a half and never stand in the water, in a yard of a house, on a plot the child builds on, or in the way to a door", () => {
    const yards = petYards(picture, 0);
    const plots = BUILD_PLOTS.map((p) => ({ x0: p.x[0], x1: p.x[1], z0: p.z[0], z1: p.z[1] }));
    const rng = makeRng(4);
    let now = pets;
    let moved = 0;
    for (let t = 0; t < SECONDS; t += DT) {
      now = now.map((p) => stepPet(p, DT, null, rng, free).pet);
      for (const p of now) {
        expect(insideRects(RIVER, p.x, p.z), `${p.kind} ${p.id} in the river`).toBe(false);
        expect(insideRects(yards, p.x, p.z), `${p.kind} ${p.id} in a yard`).toBe(false);
        expect(insideRects(plots, p.x, p.z), `${p.kind} ${p.id} on a plot`).toBe(false);
        expect(place.gates?.some((g) => Math.hypot(g.at[0] - p.x, g.at[2] - p.z) < 1), `${p.kind} ${p.id} at a door`).toBe(false);
      }
    }
    now.forEach((p, k) => {
      if (Math.hypot(p.x - pets[k].x, p.z - pets[k].z) > 1) moved++;
    });
    expect(moved).toBeGreaterThan(pets.length / 2);
  });
});
