import type * as THREE from "three";
import type { Tick } from "@/world/guest";
import { makeRng } from "@/world/rng";
import { Flame } from "../../dragon/fire";
import type { Live } from "../../types";

/**
 * the fire in the fireplace of the library: the dragon's own flame (dragon/fire.ts), the same blocks that go from light yellow through orange and red to ash, but small and
 * breathed straight up out of the logs, so it is plainly a fire that burns wood. it moves by the world's tick and stands when the clock stands; it is lit for a moment before it is
 * first drawn, so a room that is still from the start shows a fire and not an empty hearth. the room keeps its own light of the fire (build.ts): the flame's light is not put in
 * the room, so the room has no more lights than it had.
 */

/** the flame of the dragon is made in the dragon's units; the fire of a hearth is this share of its size */
const HEARTH_SCALE = 0.07;
/** the seed of the flame's sequence: the fire is the same each time the room is drawn */
const HEARTH_SEED = 11;
/** the fire is lit this long, in short steps, before the room is first shown */
const WARM_SECONDS = 1.2;
const WARM_STEP = 1 / 30;
/** a hearth burns along its logs, not from one mouth: each frame the blocks leave from another point of the logs, this far to each side along them and across them, in metres */
const ALONG = 0.5;
const ACROSS = 0.14;
/** and lean a little this way or that as they rise */
const LEAN = 0.25;

/** the fire whose blocks rise from the point `x, y, z` (the top of the logs) */
export function makeHearthFire(T: typeof THREE, x: number, y: number, z: number): Live {
  const flame = new Flame(makeRng(HEARTH_SEED), true);
  const group = new T.Group();
  group.position.set(x, y, z);
  group.scale.setScalar(HEARTH_SCALE);
  group.add(flame.mesh);
  const mouth = new T.Vector3(0, 0, 0);
  const up = new T.Vector3(0, 1, 0);
  const where = makeRng(HEARTH_SEED + 1);
  const burn = (dt: number) => {
    // the point of the logs the blocks leave from this frame, and the way they lean (in the flame's own units, so divided by its scale)
    mouth.set(((where() - 0.5) * 2 * ACROSS) / HEARTH_SCALE, 0, ((where() - 0.5) * 2 * ALONG) / HEARTH_SCALE);
    up.set((where() - 0.5) * LEAN, 1, (where() - 0.5) * LEAN).normalize();
    flame.step(dt, true, mouth, up, HEARTH_SCALE);
  };
  for (let t = 0; t < WARM_SECONDS; t += WARM_STEP) burn(WARM_STEP);
  const frame = (tick: Tick): boolean => {
    if (tick.still) return false;
    burn(tick.dt);
    return true;
  };
  return { object: group, frame, release: () => flame.dispose() };
}
