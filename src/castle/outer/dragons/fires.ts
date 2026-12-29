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
 * camera are alive; farther than `ALIVE.near` a fire is a small tongue of a few such blocks, all of them one call to the screen. one gives way to the other in `seconds`, the one growing
 * as the other shrinks, never in a frame; and a living fire stays alive until it is `keep` blocks farther than one that would take its place, so nothing goes to and fro at the border.
 * `spare`: how many more may be there while they go out
 */
const ALIVE = { near: 32, most: 6, keep: 4, seconds: 0.7, spare: 2 } as const;

/** which fires are to be alive, by how far each is from the eye and which are alive now */
export function aliveAt(away: readonly number[], now: ReadonlySet<number>): number[] {
  return away
    .map((far, n) => ({ n, far: now.has(n) ? far - ALIVE.keep : far }))
    .filter((f) => f.far < ALIVE.near)
    .sort((a, b) => a.far - b.far)
    .slice(0, ALIVE.most)
    .map((f) => f.n);
}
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
  // (`share`: how much of the fire is the living one, the rest is the tongue)
  type Living = { live: Live; holder: THREE.Group; at: number | null; share: number };
  const living: Living[] = [];
  const settle = (tick: Tick): void => {
    const now = new Set(living.flatMap((l) => (l.at === null ? [] : [l.at])));
    const near = aliveAt(places.map((p) => p.distanceTo(eye)), now);
    const step = tick.still ? 1 : tick.dt / ALIVE.seconds;
    for (const l of living) {
      if (l.at === null) continue;
      l.share = near.includes(l.at) ? Math.min(1, l.share + step) : Math.max(0, l.share - step);
      if (l.share === 0) l.at = null;
    }
    for (const n of near) {
      if (living.some((l) => l.at === n)) continue;
      let free = living.find((l) => l.at === null);
      if (!free) {
        if (living.length >= ALIVE.most + ALIVE.spare) break;
        const live = makeHearthFire(THREE, 0, 0, 0);
        const holder = new THREE.Group();
        holder.add(live.object);
        object.add(holder);
        free = { live, holder, at: null, share: 0 };
        living.push(free);
      }
      free.at = n;
      free.share = tick.still ? 1 : 0;
      free.holder.position.copy(places[n]);
      free.holder.rotation.y = FIRES[n].turn;
      break;
    }
    for (const l of living) {
      l.holder.visible = l.at !== null && l.share > 0;
      if (l.at !== null) l.holder.scale.setScalar(Math.max(HIDDEN, l.share * FIRES[l.at].size));
    }
  };

  const dummy = new THREE.Object3D();
  const lay = (time: number): void => {
    FIRES.forEach((f, n) => {
      const left = 1 - (living.find((l) => l.at === n)?.share ?? 0);
      TONGUE.forEach((t, k) => {
        const beat = Math.sin(time * SHIVER.rate + n * 2.4 + k * 1.3);
        dummy.position.copy(places[n]);
        // (turned as the fire itself is)
        const [across, deep] = [t.x + beat * SHIVER.wide * t.hue, t.z];
        dummy.position.x += (across * Math.cos(f.turn) + deep * Math.sin(f.turn)) * f.size;
        dummy.position.y += t.up * (1 + SHIVER.tall * beat) * f.size;
        dummy.position.z += (deep * Math.cos(f.turn) - across * Math.sin(f.turn)) * f.size;
        dummy.rotation.y = f.turn;
        dummy.scale.setScalar(Math.max(HIDDEN, left * t.wide * f.size));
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
      settle(tick);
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
