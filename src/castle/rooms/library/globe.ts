import type * as THREE from "three";
import type { Tick } from "@/world/guest";
import { Library, dataTexture, raw } from "../../kit/library";
import { M } from "../../kit/materials";
import { Raster } from "../../kit/raster";
import type { Live } from "../../types";
import * as C from "./palette";
import { MAT, paintGlobe } from "./pictures";

/**
 * the three things of the library that are not boxes: the globe that turns, the lit book on its lectern, and the golden sphere with its rings that turn. each
 * is a `Live` of the kit: it makes what it needs when the room is drawn, moves by the world's tick (and stands when the clock stands), and frees what it made.
 */

/** the glow of a material that shines by itself is this much more at night (as the kit's own glow materials) */
const NIGHT_GLOW = 0.35;
const TILT = 0.4;

const shineAt = (lib: Library, night: number): void => {
  for (const g of lib.glows) g.material.emissiveIntensity = g.base * (1 + NIGHT_GLOW * night);
};

/** the globe on its stand: a sphere with the painted map that turns about its own tilted axis, a gold axis, a ring and a half ring round it */
export function makeGlobe(T: typeof THREE, x: number, y: number, z: number): Live {
  const lib = new Library();
  const box = lib.keep(new T.BoxGeometry(1, 1, 1));
  const gold = lib.material(M.goldPlain);
  const r = new Raster(128, 64);
  paintGlobe(r);
  const map = lib.keep(dataTexture(r.data, 128, 64, { clamp: true, mipmaps: false }));
  const sea = lib.keep(
    new T.MeshPhongMaterial({ map, emissive: raw(C.GLOBE_WHITE), emissiveMap: map, emissiveIntensity: 0.25, shininess: 50, specular: raw(C.GLOBE_SPECULAR) }),
  );
  const group = new T.Group();
  const pivot = new T.Group();
  pivot.position.set(x, y, z);
  pivot.rotation.z = TILT;
  const sphere = new T.Mesh(lib.keep(new T.SphereGeometry(0.78, 20, 14)), sea);
  pivot.add(sphere);
  const axis = new T.Mesh(box, gold);
  axis.scale.set(0.06, 1.9, 0.06);
  pivot.add(axis);
  group.add(pivot);
  const ring = new T.Mesh(lib.keep(new T.TorusGeometry(0.92, 0.045, 6, 28)), gold);
  ring.position.set(x, y, z);
  ring.rotation.z = TILT;
  group.add(ring);
  const arm = new T.Mesh(lib.keep(new T.TorusGeometry(0.92, 0.05, 6, 14, Math.PI)), gold);
  arm.position.set(x, y, z);
  arm.rotation.set(0, Math.PI / 2, -Math.PI / 2);
  group.add(arm);
  const frame = (tick: Tick): boolean => {
    if (tick.still) return false;
    sphere.rotation.y += tick.dt * 0.25;
    return true;
  };
  return { object: group, frame, release: () => lib.dispose() };
}

/** the lit book open on the lectern: a wooden slab, a red cover, two pages, a pane of light over them, all leaning toward the reader */
export function makeLectern(T: typeof THREE, x: number, y: number, z: number): Live {
  const lib = new Library();
  const box = lib.keep(new T.BoxGeometry(1, 1, 1));
  const group = new T.Group();
  group.position.set(x, y, z);
  group.rotation.x = 0.42;
  const slab = (mat: THREE.Material, w: number, h: number, d: number, px: number, py: number): void => {
    const m = new T.Mesh(box, mat);
    m.scale.set(w, h, d);
    m.position.set(px, py, 0);
    group.add(m);
  };
  slab(lib.material(MAT.wood), 1, 0.08, 0.74, 0, 0);
  slab(lib.material(M.redDark), 0.86, 0.06, 0.6, 0, 0.07);
  slab(lib.material(MAT.cream), 0.4, 0.05, 0.54, -0.2, 0.125);
  slab(lib.material(MAT.cream), 0.4, 0.05, 0.54, 0.2, 0.125);
  const light = new T.Mesh(box, lib.material(MAT.bookGlow));
  light.scale.set(0.5, 0.02, 0.3);
  light.position.set(0, 0.16, 0);
  group.add(light);
  const frame = (tick: Tick): boolean => {
    shineAt(lib, tick.night);
    return false;
  };
  return { object: group, frame, release: () => lib.dispose() };
}

/** the golden sphere: three rings that turn at their own rates round a pink core */
export function makeSphere(T: typeof THREE, x: number, y: number, z: number): Live {
  const lib = new Library();
  const gold = lib.material(M.goldPlain);
  const group = new T.Group();
  const turns = [0.4, -0.3, 0.4];
  const rings = (
    [
      [0, 0, 0],
      [Math.PI / 2, 0, 0],
      [0.6, 0.6, 0],
    ] as const
  ).map((r, i) => {
    const ring = new T.Mesh(lib.keep(new T.TorusGeometry(0.62 - i * 0.06, 0.035, 6, 26)), gold);
    ring.position.set(x, y, z);
    ring.rotation.set(r[0], r[1], r[2]);
    group.add(ring);
    return ring;
  });
  const core = new T.Mesh(lib.keep(new T.SphereGeometry(0.2, 10, 8)), lib.material(M.pinkGlow));
  core.position.set(x, y, z);
  group.add(core);
  const frame = (tick: Tick): boolean => {
    shineAt(lib, tick.night);
    if (tick.still) return false;
    rings.forEach((ring, i) => (ring.rotation.y += tick.dt * turns[i]));
    return true;
  };
  return { object: group, frame, release: () => lib.dispose() };
}
