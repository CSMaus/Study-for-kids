import * as THREE from "three";
import { WATER_SHADES, WATER_THROUGH } from "@/world/palette";
import { GRAVITY, SPLASH_DROPS, SPLASH_LIFE, SPLASH_SIDE, SPLASH_SIZE, SPLASH_UP } from "./tuning";

/**
 * the splash of the hero going into the water and jumping out of it (the owner's word of 23.12.2026): a few small cubes of water thrown up and round from the top of the water, that fall
 * back and are gone. one burst at a time: a new one takes the drops of the old. no clock and no chance of its own: the time is told it, and the ways of the drops are spread by the golden
 * angle, so each burst is the same. with less motion there is no splash.
 */

export type Splash = {
  object: THREE.InstancedMesh;
  /** a burst at a point of the top of the water, in the scene's heights */
  burst(x: number, y: number, z: number, still: boolean): void;
  /** the drops are moved by a frame; true while any is in the air */
  update(dt: number): boolean;
  busy(): boolean;
  dispose(): void;
};

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
/** a drop flies for a part of the life between these, by its number, and goes up by a part of the speed between these */
const LIFE_LEAST = 0.6;
const UP_LEAST = 0.55;
const SPIN = 7;

type Drop = { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number };

export function createSplash(): Splash {
  const geometry = new THREE.BoxGeometry(SPLASH_SIZE, SPLASH_SIZE, SPLASH_SIZE);
  const shade = WATER_SHADES.length - 1;
  const material = new THREE.MeshLambertMaterial({ color: WATER_SHADES[shade], transparent: true, opacity: WATER_THROUGH[shade] });
  const object = new THREE.InstancedMesh(geometry, material, SPLASH_DROPS);
  object.frustumCulled = false;
  object.count = 0;
  object.name = "walk-splash";
  const drops: Drop[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3(1, 1, 1);
  const draw = (): void => {
    object.count = drops.length;
    drops.forEach((d, k) => {
      const k1 = 1 - d.age / d.life;
      e.set(d.age * SPIN, d.age * SPIN * GOLDEN, 0);
      q.setFromEuler(e);
      s.setScalar(Math.max(0, k1));
      m.compose(p.set(d.x, d.y, d.z), q, s);
      object.setMatrixAt(k, m);
    });
    object.instanceMatrix.needsUpdate = true;
  };
  return {
    object,
    burst(x, y, z, still) {
      drops.length = 0;
      if (!still) {
        for (let k = 0; k < SPLASH_DROPS; k++) {
          const a = k * GOLDEN;
          const part = (k + 1) / SPLASH_DROPS;
          const up = SPLASH_UP * (UP_LEAST + (1 - UP_LEAST) * ((k * GOLDEN) % 1));
          const side = SPLASH_SIDE * (1 - part / 2);
          drops.push({ x, y, z, vx: Math.cos(a) * side, vy: up, vz: Math.sin(a) * side, age: 0, life: SPLASH_LIFE * (LIFE_LEAST + (1 - LIFE_LEAST) * part) });
        }
      }
      draw();
    },
    update(dt) {
      if (drops.length === 0) return false;
      for (const d of drops) {
        d.age += dt;
        d.vy -= GRAVITY * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
      }
      for (let k = drops.length - 1; k >= 0; k--) if (drops[k].age >= drops[k].life) drops.splice(k, 1);
      draw();
      return drops.length > 0;
    },
    busy: () => drops.length > 0,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
