import { MOAT_WATER } from "@/castle/outer/castle/data";
import { CASTLE_AT, CASTLE_HALF, toWorld } from "@/castle/outer/place";
import { CAMP_GROUND, RIVER, STUMP, WOOD } from "@/castle/outer/site/data";
import { recordRoom } from "@/castle/kit/builder";
import { ROOM_DATA, loadRoom } from "@/castle/rooms/registry";
import { roomSources, type SourceKind } from "@/castle/sources";
import type { RoomId } from "@/castle/ids";
import { VILLAGE_SQUARE } from "@/lessons/topics/plots";
import { storedCastle } from "@/lib/castle";
import { SANDBOX_YARD } from "@/lib/sandboxYard";

/**
 * where the sounds of a place come from, read from the world's own data (.local/sound/sound-pack.md, sections 5 and 7): the part of the world outside the hero is in (the camp, the
 * castle, the sandbox, the wood or the village, each with a bed of its own), and the points the sources sound from: the fountain of the square, the nearest point of the river, of the
 * castle's moat (once it is built), and in the rooms the braziers, the fireplace and the fire of the stove, the pot, the clock and the glowing moths (src/castle/sources.ts). what the
 * world does not have (a campfire in the camp, fireflies outside, a fireplace in the bedroom or a house) has no source.
 */

type Rect = { x0: number; x1: number; z0: number; z1: number };
export type Point = readonly [number, number];

/** how far round each part of the world its own bed reaches, in blocks */
const CAMP_MARGIN = 4;
const CASTLE_MARGIN = 8;
const SANDBOX_MARGIN = 5;
const WOOD_MARGIN = 2;

const inside = (r: Rect, x: number, z: number, margin: number): boolean => x >= r.x0 - margin && x <= r.x1 + margin && z >= r.z0 - margin && z <= r.z1 + margin;
const CASTLE: Rect = { x0: CASTLE_AT.x - CASTLE_HALF.x, x1: CASTLE_AT.x + CASTLE_HALF.x, z0: CASTLE_AT.z - CASTLE_HALF.z, z1: CASTLE_AT.z + CASTLE_HALF.z };
const SANDBOX: Rect = { x0: SANDBOX_YARD.x[0], x1: SANDBOX_YARD.x[1], z0: SANDBOX_YARD.z[0], z1: SANDBOX_YARD.z[1] };

/** the part of the world outside a point is in, by its bed: the camp, the castle, the sandbox, the wood, else the village */
export function zoneAt(x: number, z: number): "camp" | "castle-outside" | "sandbox" | "wood" | "village" {
  if (inside(CAMP_GROUND, x, z, CAMP_MARGIN)) return "camp";
  if (inside(CASTLE, x, z, CASTLE_MARGIN)) return "castle-outside";
  if (inside(SANDBOX, x, z, SANDBOX_MARGIN)) return "sandbox";
  if (inside(WOOD, x, z, WOOD_MARGIN)) return "wood";
  return "village";
}

/** the nearest point of a set of rectangles to a point */
export function nearestOn(rects: readonly Rect[], x: number, z: number): Point | null {
  let best: Point | null = null;
  let least = Infinity;
  for (const r of rects) {
    const px = Math.max(r.x0, Math.min(r.x1, x));
    const pz = Math.max(r.z0, Math.min(r.z1, z));
    const d = Math.hypot(px - x, pz - z);
    if (d < least) {
      least = d;
      best = [px, pz];
    }
  }
  return best;
}

const MOAT_RECTS: Rect[] = MOAT_WATER.map((r) => {
  const [x0, z0] = toWorld(r.x0, r.z0);
  const [x1, z1] = toWorld(r.x1, r.z1);
  return { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) };
});

/** the moat is water only once it is built */
const moatBuilt = (): boolean => {
  try {
    return storedCastle().built.includes("moat");
  } catch {
    return false;
  }
};

export type SourceName = "fountain" | "river" | "moat" | "campfire" | "stumpHum" | "stumpFireflies" | SourceKind;

export type PlaceSources = {
  /** the room's sources are read (its drawing is brought when it is not there yet) */
  prepare(place: string): Promise<void>;
  /** the points a source sounds from in a place, near the hero: the one nearest for water that runs along (the river, the moat) */
  points(place: string, name: string, x: number, z: number): Point[];
};

export function createPlaceSources(): PlaceSources {
  const rooms = new Map<string, Partial<Record<SourceKind, Point[]>>>();
  return {
    async prepare(place) {
      if (place === "world" || rooms.has(place) || ROOM_DATA[place as RoomId] === undefined) return;
      const module = await loadRoom(place as RoomId);
      rooms.set(place, roomSources(recordRoom(module).items));
    },
    points(place, name, x, z) {
      if (place === "world") {
        if (name === "fountain") return [[VILLAGE_SQUARE.x, VILLAGE_SQUARE.z]];
        if (name === "river") {
          const p = nearestOn(RIVER, x, z);
          return p ? [p] : [];
        }
        if (name === "moat") {
          const p = moatBuilt() ? nearestOn(MOAT_RECTS, x, z) : null;
          return p ? [p] : [];
        }
        // the hum of the old stump's light and its fireflies of the night sound from the stump
        if (name === "stumpHum" || name === "stumpFireflies") return [[STUMP.at[0], STUMP.at[1]]];
        return [];
      }
      return rooms.get(place)?.[name as SourceKind] ?? [];
    },
  };
}
