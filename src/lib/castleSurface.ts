import { settingOf } from "@/castle/plan/setting";
import type { PartId } from "@/castle/outer/castle/data";
import { ROOM_DATA } from "@/castle/rooms/registry";
import { createSurfaces, type Surface } from "@/castle/surface";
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
    at: (place, x, z, floor) => surfaces.at(place, x, z, floor),
  };
}
