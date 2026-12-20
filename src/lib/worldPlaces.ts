import { DRAGON_PERCH } from "@/castle/outer/castle/data";
import { inWorld } from "@/castle/outer/castle/focus";
import { CASTLE_AT, GATE_OFFSET_Z, toWorld } from "@/castle/outer/place";
import { VILLAGE_Z } from "@/lessons/topics/plots";

/**
 * the places of the world the map of the menu names (the drawing "the map of the world" of the prototypes): where each lies in the world, where the hero is set down when it is gone to,
 * and where its label stands on the sheet. the sheet is the world seen from above with the north up, from the far side of the castle to the south end of the village.
 */
export type WorldPlace = {
  id: "village" | "sandbox" | "river" | "castle" | "meadow";
  /** the middle of the place, for "you are here" and for the label */
  x: number;
  z: number;
  /** where the hero is set down, and which way it looks (0 is south, a half turn is north) */
  land: { x: number; z: number; yaw: number };
};

/** the edges of the world the sheet shows, in blocks */
const SHEET = { west: -44, east: 30, north: -74, south: 16 } as const;
/** how far south of the gate the hero is set down, on the road past the moat */
const GATE_ROAD = 13;
/** the middle of the river where the path crosses it, and the sandbox yard of the village */
const BRIDGE = { x: -11, z: -23 } as const;
const YARD = { x: 14.5, z: -13 } as const;
const NORTH = Math.PI;

export function worldPlaces(): WorldPlace[] {
  const [gx, gz] = toWorld(0, GATE_OFFSET_Z + GATE_ROAD);
  const meadow = inWorld(DRAGON_PERCH.meadow as unknown as [number, number, number]);
  return [
    { id: "village", x: 0, z: VILLAGE_Z, land: { x: 0, z: VILLAGE_Z, yaw: NORTH } },
    { id: "sandbox", x: YARD.x, z: YARD.z, land: { x: YARD.x - 4, z: YARD.z + 3, yaw: NORTH } },
    { id: "river", x: BRIDGE.x, z: BRIDGE.z, land: { x: BRIDGE.x, z: BRIDGE.z + 4, yaw: NORTH } },
    { id: "castle", x: CASTLE_AT.x, z: CASTLE_AT.z, land: { x: gx, z: gz, yaw: NORTH } },
    { id: "meadow", x: meadow[0], z: meadow[2], land: { x: meadow[0], z: meadow[2] + 5, yaw: NORTH } },
  ];
}

/** a point of the world as shares of the sheet, 0 to 1 across and down, kept off its very edges */
export function onSheet(x: number, z: number): { x: number; y: number } {
  const keep = (v: number): number => Math.max(0.08, Math.min(0.92, v));
  return { x: keep((x - SHEET.west) / (SHEET.east - SHEET.west)), y: keep((z - SHEET.north) / (SHEET.south - SHEET.north)) };
}

/** how far down the sheet the river runs */
export const RIVER_SHARE = onSheet(0, BRIDGE.z).y;

/** the ways drawn between the places */
export const WORLD_WAYS: readonly (readonly [WorldPlace["id"], WorldPlace["id"]])[] = [
  ["village", "river"],
  ["river", "castle"],
  ["village", "sandbox"],
  ["castle", "meadow"],
];

/** the place the hero is in: the nearest one */
export function placeNear(places: readonly WorldPlace[], x: number, z: number): WorldPlace["id"] {
  let best = places[0];
  for (const place of places) if (Math.hypot(place.x - x, place.z - z) < Math.hypot(best.x - x, best.z - z)) best = place;
  return best.id;
}
