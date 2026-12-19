import * as THREE from "three";
import type { Guest, Tick } from "@/world/guest";
import type { OuterCastle } from "../outer/castle/castle";
import { PART_IDS, type PartId } from "../outer/castle/data";
import type { Site } from "../outer/site/site";

/**
 * the one guest of the world that gives the building its order in time: the parts of a step that has several stages are built one after the other, each in its own growth, and what the
 * page asks to be done a moment later is done in the world's frames. the page of the castle may start no timer (nothing of the castle may), so the time comes from the world's tick, and
 * when the tick says the picture is to stand (less motion, a pause) everything is done at once. it holds nothing of the picture: the castle and the site it is given are the ones that draw.
 */

export type Director = Guest & {
  /**
   * the parts that stand from now: what is no longer in the list goes at once, what is new is built; with `animate` one after the other, each when the one before has grown, and without
   * it all at once. a list given while the parts of an earlier list are still to be built finishes those at once first
   */
  show(parts: readonly PartId[], animate: boolean): void;
  /** told when a part begins to be built, and whether it grows (or stands at once) */
  onPart(call: (part: PartId, grows: boolean) => void): void;
  /** told once when the last part of what was grown before the eyes has grown and nothing waits: the step is built, and the camera may take in all of it */
  onSettled(call: () => void): void;
  /** `call` in `seconds` of the world's time (at once when the world stands) */
  after(seconds: number, call: () => void): void;
  /** the parts that wait for their turn */
  waiting(): readonly PartId[];
};

type Cue = { left: number; call: () => void };

export function createDirector(castle: OuterCastle, site: Site): Director {
  const group = new THREE.Group();
  let queue: PartId[] = [];
  let cues: Cue[] = [];
  let told: (part: PartId, grows: boolean) => void = () => {};
  let settled: () => void = () => {};
  /** whether a part that was begun before the eyes has not yet been seen to have grown */
  let growing = false;

  const stand = (parts: readonly PartId[], animate: boolean) => {
    castle.setBuilt(parts, animate);
    site.setBuilt(parts, animate);
  };

  /** the next part of the queue begins to grow when nothing grows */
  const pump = () => {
    if (queue.length === 0 || castle.growing() !== null) return;
    const [part, ...rest] = queue;
    queue = rest;
    stand([...castle.built(), part], true);
    growing = true;
    told(part, true);
  };

  return {
    id: "castle-director",
    object: group,
    footprints: [],
    show(parts, animate) {
      const hadQueue = queue;
      queue = [];
      const keep = PART_IDS.filter((id) => parts.includes(id));
      const standing = castle.built();
      // the parts of the queue that an earlier list left unbuilt are built at once
      const now = keep.filter((id) => standing.includes(id) || hadQueue.includes(id) || !animate);
      const fresh = keep.filter((id) => !now.includes(id));
      // the part that grows when a new list comes is grown at once, too (taken out and put back whole in the same moment): the new list's first part must begin to grow on this list, and not wait
      // for the growth of one that belongs to an earlier one, or the picture would be one item behind the series
      const grown = castle.growing();
      if (grown !== null) stand(now.filter((id) => id !== grown), false);
      stand(now, false);
      if (!animate) now.filter((id) => !standing.includes(id)).forEach((id) => told(id, false));
      queue = fresh;
      growing = false;
      pump();
    },
    onPart(call) {
      told = call;
    },
    onSettled(call) {
      settled = call;
    },
    after(seconds, call) {
      cues = [...cues, { left: seconds, call }];
    },
    waiting: () => queue,
    advance(tick: Tick) {
      if (tick.still) {
        // the world stands: whatever is waiting is done now
        growing = false;
        if (queue.length > 0) {
          const all = [...castle.built(), ...queue];
          queue.forEach((id) => told(id, false));
          queue = [];
          stand(PART_IDS.filter((id) => all.includes(id)), false);
        }
        const due = cues;
        cues = [];
        due.forEach((cue) => cue.call());
        return due.length > 0;
      }
      pump();
      if (growing && queue.length === 0 && castle.growing() === null) {
        growing = false;
        settled();
      }
      const left = cues.map((cue) => ({ ...cue, left: cue.left - tick.dt }));
      cues = left.filter((cue) => cue.left > 0);
      left.filter((cue) => cue.left <= 0).forEach((cue) => cue.call());
      // it moves until the parts are built and the camera has been told, so the world is drawn the frame the last part has grown
      return queue.length > 0 || cues.length > 0 || growing;
    },
    dispose() {
      queue = [];
      cues = [];
      growing = false;
      group.removeFromParent();
    },
  };
}
