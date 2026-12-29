import { describe, expect, it } from "vitest";
import type { Picture } from "@/world/vocabulary";
import { SIZE_STEP, TITLE_SNAPSHOT_VERSION, lookDistance, sceneVersion, snapshotKey, villageOf, type Look, type SnapshotInputs } from "./titleSnapshot";

const village: Picture = [{ kind: "block", at: [0, 0, 0], material: "stone", key: "a" }] as unknown as Picture;
const grown: Picture = [...village, { kind: "block", at: [1, 0, 0], material: "stone", key: "b" }] as unknown as Picture;
const base: SnapshotInputs = { scene: "a", mode: "new", picture: village, night: false, width: 1280, height: 800, ratio: 1, band: "younger" };

describe("The key of the kept title picture", () => {
  it("is the same for the same inputs", () => {
    expect(snapshotKey(base)).toBe(snapshotKey({ ...base, picture: [...village] }));
  });

  it("carries the version of the picture", () => {
    expect(snapshotKey(base).startsWith(`v${TITLE_SNAPSHOT_VERSION}-`)).toBe(true);
  });

  it("changes with the code that draws the picture", () => {
    expect(snapshotKey({ ...base, scene: "b" })).not.toBe(snapshotKey(base));
  });

  it("gives the code that draws the picture a version from the text of its files, the same each time it is asked", async () => {
    const one = await sceneVersion("ignored in development");
    expect(one).toMatch(/^[0-9a-z]+$/);
    expect(one).not.toBe("unknown");
    expect(await sceneVersion("ignored in development")).toBe(one);
  });

  it("changes with the look of the game, the village, the night, the size of the window, the density of pixels and the band", () => {
    const keys = [
      snapshotKey(base),
      snapshotKey({ ...base, mode: "classic" }),
      snapshotKey({ ...base, picture: grown }),
      snapshotKey({ ...base, night: true }),
      snapshotKey({ ...base, width: 844, height: 390 }),
      snapshotKey({ ...base, width: 1280 + SIZE_STEP * 2 }),
      snapshotKey({ ...base, height: 800 - SIZE_STEP * 2 }),
      snapshotKey({ ...base, ratio: 2 }),
      snapshotKey({ ...base, band: "middle" }),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("stays the same for a window a few points larger: it falls in the same step", () => {
    expect(snapshotKey({ ...base, width: 1282, height: 801 })).toBe(snapshotKey(base));
  });
});

describe("The nearest kept title picture", () => {
  const wide: Look = { mode: "new", night: false, width: 1280, height: 800, ratio: 1, village: villageOf(village, "younger") };

  it("is never of the other night", () => {
    expect(lookDistance({ ...wide, night: true }, wide)).toBeNull();
  });

  it("is never of the other look of the game, nor one kept before the look was told", () => {
    expect(lookDistance({ ...wide, mode: "classic" }, wide)).toBeNull();
    expect(lookDistance({ ...wide, mode: undefined }, wide)).toBeNull();
  });

  it("is the same look first, then the same shape of window, then the same village", () => {
    const same = lookDistance(wide, wide) as number;
    const otherVillage = lookDistance({ ...wide, village: villageOf(grown, "younger") }, wide) as number;
    const larger = lookDistance({ ...wide, width: 1440, height: 900 }, wide) as number;
    const phone = lookDistance({ ...wide, width: 844, height: 390, ratio: 2 }, wide) as number;
    expect(same).toBe(0);
    expect(otherVillage).toBeGreaterThan(same);
    expect(larger).toBeGreaterThan(same);
    // a window of another shape is farther than one of another village or size
    expect(phone).toBeGreaterThan(otherVillage);
    expect(phone).toBeGreaterThan(larger);
  });

  it("tells villages and bands apart", () => {
    expect(villageOf(village, "younger")).toBe(villageOf([...village], "younger"));
    expect(villageOf(grown, "younger")).not.toBe(villageOf(village, "younger"));
    expect(villageOf(village, "middle")).not.toBe(villageOf(village, "younger"));
  });
});
