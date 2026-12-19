import type * as THREE from "three";
import type { Tick } from "@/world/guest";
import { Library } from "../../kit/library";
import type { Live, Vec3 } from "../../types";

/**
 * the small tools the things of the tower that are not boxes are made with: a library of their own (so each thing frees what it made when the room goes),
 * the prototype's `cyl`, `tube` and `ball`, and the evening's glow for the materials that shine by themselves. a thing is made with `workshop(T)`, put
 * together in `group`, and given back as a `Live` with the frame it moves by, or none.
 */

/** the glow of a material that shines by itself is this much more at night, as the kit's own glow materials */
const NIGHT_GLOW = 0.35;
const UP: Vec3 = [0, 1, 0];

export type Workshop = {
  T: typeof THREE;
  lib: Library;
  group: THREE.Group;
  box: THREE.BoxGeometry;
  /** a mesh of a geometry the workshop frees, in `parent` (the group when none) */
  mesh: (geometry: THREE.BufferGeometry, material: THREE.Material, at?: Vec3, parent?: THREE.Object3D) => THREE.Mesh;
  /** a box mesh of this size, at a place */
  slab: (material: THREE.Material, size: Vec3, at: Vec3, parent?: THREE.Object3D) => THREE.Mesh;
  /** a cylinder standing on `y` with the middle of its foot at (x, z): bottom radius, height, top radius (the prototype's `cyl`) */
  cylinder: (material: THREE.Material, x: number, y: number, z: number, r: number, h: number, top?: number, segments?: number) => THREE.Mesh;
  /** a tube from one point to another, thick r1 at the first and r2 at the second (the prototype's `tube`) */
  tube: (material: THREE.Material, a: Vec3, b: Vec3, r1: number, r2: number, segments?: number) => THREE.Mesh;
  ball: (material: THREE.Material, x: number, y: number, z: number, r: number) => THREE.Mesh;
  /** a material or texture that is the workshop's to free */
  own: <D extends { dispose(): void }>(thing: D) => D;
  /** the materials that shine by themselves shine as much as the night says */
  shine: (night: number) => void;
  finish: (frame?: (tick: Tick) => boolean) => Live;
};

export function workshop(T: typeof THREE): Workshop {
  const lib = new Library();
  const box = lib.keep(new T.BoxGeometry(1, 1, 1));
  const group = new T.Group();
  const mesh: Workshop["mesh"] = (geometry, material, at = [0, 0, 0], parent = group) => {
    const m = new T.Mesh(lib.keep(geometry), material);
    m.position.set(at[0], at[1], at[2]);
    parent.add(m);
    return m;
  };
  const slab: Workshop["slab"] = (material, size, at, parent = group) => {
    const m = new T.Mesh(box, material);
    m.scale.set(size[0], size[1], size[2]);
    m.position.set(at[0], at[1], at[2]);
    parent.add(m);
    return m;
  };
  const cylinder: Workshop["cylinder"] = (material, x, y, z, r, h, top = r, segments = 14) => mesh(new T.CylinderGeometry(top, r, h, segments), material, [x, y + h / 2, z]);
  const tube: Workshop["tube"] = (material, a, b, r1, r2, segments = 14) => {
    const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const m = mesh(new T.CylinderGeometry(r2, r1, d.length(), segments), material, [a[0] + d.x * 0.5, a[1] + d.y * 0.5, a[2] + d.z * 0.5]);
    m.quaternion.setFromUnitVectors(new T.Vector3(UP[0], UP[1], UP[2]), d.normalize());
    return m;
  };
  const ball: Workshop["ball"] = (material, x, y, z, r) => mesh(new T.SphereGeometry(r, 12, 9), material, [x, y, z]);
  return {
    T,
    lib,
    group,
    box,
    mesh,
    slab,
    cylinder,
    tube,
    ball,
    own: (thing) => lib.keep(thing),
    shine: (night) => {
      for (const g of lib.glows) g.material.emissiveIntensity = g.base * (1 + NIGHT_GLOW * night);
    },
    finish: (frame) => ({ object: group, ...(frame ? { frame } : {}), release: () => lib.dispose() }),
  };
}

/** a point on a line between two others, `t` of the way from `a` to `b` */
export const along = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
