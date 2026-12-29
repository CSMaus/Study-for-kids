import { describe, expect, it } from "vitest";
import { emptyProgress } from "@/lessons/engine";
import { previewState } from "@/castle/state/preview";
import { atlasPlaces, farPlaces } from "./atlasPlaces";
import { atlasScene } from "./atlasScene";
import { ANNEX_IDS } from "@/castle/ids";
import { stateAt } from "@/castle/walk/access";
import { canStand } from "@/castle/walk/grid";
import { worldPlace } from "@/castle/walk/world";
import { pageOf, signNear, signsOf } from "./castleSigns";
import { SANDBOX_SIGN, SANDBOX_STAND, walkVillage } from "./sandboxYard";
import { VILLAGE_LAND } from "./villageMap";

/** the settlement of the dragons and the sea are in the new look only (farPlaces.test.ts); the tests are run in the old one */
describe("the places past the village", () => {
  it("are not there in the old look", () => {
    expect(farPlaces()).toEqual([]);
  });
});

/** the atlas takes the hero to the square, the sandbox and the camp of the village, and not to the houses (the owner's word of 23.12.2026) */
describe("the beacons of the village's page", () => {
  const progress = emptyProgress();
  const scene = atlasScene({ state: previewState("built"), here: null, progress, hero: null, pressable: true, places: true });
  const spots = scene.village.spots ?? [];

  it("are the square, the sandbox and the camp, and no house", () => {
    expect(spots.map((s) => s.id)).toEqual(["to-square", "to-sandbox", "to-camp"]);
  });

  it("each has a point to set the hero down at: the square, the camp and the sign of the sandbox, never its page", () => {
    const camp = atlasPlaces().find((p) => p.kind === "camp");
    expect(camp?.land && Number.isFinite(camp.land.x) && Number.isFinite(camp.land.z)).toBe(true);
    for (const spot of spots) {
      const to = atlasPlaces().find((p) => p.place === spot.place);
      expect(to, spot.id).toBeTruthy();
    }
    const square = atlasPlaces().find((p) => p.kind === "square");
    expect(square?.land).toMatchObject({ x: VILLAGE_LAND[0], z: VILLAGE_LAND[1] });
    const sandbox = atlasPlaces().find((p) => p.kind === "sandbox");
    expect(sandbox?.land).toEqual({ x: SANDBOX_STAND.x, z: SANDBOX_STAND.z, yaw: SANDBOX_STAND.toSign });
    // the page of the sandbox is its sign's, and the sign's only
    const sign = signsOf(progress).find((s) => s.kind === "sandbox");
    expect(sign && pageOf(sign)).toEqual({ to: "/sandbox" });
  });

  it("set the hero down at the sign of the sandbox on ground it can stand on, looking at the board, with the sign's line at once", () => {
    const land = atlasPlaces().find((p) => p.kind === "sandbox")!.land;
    const place = worldPlace({ picture: walkVillage(progress, false), state: stateAt(20, ANNEX_IDS, true) });
    expect(canStand(place.cells, land.x, land.z, 0)).toBe(true);
    // the sign is the one the hero is at, from where it is set down
    expect(signNear(signsOf(progress), land.x, land.z, land.yaw)?.kind).toBe("sandbox");
    // it looks at the board: the way to the sign is straight ahead (the walk looks along (sin, cos) of its yaw)
    const far = Math.hypot(SANDBOX_SIGN[0] - land.x, SANDBOX_SIGN[1] - land.z);
    expect(((SANDBOX_SIGN[0] - land.x) * Math.sin(land.yaw) + (SANDBOX_SIGN[1] - land.z) * Math.cos(land.yaw)) / far).toBeCloseTo(1, 5);
  });

  it("are not drawn when the page gives no way to go", () => {
    const still = atlasScene({ state: previewState("built"), here: null, progress, hero: null, pressable: false, places: false });
    expect(still.village.spots).toEqual([]);
  });
});
