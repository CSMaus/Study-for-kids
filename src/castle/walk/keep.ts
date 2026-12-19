import * as THREE from "three";
import type { Guest, Rect } from "@/world/guest";
import { FOOTPRINT } from "../outer/site/data";

/**
 * a guest with nothing to draw that keeps the animals of the world off the ground of the site while one walks (the world's animals would walk across the path and the court, before the castle is
 * built, as the site's own ground keeps no animals off until a part stands). it is the world's `keepOut` (guest.ts) given the ground of the site.
 */
export function keepAnimalsOff(ground: readonly Rect[] = [FOOTPRINT]): Guest {
  return { id: "walk-keep", object: new THREE.Group(), footprints: [], keepOut: ground, advance: () => false, dispose: () => {} };
}
