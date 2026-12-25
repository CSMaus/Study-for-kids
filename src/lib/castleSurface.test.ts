import { describe, expect, it } from "vitest";
import { SURFACE_DEFAULT } from "@/castle/surface";
import { worldSurface } from "./castleSurface";
import { VILLAGE_HOUSES, roadTiles, squareTiles, yardPath } from "./villageMap";

const GRASS = SURFACE_DEFAULT.world;

describe("the sound under a step in the village", () => {
  it("is the path on a road, on the square and on the path of every yard, and the grass off them", () => {
    const [road] = roadTiles();
    const [tile] = squareTiles();
    expect(worldSurface(GRASS, road[0], road[1], 0)).toBe("path");
    expect(worldSurface(GRASS, tile[0], tile[1], 0)).toBe("path");
    for (const house of VILLAGE_HOUSES) {
      const [cell] = yardPath(house);
      expect(worldSurface(GRASS, cell[0], cell[1], 0)).toBe("path");
    }
    const paved = new Set([...roadTiles(), ...squareTiles()].map(([x, z]) => `${x},${z}`));
    const far = [-55, 60] as const;
    expect(paved.has(`${far[0]},${far[1]}`)).toBe(false);
    expect(worldSurface(GRASS, far[0], far[1], 0)).toBe(GRASS);
  });

  it("keeps what the castle's own blocks say, and is not the path on a porch or a rim over the tiles", () => {
    const [road] = roadTiles();
    expect(worldSurface("wood", road[0], road[1], 0)).toBe("wood");
    expect(worldSurface(GRASS, road[0], road[1], 1)).toBe(GRASS);
  });
});
