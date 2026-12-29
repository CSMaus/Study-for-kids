import { describe, expect, it, vi } from "vitest";
import { emptyProgress } from "@/lessons/engine";
import { ANNEX_IDS } from "@/castle/ids";
import { stateAt } from "@/castle/walk/access";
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
    expect(all.map((p) => p.place)).toEqual(["dragons", "sea"]);
    for (const { place: name, land } of all) {
      const at = landOn(place, land.x, land.z);
      expect(at, name).not.toBeNull();
      expect(Math.hypot(at!.x - land.x, at!.z - land.z), name).toBeLessThan(1);
      expect(Math.abs(at!.floor), name).toBeLessThan(0.6);
    }
  });
});
