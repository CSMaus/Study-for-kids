import * as THREE from "three";
import type { Guest, Tick } from "@/world/guest";
import { GROUND_TOP } from "@/world/vocabulary";
import type { PartId } from "../outer/castle/data";
import type { Piece } from "../outer/castle/plan";
import { CASTLE_AT } from "../outer/place";
import { GLOW } from "./palette";

/**
 * the glow of a part of the castle that was chosen: a guest of the world that lays a light skin over the blocks of the part, lets it come up, stand a moment and fade, and then takes it
 * away. it is laid over the castle and changes nothing of it: the castle's own blocks and materials are not touched, and when the glow is gone the picture is the one that was there. the
 * skin is one batch of boxes with one material, made once for a choice; in a frame only the opacity of that material is set. the time is the world's tick; when the world stands (less
 * motion) the glow stands at its full until the next choice or until it is taken away.
 */

/** the seconds the glow takes to come up, to stand, and to fade */
export const GLOW_SECONDS = { up: 0.35, stay: 1.1, down: 0.9 } as const;
/** how strong the glow is at its full */
const FULL = 0.42;
/** the skin is drawn after the castle and its glass (which is 2) */
const ORDER = 3;

/** how strong the glow is `t` seconds after the choice, 0 to 1; it is over after the three times */
export function glowAt(t: number): number {
  const { up, stay, down } = GLOW_SECONDS;
  if (t < 0 || t >= up + stay + down) return 0;
  if (t < up) return t / up;
  if (t < up + stay) return 1;
  return 1 - (t - up - stay) / down;
}

export type Glow = Guest & {
  /** these parts glow from now, anew each time it is called; none takes the glow away */
  show(parts: readonly PartId[]): void;
  /** the parts that glow now and how strongly (0 to 1), for a tool that checks the picture */
  shown(): { parts: readonly PartId[]; level: number };
};

export function createGlow(pieces: readonly Piece[]): Glow {
  const root = new THREE.Group();
  root.position.set(CASTLE_AT.x, GROUND_TOP, CASTLE_AT.z);
  const box = new THREE.BoxGeometry(1, 1, 1);
  // the skin is the blocks themselves once more, drawn a hair nearer than they are: the faces a block hides of its neighbour stay hidden, so every point of the part is lit once
  const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(GLOW), transparent: true, opacity: 0, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  let mesh: THREE.InstancedMesh | null = null;
  let parts: readonly PartId[] = [];
  let age = 0;
  let level = 0;

  const drop = () => {
    mesh?.removeFromParent();
    mesh?.dispose();
    mesh = null;
    parts = [];
    level = 0;
    material.opacity = 0;
  };

  return {
    id: "castle-glow",
    object: root,
    footprints: [],
    show(next) {
      drop();
      const list = pieces.filter((p) => next.includes(p.part));
      if (list.length === 0) return;
      parts = [...next];
      age = 0;
      const skin = new THREE.InstancedMesh(box, material, list.length);
      skin.frustumCulled = false;
      skin.renderOrder = ORDER;
      const m4 = new THREE.Matrix4();
      const none = new THREE.Quaternion();
      const at = new THREE.Vector3();
      const size = new THREE.Vector3();
      list.forEach((p, i) => {
        at.set(p.at[0], p.at[1] + p.size[1] / 2, p.at[2]);
        size.set(p.size[0], p.size[1], p.size[2]);
        m4.compose(at, none, size);
        skin.setMatrixAt(i, m4);
      });
      skin.instanceMatrix.needsUpdate = true;
      root.add(skin);
      mesh = skin;
    },
    shown: () => ({ parts, level }),
    advance(tick: Tick) {
      if (!mesh) return false;
      if (tick.still) {
        level = 1;
        material.opacity = FULL;
        return false;
      }
      age += tick.dt;
      level = glowAt(age);
      material.opacity = FULL * level;
      if (age >= GLOW_SECONDS.up + GLOW_SECONDS.stay + GLOW_SECONDS.down) drop();
      return true;
    },
    dispose() {
      drop();
      root.removeFromParent();
      box.dispose();
      material.dispose();
    },
  };
}
