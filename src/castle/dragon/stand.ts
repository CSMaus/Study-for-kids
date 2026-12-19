import * as THREE from "three";
import type { Guest } from "@/world/guest";
import { STAND } from "./palette";

/**
 * the stand the dragon's page puts in the world to show the flight from the tower to the meadow: a plain round tower with a plate on top for the perch and a ring
 * on the ground where the landing is. it is no part of the castle (the castle outside is made by the outer tasks); it is a guest of the world like the dragon,
 * and stands still.
 */

export const STAND_PLACE = {
  /** the middle of the tower on the ground, and how high and how wide it is */
  tower: { x: 0, z: -4, height: 14, radius: 4 },
  /** the perch on the top of it, which way the dragon faces there (south, toward the meadow's side of the world) */
  perch: { at: [0, 14, -4] as const, yaw: -Math.PI / 2 },
  /** the landing on the meadow, which way the dragon faces there (away from the tower) */
  meadow: { at: [14, 0.12, 12] as const, yaw: Math.atan2(-16, 14) },
};

const SEGMENTS = 32;
const RING_GAP = 0.2;

export function standGuest(): Guest {
  const g = new THREE.Group();
  const t = STAND_PLACE.tower;
  const stone = new THREE.MeshLambertMaterial({ color: new THREE.Color(STAND.stone) });
  const plate = new THREE.MeshLambertMaterial({ color: new THREE.Color(STAND.plate) });
  const mark = new THREE.MeshBasicMaterial({ color: new THREE.Color(STAND.mark), side: THREE.DoubleSide });
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(t.radius, t.radius, t.height, SEGMENTS), stone);
  tower.position.set(t.x, t.height / 2 - RING_GAP / 2, t.z);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(t.radius + 1, t.radius + 1, RING_GAP, SEGMENTS), plate);
  top.position.set(t.x, t.height - RING_GAP / 2, t.z);
  const [mx, , mz] = STAND_PLACE.meadow.at;
  const ring = new THREE.Mesh(new THREE.RingGeometry(7.6, 8, SEGMENTS), mark);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(mx, 0.05, mz);
  g.add(tower, top, ring);
  const geometries = [tower.geometry, top.geometry, ring.geometry];
  return {
    id: "dragon-stand",
    object: g,
    footprints: [{ x0: t.x - t.radius - 1, x1: t.x + t.radius + 1, z0: t.z - t.radius - 1, z1: t.z + t.radius + 1 }],
    advance: () => false,
    dispose() {
      geometries.forEach((x) => x.dispose());
      stone.dispose();
      plate.dispose();
      mark.dispose();
      g.removeFromParent();
    },
  };
}
