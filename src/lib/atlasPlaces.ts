import { CAMP_YARD } from "@/castle/outer/site/data";
import { CAMP_GATE } from "./campYard";
import { SANDBOX_SIGN, SANDBOX_STAND } from "./sandboxYard";
import { VILLAGE_LAND } from "./villageMap";
import { worldPlaces } from "./worldPlaces";

type Vec2 = readonly [number, number];

/**
 * the places of the village the atlas can take the hero to besides the road to the castle (the owner's word of 23.12.2026): the square, the sandbox and the camp over the river, and not the
 * houses. each has its point on the page of the village (blocks of the world, as that page draws them); the hero is set down on the square, before the gate of the camp, looking north, or at
 * the sign of the sandbox, looking at it. the sandbox is a place of the world like the others (the owner, 24.12.2026): its page opens only at its sign, never from the atlas.
 */
export type AtlasPlace = {
  /** the beacon's id on the page */
  id: string;
  /** what `onPlace` is told */
  place: string;
  /** the beacon's point on the page of the village */
  at: Vec2;
  kind: "square" | "sandbox" | "camp";
  /** where the hero is set down and which way it looks (0 is south, a half turn north) */
  land: { x: number; z: number; yaw: number };
};

const NORTH = Math.PI;

/** how far south of the gate of the camp the hero stands, outside its fence */
const BEFORE_CAMP = 1.5;

export function atlasPlaces(): AtlasPlace[] {
  const square = worldPlaces().find((p) => p.id === "village");
  const camp: Vec2 = [(CAMP_GATE.x[0] + CAMP_GATE.x[1]) / 2, CAMP_YARD.z[1] + BEFORE_CAMP];
  return [
    { id: "to-square", place: "village", at: VILLAGE_LAND, kind: "square", land: square ? square.land : { x: VILLAGE_LAND[0], z: VILLAGE_LAND[1], yaw: NORTH } },
    { id: "to-sandbox", place: "sandbox", at: SANDBOX_SIGN, kind: "sandbox", land: { x: SANDBOX_STAND.x, z: SANDBOX_STAND.z, yaw: SANDBOX_STAND.toSign } },
    { id: "to-camp", place: "camp", at: camp, kind: "camp", land: { x: camp[0], z: camp[1], yaw: NORTH } },
  ];
}
