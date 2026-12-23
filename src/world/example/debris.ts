import * as THREE from "three";
import { makeRng } from "../rng";
import type { Vec3 } from "../vocabulary";
import { STEAM } from "./palette";
import { GROUND } from "./scene";

/**
 * the pieces a block bursts into when it is broken (the owner's decision of 22.12.2026, after the voxel worlds of Astro Bot): small cubes of its colour fly up and out, fall, bounce
 * once on the ground, and shrink away. all the pieces of all the bursts are one pool of instances, one call to the screen; a piece that is done is used again by the next burst, and
 * when the pool is full the oldest piece is taken. the randomness is the world's own, from a seed, and the time is the world's, given each frame.
 */

/** how many pieces there can be at once, and how many one burst makes (a crumble makes fewer, smaller) */
export const POOL = 320;
const PIECES = 12;
const CRUMBLE_PIECES = 6;
/** the size of a piece, and of a piece of a crumble */
const SIZE = 0.24;
const CRUMBLE_SIZE = 0.16;
/** how fast the pieces fly out and up, how hard they fall, how much of their speed a bounce keeps */
const OUT = 3.2;
const UP_LEAST = 3.5;
const UP_MOST = 6.5;
const GRAVITY = 18;
const BOUNCE = 0.35;
const SPIN = 9;
/** how long a piece lives, and in its last part how it shrinks away */
const LIFE_LEAST = 0.75;
const LIFE_MOST = 1.15;
const FADE = 0.3;
const SEED = 2207;

/** a puff of steam, where ice and fire meet: soft white pieces that rise slowly, swell and fade, with no fall and no bounce */
const STEAM_PIECES = 7;
const STEAM_SIZE = 0.34;
const STEAM_UP = [1.2, 2.2] as const;
const STEAM_OUT = 0.9;
const STEAM_SWELL = 1.8;
const STEAM_DRAG = 1.6;

type Piece = { at: THREE.Vector3; v: THREE.Vector3; born: number; life: number; size: number; spin: THREE.Vector3; steam?: true };

export type Debris = {
  object: THREE.InstancedMesh;
  /** a burst at a point, in a colour; `small` is the softer crumble of a bar that comes apart */
  burst(at: Vec3, colour: number, small?: boolean): void;
  /** a puff of steam at a point (ice and fire that meet and are gone) */
  steam(at: Vec3): void;
  /** moves the pieces to the time; true while any is flying */
  advance(time: number, still: boolean): boolean;
  /** how many pieces fly now (for a check) */
  flying(): number;
  dispose(): void;
};

export function createDebris(): Debris {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshLambertMaterial();
  const mesh = new THREE.InstancedMesh(geometry, material, POOL);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color());
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  const rng = makeRng(SEED);
  const pieces: Piece[] = [];
  const colours: THREE.Color[] = [];
  const dummy = new THREE.Object3D();
  let now = 0;
  let first = 0;

  const write = () => {
    let n = 0;
    for (let i = 0; i < pieces.length; i++) {
      const p = pieces[i];
      const age = now - p.born;
      if (age < 0 || age > p.life) continue;
      const left = p.life - age;
      const s = p.size * Math.min(1, left / FADE) * (p.steam ? 1 + (STEAM_SWELL * age) / p.life : 1);
      dummy.position.copy(p.at);
      dummy.rotation.set(p.spin.x * age, p.spin.y * age, p.spin.z * age);
      dummy.scale.setScalar(Math.max(s, 0.0001));
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      mesh.setColorAt(n, colours[i]);
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    return n;
  };

  const keep = (piece: Piece, tint: THREE.Color) => {
    if (pieces.length < POOL) {
      pieces.push(piece);
      colours.push(tint);
    } else {
      // the pool is full: the oldest piece is used again
      pieces[first] = piece;
      colours[first] = tint;
      first = (first + 1) % POOL;
    }
  };

  return {
    object: mesh,
    steam(at) {
      for (let k = 0; k < STEAM_PIECES; k++) {
        const angle = rng() * Math.PI * 2;
        const out = STEAM_OUT * rng();
        keep(
          {
            at: new THREE.Vector3(at[0] + (rng() - 0.5) * 0.7, at[1] + (rng() - 0.5) * 0.7, at[2] + (rng() - 0.5) * 0.7),
            v: new THREE.Vector3(Math.cos(angle) * out, STEAM_UP[0] + rng() * (STEAM_UP[1] - STEAM_UP[0]), Math.sin(angle) * out),
            born: now,
            life: LIFE_LEAST + rng() * (LIFE_MOST - LIFE_LEAST),
            size: STEAM_SIZE * (0.7 + rng() * 0.6),
            spin: new THREE.Vector3((rng() - 0.5) * SPIN * 0.2, (rng() - 0.5) * SPIN * 0.2, 0),
            steam: true,
          },
          new THREE.Color(STEAM).offsetHSL(0, 0, (rng() - 0.5) * 0.06),
        );
      }
    },
    burst(at, colour, small = false) {
      const count = small ? CRUMBLE_PIECES : PIECES;
      for (let k = 0; k < count; k++) {
        const angle = rng() * Math.PI * 2;
        const out = OUT * (0.4 + rng() * 0.8);
        const piece: Piece = {
          at: new THREE.Vector3(at[0] + (rng() - 0.5) * 0.6, at[1] + (rng() - 0.5) * 0.6, at[2] + (rng() - 0.5) * 0.6),
          v: new THREE.Vector3(Math.cos(angle) * out, UP_LEAST + rng() * (UP_MOST - UP_LEAST) * (small ? 0.5 : 1), Math.sin(angle) * out),
          born: now,
          life: LIFE_LEAST + rng() * (LIFE_MOST - LIFE_LEAST),
          size: (small ? CRUMBLE_SIZE : SIZE) * (0.7 + rng() * 0.6),
          spin: new THREE.Vector3((rng() - 0.5) * SPIN, (rng() - 0.5) * SPIN, (rng() - 0.5) * SPIN),
        };
        keep(piece, new THREE.Color(colour).offsetHSL(0, 0, (rng() - 0.5) * 0.16));
      }
    },
    advance(time, still) {
      const dt = Math.max(0, Math.min(0.05, time - now));
      now = time;
      if (still) {
        pieces.length = 0;
        colours.length = 0;
        first = 0;
        mesh.count = 0;
        return false;
      }
      for (const p of pieces) {
        if (now - p.born > p.life) continue;
        if (p.steam) {
          // steam rises and slows, and never falls
          p.v.multiplyScalar(Math.max(0, 1 - STEAM_DRAG * dt));
          p.at.addScaledVector(p.v, dt);
          continue;
        }
        p.v.y -= GRAVITY * dt;
        p.at.addScaledVector(p.v, dt);
        const floor = GROUND + p.size / 2;
        if (p.at.y < floor) {
          p.at.y = floor;
          p.v.y = Math.abs(p.v.y) * BOUNCE;
          p.v.x *= BOUNCE * 2;
          p.v.z *= BOUNCE * 2;
        }
      }
      return write() > 0;
    },
    flying: () => mesh.count,
    dispose() {
      geometry.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
