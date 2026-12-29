import * as THREE from "three";
import { STANDS } from "../look/models";
import type { Box3 } from "./vocabulary";

/**
 * what stands behind a wall is not drawn. a wall is a box with no opening in it (`Guest.walls`). what a box hides from the eye is a shape with no hollow in it, so a thing is hidden when
 * the ways from the eye to all the eight corners of the box round it go through one and the same wall: this is exact, and nothing that could be seen is left out. only things that stand
 * still and have true bounds are asked about (`STANDS` in their `userData`: the models of src/look/models.ts say so)
 */

/** a thing is grown by this before it is asked about, in blocks: the far shape of a plant is a little wider than its near one (look/farShape.ts) */
const GROWN = 0.4;

type Eye = { x: number; y: number; z: number };

/** whether the way from the eye to a point goes through a box (a point in the box itself is not behind it) */
function through(eye: Eye, x: number, y: number, z: number, w: Box3): boolean {
  let near = 0;
  let far = 1;
  const axis = (from: number, to: number, lo: number, hi: number): boolean => {
    const d = to - from;
    if (Math.abs(d) < 1e-9) return from > lo && from < hi;
    const [a, b] = [(lo - from) / d, (hi - from) / d];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    return near < far;
  };
  return axis(eye.x, x, w.x[0], w.x[1]) && axis(eye.y, y, w.y[0], w.y[1]) && axis(eye.z, z, w.z[0], w.z[1]) && far < 1;
}

/** whether a box is wholly behind a wall, seen from the eye. an eye in the wall sees everything */
export function behind(eye: Eye, box: THREE.Box3, w: Box3): boolean {
  if (eye.x >= w.x[0] && eye.x <= w.x[1] && eye.y >= w.y[0] && eye.y <= w.y[1] && eye.z >= w.z[0] && eye.z <= w.z[1]) return false;
  const { min, max } = box;
  for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) if (!through(eye, x, y, z, w)) return false;
  return true;
}

/** leaves what is behind the walls out of one drawing: `hide` before it, `show` right after it, so no other picture of the world (the small map, the passage) misses anything */
export class Hidden {
  private readonly away: THREE.Object3D[] = [];
  private readonly box = new THREE.Box3();

  /** `keep`: how far round the middle `about` nothing is left out, since the shadows of the sun are drawn there and a thing behind a wall may throw one into the picture */
  hide(scene: THREE.Object3D, eye: Eye, walls: readonly Box3[], about: Eye, keep: number): void {
    if (walls.length === 0) return;
    const { box } = this;
    const ask = (o: THREE.Object3D): void => {
      if (!o.visible) return;
      if (o.userData[STANDS] === true) {
        const mesh = o as THREE.InstancedMesh;
        const own = mesh.isInstancedMesh ? mesh.boundingBox : mesh.geometry.boundingBox;
        if (!own) return;
        box.copy(own).applyMatrix4(o.matrixWorld).expandByScalar(GROWN);
        const [dx, dz] = [Math.max(box.min.x - about.x, 0, about.x - box.max.x), Math.max(box.min.z - about.z, 0, about.z - box.max.z)];
        if (Math.hypot(dx, dz) < keep || !walls.some((w) => behind(eye, box, w))) return;
        o.layers.disableAll();
        this.away.push(o);
        return;
      }
      for (const child of o.children) ask(child);
    };
    ask(scene);
  }

  /** how many were left out, and everything is as it was */
  show(): number {
    const n = this.away.length;
    for (const o of this.away) o.layers.set(0);
    this.away.length = 0;
    return n;
  }
}
