import { describe, expect, it } from "vitest";
import { recordRoom } from "./kit/builder";
import { loadRoom } from "./rooms/registry";
import { createSurfaces, roomPatches, surfaceAt, surfaceOfMaterial, worldPatches, type Patch } from "./surface";

describe("What is underfoot", () => {
  it("is read from the name of a material: wood, grass, a carpet, and nothing for the rest", () => {
    expect(surfaceOfMaterial("kit.plank")).toBe("wood");
    expect(surfaceOfMaterial("library.plankA")).toBe("wood");
    expect(surfaceOfMaterial("soil")).toBe("grass");
    expect(surfaceOfMaterial("kit.velvet")).toBe("carpet");
    expect(surfaceOfMaterial("kit.floorA")).toBeNull();
    expect(surfaceOfMaterial("pave")).toBeNull();
  });

  it("is the patch at the sole: a rug over its floor, the dais and not the floor under it, the floor beside them", () => {
    const patches: Patch[] = [
      { x0: -10, x1: 10, z0: -10, z1: 10, top: 0, surface: "stone" },
      { x0: -2, x1: 2, z0: -2, z1: 2, top: 0.03, surface: "carpet" },
      { x0: 4, x1: 8, z0: 4, z1: 8, top: 0.5, surface: "wood" },
      { x0: -10, x1: 10, z0: -10, z1: 10, top: 6, surface: "wood" },
    ];
    expect(surfaceAt(patches, 0, 0, 0, "grass")).toBe("carpet");
    expect(surfaceAt(patches, 3, 0, 0, "grass")).toBe("stone");
    expect(surfaceAt(patches, 6, 6, 0.5, "grass")).toBe("wood");
    expect(surfaceAt(patches, 6, 6, 0, "grass")).toBe("stone");
    expect(surfaceAt(patches, 0, 0, 6, "grass")).toBe("wood");
    expect(surfaceAt(patches, 30, 0, 0, "grass")).toBe("grass");
    // the height is not known: the lowest that is there, and what lies on it
    expect(surfaceAt(patches, 0, 0, undefined, "grass")).toBe("carpet");
    expect(surfaceAt(patches, 6, 6, undefined, "grass")).toBe("stone");
  });

  it("finds the carpet of the throne room on its floor of stone", async () => {
    const room = await loadRoom("throne");
    const items = recordRoom(room).items;
    const rug = items.find((i) => i.kind === "carpet");
    expect(rug?.kind).toBe("carpet");
    if (rug?.kind !== "carpet") return;
    const patches = roomPatches(items, [rug.layer]);
    expect(surfaceAt(patches, rug.at[0], rug.at[2], rug.at[1] - 0.03, "stone")).toBe("carpet");
    expect(surfaceAt(patches, rug.at[0] + rug.size[0] / 2 + 1.5, rug.at[2], 0, "stone")).toBe("stone");
  });

  it("finds the planks of the library, and its rug only when the chest has given it", async () => {
    const room = await loadRoom("library");
    const items = recordRoom(room).items;
    const rug = items.find((i) => i.kind === "carpet");
    expect(rug?.layer).toBe("set");
    if (rug?.kind !== "carpet") return;
    const [x, , z] = rug.at;
    expect(surfaceAt(roomPatches(items, ["always"]), x + 3, z + 3, 0, "stone")).toBe("wood");
    expect(surfaceAt(roomPatches(items, ["always", "set", "finds"]), x + 3, z + 3, 0, "stone")).toBe("carpet");
  });

  it("is grass in the world and stone or wood on what the castle is built of", async () => {
    const patches = worldPatches();
    expect(patches.length).toBeGreaterThan(10);
    expect(surfaceAt(patches, -2, -9, 0, "grass")).toBe("grass");
    expect(new Set(patches.map((p) => p.surface)).has("stone")).toBe(true);
    const surfaces = createSurfaces();
    // a place that is not ready yet answers with what it is by default
    expect(surfaces.at("world", -2, -9, 0)).toBe("grass");
    expect(surfaces.at("throne", 0, 0, 0)).toBe("stone");
    await surfaces.prepare("world", { layers: ["always"], built: null });
    expect(surfaces.at("world", -2, -9, 0)).toBe("grass");
  });
});
