import * as THREE from "three";
import { isEye } from "@/look/again";
import { clearOfHaze } from "@/look/haze";
import { fountainStuff } from "@/look/water";
import type { Tick } from "@/world/guest";
import { GROUND_TOP } from "@/world/vocabulary";
import * as P from "../site/palette";
import { FALL, MOUNTAIN_FRONT, PADS, hash, outside } from "./mountain";

/** the hot springs of the dragons: a pool of warm water, a waterfall that comes over a cliff and runs to the pool as a brook, foam where it falls, and steam over the pool */

/** how high the water stands over the bottom of the pool; how thick the stream is, on its bed and as it falls */
const WATER = { deep: 0.72, thin: 0.06, thick: 0.4 } as const;
const STEAM = { puffs: 22, rise: 3.6, rate: 0.11, size: [0.7, 2] as const, round: 0.8, opacity: 0.34, points: 32 } as const;
const FOAM = { blocks: 16, out: 1.3, high: 0.8, rate: 0.9, size: 0.26, opacity: 0.85, swell: 5 } as const;
const GOLDEN = 2.39996;

export type Springs = { object: THREE.Group; advance(tick: Tick): void; dispose(): void };

/** a round white spot that melts away to its rim */
function softSpot(): THREE.DataTexture {
  const n = STEAM.points;
  const data = new Uint8Array(n * n * 4).fill(255);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const off = Math.hypot((i + 1 / 2) / n - 1 / 2, (j + 1 / 2) / n - 1 / 2) * 2;
      data[(j * n + i) * 4 + 3] = Math.round(255 * Math.max(0, 1 - off * off) ** 2);
    }
  const spot = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  spot.magFilter = THREE.LinearFilter;
  spot.minFilter = THREE.LinearFilter;
  spot.needsUpdate = true;
  return spot;
}

/** boxes as one shape, without the faces that look down */
function boxes(list: readonly (readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number])[]): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const quad = (n: readonly number[], ...p: readonly number[]): void => {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      position.push(...p.slice(k * 3, k * 3 + 3));
      normal.push(...n);
    }
  };
  for (const [x0, x1, y0, y1, z0, z1] of list) {
    quad([0, 1, 0], x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0);
    if (y1 === y0) continue;
    quad([1, 0, 0], x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1);
    quad([0, 0, 1], x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1);
    quad([0, 0, -1], x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  return g;
}

export function createSprings(): Springs {
  const object = new THREE.Group();
  object.name = "dragons.springs";
  const pool = PADS.find((p) => p.name === "pool");
  const shore = PADS.find((p) => p.name === "springs");
  if (!pool || !("round" in pool) || !shore) throw new Error("the mountain has no springs");
  const [middleX, level, ground] = [MOUNTAIN_FRONT - pool.u, GROUND_TOP + pool.high + WATER.deep, GROUND_TOP + shore.high];

  // the water lies over every block of the pool, so it ends at its stones; the stream: over the cliff, down its face, along the ground to the pool
  const water: [number, number, number, number, number, number][] = [];
  for (let u = Math.floor(pool.u - pool.round); u < pool.u + pool.round; u++)
    for (let z = Math.floor(pool.z - pool.round); z < pool.z + pool.round; z++) if (outside(pool, u + 1 / 2, z + 1 / 2) < 0) water.push([MOUNTAIN_FRONT - u - 1, MOUNTAIN_FRONT - u, level, level, z, z + 1]);
  const cliff = MOUNTAIN_FRONT - FALL.u;
  const [z0, z1] = [FALL.z - FALL.bed.half + 1 / 2, FALL.z + FALL.bed.half - 1 / 2];
  const edge = GROUND_TOP + FALL.high + WATER.thin;
  water.push([cliff - FALL.bed.deep, cliff + WATER.thick, edge, edge, z0, z1]);
  water.push([cliff, cliff + WATER.thick, ground, edge, z0, z1]);
  water.push([cliff + WATER.thick, MOUNTAIN_FRONT - pool.u - pool.round, ground + WATER.thin, ground + WATER.thin, z0, z1]);
  const shape = boxes(water);
  const stuff = clearOfHaze(new THREE.MeshLambertMaterial({ emissive: P.DRAGON_SPRING, emissiveIntensity: 1 / 2 }));
  const flow = fountainStuff(stuff);
  const sheet = new THREE.Mesh(shape, stuff);
  sheet.name = "dragons.water";
  object.add(sheet);

  // (a puff is a soft round spot that always faces the eye; the way of the eye is learned while they are drawn)
  const spot = softSpot();
  const card = new THREE.PlaneGeometry(2, 2);
  const mist = clearOfHaze(new THREE.MeshBasicMaterial({ color: "white", map: spot, transparent: true, opacity: STEAM.opacity, depthWrite: false }));
  const steam = new THREE.InstancedMesh(card, mist, STEAM.puffs);
  const facing = new THREE.Quaternion();
  steam.onBeforeRender = (_renderer, _scene, camera) => {
    if (isEye(camera)) camera.getWorldQuaternion(facing);
  };
  steam.name = "dragons.steam";
  steam.renderOrder = 2;
  steam.boundingSphere = new THREE.Sphere(new THREE.Vector3(middleX, level + STEAM.rise / 2, pool.z), pool.round + STEAM.rise);
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const white = clearOfHaze(new THREE.MeshBasicMaterial({ color: "white", transparent: true, opacity: FOAM.opacity }));
  const foam = new THREE.InstancedMesh(cube, white, FOAM.blocks);
  foam.name = "dragons.foam";
  foam.boundingSphere = new THREE.Sphere(new THREE.Vector3(cliff + FOAM.out, ground, FALL.z), FOAM.out * 2);
  object.add(steam, foam);

  const dummy = new THREE.Object3D();
  const move = (time: number): void => {
    for (let n = 0; n < STEAM.puffs; n++) {
      const up = (time * STEAM.rate * (0.8 + 0.4 * hash(n, 1)) + n / STEAM.puffs) % 1;
      const out = Math.sqrt((n + 1 / 2) / STEAM.puffs) * pool.round * STEAM.round;
      dummy.position.set(middleX + Math.cos(n * GOLDEN) * out + Math.sin(time * 0.3 + n) * 0.3, level + up * STEAM.rise, pool.z + Math.sin(n * GOLDEN) * out);
      // (a puff grows as it rises, and melts away)
      dummy.scale.setScalar(Math.max(0.001, (STEAM.size[0] + (STEAM.size[1] - STEAM.size[0]) * up) * Math.min(1, up * 6) * Math.min(1, (1 - up) * 3)));
      dummy.quaternion.copy(facing);
      dummy.updateMatrix();
      steam.setMatrixAt(n, dummy.matrix);
    }
    for (let n = 0; n < FOAM.blocks; n++) {
      const t = (time * FOAM.rate + hash(n, 2)) % 1;
      const out = WATER.thick + hash(n, 3) * FOAM.out * t;
      dummy.position.set(cliff + out, ground + Math.sin(Math.PI * t) * FOAM.high * hash(n, 4), z0 + (z1 - z0) * hash(n, 5));
      // (it swells out of the water and melts: a clot that came at its full size at once was a flicker)
      dummy.scale.setScalar(Math.max(0.001, FOAM.size * (0.5 + hash(n, 6)) * (1 - t) * Math.min(1, t * FOAM.swell)));
      dummy.rotation.set(n, n * 2, 0);
      dummy.updateMatrix();
      foam.setMatrixAt(n, dummy.matrix);
    }
    steam.instanceMatrix.needsUpdate = true;
    foam.instanceMatrix.needsUpdate = true;
  };
  move(0);

  return {
    object,
    advance(tick) {
      flow.lwNight.value = tick.night;
      if (tick.still) return;
      flow.lwTime.value = tick.time;
      move(tick.time);
    },
    dispose() {
      object.removeFromParent();
      for (const o of [shape, stuff, spot, card, mist, steam, cube, white, foam]) o.dispose();
    },
  };
}
