import { castleOf } from "./outer/castle/assemble";
import type { PartId } from "./outer/castle/data";
import { CASTLE_AT } from "./outer/place";
import { recordRoom } from "./kit/builder";
import { ROOM_DATA, loadRoom } from "./rooms/registry";
import type { RoomId } from "./ids";
import type { Item, Layer } from "./types";
import table from "./surfaces.json";

/**
 * what is under the foot of the one who walks (docs/story-pack-k2-cas-fix/23-WORLD-SOUND.md: a step sounds differently on stone, on a carpet, on wood, on grass). it is read from what the
 * rooms and the castle are made of and from nothing drawn: a rug of a room is a carpet, a block is what the name of its material says (surfaces.json), a room with nothing else is stone and
 * the world outside is grass. the rules are pure: a list of patches made once for a place, and a question of a point of it. the walk is not asked and not changed.
 */

/** `path`: the tiles of the roads, the square and the yards of the village (src/lib/castleSurface.ts says where they are), a step of its own (the owner's word of 22.12.2026) */
export type Surface = "stone" | "carpet" | "wood" | "grass" | "path";

/** a piece of ground or floor seen from above: its rectangle, the height of its top, and what it is */
export type Patch = { x0: number; x1: number; z0: number; z1: number; top: number; surface: Surface };

const WORDS = table.words as Record<string, string[]>;
const REACH = table.reach;
export const SURFACE_DEFAULT = table.default as { room: Surface; world: Surface };

/** what a material is underfoot, by the words of its name; null when its name says nothing (it is what its place is by default) */
export function surfaceOfMaterial(id: string): Surface | null {
  const name = id.toLowerCase();
  for (const surface of ["carpet", "wood", "grass"] as const) if ((WORDS[surface] ?? []).some((word) => name.includes(word))) return surface;
  return null;
}

/** the patches of a room, from what its builder recorded, for the layers that are shown: its rugs, and every block (a floor, a step, a dais, a deck) by its material */
export function roomPatches(items: readonly Item[], layers: readonly Layer[]): Patch[] {
  const out: Patch[] = [];
  for (const item of items) {
    if (!layers.includes(item.layer)) continue;
    if (item.kind === "carpet") {
      const [w, len] = item.size;
      const [x, y, z] = item.at;
      out.push({ x0: x - w / 2, x1: x + w / 2, z0: z - len / 2, z1: z + len / 2, top: y, surface: "carpet" });
    } else if (item.kind === "box") {
      const [x, y, z] = item.at;
      const [sx, sy, sz] = item.size;
      out.push({ x0: x - sx / 2, x1: x + sx / 2, z0: z - sz / 2, z1: z + sz / 2, top: y + sy, surface: surfaceOfMaterial(item.mat.id) ?? SURFACE_DEFAULT.room });
    }
  }
  return out;
}

/** the patches of the world outside: the blocks of the castle's parts that stand (the terrace, the bridge, the paving), in the blocks of the world; all else is the world's own ground */
export function worldPatches(built: readonly PartId[] | null = null): Patch[] {
  const out: Patch[] = [];
  for (const p of castleOf().plan.pieces) {
    if (!p.body || p.mat === "water" || (built && !built.includes(p.part))) continue;
    const x = CASTLE_AT.x + p.at[0];
    const z = CASTLE_AT.z + p.at[2];
    out.push({ x0: x - p.size[0] / 2, x1: x + p.size[0] / 2, z0: z - p.size[2] / 2, z1: z + p.size[2] / 2, top: p.at[1] + p.size[1], surface: surfaceOfMaterial(p.mat) ?? "stone" });
  }
  return out;
}

/**
 * what is under a point: of the patches the point is over, the one whose top is at the sole (`floor`, the height the walker stands at), the higher of two (a rug lies on its floor); when
 * the height is not known, the lowest that is there and what lies on it. a point over no patch is on `fallback`
 */
export function surfaceAt(patches: readonly Patch[], x: number, z: number, floor: number | undefined, fallback: Surface): Surface {
  let best: Patch | null = null;
  if (floor !== undefined) {
    for (const p of patches) {
      if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1 || p.top > floor + REACH.above || p.top < floor - REACH.below) continue;
      if (!best || p.top > best.top) best = p;
    }
    return best ? best.surface : fallback;
  }
  let lowest = Infinity;
  for (const p of patches) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1 && p.top < lowest && p.top >= -REACH.below) lowest = p.top;
  for (const p of patches) {
    if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1 || p.top < lowest || p.top > lowest + REACH.above) continue;
    if (!best || p.top > best.top) best = p;
  }
  return best ? best.surface : fallback;
}

/** what a place is asked with: the layers of a room that are shown, and the parts of the castle that stand (null: all of them) */
export type SurfaceSetting = { layers: readonly Layer[]; built: readonly PartId[] | null };

export type Surfaces = {
  /** makes the patches of a place ready (a room's drawing is brought when it is not there yet); a question before that is answered with what the place is by default */
  prepare(place: string, setting: SurfaceSetting): Promise<void>;
  /** what is under a point of a place */
  at(place: string, x: number, z: number, floor?: number): Surface;
};

/** the surfaces of the places, each made once for a setting and kept */
export function createSurfaces(): Surfaces {
  const made = new Map<string, { key: string; patches: Patch[] }>();
  return {
    async prepare(place, setting) {
      const key = JSON.stringify(place === "world" ? setting.built : setting.layers);
      if (made.get(place)?.key === key) return;
      if (place === "world") {
        made.set(place, { key, patches: worldPatches(setting.built) });
        return;
      }
      if (ROOM_DATA[place as RoomId] === undefined) return;
      const room = await loadRoom(place as RoomId);
      made.set(place, { key, patches: roomPatches(recordRoom(room).items, setting.layers) });
    },
    at(place, x, z, floor) {
      const fallback = place === "world" ? SURFACE_DEFAULT.world : SURFACE_DEFAULT.room;
      const known = made.get(place);
      return known ? surfaceAt(known.patches, x, z, floor, fallback) : fallback;
    },
  };
}
