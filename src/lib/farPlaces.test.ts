import { describe, expect, it, vi } from "vitest";
import { emptyProgress } from "@/lessons/engine";
import { ANNEX_IDS } from "@/castle/ids";
import { CAVE_WAY } from "@/castle/burrow/ids";
import { MINE_STANDS, inMineMouth } from "@/castle/outer/dragons/mine";
import { stateAt } from "@/castle/walk/access";
import { canStand, cellOfNode, centreX, centreZ, reach } from "@/castle/walk/grid";
import { landOn } from "@/castle/walk/session";
import { worldPlace } from "@/castle/walk/world";
import { farPlaces } from "./atlasPlaces";
import { walkVillage } from "./sandboxYard";

// the new look from the start: the world decides what is in it once, when it is loaded
vi.mock("@/look/mode", async (real) => ({ ...(await real<typeof import("@/look/mode")>()), lookMode: () => "new" }));

/** the settlement of the dragons and the sea, where the whole map of the atlas takes the hero */
describe("the places past the village", () => {
  it("set the hero down where it is told, on the ground, before the gate of the dragons and on the beach", () => {
    const place = worldPlace({ picture: walkVillage(emptyProgress(), false), state: stateAt(20, ANNEX_IDS, true) });
    const all = farPlaces();
    expect(all.map((p) => p.place)).toEqual(["mine", "dragons", "sea"]);
    for (const { place: name, land } of all) {
      const at = landOn(place, land.x, land.z);
      expect(at, name).not.toBeNull();
      expect(Math.hypot(at!.x - land.x, at!.z - land.z), name).toBeLessThan(1);
      // (the mine is on the yard up in the mountain)
      expect(Math.abs(at!.floor - (name === "mine" ? MINE_STANDS.floor : 0)), name).toBeLessThan(0.6);
    }
  });

  it("let the hero walk from the yard into the mouth of the mine, where the key takes it into the cave, and set it down before the mouth when it comes out", () => {
    const place = worldPlace({ picture: walkVillage(emptyProgress(), false), state: stateAt(20, ANNEX_IDS, true) });
    const { land } = farPlaces().find((p) => p.place === "mine")!;
    const from = landOn(place, land.x, land.z)!;
    expect(inMineMouth(from.x, from.z, from.floor)).toBe(false);
    const c = place.cells;
    const been = reach(c, from);
    let mouth = 0;
    for (const node of been) {
      const n = cellOfNode(node);
      if (inMineMouth(centreX(c, n), centreZ(c, n), MINE_STANDS.floor)) mouth++;
    }
    expect(mouth).toBeGreaterThan(8);
    const out = place.spawns[CAVE_WAY];
    expect(Math.abs(out.floor - MINE_STANDS.floor)).toBeLessThan(0.6);
    expect(canStand(c, out.x, out.z, out.floor)).toBe(true);
    expect(inMineMouth(out.x, out.z, out.floor)).toBe(false);
  });
});
