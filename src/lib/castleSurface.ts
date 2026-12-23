import { settingOf } from "@/castle/plan/setting";
import type { PartId } from "@/castle/outer/castle/data";
import { ROOM_DATA } from "@/castle/rooms/registry";
import { SURFACE_DEFAULT, createSurfaces, type Surface } from "@/castle/surface";
import { pathCells } from "@/castle/outer/site/route";
import { VILLAGE_HOUSES, roadTiles, squareTiles, yardPath } from "@/lib/villageMap";
import type { RoomId } from "@/castle/ids";
import { LAYERS } from "@/castle/types";
import { storedCastle } from "@/lib/castle";

/**
 * what is underfoot in a place of the walk, for the sound of a step (src/lib/castleAmbience.ts): the rules of the castle (src/castle/surface.ts) asked with the child's own castle, so a
 * rug that a chest has not given yet does not sound and a part that is not built is not walked on. it is brought when the sound is first allowed, so nothing of the castle is in the
 * pack of the page for it.
 */

export type PlaceSurfaces = {
  /** the hero came into a place, or what the place shows has changed (a chest was opened): its surfaces are made ready */
  enter(place: string): void;
  at(place: string, x: number, z: number, floor?: number): Surface;
};

/** a tile is under the foot when the sole is no higher than this over the ground (a tile is a tenth of a block; a step on a porch or a rim is not on the path) */
const ON_TILE = 0.3;
let tiles: Set<string> | null = null;
/** the cells of the world that are paved: the roads, the square and the paths of the yards of the village, and the path of tiles to the bridge (src/castle/outer/site/route.ts) */
function pavedCells(): Set<string> {
  if (tiles) return tiles;
  const cells: (readonly [number, number])[] = [...roadTiles(), ...squareTiles(), ...VILLAGE_HOUSES.flatMap(yardPath), ...pathCells()];
  tiles = new Set(cells.map(([x, z]) => `${x},${z}`));
  return tiles;
}

/** what is under a point of the world: the castle's own blocks first, then a paved cell of the village, else the grass */
export function worldSurface(under: Surface, x: number, z: number, floor: number | undefined): Surface {
  if (under !== SURFACE_DEFAULT.world || (floor ?? 0) > ON_TILE) return under;
  return pavedCells().has(`${Math.round(x)},${Math.round(z)}`) ? "path" : under;
}

export function createPlaceSurfaces(): PlaceSurfaces {
  const surfaces = createSurfaces();
  return {
    enter(place) {
      const state = storedCastle();
      const data = ROOM_DATA[place as RoomId];
      const shown = data ? settingOf(state, data).layers : null;
      const layers = LAYERS.filter((l) => !shown || shown[l]);
      void surfaces.prepare(place, { layers, built: [...state.built, ...state.annexes] as PartId[] }).catch(() => {});
    },
    at: (place, x, z, floor) => {
      const under = surfaces.at(place, x, z, floor);
      return place === "world" ? worldSurface(under, x, z, floor) : under;
    },
  };
}
