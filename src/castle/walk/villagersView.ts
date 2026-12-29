import * as THREE from "three";
import { byHeight } from "@/look/forms";
import { lookMode } from "@/look/mode";
import type { Guest } from "@/world/guest";
import type { Free } from "@/world/pets";
import { makeRng } from "@/world/rng";
import { GROUND_TOP } from "@/world/vocabulary";
import type { Capsule } from "../dragon/bodies";
import { createHeroBody, type HeroBody } from "./heroBody";
import { BODY_HEIGHT, SPEED } from "./tuning";
import { HERO_GAP, PET_GAP, REMEMBERED, VILLAGERS, VILLAGER_RADIUS, VILLAGER_SPEED, spawnVillagers, stepVillager, type Near, type Villager } from "./villagers";

/** the drawing of the villagers (villagers.ts): each is a body like the hero's, with a look of its own and the same joints and gait (heroBody.ts) */

/** the name of a body of a villager in the scene: the world lays no shadow of its own on it, as on the hero (world/view.ts) */
export const VILLAGER_NAME = "villager";
export const VILLAGER_PART = "villager";
/** a villager this near the camera is not drawn: the camera is in it */
const CAMERA_ROOM = 0.8;
/** the cloud of the line stands this much over the feet */
const TALK_HIGH = BODY_HEIGHT + 0.35;
/** the size by which the form of its parts is chosen: the whole body's, not each part's own */
const TALL = { parts: [], min: new THREE.Vector3(), max: new THREE.Vector3(0, BODY_HEIGHT, 0) };

export type VillagersGuest = Guest & {
  /** where the hero is now (null: not in the world), and where the camera is */
  lead(hero: Near | null, camera: readonly [number, number, number] | null): void;
  /** whether a point of the ground is a villager's own (an animal does not go there) */
  at(x: number, z: number): boolean;
  /** their bodies, which the hero does not go through, in the heights of the scene */
  bodies(): readonly Capsule[];
  /** the line said now and the point its cloud stands over, on the ground's own heights; null when none is */
  talk(): { line: string; at: readonly [number, number, number] } | null;
  villagers(): readonly Villager[];
};

export function createVillagers(seed: number, ground: Free, pets: () => readonly Near[]): VillagersGuest {
  const rng = makeRng(seed);
  let list = spawnVillagers(VILLAGERS, rng, ground);
  /** the lines said lately by any of them */
  let spoken: string[] = [];
  let hero: Near | null = null;
  let eye: readonly [number, number, number] | null = null;
  const object = new THREE.Group();
  const bodies: HeroBody[] = VILLAGERS.map((v) => {
    const body = createHeroBody(v.look);
    body.object.name = VILLAGER_NAME;
    // (one far off is a dozen points of the screen high: it takes a lighter form by its height there, look/forms.ts)
    if (lookMode() === "new") body.object.traverse((o) => o instanceof THREE.Mesh && o.material instanceof THREE.MeshLambertMaterial && byHeight(o, TALL, 1, { body: true }));
    object.add(body.object);
    return body;
  });
  const near = (a: Near, x: number, z: number, room: number): boolean => Math.hypot(a.x - x, a.z - z) < room;
  /** ground for the villager `k`: free of the hero, of the animals and of the other villagers; what is too near already may be gone away from */
  const freeFor = (k: number): Free => {
    const me = list[k];
    const clear = (a: Near, x: number, z: number, room: number): boolean => !near(a, x, z, room) || Math.hypot(a.x - x, a.z - z) > Math.hypot(a.x - me.x, a.z - me.z);
    return (x, z, floor) => ground(x, z, floor) && (!hero || clear(hero, x, z, HERO_GAP)) && list.every((o, n) => n === k || clear(o, x, z, HERO_GAP)) && pets().every((p) => clear(p, x, z, PET_GAP));
  };

  return {
    id: "walk-villagers",
    object,
    footprints: [],
    lead(at, camera) {
      hero = at;
      eye = camera;
    },
    at: (x, z) => list.some((v) => near(v, x, z, PET_GAP - VILLAGER_RADIUS / 2)),
    bodies: () => list.map((v) => ({ a: [v.x, GROUND_TOP + VILLAGER_RADIUS, v.z], b: [v.x, GROUND_TOP + BODY_HEIGHT - VILLAGER_RADIUS, v.z], radius: VILLAGER_RADIUS, part: VILLAGER_PART })),
    talk() {
      const v = list.find((o) => o.line !== null);
      return v?.line ? { line: v.line, at: [v.x, TALK_HIGH, v.z] } : null;
    },
    villagers: () => list,
    advance(tick) {
      list.forEach((v, k) => {
        const next = stepVillager(v, tick.dt, hero, tick.night, rng, freeFor(k), list.some((o) => o.line !== null), tick.still, spoken);
        // (it lifts its hand when it begins to speak)
        if (next.line !== null && v.line === null) {
          spoken = [...spoken, next.line].slice(-REMEMBERED);
          if (!tick.still) bodies[k].act();
        }
        list = list.map((o, n) => (n === k ? next : o));
        const shown = !eye || Math.hypot(eye[0] - next.x, eye[2] - next.z) > CAMERA_ROOM;
        // the gait of the hero is made for its speed: the steps of one who walks slower are slower as much
        bodies[k].update({ at: [next.x, GROUND_TOP, next.z], ground: GROUND_TOP, facing: next.heading, gait: next.moving ? "walk" : "stand", air: false, sits: false, shown }, next.moving ? (tick.dt * VILLAGER_SPEED) / SPEED : tick.dt, tick.still);
      });
      return !tick.still;
    },
    dispose() {
      for (const body of bodies) body.dispose();
    },
  };
}
