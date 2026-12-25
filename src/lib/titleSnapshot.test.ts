import { describe, expect, it } from "vitest";
import type { Picture } from "@/world/vocabulary";
import { SIZE_STEP, TITLE_SNAPSHOT_VERSION, sceneVersion, snapshotKey, type SnapshotInputs } from "./titleSnapshot";

const village: Picture = [{ kind: "block", at: [0, 0, 0], material: "stone", key: "a" }] as unknown as Picture;
const grown: Picture = [...village, { kind: "block", at: [1, 0, 0], material: "stone", key: "b" }] as unknown as Picture;
const base: SnapshotInputs = { scene: "a", picture: village, night: false, width: 1280, height: 800, ratio: 1, band: "younger" };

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

  it("changes with the village, the night, the size of the window, the density of pixels and the band", () => {
    const keys = [
      snapshotKey(base),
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
