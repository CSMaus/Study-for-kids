import { describe, expect, it } from "vitest";
import { emptyProgress } from "@/lessons/engine";
import { previewState } from "@/castle/state/preview";
import { atlasPlaces } from "./atlasPlaces";
import { atlasScene } from "./atlasScene";
import { pageOf, signsOf } from "./castleSigns";
import { VILLAGE_LAND } from "./villageMap";

/** the atlas takes the hero to the square, the sandbox and the camp of the village, and not to the houses (the owner's word of 23.12.2026) */
describe("the beacons of the village's page", () => {
  const progress = emptyProgress();
  const scene = atlasScene({ state: previewState("built"), here: null, progress, hero: null, pressable: true, places: true });
  const spots = scene.village.spots ?? [];

  it("are the square, the sandbox and the camp, and no house", () => {
    expect(spots.map((s) => s.id)).toEqual(["to-square", "to-sandbox", "to-camp"]);
  });

  it("each has a place to take the hero to: the square and the camp a point to stand at, the sandbox its page", () => {
    const camp = atlasPlaces().find((p) => p.kind === "camp");
    expect(camp?.land && Number.isFinite(camp.land.x) && Number.isFinite(camp.land.z)).toBe(true);
    for (const spot of spots) {
      const to = atlasPlaces().find((p) => p.place === spot.place);
      expect(to, spot.id).toBeTruthy();
    }
    const square = atlasPlaces().find((p) => p.kind === "square");
    expect(square?.land).toMatchObject({ x: VILLAGE_LAND[0], z: VILLAGE_LAND[1] });
    const sandbox = atlasPlaces().find((p) => p.kind === "sandbox");
    expect(sandbox?.land).toBeNull();
    const sign = signsOf(progress).find((s) => s.kind === "sandbox");
    expect(sign && pageOf(sign)).toEqual({ to: "/sandbox" });
  });

  it("are not drawn when the page gives no way to go", () => {
    const still = atlasScene({ state: previewState("built"), here: null, progress, hero: null, pressable: false, places: false });
    expect(still.village.spots).toEqual([]);
  });
});
