import * as THREE from "three";
import { isEye } from "@/look/again";
import { clearOfHaze } from "@/look/haze";
import type { Tick } from "@/world/guest";
import * as W from "@/world/palette";
import { GROUND_TOP } from "@/world/vocabulary";
import { makeHearthFire } from "../../rooms/library/hearth";
import type { Live } from "../../types";
import { FIRES, xOf } from "./plan";

/**
 * the fires of the dwelling of the dragons: in every bowl and in the mouth of every cave burns the fire of the library's hearth, blocks that rise and go out. the ones nearest to the
 * camera are alive; farther than `ALIVE.near` a fire is a small tongue of a few such blocks, all of them one call to the screen.
 */
const ALIVE = { near: 32, most: 6 } as const;
/** the blocks of a far tongue, from its foot up: how far aside and how high, how wide, and which colour of the flame. together they are as wide and as high as the living fire, so the change is not seen */
const TONGUE = [
  { x: -0.3, z: 0.1, up: 0.14, wide: 0.3, hue: 0 },
  { x: 0, z: -0.12, up: 0.16, wide: 0.34, hue: 0 },
  { x: 0.3, z: 0.06, up: 0.14, wide: 0.3, hue: 0 },
  { x: -0.4, z: -0.16, up: 0.36, wide: 0.27, hue: 1 },
  { x: -0.13, z: 0.2, up: 0.42, wide: 0.31, hue: 1 },
  { x: 0.16, z: -0.2, up: 0.38, wide: 0.3, hue: 1 },
  { x: 0.42, z: 0.14, up: 0.4, wide: 0.25, hue: 1 },
  { x: -0.24, z: 0.02, up: 0.62, wide: 0.23, hue: 2 },
  { x: 0.24, z: 0, up: 0.6, wide: 0.22, hue: 2 },
] as const;
const SHIVER = { rate: 6.1, wide: 0.05, tall: 0.12 } as const;
const HIDDEN = 0.001;

export type DragonFires = { object: THREE.Group; advance(tick: Tick): void; dispose(): void };

export function createDragonFires(): DragonFires {
  const object = new THREE.Group();
  object.name = "dragons.fires";
  const places = FIRES.map((f) => new THREE.Vector3(xOf(f.u), GROUND_TOP + f.y, f.z));
  const eye = new THREE.Vector3(Infinity, 0, 0);

  /* the tongues of all the fires that are not alive */
  const block = new THREE.BoxGeometry(1, 1, 1);
  const stuff = clearOfHaze(new THREE.MeshBasicMaterial());
  const tongues = new THREE.InstancedMesh(block, stuff, FIRES.length * TONGUE.length);
  tongues.name = "dragons.tongues";
  tongues.frustumCulled = false;
  const hue = new THREE.Color();
  FIRES.forEach((_, n) => TONGUE.forEach((t, k) => tongues.setColorAt(n * TONGUE.length + k, hue.set(W.FAR_FIRE[Math.min(t.hue, W.FAR_FIRE.length - 1)]))));
  // (the camera is learned while the tongues are drawn)
  tongues.onBeforeRender = (_renderer, _scene, camera) => {
    if (isEye(camera)) eye.setFromMatrixPosition(camera.matrixWorld);
  };
  object.add(tongues);

  /* the living ones: made when the first is needed, one in a frame, and moved from fire to fire */
  type Living = { live: Live; holder: THREE.Group; at: number | null };
  const living: Living[] = [];
  const settle = (): void => {
    const near = places
      .map((p, n) => ({ n, away: p.distanceTo(eye) }))
      .filter((f) => f.away < ALIVE.near)
      .sort((a, b) => a.away - b.away)
      .slice(0, ALIVE.most)
      .map((f) => f.n);
    for (const l of living) if (l.at !== null && !near.includes(l.at)) l.at = null;
    for (const n of near) {
      if (living.some((l) => l.at === n)) continue;
      let free = living.find((l) => l.at === null);
      if (!free) {
        const live = makeHearthFire(THREE, 0, 0, 0);
        const holder = new THREE.Group();
        holder.add(live.object);
        object.add(holder);
        free = { live, holder, at: null };
        living.push(free);
      }
      free.at = n;
      const f = FIRES[n];
      free.holder.position.copy(places[n]);
      free.holder.rotation.y = f.turn;
      free.holder.scale.setScalar(f.size);
      break;
    }
    for (const l of living) l.holder.visible = l.at !== null;
  };

  const dummy = new THREE.Object3D();
  const lay = (time: number): void => {
    FIRES.forEach((f, n) => {
      const out = living.some((l) => l.at === n);
      TONGUE.forEach((t, k) => {
        const beat = Math.sin(time * SHIVER.rate + n * 2.4 + k * 1.3);
        dummy.position.copy(places[n]);
        // (turned as the fire itself is)
        const [across, deep] = [t.x + beat * SHIVER.wide * t.hue, t.z];
        dummy.position.x += (across * Math.cos(f.turn) + deep * Math.sin(f.turn)) * f.size;
        dummy.position.y += t.up * (1 + SHIVER.tall * beat) * f.size;
        dummy.position.z += (deep * Math.cos(f.turn) - across * Math.sin(f.turn)) * f.size;
        dummy.rotation.y = f.turn;
        dummy.scale.setScalar(out ? HIDDEN : t.wide * f.size);
        dummy.updateMatrix();
        tongues.setMatrixAt(n * TONGUE.length + k, dummy.matrix);
      });
    });
    tongues.instanceMatrix.needsUpdate = true;
  };
  lay(0);

  return {
    object,
    advance(tick) {
      settle();
      for (const l of living) if (l.at !== null) l.live.frame?.(tick);
      lay(tick.still ? 0 : tick.time);
    },
    dispose() {
      object.removeFromParent();
      for (const l of living) l.live.release?.();
      tongues.dispose();
      block.dispose();
      stuff.dispose();
    },
  };
}
