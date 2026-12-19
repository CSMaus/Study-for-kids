/**
 * logs of the rim lie where the prototype's hash put them, and two of them that touch can have a face each in one plane, which shimmers when the camera moves
 * (docs/story-pack-k2-cas/LESSONS.md, 5). a log is moved along the axis of such a face by a hair (0.012) until no face of it is within 0.0105 of a face of another
 * that looks the same way and shares ground with it. the look does not change, the shimmer is gone.
 */

export type Slab = { min: [number, number, number]; max: [number, number, number] };

const NEAR = 0.0105;
const STEP = 0.012;
const MOST = 40;

const overlap = (a: Slab, b: Slab, axis: number): number => Math.min(a.max[axis], b.max[axis]) - Math.max(a.min[axis], b.min[axis]);

/** the slab moved apart from the others that were placed, and the same slab when nothing needed moving */
export function apart(placed: readonly Slab[], slab: Slab): Slab {
  const s: Slab = { min: [...slab.min], max: [...slab.max] };
  for (let n = 0; n < MOST; n++) {
    let moved = false;
    for (const o of placed) {
      for (let axis = 0; axis < 3 && !moved; axis++) {
        const others = [0, 1, 2].filter((k) => k !== axis);
        if (overlap(s, o, others[0]) <= 0 || overlap(s, o, others[1]) <= 0) continue;
        if (Math.abs(s.min[axis] - o.min[axis]) < NEAR || Math.abs(s.max[axis] - o.max[axis]) < NEAR) {
          s.min[axis] += STEP;
          s.max[axis] += STEP;
          moved = true;
        }
      }
      if (moved) break;
    }
    if (!moved) return s;
  }
  return s;
}
