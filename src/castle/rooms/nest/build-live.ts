import * as THREE from "three";
import type { Tick } from "@/world/guest";
import { createDragon, type Dragon } from "../../dragon/dragon";
import { warmRig } from "../../dragon/model";
import type { Live } from "../../types";
import { makeAround, makeHemisphere, warmAround, type Around } from "./build-parts";

/**
 * the living things of the nest: the dragon, the sky and the light that follow the evening. they are moved by the frame the kit gives a thing of a room's own
 * (types.ts, `Live`): the world's time and the number of the evening. with less motion or a clock that stands the dragon sits on guard (dragon.ts) and the frame
 * answers that nothing moves.
 */

const DRAGON_SEED = 11;
const HEMI_DAY = 0.4;
const HEMI_DROP = 0.26;

/** where the dragon lies in the nest, which way it faces, and how large it is: the middle of the floor, the east (toward the gap and the trough), the body's own size */
export const DRAGON_AT = new THREE.Vector3(0, 0.05, 0);
export const DRAGON_TURN = 0;
export const DRAGON_SCALE = 1;

/**
 * the dragon of the nest that is drawn now. a nest may be made while another is shown (the walk makes the room next door ahead of time, kit/prepare.ts): the one made later does not take the
 * place of the one shown, nor let go of it. the dragon is the one whose frame ran last (only the room shown is given frames), or the first made when none ran yet.
 */
let current: Dragon | null = null;
/** the sky and the light of the nest that is being made: the dragon made after them in the same room takes them as its own, so the frame of one nest never moves those of another */
const around: { around: Around | null } = { around: null };
const hemisphere: { light: THREE.HemisphereLight | null } = { light: null };

/** the dragon of the nest that is drawn now, or null: a page that wants to ask it for a state, a flight or the fire takes it here */
export function nestDragon(): Dragon | null {
  return current;
}

/** the dragon of the nest is let go of (when the page that showed it is left) */
export function releaseNestDragon(): void {
  current?.dispose();
  current = null;
}

/** what the dragon of the nest is made of, made ahead a part at each step (a nest made ahead of time) */
export const warmDragon = (): Iterator<void, void, void> => warmRig(true);

export function makeHemisphereLight(): THREE.Object3D {
  hemisphere.light = makeHemisphere();
  return hemisphere.light;
}

export function makeSky(): THREE.Object3D {
  return makeAround(around);
}

/** the views of the sky's openings, made ahead a part at each step */
export const warmSky = (): Iterator<void, void, void> => warmAround();

/** the dragon in its holder; its frame brings the dragon, the sky and the light to the time and the evening of the world */
export function makeDragon(): Live {
  const dragon = createDragon({ raw: true, leaves: true, seed: DRAGON_SEED });
  current ??= dragon;
  const sky = around.around;
  const light = hemisphere.light;
  dragon.place(DRAGON_AT, DRAGON_TURN, DRAGON_SCALE);
  const holder = new THREE.Group();
  holder.add(dragon.root);
  let seen = Number.NaN;
  // the point the dragon looks at is the camera of the room, taken each frame (the kit gives it to the frame): on guard, standing and lying, the head follows it
  const eye = new THREE.Vector3();
  return {
    object: holder,
    frame(tick: Tick, camera?: THREE.Camera): boolean {
      const eve = tick.night;
      current = dragon;
      if (camera) {
        camera.getWorldPosition(eye);
        dragon.watch(eye);
      } else dragon.watch(null);
      sky?.update(eve);
      if (light) light.intensity = (HEMI_DAY - HEMI_DROP * eve) * Math.PI;
      const moved = dragon.advance(tick);
      // the evening changing is a change of the picture too
      const changed = seen !== eve;
      seen = eve;
      return moved || changed;
    },
    release() {
      if (current === dragon) current = null;
      dragon.dispose();
    },
  };
}
